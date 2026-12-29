'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const TEMPLATE_NAME = 'lvlup_template.jpg';

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function levelOffset(level) {
  if (level > 100) return 1260;
  if (level > 50) return 1310;
  if (level > 10) return 1330;
  if (level > 2) return 1370;
  return 1385;
}

async function locateTemplate(assetsDir) {
  const candidates = assetsDir
    ? [path.resolve(assetsDir)]
    : [
        path.resolve(__dirname, '../src'),
        path.resolve(__dirname, '../../src'),
        path.resolve(process.cwd(), 'src'),
      ];

  for (const directory of [...new Set(candidates)]) {
    const template = path.join(directory, TEMPLATE_NAME);
    try {
      await fs.access(template);
      return template;
    } catch {
      // Try the next conventional source-assets location.
    }
  }

  throw new Error(
    `Level-up image template is unavailable. Provide src/${TEMPLATE_NAME}, or pass { assetsDir } to levelup().`,
  );
}

/**
 * Render a level-up image using the project's template.
 * @param {string} text Caption shown on the image.
 * @param {number} level The new level.
 * @param {{ assetsDir?: string }} [options] Optional directory containing the template.
 * @returns {Promise<Buffer>} Rendered JPEG image.
 */
async function levelup(text, level, options = {}) {
  const caption = String(text ?? '').slice(0, 240);
  const numericLevel = Number(level);
  if (!Number.isFinite(numericLevel) || numericLevel < 0) {
    throw new TypeError('Level must be a finite, non-negative number.');
  }

  const template = await locateTemplate(options.assetsDir);
  const metadata = await sharp(template).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error('The level-up template has invalid image dimensions.');
  }

  const levelX = Math.min(levelOffset(numericLevel), Math.max(0, metadata.width - 150));
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${metadata.width}" height="${metadata.height}" viewBox="0 0 ${metadata.width} ${metadata.height}">` +
      `<text x="153" y="200" fill="#0F3E6A" font-family="sans-serif" font-size="68" textLength="${Math.min(760, Math.max(1, caption.length * 36))}" lengthAdjust="spacingAndGlyphs">${escapeXml(caption)}</text>` +
      `<text x="${levelX}" y="260" fill="#0A2A48" font-family="sans-serif" font-size="140">${escapeXml(numericLevel)}</text>` +
      '</svg>',
  );

  return sharp(template)
    .composite([{ input: overlay, left: 0, top: 0 }])
    .jpeg()
    .toBuffer();
}

module.exports = { levelup };
