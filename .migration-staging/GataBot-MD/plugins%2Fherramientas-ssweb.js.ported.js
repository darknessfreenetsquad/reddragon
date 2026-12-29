'use strict';

const axios = require('axios');
const dns = require('dns').promises;
const net = require('net');
const { redDragon } = require('../../lib/response-style');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT = 30000;
const SCREENSHOTMACHINE = 'https://www.screenshotmachine.com';

function isPublicIPv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 168)) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) return isPublicIPv4(address);
  if (version !== 6) return false;

  const normalized = address.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    return net.isIP(mapped) === 4 && isPublicIPv4(mapped);
  }
  // Accept only global-unicast IPv6 addresses (2000::/3).
  return /^[23]/.test(normalized);
}

async function validatePublicUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) {
    throw new Error('Provide a web address no longer than 2,048 characters.');
  }

  let target;
  try {
    target = new URL(value);
  } catch {
    throw new Error('Enter a valid public web address, including http:// or https://.');
  }

  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
    throw new Error('Only public HTTP or HTTPS addresses without embedded credentials are supported.');
  }

  const hostname = target.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') || hostname.endsWith('.internal') || hostname.endsWith('.test')) {
    throw new Error('Private and local network addresses are not supported.');
  }

  const directIpVersion = net.isIP(hostname);
  if (directIpVersion && !isPublicAddress(hostname)) {
    throw new Error('Private and reserved IP addresses are not supported.');
  }
  if (!directIpVersion) {
    let records;
    try {
      records = await Promise.race([
        dns.lookup(hostname, { all: true, verbatim: true }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('DNS lookup timed out.')), 5000))
      ]);
    } catch {
      throw new Error('The web address could not be resolved to a public host.');
    }
    if (!records.length || records.some(record => !isPublicAddress(record.address))) {
      throw new Error('Private or non-public network hosts are not supported.');
    }
  }

  target.hash = '';
  return target.href;
}

function assertImageResponse(response) {
  const buffer = Buffer.from(response.data || []);
  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('The screenshot service returned an empty or oversized image.');
  }
  if (!contentType.startsWith('image/')) {
    throw new Error('The screenshot service did not return an image.');
  }
  return buffer;
}

async function captureWithThum(target) {
  const response = await axios.get(`https://image.thum.io/get/fullpage/${target}`, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    headers: { Accept: 'image/*', 'User-Agent': 'RedDragon WhatsApp Bot' }
  });
  return assertImageResponse(response);
}

async function captureWithScreenshotMachine(target) {
  const response = await axios.post(`${SCREENSHOTMACHINE}/capture.php`, new URLSearchParams({
    url: target,
    device: 'desktop',
    cacheLimit: '0'
  }), {
    timeout: REQUEST_TIMEOUT,
    maxContentLength: 256 * 1024,
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': 'RedDragon WhatsApp Bot'
    }
  });

  if (response.data?.status !== 'success' || typeof response.data.link !== 'string') {
    throw new Error('The backup screenshot service could not capture that page.');
  }

  const relativeLink = response.data.link;
  if (relativeLink.startsWith('/') || relativeLink.includes('\\') || relativeLink.split('/').includes('..')) {
    throw new Error('The backup screenshot service returned an invalid image link.');
  }
  const cookies = response.headers?.['set-cookie'] || [];
  const imageResponse = await axios.get(`${SCREENSHOTMACHINE}/${relativeLink}`, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES,
    headers: { cookie: cookies.join('; '), Accept: 'image/*' }
  });
  return assertImageResponse(imageResponse);
}

async function capturePage(target) {
  try {
    return await captureWithThum(target);
  } catch (primaryError) {
    try {
      return await captureWithScreenshotMachine(target);
    } catch (backupError) {
      console.error('[SSWEB] Both screenshot providers failed:', primaryError.message, backupError.message);
      throw new Error('Screenshot services are unavailable or could not capture this page.');
    }
  }
}

module.exports = {
  commands: ['ss', 'ssweb', 'ssf', 'sswebf'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    if (!input) {
      await socket.sendMessage(from, {
        text: redDragon('WEB SCREENSHOT', [
          'Usage: .ssweb <public URL>',
          'Example: .ssweb https://example.com'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      const target = await validatePublicUrl(input);
      await socket.sendMessage(from, { react: { text: '📷', key: msg.key } });
      const image = await capturePage(target);
      await socket.sendMessage(from, {
        image,
        caption: redDragon('WEB SCREENSHOT', [`Page: ${target}`], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('SCREENSHOT FAILED', [error.message || 'Could not capture that page.'], footer)
      }, { quoted: msg });
    }
  }
};
