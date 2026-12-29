'use strict';

const axios = require('axios');
const crypto = require('crypto');

const API_BASE = 'https://api3.apiapi.lat';
const API_ENDPOINTS = [
  'https://api5.apiapi.lat',
  'https://api.apiapi.lat',
  API_BASE
];
const API_HOSTS = new Set(API_ENDPOINTS.map(value => new URL(value).hostname));
const REQUEST_TIMEOUT_MS = 15000;
const DOWNLOAD_DEADLINE_MS = 120000;
const MAX_RETRIES = 3;
const MAX_PROGRESS_POLLS = 30;
const POLL_INTERVAL_MS = 2000;

const ogmp3 = {
  api: {
    base: API_BASE,
    endpoints: {
      a: API_ENDPOINTS[0],
      b: API_ENDPOINTS[1],
      c: API_ENDPOINTS[2]
    }
  },

  headers: {
    authority: 'api.apiapi.lat',
    'content-type': 'application/json',
    origin: 'https://ogmp3.lat',
    referer: 'https://ogmp3.lat/',
    'user-agent': 'Postify/1.0.0'
  },

  formats: {
    video: ['240', '360', '480', '720', '1080'],
    audio: ['64', '96', '128', '192', '256', '320']
  },

  default_fmt: {
    video: '720',
    audio: '320'
  },

  restrictedTimezones: new Set(['-330', '-420', '-480', '-540']),

  utils: {
    hash() {
      return crypto.randomBytes(16).toString('hex');
    },

    encoded(value) {
      const text = String(value);
      let result = '';
      for (let i = 0; i < text.length; i++) {
        result += String.fromCharCode(text.charCodeAt(i) ^ 1);
      }
      return result;
    },

    enc_url(value, separator = ',') {
      return Array.from(String(value), character => character.charCodeAt(0))
        .join(separator)
        .split(separator)
        .reverse()
        .join(separator);
    }
  },

  isUrl(value) {
    try {
      const url = new URL(String(value));
      const hostname = url.hostname.toLowerCase();
      const isYouTubeHost = /(^|\.)youtube\.com$/.test(hostname)
        || /(^|\.)youtube-nocookie\.com$/.test(hostname)
        || hostname === 'youtu.be';
      return ['http:', 'https:'].includes(url.protocol)
        && !url.username
        && !url.password
        && isYouTubeHost
        && !url.searchParams.has('playlist')
        && !url.searchParams.has('list');
    } catch (_) {
      return false;
    }
  },

  youtube(value) {
    if (!value) return null;
    try {
      const url = new URL(String(value));
      const hostname = url.hostname.toLowerCase();
      let candidate = null;
      if (hostname === 'youtu.be') {
        candidate = url.pathname.split('/').filter(Boolean)[0];
      } else if (/(^|\.)youtube\.com$/.test(hostname)) {
        candidate = url.searchParams.get('v');
        if (!candidate) {
          candidate = url.pathname.match(/^\/(?:embed|v|shorts)\/([^/]+)/)?.[1] || null;
        }
      } else if (/(^|\.)youtube-nocookie\.com$/.test(hostname)) {
        candidate = url.pathname.match(/^\/embed\/([^/]+)/)?.[1] || null;
      }
      return candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
    } catch (_) {
      return null;
    }
  },

  async request(endpoint, data = {}, method = 'post', timeout = REQUEST_TIMEOUT_MS) {
    try {
      const verb = String(method).toLowerCase();
      if (!['get', 'post'].includes(verb)) {
        throw new Error('Only GET and POST requests are supported.');
      }

      const base = API_ENDPOINTS[crypto.randomInt(API_ENDPOINTS.length)];
      const target = new URL(String(endpoint).startsWith('http') ? endpoint : `${base}${endpoint}`);
      if (target.protocol !== 'https:' || !API_HOSTS.has(target.hostname)) {
        throw new Error('The requested endpoint is not an approved downloader API host.');
      }

      const response = await axios({
        method: verb,
        url: target.toString(),
        data: verb === 'post' ? data : undefined,
        headers: ogmp3.headers,
        timeout: Math.max(1000, Math.min(REQUEST_TIMEOUT_MS, Number(timeout) || REQUEST_TIMEOUT_MS)),
        maxRedirects: 3
      });
      return { status: true, code: response.status || 200, data: response.data };
    } catch (error) {
      return {
        status: false,
        code: error.response?.status || 500,
        error: error.message
      };
    }
  },

  async checkStatus(id, deadline = Date.now() + DOWNLOAD_DEADLINE_MS) {
    try {
      const firstToken = this.utils.hash();
      const secondToken = this.utils.hash();
      const endpoint = `/${firstToken}/status/${this.utils.encoded(id)}/${secondToken}/`;
      const timeout = Math.max(1000, Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()));
      return await this.request(endpoint, { data: id }, 'post', timeout);
    } catch (error) {
      return { status: false, code: 500, error: error.message };
    }
  },

  async checkProgress(data, deadline = Date.now() + DOWNLOAD_DEADLINE_MS) {
    try {
      for (let attempt = 0; attempt < MAX_PROGRESS_POLLS && Date.now() < deadline; attempt++) {
        const response = await this.checkStatus(data.i, deadline);
        if (response.status) {
          const state = response.data;
          if (state?.s === 'C') return state;
          if (state?.s && state.s !== 'P') return null;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        await new Promise(resolve => setTimeout(resolve, Math.min(POLL_INTERVAL_MS, remaining)));
      }
      return null;
    } catch (_) {
      return null;
    }
  },

  async download(link, format, type = 'video') {
    if (!link) {
      return { status: false, code: 400, error: 'Provide a YouTube link to download.' };
    }
    if (!this.isUrl(link)) {
      return { status: false, code: 400, error: 'Provide a valid YouTube video URL without a playlist.' };
    }
    if (type !== 'video' && type !== 'audio') {
      return { status: false, code: 400, error: 'Choose either video or audio.' };
    }

    if (!format) format = type === 'audio' ? this.default_fmt.audio : this.default_fmt.video;
    format = String(format);
    const validFormats = type === 'audio' ? this.formats.audio : this.formats.video;
    if (!validFormats.includes(format)) {
      return {
        status: false,
        code: 400,
        error: `Format ${format} is not valid for ${type}. Choose one of: ${validFormats.join(', ')}.`
      };
    }

    const id = this.youtube(link);
    if (!id) {
      return { status: false, code: 400, error: 'The video ID could not be extracted from that URL.' };
    }

    const deadline = Date.now() + DOWNLOAD_DEADLINE_MS;
    for (let attempt = 0; attempt < MAX_RETRIES && Date.now() < deadline; attempt++) {
      const firstToken = this.utils.hash();
      const secondToken = this.utils.hash();
      const payload = {
        data: this.utils.encoded(link),
        format: type === 'audio' ? '0' : '1',
        referer: 'https://ogmp3.cc',
        mp3Quality: type === 'audio' ? format : null,
        mp4Quality: type === 'video' ? format : null,
        userTimeZone: new Date().getTimezoneOffset().toString()
      };
      const timeout = Math.max(1000, Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()));
      const response = await this.request(
        `/${firstToken}/init/${this.utils.enc_url(link)}/${secondToken}/`,
        payload,
        'post',
        timeout
      );

      if (!response.status) continue;
      const data = response.data || {};
      if (data.le) {
        return { status: false, code: 400, error: 'The video is too long. The service limit is three hours.' };
      }
      if (data.i === 'blacklisted') {
        const limit = this.restrictedTimezones.has(new Date().getTimezoneOffset().toString()) ? 5 : 100;
        return {
          status: false,
          code: 429,
          error: `The service has reached its daily download limit (${limit}). Please try again later.`
        };
      }
      if (data.e || data.i === 'invalid') {
        return { status: false, code: 400, error: 'The video is unavailable or has been restricted by YouTube.' };
      }

      const completed = data.s === 'C' ? data : await this.checkProgress(data, deadline);
      if (completed?.s === 'C' && completed.i) {
        return {
          status: true,
          code: 200,
          result: {
            title: completed.t || 'Unknown title',
            type,
            format,
            thumbnail: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
            download: `${this.api.base}/${this.utils.hash()}/download/${this.utils.encoded(completed.i)}/${this.utils.hash()}/`,
            id,
            quality: format
          }
        };
      }
    }

    return {
      status: false,
      code: 500,
      error: 'The downloader did not finish within its retry and time limits. Please try again later.'
    };
  }
};

module.exports = { ogmp3 };
