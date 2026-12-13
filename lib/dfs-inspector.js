'use strict';

const dfsApi = require('./dfs-api');

function extractUrl(...values) {
  for (const value of values) {
    const match = String(value || '').match(/https?:\/\/[^\s<>"']+/i);
    if (match) return match[0].replace(/[),.!?]+$/, '');
  }
  return null;
}

function messageText(msg) {
  return msg?.message?.conversation ||
    msg?.message?.extendedTextMessage?.text ||
    msg?.message?.imageMessage?.caption ||
    msg?.message?.videoMessage?.caption || '';
}

async function inspect(url, expectedPlatform) {
  const { data } = await dfsApi.get('/api/v1/download/inspect', { url }, { protectedRoute: false });
  if (expectedPlatform && data.platform !== expectedPlatform) {
    throw new Error(`That URL is ${data.platform || 'not a supported platform'}, not ${expectedPlatform}.`);
  }
  return data;
}

function inspectionLines(data, fallbackUrl) {
  const metadata = data.metadata || {};
  const mediaDownload = data.mediaDownload || {};
  return [
    `Platform: ${data.platform || 'unknown'}`,
    `URL: ${data.canonicalUrl || fallbackUrl}`,
    metadata.available && data.title ? `Title: ${data.title}` : metadata.message || 'Public metadata is unavailable for this URL.',
    mediaDownload.message || 'DFS does not have an authorized media-download provider for this platform.'
  ];
}

module.exports = { extractUrl, messageText, inspect, inspectionLines };
