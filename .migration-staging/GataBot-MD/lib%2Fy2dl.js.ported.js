'use strict';

const API_BASE = 'https://srvcdn8.2convert.me/api/json';
const POLL_INTERVAL_MS = 1000;
const MAX_POLL_ATTEMPTS = 60;
const REQUEST_TIMEOUT_MS = 20000;
const HEADERS = {
  origin: 'https://en1.y2mate.is',
  referer: 'https://en1.y2mate.is/',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36 OPR/99.0.0.0'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function validateVideoUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError('A valid YouTube URL is required.');
  }

  const hostname = parsed.hostname.toLowerCase();
  const isYoutubeHost = hostname === 'youtu.be'
    || hostname === 'youtube.com'
    || hostname.endsWith('.youtube.com');

  if (!['http:', 'https:'].includes(parsed.protocol) || !isYoutubeHost) {
    throw new TypeError('Only YouTube video URLs are supported.');
  }

  return parsed.toString();
}

async function readJson(response) {
  if (!response.ok) throw new Error(`Converter request failed with HTTP ${response.status}.`);
  const data = await response.json();
  if (!data || data.error) throw new Error('The converter could not process this video.');
  return data;
}

async function request(url, options) {
  return fetch(url, {
    ...options,
    headers: { ...HEADERS, ...(options.headers || {}) },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
}

async function bestFormat(url, type) {
  const videoUrl = validateVideoUrl(url);
  if (!['audio', 'video'].includes(type)) {
    throw new TypeError('Format type must be "audio" or "video".');
  }

  const endpoint = `${API_BASE}?url=${encodeURIComponent(videoUrl)}`;
  const response = await request(endpoint, { method: 'GET' });
  const data = await readJson(response);
  const formats = data.formats || {};

  if (type === 'audio') {
    const audioFormats = Array.isArray(formats.audio) ? formats.audio : [];
    const format = [192, 128, 64, 48]
      .map((quality) => audioFormats.find((item) => Number(item.quality) === quality))
      .find(Boolean);
    if (!format) throw new Error('No supported audio format was returned.');
    return format;
  }

  const videoFormats = Array.isArray(formats.video) ? formats.video : [];
  if (videoFormats.length === 0) throw new Error('No video formats were returned.');
  return videoFormats[videoFormats.length - 1];
}

async function getUrlDl(url) {
  const videoUrl = validateVideoUrl(url);
  const taskResponse = await request(API_BASE, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: new URLSearchParams({ hash: videoUrl }).toString()
  });
  const task = await readJson(taskResponse);

  if (!task.taskId) throw new Error('The converter did not return a task ID.');

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);

    const statusResponse = await request(`${API_BASE}/task`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: new URLSearchParams({ taskId: String(task.taskId) }).toString()
    });
    const status = await readJson(statusResponse);

    if (status.status === 'finished') return status;
    if (status.status === 'error') throw new Error('The converter reported that the task failed.');
  }

  throw new Error('The converter task did not finish within 60 seconds.');
}

module.exports = { bestFormat, getUrlDl };
