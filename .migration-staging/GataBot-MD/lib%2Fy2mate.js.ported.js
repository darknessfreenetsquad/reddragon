'use strict';

const cheerio = require('cheerio');

const SERVERS = Object.freeze(['id4', 'en60', 'en61', 'en68']);
const Y2MATE_ORIGIN = 'https://www.y2mate.com';
const REQUEST_TIMEOUT_MS = 30_000;

const ytIdRegex =
  /(?:http(?:s|):\/\/|)(?:(?:www\.|)youtube(?:\-nocookie|)\.com\/(?:shorts\/)?(?:watch\?.*(?:|\&)v=|embed\/|v\/)|youtu\.be\/)([-_0-9A-Za-z]{11})/;

function validateServer(server) {
  if (!SERVERS.includes(server)) {
    throw new Error(`Unsupported y2mate server: ${server}`);
  }
}

function post(url, formData) {
  return fetch(url, {
    method: 'POST',
    headers: {
      accept: '*/*',
      'accept-language': 'en-US,en;q=0.9',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: new URLSearchParams(formData),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function postForJson(url, formData) {
  const response = await post(url, formData);
  if (!response.ok) {
    throw new Error(`y2mate request failed with HTTP ${response.status}`);
  }

  return response.json();
}

function parseSizeInKilobytes(value) {
  const match = String(value || '').match(/([\d.]+)\s*(B|KB|MB|GB)?/i);
  if (!match) return null;

  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount)) return null;

  const unit = (match[2] || 'KB').toUpperCase();
  const multipliers = { B: 1 / 1000, KB: 1, MB: 1000, GB: 1_000_000 };
  return amount * multipliers[unit];
}

function getDownloadLink(resultHtml) {
  const $ = cheerio.load(resultHtml || '');
  const href = $('a[href]').first().attr('href');
  if (!href) throw new Error('y2mate did not return a download link');

  let parsedUrl;
  try {
    parsedUrl = new URL(href);
  } catch {
    throw new Error('y2mate returned an invalid download link');
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('y2mate returned an unsupported download link');
  }

  return parsedUrl.href;
}

/**
 * Resolve a YouTube video or audio download through y2mate.
 *
 * @param {string} url YouTube video URL.
 * @param {string} quality Requested size label, such as `360p` or `128kbps`.
 * @param {'mp3'|'mp4'} type Output format.
 * @param {string} bitrate Conversion bitrate, such as `360` or `128`.
 * @param {'id4'|'en60'|'en61'|'en68'} server y2mate server identifier.
 * @returns {Promise<{dl_link: string, thumb: string, title: string, filesizeF: string, filesize: number|null}>}
 */
async function yt(url, quality, type, bitrate, server = 'en68') {
  if (typeof url !== 'string') throw new Error('Invalid YouTube URL');
  const match = ytIdRegex.exec(url);
  if (!match) throw new Error('Invalid YouTube URL');
  if (type !== 'mp3' && type !== 'mp4') {
    throw new Error('Unsupported output type; use mp3 or mp4');
  }
  validateServer(server);

  const videoId = match[1];
  const canonicalUrl = `https://youtu.be/${videoId}`;
  const analysis = await postForJson(
    `${Y2MATE_ORIGIN}/mates/${server}/analyze/ajax`,
    { url: canonicalUrl, q_auto: '0', ajax: '1' },
  );
  if (typeof analysis.result !== 'string') {
    throw new Error('y2mate returned an invalid analysis response');
  }

  const $ = cheerio.load(analysis.result);
  const table = $('table').eq(type === 'mp4' ? 0 : 1);
  if (!table.length) throw new Error(`No ${type.toUpperCase()} formats were returned`);

  let formats;
  if (type === 'mp4') {
    formats = {};
    table.find('td > a[href="#"]').each((_, element) => {
      const label = $(element).text().trim();
      const labelMatch = label.match(/.*?(?=\()/);
      if (!labelMatch || /\.3gp/i.test(label)) return;

      const size = $(element).parent().next().text().trim();
      if (size) formats[labelMatch[0].trim()] = size;
    });
  } else {
    const size = table.find('td > a[href="#"]').first().parent().next().text().trim();
    formats = size ? { '128kbps': size } : {};
  }

  const fileSizeLabel = formats[quality];
  if (!fileSizeLabel) {
    throw new Error(`Requested quality was not available: ${quality}`);
  }

  const idMatch = analysis.result.match(/var k__id = "(.*?)"/);
  const conversionId = idMatch ? idMatch[1] : '';
  const thumb = $('img').first().attr('src') || '';
  const title = $('b').first().text().trim();

  const conversion = await postForJson(
    `${Y2MATE_ORIGIN}/mates/${server}/convert`,
    {
      type: 'youtube',
      _id: conversionId,
      v_id: videoId,
      ajax: '1',
      token: '',
      ftype: type,
      fquality: String(bitrate),
    },
  );
  if (typeof conversion.result !== 'string') {
    throw new Error('y2mate returned an invalid conversion response');
  }

  return {
    dl_link: getDownloadLink(conversion.result),
    thumb,
    title,
    filesizeF: fileSizeLabel,
    filesize: parseSizeInKilobytes(fileSizeLabel),
  };
}

/** Download YouTube audio as MP3 at 128 kbps. */
function yta(url, server = 'en68') {
  return yt(url, '128kbps', 'mp3', '128', server);
}

/** Download YouTube video as MP4 at 360p. */
function ytv(url, server = 'en68') {
  return yt(url, '360p', 'mp4', '360', server);
}

module.exports = {
  yt,
  ytIdRegex,
  yta,
  ytv,
  servers: [...SERVERS],
};
