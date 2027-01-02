'use strict';

// Native REDDRAGON JavaScript implementation; format compatibility was cross-checked against
// https://github.com/FrontierTM/Pantegnos. No Pantegnos executable or Go source is bundled.
const crypto = require('crypto');
const { TextDecoder } = require('util');

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_MSGPACK_NODES = 200000;
const MAX_MSGPACK_DEPTH = 128;
const HAT_IMPORT_KEY = '8515D40BD04D8C97';
const DARK_KEY_256 = Buffer.from('$B&E)H@McQfThWmZq4t7w!z%C*F-JaNd', 'utf8');
const DARK_KEY_192 = Buffer.from('F)J@NcRfUjXn2r4u7x!A%D*G', 'utf8');
const DARK_IV = Buffer.from('232e39185523184a5723586242200e05', 'hex');
const UTF8 = new TextDecoder('utf-8', { fatal: true });
const PRINTABLE_UTF8 = /^[^\x00-\x08\x0B\x0C\x0E-\x1F\x7F]*$/;
const BARE_JSON_KEY = /(:\s*)(\$[A-Za-z0-9_]+)/g;

function ensureBufferSize(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError('Expected file data as a Buffer.');
  if (buffer.length === 0) throw new Error('The replied file is empty.');
  if (buffer.length > MAX_INPUT_BYTES) throw new Error('Config file exceeds the 20 MB safety limit.');
}

function decodeBase64(value, { urlSafe = false, allowLineBreaks = false } = {}) {
  if (typeof value !== 'string') throw new Error('Encrypted data is not text.');
  let source = value.trim();
  if (allowLineBreaks) source = source.replace(/[\r\n]/g, '');
  if (urlSafe) source = source.replace(/-/g, '+').replace(/_/g, '/');
  if (!source || /[^A-Za-z0-9+/=]/.test(source)) throw new Error('Invalid base64 data in config file.');
  const unpadded = source.replace(/=+$/, '');
  if (unpadded.length % 4 === 1 || /=/.test(unpadded)) throw new Error('Invalid base64 padding in config file.');
  const canonicalInput = unpadded + '='.repeat((4 - (unpadded.length % 4)) % 4);
  const decoded = Buffer.from(canonicalInput, 'base64');
  if (!decoded.length || decoded.toString('base64').replace(/=+$/, '') !== unpadded) {
    throw new Error('Could not decode base64 data in config file.');
  }
  return decoded;
}

function decryptAesEcb(ciphertext, key) {
  if (ciphertext.length % 16 !== 0) throw new Error('HA Tunnel encrypted data has an invalid block length.');
  const decipher = crypto.createDecipheriv('aes-128-ecb', key, null);
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function unpadPkcs7(data, blockSize = 16) {
  if (!data.length || data.length % blockSize !== 0) throw new Error('HA Tunnel config has invalid padding.');
  const padding = data[data.length - 1];
  if (padding >= 1 && padding <= blockSize) {
    let valid = true;
    for (let i = data.length - padding; i < data.length; i += 1) {
      if (data[i] !== padding) {
        valid = false;
        break;
      }
    }
    if (valid) return data.subarray(0, data.length - padding);
  }

  // Match the upstream decoder's tolerant whitespace/control-byte fallback.
  let end = data.length;
  while (end > 0 && (data[end - 1] < 32 || data[end - 1] === 32)) end -= 1;
  return data.subarray(0, end);
}

function parseJsonIfPossible(text) {
  const trimmed = text.trim();
  if (!((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']')))) return text;
  const normalized = trimmed.replace(BARE_JSON_KEY, '$1"$2"');
  try {
    return JSON.parse(normalized);
  } catch (_) {
    return text;
  }
}

function decryptHat(fileBuffer) {
  ensureBufferSize(fileBuffer);
  const encoded = fileBuffer.toString('utf8').replace(/[\r\n]/g, '').trim();
  const ciphertext = decodeBase64(encoded);
  const digest = crypto.createHash('sha1').update(HAT_IMPORT_KEY, 'utf8').digest();
  const key = digest.subarray(0, 16);
  const plaintext = unpadPkcs7(decryptAesEcb(ciphertext, key));
  let text;
  try {
    text = UTF8.decode(plaintext);
  } catch (_) {
    text = plaintext.toString('utf8');
  }
  return parseJsonIfPossible(text);
}

function aesCfbDecrypt(data, key, iv = DARK_IV) {
  if (!Buffer.isBuffer(data)) data = Buffer.from(data);
  const decipher = crypto.createDecipheriv(`aes-${key.length * 8}-cfb`, key, iv);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function readMessagePack(data, limits = {}) {
  if (!Buffer.isBuffer(data)) data = Buffer.from(data);
  if (data.length > MAX_INPUT_BYTES) throw new Error('Decrypted config section exceeds the safety limit.');
  const maxNodes = limits.maxNodes || MAX_MSGPACK_NODES;
  const maxDepth = limits.maxDepth || MAX_MSGPACK_DEPTH;
  let offset = 0;
  let nodeCount = 0;

  function requireBytes(length) {
    if (!Number.isSafeInteger(length) || length < 0 || offset + length > data.length) {
      throw new Error('Dark Tunnel config contains truncated MessagePack data.');
    }
  }

  function readString(length) {
    requireBytes(length);
    const chunk = data.subarray(offset, offset + length);
    offset += length;
    try {
      return UTF8.decode(chunk);
    } catch (_) {
      throw new Error('Dark Tunnel config contains invalid UTF-8 text.');
    }
  }

  function readBinary(length) {
    requireBytes(length);
    const chunk = Buffer.from(data.subarray(offset, offset + length));
    offset += length;
    return chunk;
  }

  function readArray(length, depth) {
    if (length > maxNodes) throw new Error('Dark Tunnel config has an oversized array.');
    const out = new Array(length);
    for (let i = 0; i < length; i += 1) out[i] = readValue(depth + 1);
    return out;
  }

  function readMap(length, depth) {
    if (length > maxNodes) throw new Error('Dark Tunnel config has an oversized map.');
    const out = Object.create(null);
    for (let i = 0; i < length; i += 1) {
      const key = readValue(depth + 1);
      const value = readValue(depth + 1);
      const property = typeof key === 'string' ? key : String(key);
      out[property] = value;
    }
    return out;
  }

  function readExtension(length) {
    requireBytes(1 + length);
    const type = data.readInt8(offset);
    offset += 1;
    return { $extensionType: type, $data: readBinary(length) };
  }

  function readValue(depth = 0) {
    if (depth > maxDepth) throw new Error('Dark Tunnel config is nested too deeply.');
    nodeCount += 1;
    if (nodeCount > maxNodes) throw new Error('Dark Tunnel config contains too many values.');
    requireBytes(1);
    const tag = data[offset++];

    if (tag <= 0x7f) return tag;
    if (tag >= 0xe0) return tag - 0x100;
    if ((tag & 0xf0) === 0x80) return readMap(tag & 0x0f, depth);
    if ((tag & 0xf0) === 0x90) return readArray(tag & 0x0f, depth);
    if ((tag & 0xe0) === 0xa0) return readString(tag & 0x1f);

    switch (tag) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;
      case 0xc4: { requireBytes(1); const n = data[offset++]; return readBinary(n); }
      case 0xc5: { requireBytes(2); const n = data.readUInt16BE(offset); offset += 2; return readBinary(n); }
      case 0xc6: { requireBytes(4); const n = data.readUInt32BE(offset); offset += 4; return readBinary(n); }
      case 0xc7: { requireBytes(1); const n = data[offset++]; return readExtension(n); }
      case 0xc8: { requireBytes(2); const n = data.readUInt16BE(offset); offset += 2; return readExtension(n); }
      case 0xc9: { requireBytes(4); const n = data.readUInt32BE(offset); offset += 4; return readExtension(n); }
      case 0xca: requireBytes(4); { const n = data.readFloatBE(offset); offset += 4; return n; }
      case 0xcb: requireBytes(8); { const n = data.readDoubleBE(offset); offset += 8; return n; }
      case 0xcc: requireBytes(1); { const n = data.readUInt8(offset); offset += 1; return n; }
      case 0xcd: requireBytes(2); { const n = data.readUInt16BE(offset); offset += 2; return n; }
      case 0xce: requireBytes(4); { const n = data.readUInt32BE(offset); offset += 4; return n; }
      case 0xcf: requireBytes(8); { const n = data.readBigUInt64BE(offset); offset += 8; return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n.toString(); }
      case 0xd0: requireBytes(1); { const n = data.readInt8(offset); offset += 1; return n; }
      case 0xd1: requireBytes(2); { const n = data.readInt16BE(offset); offset += 2; return n; }
      case 0xd2: requireBytes(4); { const n = data.readInt32BE(offset); offset += 4; return n; }
      case 0xd3: requireBytes(8); { const n = data.readBigInt64BE(offset); offset += 8; return n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(n) : n.toString(); }
      case 0xd4: return readExtension(1);
      case 0xd5: return readExtension(2);
      case 0xd6: return readExtension(4);
      case 0xd7: return readExtension(8);
      case 0xd8: return readExtension(16);
      case 0xd9: requireBytes(1); { const n = data[offset++]; return readString(n); }
      case 0xda: requireBytes(2); { const n = data.readUInt16BE(offset); offset += 2; return readString(n); }
      case 0xdb: requireBytes(4); { const n = data.readUInt32BE(offset); offset += 4; return readString(n); }
      case 0xdc: requireBytes(2); { const n = data.readUInt16BE(offset); offset += 2; return readArray(n, depth); }
      case 0xdd: requireBytes(4); { const n = data.readUInt32BE(offset); offset += 4; return readArray(n, depth); }
      case 0xde: requireBytes(2); { const n = data.readUInt16BE(offset); offset += 2; return readMap(n, depth); }
      case 0xdf: requireBytes(4); { const n = data.readUInt32BE(offset); offset += 4; return readMap(n, depth); }
      default: throw new Error(`Dark Tunnel config contains unsupported MessagePack marker 0x${tag.toString(16)}.`);
    }
  }

  const value = readValue();
  if (offset !== data.length) throw new Error('Dark Tunnel config contains trailing MessagePack data.');
  return value;
}

function decryptEncryptedFields(value, key, iv) {
  if (Array.isArray(value)) return value.map(item => decryptEncryptedFields(item, key, iv));
  if (!value || typeof value !== 'object' || Buffer.isBuffer(value)) return value;
  const out = Object.create(null);
  for (const [name, item] of Object.entries(value)) {
    if (name.startsWith('Encrypted') && Buffer.isBuffer(item) && item.length) {
      try {
        out[name] = aesCfbDecrypt(item, key, iv);
        continue;
      } catch (_) {
        // Preserve the original encrypted bytes when a field uses another variant.
      }
    }
    out[name] = decryptEncryptedFields(item, key, iv);
  }
  return out;
}

function normalizeForJson(value) {
  if (Buffer.isBuffer(value)) {
    try {
      const text = UTF8.decode(value);
      if (PRINTABLE_UTF8.test(text)) return parseJsonIfPossible(text);
    } catch (_) {
      // Binary secrets remain visible as byte arrays rather than being discarded.
    }
    return Array.from(value);
  }
  if (Array.isArray(value)) return value.map(normalizeForJson);
  if (value && typeof value === 'object') {
    const out = Object.create(null);
    for (const [key, item] of Object.entries(value)) out[key] = normalizeForJson(item);
    return out;
  }
  if (typeof value === 'string') return parseJsonIfPossible(value);
  return value;
}

function decryptDark(fileBuffer) {
  ensureBufferSize(fileBuffer);
  const envelopeBytes = decodeBase64(fileBuffer.toString('utf8'), { urlSafe: true });
  let envelope;
  try {
    envelope = JSON.parse(envelopeBytes.toString('utf8'));
  } catch (_) {
    throw new Error('Dark Tunnel file does not contain a valid encoded JSON envelope.');
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new Error('Dark Tunnel file has an unsupported outer structure.');
  }
  if (typeof envelope.encryptedLockedConfig !== 'string') {
    throw new Error('Dark Tunnel file is missing encryptedLockedConfig.');
  }

  const encryptedOuter = decodeBase64(envelope.encryptedLockedConfig, { urlSafe: true });
  const decryptedOuter = aesCfbDecrypt(encryptedOuter, DARK_KEY_256, DARK_IV);
  let unpackedOuter;
  try {
    unpackedOuter = readMessagePack(decryptedOuter);
  } catch (error) {
    throw new Error(`Could not decode Dark Tunnel configuration: ${error.message}`);
  }
  if (!unpackedOuter || typeof unpackedOuter !== 'object' || Array.isArray(unpackedOuter) || Buffer.isBuffer(unpackedOuter)) {
    throw new Error('Dark Tunnel encrypted section has an unsupported structure.');
  }

  const innerCiphertext = unpackedOuter.EncryptedLockedConfig;
  if (Buffer.isBuffer(innerCiphertext)) {
    try {
      const decryptedInner = aesCfbDecrypt(innerCiphertext, DARK_KEY_192, DARK_IV);
      const unpackedInner = readMessagePack(decryptedInner);
      unpackedOuter.EncryptedLockedConfig = decryptEncryptedFields(unpackedInner, DARK_KEY_192, DARK_IV);
    } catch (_) {
      // The outer section remains useful when an optional nested section is unknown.
    }
  }

  envelope.encryptedLockedConfig = unpackedOuter;
  return normalizeForJson(envelope);
}


const TLS_CONFIG_KEY_LITERALS = [
  "0Vtx%\u0431\u043d\u043ea\u06363nh\u01b0nV5\u1ea1\u03c4\u03b7\u03c23",
  "%\u0431\u043d\u043ea\u063623nh\u01b0ng5\u1ea1\u03c4\u03b7\u03c2\u4f1a#",
  "4%\u0431\u043d\u043ea\u063623nh\u01b0ng5B\u1ea1F\u6162\u4f1a#",
  "\u00cbG(FG2e3df|@4%a\u063623\\5FB\u1ea1nHsF#",
  "VxF\u00b03DgKa$\u00a8%\u00b7\u00b0s$5!\u00b2\u00b9\u00ach00k"
];
const TLS_FIELD_SPECS = [
  ['tag', 'Config tag', 'raw'], ['server', 'Server index', 'raw'], ['port', 'Port', 'port'],
  ['sshServer', 'Private server', 'bool'], ['sshUser', 'SSH user', 'text'],
  ['sshPassword', 'SSH password', 'text'], ['sshHost', 'SSH host', 'text'],
  ['portSpec', 'Port text', 'text'], ['customPort', 'Custom port', 'text'],
  ['sshPort', 'SSH port', 'text'], ['reserved10', 'Field 10', 'raw'],
  ['usePayload', 'Use payload', 'bool'], ['payload', 'Payload', 'text'],
  ['useSni', 'Use SNI host', 'bool'], ['sniHost', 'SNI host', 'text'],
  ['usePayloadAt', 'Use payload after TLS', 'bool'], ['payloadAt', 'Payload after TLS', 'text'],
  ['useProxy', 'Use proxy', 'bool'], ['proxyHost', 'Proxy host', 'text'],
  ['proxyPort', 'Proxy port', 'text'], ['ipv6', 'IPv6', 'bool'],
  ['tcpFastOpen', 'TCP Fast Open', 'bool'], ['tlsChannelOff', 'Obfuscated TLSCH', 'bool'],
  ['tcpProto', 'TCP method', 'bool'], ['reserved24', 'Field 24', 'raw'],
  ['blockMethod', 'Block method', 'bool'], ['blockTorrent', 'Block torrent', 'bool'],
  ['message', 'Message', 'text'], ['blockRootDevice', 'Block root and dev mode', 'bool']
];
const TLS_PORT_SELECTIONS = ['AUTO', 'T 80', 'T 443', 'CUSTOM'];

function reverseText(value) {
  return Array.from(value).reverse().join('');
}

function decryptTLS(fileBuffer) {
  ensureBufferSize(fileBuffer);
  const reversed = reverseText(fileBuffer.toString('utf8').trim());
  const clean = reversed.replace(/[^A-Za-z0-9+/]/g, '');
  if (!clean) throw new Error('TLS Tunnel file does not contain an encoded payload.');
  const blob = Buffer.from(clean, 'base64');
  if (!blob.length || blob.toString('base64').replace(/=+$/, '') !== clean.replace(/=+$/, '')) {
    throw new Error('TLS Tunnel file has invalid base64 data.');
  }
  const prefix = 12, suffix = 84, overhead = prefix + 36 + suffix;
  if (blob.length < overhead + 32 || (blob.length - overhead) % 2 !== 0) {
    throw new Error('TLS Tunnel encrypted payload is too short or malformed.');
  }
  const half = (blob.length - overhead) / 2;
  const reverseBuffer = b => Buffer.from(b).reverse();
  const iv = Buffer.concat([
    reverseBuffer(blob.subarray(half + prefix, half + prefix + 18)),
    reverseBuffer(blob.subarray(blob.length - 102, blob.length - 84))
  ]);
  const ciphertext = Buffer.concat([
    reverseBuffer(blob.subarray(prefix, half + prefix)),
    reverseBuffer(blob.subarray(half + 18 + prefix, blob.length - 102))
  ]);
  if (iv.length !== 36 || ciphertext.length < 16) throw new Error('TLS Tunnel payload has invalid cryptographic lengths.');

  let plaintext = null;
  let keyIndex = -1;
  for (let index = 0; index < TLS_CONFIG_KEY_LITERALS.length; index += 1) {
    const literal = TLS_CONFIG_KEY_LITERALS[index];
    const key = Buffer.from(reverseText(literal), 'utf8');
    if (key.length !== 32) continue;
    try {
      const body = ciphertext.subarray(0, ciphertext.length - 16);
      const tag = ciphertext.subarray(ciphertext.length - 16);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
      decipher.setAuthTag(tag);
      plaintext = Buffer.concat([decipher.update(body), decipher.final()]);
      keyIndex = index;
      break;
    } catch (_) {
      // Try the next supported TLS Tunnel key generation.
    }
  }
  if (!plaintext) throw new Error('No supported TLS Tunnel key authenticated this .tls file.');

  const text = plaintext.toString('utf8').replace(/^\uFEFF/, '').replace(/\0+$/, '');
  const rawFields = text.split(':');
  if (rawFields.length < TLS_FIELD_SPECS.length) {
    throw new Error('TLS Tunnel config has ' + rawFields.length + ' fields; expected at least ' + TLS_FIELD_SPECS.length + '.');
  }
  const fields = Object.create(null);
  for (let i = 0; i < TLS_FIELD_SPECS.length; i += 1) {
    const [name, , kind] = TLS_FIELD_SPECS[i];
    let value = String(rawFields[i] ?? '').trim();
    if (kind === 'text' && value) {
      try {
        const decoded = Buffer.from(value, 'base64');
        if (decoded.toString('base64').replace(/=+$/, '') === value.replace(/=+$/, '')) value = decoded.toString('utf8');
      } catch (_) {}
    }
    if (kind === 'port' && /^\d+$/.test(value)) {
      const index = Number(value);
      if (index >= 0 && index < TLS_PORT_SELECTIONS.length) value = TLS_PORT_SELECTIONS[index] + ' (' + index + ')';
    }
    if (kind === 'bool') {
      if (/^true$/i.test(value)) value = 'true';
      else if (/^false$/i.test(value)) value = 'false';
    }
    fields[name] = value;
  }
  for (let i = TLS_FIELD_SPECS.length; i < rawFields.length; i += 1) {
    if (String(rawFields[i]).trim()) fields['field' + i] = String(rawFields[i]).trim();
  }
  const tag = Number.parseInt(fields.tag, 10) || 0;
  return {
    format: 'TLS Tunnel (.tls)',
    tag,
    keyIndex,
    connection: fields.sshServer === 'true' ? 'Private Server (SSH)' : 'Official servers',
    fields
  };
}

function extractConnectionMethods(decoded) {
  const found = [];
  const seen = new Set();
  const protocols = /^(vless|vmess|trojan|shadowsocks|ss|ssr|ssh|wireguard|socks4|socks5|http|https|tls|ssl|hysteria2|tuic|naiveproxy|dnstt|udp)$/i;
  const uriPattern = /\b(vless|vmess|trojan|ss|ssr|socks4?|wireguard|hysteria2|tuic|ssh|https?|dnstt):\/\//ig;
  function add(value) {
    const item = String(value).trim();
    if (item && !seen.has(item.toLowerCase())) { seen.add(item.toLowerCase()); found.push(item); }
  }
  function visit(value, key = '', depth = 0) {
    if (depth > 32 || value == null) return;
    if (typeof value === 'string') {
      for (const match of value.matchAll(uriPattern)) add(match[1].toUpperCase());
      if (/protocol|method|mode|connection|type/i.test(key) && protocols.test(value.trim())) add(value.toUpperCase());
      if (/format/i.test(key) && /tls tunnel/i.test(value)) add('TLS TUNNEL');
      if (/connection/i.test(key) && /ssh/i.test(value)) add('SSH');
      if (/vless|vmess|trojan|shadowsocks|wireguard|hysteria|tuic/i.test(key)) add(key.replace(/[_-]/g, ' ').toUpperCase());
      return;
    }
    if (Array.isArray(value)) { for (const item of value) visit(item, key, depth + 1); return; }
    if (typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) {
        if (/sshserver/i.test(name) && (item === true || String(item).toLowerCase() === 'true')) add('SSH');
        visit(item, name, depth + 1);
      }
    }
  }
  visit(decoded);
  return found;
}

function normalizeSniHost(value) {
  if (typeof value !== 'string') return null;
  let candidate = value.trim();
  if (!candidate || /^(?:true|false|null|undefined|none|0|1)$/i.test(candidate)) return null;

  // Some exports store the hostname as base64 text. Prefer a valid decoded
  // hostname when the explicitly named SNI field contains base64-looking data.
  const hostPattern = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:\[[0-9a-f:]+\]|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::\d{1,5})?$/i;
  if (/^[A-Za-z0-9+/_=-]+$/.test(candidate) && candidate.length % 4 !== 1) {
    try {
      const decoded = Buffer.from(candidate.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8').trim();
      if (decoded && decoded !== candidate && hostPattern.test(decoded)) candidate = decoded;
    } catch (_) {}
  }
  if (!hostPattern.test(candidate)) return null;

  candidate = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  candidate = candidate.replace(/^\[([^\]]+)\](?::\d+)?$/, '$1');
  candidate = candidate.replace(/:\d+$/, '');
  return candidate || null;
}

function extractSni(decoded) {
  const preferred = [];
  const other = [];
  const seen = new Set();

  function visit(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 32 || seen.has(value)) return;
    seen.add(value);
    for (const [key, item] of Object.entries(value)) {
      const normalizedKey = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
      const isSniKey = normalizedKey.includes('sni') ||
        normalizedKey === 'servernameindication' ||
        normalizedKey === 'tlsservername' ||
        normalizedKey === 'sslservername';
      if (isSniKey) {
        const host = normalizeSniHost(item);
        if (host) {
          const isCustom = normalizedKey.includes('custom');
          (isCustom ? preferred : other).push(host);
        }
      }
      if (item && typeof item === 'object') visit(item, depth + 1);
    }
  }

  visit(decoded);
  return preferred[0] || other[0] || null;
}

function formatConfigLines(decoded) {
  let lines;
  if (typeof decoded === 'string') lines = decoded.split(/\r?\n/);
  else if (decoded === null || typeof decoded !== 'object') lines = [String(decoded)];
  else {
    lines = [];
    for (const [key, value] of Object.entries(decoded)) {
      if (value !== null && typeof value === 'object') {
        lines.push(`${key}:`);
        lines.push(...JSON.stringify(value, null, 4).split('\n'));
      } else {
        lines.push(`${key}: ${value === null ? 'null' : String(value)}`);
      }
    }
    if (!lines.length) lines = ['(empty configuration)'];
  }

  const methods = extractConnectionMethods(decoded);
  lines.push('', `CONNECTION METHOD: ${methods.length ? methods.join(', ') : 'Not identified in decrypted fields'}`);
  const sni = extractSni(decoded);
  lines.push(`CUSTOM SNI: ${sni || 'Not found in decrypted fields'}`);
  return lines;
}

module.exports = {
  MAX_INPUT_BYTES,
  decryptHat,
  decryptDark,
  decryptTLS,
  readMessagePack,
  formatConfigLines,
  extractSni,
  extractConnectionMethods,
  normalizeForJson
};
