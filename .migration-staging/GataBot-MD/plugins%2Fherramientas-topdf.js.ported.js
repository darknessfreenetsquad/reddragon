'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const sharp = require('sharp');
let responseStyle;
try {
  responseStyle = require('../lib/response-style');
} catch {
  responseStyle = require('../../lib/response-style');
}
const { redDragon, cleanFileName } = responseStyle;

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;
const A4 = { width: 595.28, height: 841.89 };
const PAGE_MARGIN = 24;

function unwrapMessage(message) {
  let current = message;
  while (current) {
    const wrapped = current.ephemeralMessage?.message ||
      current.viewOnceMessage?.message ||
      current.viewOnceMessageV2?.message ||
      current.viewOnceMessageV2Extension?.message ||
      current.documentWithCaptionMessage?.message;
    if (!wrapped) break;
    current = wrapped;
  }
  return current || {};
}

function quotedMessage(msg) {
  const message = unwrapMessage(msg?.message);
  const context = message.extendedTextMessage?.contextInfo ||
    message.imageMessage?.contextInfo ||
    message.videoMessage?.contextInfo ||
    message.documentMessage?.contextInfo || {};
  return context.quotedMessage ? unwrapMessage(context.quotedMessage) : null;
}

function findImageMessage(msg) {
  const current = unwrapMessage(msg?.message);
  const quoted = quotedMessage(msg);
  return current.imageMessage || quoted?.imageMessage || null;
}

async function readImage(msg) {
  const image = findImageMessage(msg);
  if (!image || !String(image.mimetype || '').toLowerCase().startsWith('image/')) {
    throw new Error('Attach an image or reply to one, then run .topdf.');
  }

  const stream = await downloadContentFromMessage(image, 'image');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_IMAGE_BYTES) throw new Error('The image exceeds the 20 MB limit.');
    chunks.push(chunk);
  }
  if (!size) throw new Error('The image could not be downloaded.');
  return Buffer.concat(chunks);
}

function pdfNumber(value) {
  return Number(value.toFixed(2)).toString();
}

function makePdf(jpeg, imageWidth, imageHeight) {
  const pageWidth = imageWidth > imageHeight ? A4.height : A4.width;
  const pageHeight = imageWidth > imageHeight ? A4.width : A4.height;
  const availableWidth = pageWidth - PAGE_MARGIN * 2;
  const availableHeight = pageHeight - PAGE_MARGIN * 2;
  const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const drawX = (pageWidth - drawWidth) / 2;
  const drawY = (pageHeight - drawHeight) / 2;
  const content = Buffer.from(
    `q\n${pdfNumber(drawWidth)} 0 0 ${pdfNumber(drawHeight)} ${pdfNumber(drawX)} ${pdfNumber(drawY)} cm\n/Im0 Do\nQ\n`,
    'ascii'
  );

  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>', 'ascii'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>', 'ascii'),
    Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfNumber(pageWidth)} ${pdfNumber(pageHeight)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
      'ascii'
    ),
    Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
        'ascii'
      ),
      jpeg,
      Buffer.from('\nendstream', 'ascii')
    ]),
    Buffer.concat([
      Buffer.from(`<< /Length ${content.length} >>\nstream\n`, 'ascii'),
      content,
      Buffer.from('endstream', 'ascii')
    ])
  ];

  const chunks = [Buffer.from('%PDF-1.4\n', 'ascii')];
  const offsets = [0];
  let offset = chunks[0].length;
  for (let index = 0; index < objects.length; index++) {
    offsets.push(offset);
    const object = Buffer.concat([
      Buffer.from(`${index + 1} 0 obj\n`, 'ascii'),
      objects[index],
      Buffer.from('\nendobj\n', 'ascii')
    ]);
    chunks.push(object);
    offset += object.length;
  }

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index++) {
    xref += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'ascii'));
  return Buffer.concat(chunks);
}

async function imageToPdf(imageBuffer) {
  const result = await sharp(imageBuffer, { limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .jpeg({ quality: 88 })
    .toBuffer({ resolveWithObject: true });
  if (!result.info.width || !result.info.height) throw new Error('The image has invalid dimensions.');
  return makePdf(result.data, result.info.width, result.info.height);
}

function outputName(args) {
  const requested = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
  const base = cleanFileName(requested || 'image', 'image').replace(/\.pdf$/i, '') || 'image';
  return `${base}.pdf`;
}

module.exports = {
  commands: ['topdf'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    try {
      const image = await readImage(msg);
      const pdf = await imageToPdf(image);
      const fileName = outputName(args);
      await socket.sendMessage(from, {
        document: pdf,
        mimetype: 'application/pdf',
        fileName,
        caption: redDragon('IMAGE TO PDF', ['Converted successfully.'], footer)
      }, { quoted: msg });
    } catch (error) {
      await socket.sendMessage(from, {
        text: redDragon('IMAGE TO PDF', [error.message || 'The image could not be converted.'], footer)
      }, { quoted: msg });
    }
  }
};
