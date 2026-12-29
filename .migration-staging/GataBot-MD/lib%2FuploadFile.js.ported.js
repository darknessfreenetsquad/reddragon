'use strict';

const axios = require('axios');
const FormData = require('form-data');

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

function normalizeBuffers(input) {
  const buffers = Array.isArray(input) ? input : [input];

  if (buffers.length === 0 || buffers.some((item) => !Buffer.isBuffer(item) || item.length === 0)) {
    throw new TypeError('Upload input must be a Buffer or a non-empty array of Buffers.');
  }

  const totalBytes = buffers.reduce((sum, buffer) => sum + buffer.length, 0);
  if (totalBytes > MAX_UPLOAD_BYTES) {
    throw new RangeError('Upload exceeds the 100 MiB safety limit.');
  }

  return buffers;
}

async function uploadToRestfulApi(buffers, wasArray) {
  const form = new FormData();

  buffers.forEach((buffer, index) => {
    form.append('file', buffer, {
      filename: `tmp-${index + 1}.bin`,
      contentType: 'application/octet-stream',
      knownLength: buffer.length,
    });
  });

  const response = await axios.post(
    'https://storage.restfulapi.my.id/upload',
    form,
    {
      headers: form.getHeaders(),
      timeout: REQUEST_TIMEOUT_MS,
      maxBodyLength: MAX_UPLOAD_BYTES + 64 * 1024,
      maxContentLength: 1024 * 1024,
    },
  );

  let data = response.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      throw new Error('The upload service returned an invalid response.');
    }
  }

  const urls = data && Array.isArray(data.files)
    ? data.files.map((file) => file && file.url)
    : null;

  if (!urls || urls.length !== buffers.length || urls.some((url) => typeof url !== 'string' || !url)) {
    throw new Error('The upload service did not return a valid URL for every file.');
  }

  return wasArray ? urls : urls[0];
}

async function uploadToFileIo(buffer) {
  const form = new FormData();
  form.append('file', buffer, {
    filename: 'tmp.bin',
    contentType: 'application/octet-stream',
    knownLength: buffer.length,
  });

  const response = await axios.post(
    'https://file.io/?expires=1d',
    form,
    {
      headers: form.getHeaders(),
      timeout: REQUEST_TIMEOUT_MS,
      maxBodyLength: MAX_UPLOAD_BYTES + 64 * 1024,
      maxContentLength: 1024 * 1024,
    },
  );

  const data = response.data;
  if (!data || data.success !== true || typeof data.link !== 'string' || !data.link) {
    throw new Error('The temporary upload service did not return a valid URL.');
  }

  return data.link;
}

/**
 * Upload one Buffer or an array of Buffers to a third-party file host.
 * The data leaves this process and may be accessible to anyone with the returned URL.
 * @param {Buffer|Buffer[]} input
 * @returns {Promise<string|string[]>}
 */
async function uploadFile(input) {
  const wasArray = Array.isArray(input);
  const buffers = normalizeBuffers(input);
  let lastError;

  try {
    return await uploadToRestfulApi(buffers, wasArray);
  } catch (error) {
    lastError = error;
  }

  // file.io accepts one file; do not change array results or silently upload files one by one.
  if (!wasArray) {
    try {
      return await uploadToFileIo(buffers[0]);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

module.exports = uploadFile;
