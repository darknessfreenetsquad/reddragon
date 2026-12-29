'use strict';

const axios = require('axios');
const FormData = require('form-data');

const UPLOAD_URL = 'https://qu.ax/upload.php';
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function detectSupportedType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    return { ext: 'mp4', mime: 'video/mp4' };
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { ext: 'webm', mime: 'video/webm' };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE') {
    return { ext: 'wav', mime: 'audio/wav' };
  }
  if (buffer.length >= 3 && buffer.toString('ascii', 0, 3) === 'ID3') {
    return { ext: 'mp3', mime: 'audio/mpeg' };
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
    return { ext: 'mp3', mime: 'audio/mpeg' };
  }
  return null;
}

/**
 * Upload a supported image, video, or audio Buffer to qu.ax and return its HTTPS URL.
 * Supported types: JPEG, PNG, MP4, WebM, MPEG audio, and WAV.
 * Note: the supplied bytes are sent to the external qu.ax service; do not pass sensitive data.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function uploadImage(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError('Expected the upload input to be a Buffer.');
  }
  if (buffer.length === 0) {
    throw new TypeError('Cannot upload an empty file.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new RangeError(`Upload exceeds the ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB size limit.`);
  }

  const fileType = detectSupportedType(buffer);
  if (!fileType) {
    throw new TypeError('Unsupported file type. Supported types are JPEG, PNG, MP4, WebM, MPEG audio, and WAV.');
  }

  const form = new FormData();
  form.append('files[]', buffer, {
    filename: `tmp.${fileType.ext}`,
    contentType: fileType.mime,
    knownLength: buffer.length
  });

  const response = await axios.post(UPLOAD_URL, form, {
    headers: form.getHeaders(),
    maxBodyLength: MAX_UPLOAD_BYTES + 1024 * 1024,
    maxContentLength: 1024 * 1024,
    timeout: 60_000
  });
  const result = response.data;
  const returnedUrl = result && result.success && Array.isArray(result.files) && result.files[0]
    ? result.files[0].url
    : null;

  if (typeof returnedUrl !== 'string') {
    throw new Error('Failed to upload the file to qu.ax.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(returnedUrl);
  } catch {
    throw new Error('The upload service returned an invalid URL.');
  }
  if (parsedUrl.protocol !== 'https:') {
    throw new Error('The upload service returned a non-HTTPS URL.');
  }

  return parsedUrl.toString();
}

module.exports = uploadImage;
