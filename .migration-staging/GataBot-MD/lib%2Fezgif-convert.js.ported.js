'use strict';

const axios = require('axios');

// Node.js 18+ provides the standards-based FormData, File, and Blob globals.
// Media passed to this library is uploaded to Ezgif for processing.
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
const TIMEOUT_MS = 45_000;
const MAX_REDIRECTS = 5;
const EZGIF_HOST = /(^|\.)ezgif\.com$/i;

const conversionDefinitions = {
  'video-gif': { url: 'https://ezgif.com/video-to-gif', params: { start: 0, end: 10, size: 'original', fps: 10, method: 'ffmpeg' }, split: ['<img src="', '" style="width:'] },
  'gif-mp4': { url: 'https://ezgif.com/gif-to-mp4', params: { convert: 'Convert GIF to MP4!' }, split: ['" controls><source src="', '" type="video/mp4">Your browser'] },
  'video-jpg': { url: 'https://ezgif.com/video-to-jpg', params: { start: 0, end: 10, size: 'original', fps: 10 }, split: ['"small button danger" href="', '">Download frames as ZIP'] },
  'video-png': { url: 'https://ezgif.com/video-to-png', params: { start: 0, end: 10, size: 'original', fps: 10 }, split: ['"small button danger" href="', '">Download frames as ZIP'] },
  'gif-png': { url: 'https://ezgif.com/split', params: { method: 'im' }, split: ['"small button danger" href="', '">Download frames as ZIP'] },
  'gif-sprite': { url: 'https://ezgif.com/gif-to-sprite', params: {}, required: ['format'], either: ['horizontally', 'vertically', 'custom'], split: ['<img src="', '" style="width:'] },
  'sprite-imgage': { url: 'https://ezgif.com/sprite-cutter', params: {}, required: ['format'], either: ['by-grid', 'by-size'], split: ['"small button danger" href="', '">Download frames as ZIP'] },
  'sprite-img': { url: 'https://ezgif.com/sprite-cutter', params: {}, required: ['format'], either: ['by-grid', 'by-size'], split: ['"small button danger" href="', '">Download frames as ZIP'] },
  'bmp-jpg': { url: 'https://ezgif.com/bmp-to-jpg', params: { format: 'jpg' }, split: ['<img src="', '" style="width:'] },
  'bmp-png': { url: 'https://ezgif.com/bmp-to-jpg', params: { format: 'png' }, split: ['<img src="', '" style="width:'] },
  'bmp-gif': { url: 'https://ezgif.com/bmp-to-jpg', params: { format: 'gif' }, split: ['<img src="', '" style="width:'] },
  'png-jpg': { url: 'https://ezgif.com/png-to-jpg', params: { format: 'jpg', percentage: 85, background: '#ffffff' }, split: ['<img src="', '" style="width:'] },
  'png-gif': { url: 'https://ezgif.com/png-to-jpg', params: { format: 'gif', percentage: 85, background: '#ffffff' }, split: ['<img src="', '" style="width:'] },
  'png-bmp': { url: 'https://ezgif.com/png-to-jpg', params: { format: 'bmp', percentage: 85, background: '#ffffff' }, split: ['<img src="', '" style="width:'] },
  'gif-jpg': { url: 'https://ezgif.com/gif-to-jpg', params: { background: '#ffffff' }, split: ['"small button danger" href="', '">Download all files as ZIP archive'] },
  'svg-png': { url: 'https://ezgif.com/svg-to-png', params: { currentcolor: '#000000' }, split: ['<img src="', '" style="width:'] },
  'svg-jpg': { url: 'https://ezgif.com/svg-to-jpg', params: { percentage: 85, background: '#ffffff', currentcolor: '#000000' }, split: ['<img src="', '" style="width:'] },
  'apng-gif': { url: 'https://ezgif.com/apng-to-gif', params: {}, split: ['<img src="', '" style="width:'] },
  'apng-webp': { url: 'https://ezgif.com/apng-to-webp', params: {}, split: ['<img src="', '" style="width:'] },
  'apng-mp4': { url: 'https://ezgif.com/apng-to-mp4', params: {}, split: ['<source src="', '" type="video/mp4">'] },
  'mng-apng': { url: 'https://ezgif.com/mng-to-apng', params: {}, split: ['<img src="', '" style="width:'] },
  'video-apng': { url: 'https://ezgif.com/video-to-apng', params: { start: 0, end: 10, size: 'original', fps: 10, method: 'ffmpeg' }, split: ['<img src="', '" style="width:'] },
  'gif-apng': { url: 'https://ezgif.com/gif-to-apng', params: {}, split: ['<img src="', '" style="width:'] },
  'video-webp': { url: 'https://ezgif.com/video-to-webp', params: { start: 0, end: 10, size: 'original', fps: 10, loop: 'on' }, split: ['<img src="', '" style="width:'] },
  'gif-webp': { url: 'https://ezgif.com/gif-to-webp', params: {}, split: ['<img src="', '" style="width:'] },
  'jpg-webp': { url: 'https://ezgif.com/jpg-to-webp', params: {}, split: ['<img src="', '" style="width:'] },
  'png-webp': { url: 'https://ezgif.com/png-to-webp', params: {}, split: ['<img src="', '" style="width:'] },
  'webp-gif': { url: 'https://ezgif.com/webp-to-gif', params: {}, split: ['<img src="', '" style="width:'] },
  'webp-jpg': { url: 'https://ezgif.com/webp-to-jpg', params: {}, split: ['"small button danger" href="', '">Download all files as ZIP archive'] },
  'webp-png': { url: 'https://ezgif.com/webp-to-png', params: {}, split: ['<img src="', '" style="width:'] },
  'webp-mp4': { url: 'https://ezgif.com/webp-to-mp4', params: {}, split: ['" controls><source src="', '" type="video/mp4">Your browser'] },
  'video-avif': { url: 'https://ezgif.com/video-to-avif', params: { start: 0, end: 10, size: 'original', fps: 10 }, split: ['<img src="', '" style="width:'] },
  'gif-avif': { url: 'https://ezgif.com/gif-to-avif', params: {}, split: ['<img src="', '" style="width:'] },
  'apng-avif': { url: 'https://ezgif.com/apng-to-avif', params: {}, split: ['<img src="', '" style="width:'] },
  'webp-avif': { url: 'https://ezgif.com/webp-to-avif', params: {}, split: ['<img src="', '" style="width:'] },
  'jpg-avif': { url: 'https://ezgif.com/jpg-to-avif', params: {}, split: ['<img src="', '" style="width:'] },
  'avif-gif': { url: 'https://ezgif.com/avif-to-gif', params: {}, split: ['<img src="', '" style="width:'] },
  'avif-jpg': { url: 'https://ezgif.com/avif-to-jpg', params: { percentage: 85, background: '#ffffff' }, split: ['<img src="', '" style="width:'] },
  'avif-png': { url: 'https://ezgif.com/avif-to-png', params: {}, split: ['<img src="', '" style="width:'] }
};

const renderEndpoints = {
  gif: 'https://ezgif.com/maker',
  webp: 'https://ezgif.com/webp-maker',
  apng: 'https://ezgif.com/apng-maker',
  avif: 'https://ezgif.com/avif-maker'
};

function assertPlainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
}

function cleanOptions(fields) {
  const options = {};
  for (const [key, value] of Object.entries(fields)) {
    if (['type', 'file', 'filename', 'url', 'files', 'overlay'].includes(key)) continue;
    if (!/^[a-zA-Z0-9_[\]-]{1,80}$/.test(key)) throw new TypeError(`Invalid option name: ${key}`);
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      const text = String(value);
      if (text.length > 500) throw new RangeError(`Option "${key}" is too long.`);
      options[key] = text;
    } else if (Array.isArray(value) && value.every((item) => ['string', 'number', 'boolean'].includes(typeof item))) {
      options[key] = value.map(String);
    } else {
      throw new TypeError(`Option "${key}" must be a scalar or an array of scalars.`);
    }
  }
  if (Object.keys(options).length > 100) throw new RangeError('Too many conversion options.');
  return options;
}

function appendFormValue(form, key, value) {
  if (Array.isArray(value)) {
    for (const item of value) form.append(key, String(item));
  } else {
    form.append(key, String(value));
  }
}

function toFile(data, filename) {
  if (typeof filename !== 'string' || !filename.trim() || filename.length > 180) {
    throw new TypeError('A valid filename with an extension is required.');
  }
  if (!Buffer.isBuffer(data) && !(data instanceof Uint8Array) && !(data instanceof Blob)) {
    throw new TypeError('File data must be a Buffer, Uint8Array, or Blob.');
  }
  const size = data.size ?? data.byteLength;
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) {
    throw new RangeError(`Each media file must be between 1 byte and ${MAX_FILE_BYTES} bytes.`);
  }
  return data instanceof File ? data : new File([data], filename);
}

function validatePublicMediaUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError('The media URL must be a valid public HTTP(S) URL.');
  }
  const host = url.hostname.toLowerCase();
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host === '127.0.0.1' || host === '::1' || /^10\./.test(host) || /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    throw new TypeError('Only public HTTP(S) media URLs may be submitted.');
  }
  return url.href;
}

function assertEzgifUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Ezgif returned an invalid processing URL.');
  }
  if (url.protocol !== 'https:' || !EZGIF_HOST.test(url.hostname)) {
    throw new Error('Ezgif returned an unexpected redirect host; the request was stopped.');
  }
  return url;
}

function responseUrl(response) {
  const candidate = response?.request?.res?.responseUrl || response?.request?.responseURL || response?.config?.url;
  return assertEzgifUrl(candidate).href;
}

function safeAxiosError(error) {
  const status = error?.response?.status;
  if (status) return new Error(`Ezgif request failed with HTTP ${status}.`);
  if (error?.code === 'ECONNABORTED') return new Error('Ezgif request timed out.');
  return new Error('The Ezgif request failed. Please try again later.');
}

async function request(config) {
  try {
    return await axios({
      timeout: TIMEOUT_MS,
      maxRedirects: MAX_REDIRECTS,
      maxBodyLength: MAX_TOTAL_BYTES,
      maxContentLength: 3 * 1024 * 1024,
      headers: { Accept: 'text/html,application/xhtml+xml,*/*' },
      ...config
    });
  } catch (error) {
    throw safeAxiosError(error);
  }
}

function extractMediaUrl(html, start, end) {
  const text = String(html);
  const startIndex = text.indexOf(start);
  if (startIndex < 0) throw new Error('Ezgif did not return a recognizable output link.');
  const valueStart = startIndex + start.length;
  const endIndex = text.indexOf(end, valueStart);
  if (endIndex < 0) throw new Error('Ezgif returned an incomplete output link.');
  const raw = text.slice(valueStart, endIndex).replaceAll('&amp;', '&').trim();
  if (!raw || /[\r\n"'<>]/.test(raw)) throw new Error('Ezgif returned an invalid output link.');
  let url;
  try {
    url = new URL(raw, 'https://ezgif.com');
  } catch {
    throw new Error('Ezgif returned an invalid output link.');
  }
  if (url.protocol !== 'https:' || !EZGIF_HOST.test(url.hostname)) {
    throw new Error('Ezgif returned an unexpected output host; the link was rejected.');
  }
  return url.href;
}

function conversionFieldMap(input) {
  if (typeof input === 'string' && input.toLowerCase() === 'list') return null;
  assertPlainObject(input, 'Conversion fields');
  return input;
}

async function convert(input) {
  const fields = conversionFieldMap(input);
  if (!fields) return Object.keys(conversionDefinitions);

  const definition = conversionDefinitions[fields.type];
  if (!definition) throw new Error(`Invalid conversion type "${fields.type}".`);

  const options = cleanOptions(fields);
  for (const key of definition.required || []) {
    if (!Object.hasOwn(options, key)) throw new Error(`"${key}" is a required parameter.`);
  }
  if (definition.either?.length && !definition.either.some((key) => Object.hasOwn(options, key))) {
    throw new Error(`Provide at least one of these parameters: ${definition.either.join(', ')}.`);
  }

  const form = new FormData();
  if (fields.file !== undefined) {
    if (!fields.filename) throw new Error('A filename with an extension is required when uploading a file.');
    form.append('new-image', toFile(fields.file, fields.filename));
  } else if (fields.url) {
    form.append('new-image-url', validatePublicMediaUrl(fields.url));
  } else {
    throw new Error('Provide either a file or a media URL.');
  }

  const upload = await request({ method: 'post', url: definition.url, data: form });
  const processingUrl = responseUrl(upload);
  const id = processingUrl.split('/').filter(Boolean).at(-1);
  if (!id) throw new Error('Ezgif did not return a processing identifier.');

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...definition.params, file: id, ...options })) {
    appendFormValue(params, key, value);
  }
  const result = await request({
    method: 'post',
    url: `${processingUrl}?ajax=true`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: params
  });
  return extractMediaUrl(result.data, definition.split[0], definition.split[1]);
}

async function overlay(fields) {
  assertPlainObject(fields, 'Overlay fields');
  const baseForm = new FormData();
  baseForm.append('new-image', toFile(fields.file, fields.filename));
  const upload = await request({ method: 'post', url: 'https://ezgif.com/overlay', data: baseForm });
  const baseUrl = responseUrl(upload);
  const baseId = baseUrl.split('/').filter(Boolean).at(-1);
  if (!baseId) throw new Error('Ezgif did not return a processing identifier.');

  if (!fields.overlay || typeof fields.overlay !== 'object') throw new TypeError('Overlay image data is required.');
  const overlayForm = new FormData();
  overlayForm.append('new-overlay', toFile(fields.overlay.file, fields.overlay.filename));
  overlayForm.append('overlay', 'Upload image!');
  const overlayUpload = await request({ method: 'post', url: baseUrl, data: overlayForm });
  const overlayUrl = responseUrl(overlayUpload);
  const overlayId = overlayUrl.split('/').filter(Boolean).at(-1);
  if (!overlayId) throw new Error('Ezgif did not return an overlay identifier.');

  const params = new URLSearchParams({
    file: baseId,
    'overlay-file': overlayId,
    posX: String(fields.x ?? 0),
    posY: String(fields.y ?? 0)
  });
  const result = await request({
    method: 'post',
    url: `${overlayUrl}?ajax=true`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: params
  });
  return extractMediaUrl(result.data, '<img src="', '" style="width:');
}

async function render(input) {
  assertPlainObject(input, 'Render fields');
  const endpoint = renderEndpoints[input.type];
  if (!endpoint) throw new Error(`Invalid rendering type "${input.type}".`);
  if (!Array.isArray(input.files) || input.files.length === 0 || input.files.length > 20) {
    throw new RangeError('Provide between 1 and 20 media files to render.');
  }

  const form = new FormData();
  let totalBytes = 0;
  const delays = [];
  for (let index = 0; index < input.files.length; index += 1) {
    const item = input.files[index];
    if (!item || typeof item !== 'object') throw new TypeError(`File entry ${index} must be an object.`);
    const file = toFile(item.data, item.name);
    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new RangeError(`Combined media size exceeds ${MAX_TOTAL_BYTES} bytes.`);
    form.append('files[]', file);
    delays.push(item.delay ?? input.delay ?? 20);
  }
  form.append('msort', '1');
  form.append('upload', 'Upload and make a GIF!');

  const upload = await request({ method: 'post', url: endpoint, data: form });
  const processingUrl = responseUrl(upload);
  const page = await request({ method: 'get', url: processingUrl });
  const marker = '(drag and drop frames to change order)';
  const optionsMarker = '<p class="options"><strong>Toggle a range of frames:</strong>';
  const pageText = String(page.data);
  const markerIndex = pageText.indexOf(marker);
  const optionsIndex = pageText.indexOf(optionsMarker, markerIndex);
  if (markerIndex < 0 || optionsIndex < 0) throw new Error('Ezgif did not return the expected animation editor page.');
  const editorText = pageText.slice(markerIndex + marker.length, optionsIndex);
  const frameIds = [...editorText.matchAll(/value="([^"]+)"\s+name="files\[\]"/g)].map((match) => match[1]);
  if (frameIds.length === 0 || frameIds.length > 100) throw new Error('Ezgif returned an invalid animation frame list.');

  const formParams = new URLSearchParams();
  const defaults = {
    delay: input.delay ?? 20,
    dfrom: input.dfrom ?? 1,
    dto: input.dto ?? 5,
    'fader-delay': input['fader-delay'] ?? 6,
    'fader-frames': input['fader-frames'] ?? 10,
    loop: input.loop ?? 0,
    file: processingUrl.split('/').filter(Boolean).at(-1)
  };
  for (const [key, value] of Object.entries(defaults)) appendFormValue(formParams, key, value);
  for (const value of delays) formParams.append('delays[]', String(value));
  for (const value of frameIds) formParams.append('files[]', value);

  const result = await request({
    method: 'post',
    url: `${processingUrl}?ajax=true`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: formParams
  });
  return extractMediaUrl(result.data, '<img src="', '" style="width');
}

async function webp2mp4(url) {
  return convert({ type: 'webp-mp4', url });
}

async function webp2img(url) {
  return convert({ type: 'webp-png', url });
}

async function img2webp(url) {
  return convert({ type: 'png-webp', url });
}

async function vid2webp(url) {
  return convert({ type: 'video-webp', url });
}

module.exports = { convert, overlay, render, webp2mp4, webp2img, img2webp, vid2webp };
