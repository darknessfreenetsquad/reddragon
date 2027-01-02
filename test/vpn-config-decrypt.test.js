'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { decryptHat, decryptDark, decryptTLS, formatConfigLines, extractSni, extractConnectionMethods } = require('../lib/vpn-config-decrypt');

const HAT_IMPORT_KEY = '8515D40BD04D8C97';
const DARK_KEY_256 = Buffer.from('$B&E)H@McQfThWmZq4t7w!z%C*F-JaNd');
const DARK_KEY_192 = Buffer.from('F)J@NcRfUjXn2r4u7x!A%D*G');
const DARK_IV = Buffer.from('232e39185523184a5723586242200e05', 'hex');
const TLS_FIXTURE = 'kZAuj0qpR40HB9rqYikTNboOboLX2f7O7blLu+1XYhPoBLOV1iQdNdmarvFUH2f7gv9W3CCiF8Uo2lcv3kUIvtt3tusLMKsvgztn33wHgbSVHQCfHE3/3dr6EcpW572/ymcTh4QPV8OYKmC8MnFIVGmosyvrH9eiNOEZVdWY5cOeg3Wbcwumm5H8UT7cjF/FYKpMdOw9RPCW/H1uhDybINIMWqY3cAqseUgR2RZ8JuL08DHUFqIqVfJKq0gfrUii/Soica53N4w9XfRBlRlX4FfhUBAg1d44a3R2FBH7y1mKsRk5KQENja1srwYhctDRlmEEnBXhwrOGN4o8d0UeWmRdTq5XJUJOiYznTxeJ4XMtewVdldkR3Aoo7ZssVvqNfuaPkyO/yTYxpj3vpQgB4JVuKKEP/+5FS9fH9Ooqc222hykeHPE5uEd5wKf5pyckCmw2A5OxAZuLv8fgSQT70dZMhr4WwypJ9LKLLWHLsoK15x/ZrcGNNn9U3rEkbHq5wJ0WRs3zhfO4mFVR7ABnbERr6FOdqRdl0p+:::::';

function aesEcbEncrypt(input, key) {
  const cipher = crypto.createCipheriv('aes-128-ecb', key, null);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(input), cipher.final()]);
}

function aesCfbEncrypt(input, key) {
  const cipher = crypto.createCipheriv(`aes-${key.length * 8}-cfb`, key, DARK_IV);
  return Buffer.concat([cipher.update(input), cipher.final()]);
}

function mpString(value) {
  const data = Buffer.from(value, 'utf8');
  if (data.length <= 31) return Buffer.concat([Buffer.from([0xa0 | data.length]), data]);
  if (data.length <= 0xff) return Buffer.concat([Buffer.from([0xd9, data.length]), data]);
  return Buffer.concat([Buffer.from([0xda, data.length >> 8, data.length & 0xff]), data]);
}

function mpBinary(value) {
  const data = Buffer.from(value);
  if (data.length <= 0xff) return Buffer.concat([Buffer.from([0xc4, data.length]), data]);
  return Buffer.concat([Buffer.from([0xc5, data.length >> 8, data.length & 0xff]), data]);
}

function mpMap(entries) {
  const parts = [];
  const count = entries.length;
  parts.push(count <= 15 ? Buffer.from([0x80 | count]) : Buffer.from([0xde, count >> 8, count & 0xff]));
  for (const [key, value] of entries) {
    parts.push(mpString(key));
    if (Buffer.isBuffer(value)) parts.push(mpBinary(value));
    else if (typeof value === 'string') parts.push(mpString(value));
    else if (typeof value === 'boolean') parts.push(Buffer.from([value ? 0xc3 : 0xc2]));
    else throw new Error('Test helper only supports strings, binary buffers, and booleans.');
  }
  return Buffer.concat(parts);
}

function hatFile(config) {
  const json = Buffer.from(JSON.stringify(config), 'utf8');
  const padding = 16 - (json.length % 16);
  const padded = Buffer.concat([json, Buffer.alloc(padding, padding)]);
  const key = crypto.createHash('sha1').update(HAT_IMPORT_KEY).digest().subarray(0, 16);
  return aesEcbEncrypt(padded, key).toString('base64');
}

function darkFile(fields) {
  const nestedSecret = aesCfbEncrypt(Buffer.from('{"Password":"nested-secret"}', 'utf8'), DARK_KEY_192);
  const innerPayload = mpMap([
    ['Password', fields.password],
    ['name', fields.name],
    ['EncryptedPayload', nestedSecret]
  ]);
  const outerPayload = mpMap([
    ['Password', fields.outerPassword],
    ['EncryptedLockedConfig', aesCfbEncrypt(innerPayload, DARK_KEY_192)]
  ]);
  const encodedLocked = aesCfbEncrypt(outerPayload, DARK_KEY_256).toString('base64');
  return Buffer.from(JSON.stringify({ encryptedLockedConfig: encodedLocked }), 'utf8').toString('base64');
}

test('decryptHat parses the HA Tunnel encrypted JSON and retains password values', () => {
  const decoded = decryptHat(Buffer.from(hatFile({ name: 'test-profile', Password: 'hat-secret', port: 443 }), 'utf8'));
  assert.equal(decoded.name, 'test-profile');
  assert.equal(decoded.Password, 'hat-secret');
  assert.equal(decoded.port, 443);
});

test('extractSni displays Custom SNI from decrypted HA Tunnel fields', () => {
  const decoded = decryptHat(Buffer.from(hatFile({
    name: 'sni-profile',
    customSni: 'edge.example.net',
    port: 443
  }), 'utf8'));
  assert.equal(extractSni(decoded), 'edge.example.net');
  assert.ok(formatConfigLines(decoded).includes('CUSTOM SNI: edge.example.net'));
});

test('extractSni supports base64-encoded SNI values and nested fields', () => {
  const decoded = { tunnel: { custom_sni: Buffer.from('tls.example.org').toString('base64') } };
  assert.equal(extractSni(decoded), 'tls.example.org');
});

test('extractSni ignores boolean SNI enablement flags', () => {
  assert.equal(extractSni({ useSni: true, sniHost: '', customSni: false }), null);
});

test('formatConfigLines reports when no SNI field exists', () => {
  assert.ok(formatConfigLines({ name: 'plain-profile' }).includes('CUSTOM SNI: Not found in decrypted fields'));
});

test('decryptDark decodes nested Dark Tunnel fields and retains all Password keys', () => {
  const decoded = decryptDark(Buffer.from(darkFile({ name: 'dark-profile', password: 'outer-secret', outerPassword: 'container-secret' }), 'utf8'));
  assert.equal(decoded.encryptedLockedConfig.Password, 'container-secret');
  assert.equal(decoded.encryptedLockedConfig.EncryptedLockedConfig.Password, 'outer-secret');
  assert.deepEqual(decoded.encryptedLockedConfig.EncryptedLockedConfig.EncryptedPayload, { Password: 'nested-secret' });
  const lines = formatConfigLines(decoded);
  assert.ok(lines.some(line => line.includes('container-secret')));
  assert.ok(lines.some(line => line.includes('outer-secret')));
  assert.ok(lines.some(line => line.includes('nested-secret')));
});

test('decryptors reject invalid inputs without emitting plaintext', () => {
  assert.throws(() => decryptHat(Buffer.from('not a config file')), /base64|block length|padding/i);
  assert.throws(() => decryptDark(Buffer.from('not a config file')), /base64|envelope/i);
});


test('decryptTLS authenticates and decodes a TLS Tunnel profile', () => {
  const decoded = decryptTLS(Buffer.from(TLS_FIXTURE, 'utf8'));
  assert.equal(decoded.tag, 506);
  assert.equal(decoded.fields.sshUser, 'demo');
  assert.equal(decoded.fields.sshHost, 'ssh.example.test');
  assert.equal(decoded.fields.proxyHost, 'proxy.example.test');
  assert.equal(decoded.fields.proxyPort, '8080');
  assert.equal(decoded.fields.payload, 'GET / HTTP/1.1[crlf]Host: [host]');
  assert.equal(decoded.fields.message, 'round trip sample');
  assert.ok(formatConfigLines(decoded).includes('CUSTOM SNI: Not found in decrypted fields'));
});

test('connection metadata identifies VLESS and other protocols in decrypted HA/Dark fields', () => {
  const decoded = { config: { protocol: 'vless', address: 'vless://uuid@example.net:443?security=tls' } };
  assert.deepEqual(extractConnectionMethods(decoded), ['VLESS']);
  assert.ok(formatConfigLines(decoded).includes('CONNECTION METHOD: VLESS'));
});

