'use strict';

const axios = require('axios');
const FormData = require('form-data');

// The source encoded this external upload destination in Base64.
const UPLOAD_ENDPOINT = 'https://cloud.dorratz.com/uploadp2';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;

function detectFileType(buffer) {
  const signatures = [
    { ext: 'jpg', mime: 'image/jpeg', test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { ext: 'png', mime: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { ext: 'gif', mime: 'image/gif', test: (b) => b.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/) },
    { ext: 'webp', mime: 'image/webp', test: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
    { ext: 'bmp', mime: 'image/bmp', test: (b) => b.length >= 2 && b.toString('ascii', 0, 2) === 'BM' },
    { ext: 'tif', mime: 'image/tiff', test: (b) => b.length >= 4 && (b.toString('hex', 0, 4) === '49492a00' || b.toString('hex', 0, 4) === '4d4d002a') },
    { ext: 'pdf', mime: 'application/pdf', test: (b) => b.subarray(0, 5).toString('ascii') === '%PDF-' },
    { ext: 'zip', mime: 'application/zip', test: (b) => b.length >= 4 && ['504b0304', '504b0506', '504b0708'].includes(b.toString('hex', 0, 4)) },
    { ext: 'rar', mime: 'application/vnd.rar', test: (b) => b.subarray(0, 7).toString('hex') === '526172211a0700' },
    { ext: '7z', mime: 'application/x-7z-compressed', test: (b) => b.subarray(0, 6).toString('hex') === '377abcaf271c' },
    { ext: 'gz', mime: 'application/gzip', test: (b) => b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b },
    { ext: 'mp4', mime: 'video/mp4', test: (b) => b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp' },
    { ext: 'webm', mime: 'video/webm', test: (b) => b.subarray(0, 4).toString('hex') === '1a45dfa3' },
    { ext: 'mp3', mime: 'audio/mpeg', test: (b) => b.length >= 3 && (b.subarray(0, 3).toString('ascii') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) },
    { ext: 'ogg', mime: 'audio/ogg', test: (b) => b.subarray(0, 4).toString('ascii') === 'OggS' },
    { ext: 'wav', mime: 'audio/wav', test: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE' },
    { ext: 'flac', mime: 'audio/flac', test: (b) => b.subarray(0, 4).toString('ascii') === 'fLaC' },
  ];

  return signatures.find(({ test }) => test(buffer)) || null;
}

/** Upload a supported file buffer and return the HTTPS link from the hosting service. */
async function uploadToCloud(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('The file is empty or invalid.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('The file exceeds the 10 MiB upload limit.');
  }

  const fileType = detectFileType(buffer);
  if (!fileType) {
    throw new Error('The file type could not be identified or is not supported.');
  }

  const form = new FormData();
  form.append('file', buffer, {
    filename: `uploaded_file.${fileType.ext}`,
    contentType: fileType.mime,
    knownLength: buffer.length,
  });

  let response;
  try {
    response = await axios.post(UPLOAD_ENDPOINT, form, {
      headers: form.getHeaders(),
      maxBodyLength: MAX_UPLOAD_BYTES,
      maxContentLength: MAX_UPLOAD_BYTES,
      timeout: REQUEST_TIMEOUT_MS,
      validateStatus: (status) => status >= 200 && status < 300,
    });
  } catch (error) {
    if (error.response?.status === 413) {
      throw new Error('The upload service rejected the file because it is too large.');
    }
    throw new Error(`File upload failed: ${error.response?.data?.message || error.message}`);
  }

  const link = response.data?.link;
  if (typeof link !== 'string' || link.length > 2048) {
    throw new Error('The upload service did not return a valid link.');
  }

  let parsedLink;
  try {
    parsedLink = new URL(link);
  } catch {
    throw new Error('The upload service returned an invalid link.');
  }
  if (parsedLink.protocol !== 'https:') {
    throw new Error('The upload service returned a non-secure link.');
  }

  return link;
}

module.exports = uploadToCloud;
