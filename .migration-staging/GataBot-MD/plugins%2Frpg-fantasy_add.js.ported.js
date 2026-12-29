'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { redDragon } = require('../lib/response-style');

const DATA_FILE = path.join(__dirname, '..', 'data', 'fantasy-add.json');
const VALID_CLASSES = new Map([
  ['common', 'Common'], ['comun', 'Common'],
  ['uncommon', 'Uncommon'], ['poco comun', 'Uncommon'],
  ['rare', 'Rare'], ['raro', 'Rare'],
  ['epic', 'Epic'], ['epico', 'Epic'],
  ['legendary', 'Legendary'], ['legendario', 'Legendary'],
  ['sacred', 'Sacred'], ['sagrado', 'Sacred'],
  ['supreme', 'Supreme'], ['supremo', 'Supreme'],
  ['transcendental', 'Transcendental']
]);
const PRICE_RANGES = {
  Common: [100, 200],
  Uncommon: [300, 500],
  Rare: [600, 700],
  Epic: [800, 1500],
  Legendary: [1600, 3000],
  Sacred: [3100, 9999],
  Supreme: [10000, 30000],
  Transcendental: [30000, 999999]
};
const CODE_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#@%_*!^<';

function randomCode() {
  const bytes = crypto.randomBytes(6);
  return [...bytes].map(byte => CODE_CHARACTERS[byte % CODE_CHARACTERS.length]).join('');
}

function titleCase(value) {
  return value.toLocaleLowerCase('en').replace(/(^|[\s-])(\p{L})/gu, (_, separator, letter) => separator + letter.toLocaleUpperCase('en'));
}

function send(ctx, title, lines) {
  const { socket, from, msg, footer } = ctx;
  return socket.sendMessage(from, {
    text: redDragon(title, lines, footer)
  }, { quoted: msg });
}

module.exports = {
  commands: ['fantasyadd', 'fyadd', 'fyagregar'],
  async run(ctx) {
    const { args = [], isOwner } = ctx;
    if (!isOwner) {
      await send(ctx, 'OWNER ONLY', ['Only the bot owner can add entries to the shared fantasy character catalog.']);
      return;
    }

    const input = args.join(' ').trim();
    if (!input) {
      await send(ctx, 'FANTASY CHARACTER ADD', [
        'Add a character to the local RPG catalog.',
        'Usage: .fantasyadd <image URL> + <name> + <origin> + <description> + <class> + <type tags>',
        'Classes: Common, Uncommon, Rare, Epic, Legendary, Sacred, Supreme, or Transcendental.',
        'Separate type tags with :, ;, or /.',
        'Example: .fantasyadd https://telegra.ph/file/example.jpg + Son Goku + Dragon Ball + Saiyan hero + Epic + Adventure / Action'
      ]);
      return;
    }
    if (input.length > 4000) {
      await send(ctx, 'INVALID ENTRY', ['Keep the complete entry under 4,000 characters.']);
      return;
    }

    const fields = input.split('+').map(value => value.trim());
    if (fields.length !== 6 || fields.some(value => !value)) {
      await send(ctx, 'MISSING OR INVALID FIELDS', ['Provide exactly six non-empty fields separated by +: image URL, name, origin, description, class, and type tags.']);
      return;
    }

    const [urlInput, nameInput, originInput, infoInput, classInput, typeInput] = fields;
    let imageUrl;
    try {
      imageUrl = new URL(urlInput);
    } catch {
      await send(ctx, 'INVALID IMAGE URL', ['Use an HTTPS image URL hosted at telegra.ph/file/.']);
      return;
    }
    if (imageUrl.protocol !== 'https:' || imageUrl.hostname !== 'telegra.ph' || !imageUrl.pathname.startsWith('/file/') || imageUrl.username || imageUrl.password) {
      await send(ctx, 'INVALID IMAGE URL', ['Use an HTTPS image URL hosted at telegra.ph/file/.']);
      return;
    }

    const classKey = classInput.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
    const characterClass = VALID_CLASSES.get(classKey);
    if (!characterClass) {
      await send(ctx, 'INVALID CLASS', ['Choose one of: Common, Uncommon, Rare, Epic, Legendary, Sacred, Supreme, or Transcendental.']);
      return;
    }

    const name = titleCase(nameInput);
    const type = typeInput.split(/[:;/]/).map(tag => titleCase(tag.trim())).filter(Boolean).join(', ');
    if (name.length > 120 || originInput.length > 160 || infoInput.length > 1500 || type.length > 240 || !type) {
      await send(ctx, 'INVALID ENTRY', ['Keep the name under 120 characters, origin under 160, description under 1,500, and tags under 240 characters. Add at least one type tag.']);
      return;
    }

    try {
      let entries = [];
      if (fs.existsSync(DATA_FILE)) {
        const existing = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        if (!Array.isArray(existing)) throw new Error('Catalog file must contain a JSON array.');
        entries = existing;
      }

      const [minimumPrice, maximumPrice] = PRICE_RANGES[characterClass];
      const entry = {
        index: entries.length + 1,
        url: imageUrl.toString(),
        name,
        desp: originInput,
        info: infoInput.replace(/"/g, "'"),
        class: characterClass,
        type,
        price: crypto.randomInt(minimumPrice, maximumPrice + 1),
        code: randomCode()
      };
      entries.push(entry);

      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      const temporaryFile = `${DATA_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(temporaryFile, JSON.stringify(entries, null, 2), 'utf8');
      fs.renameSync(temporaryFile, DATA_FILE);
      await send(ctx, 'CHARACTER ADDED', [
        `Added *${entry.name}* (${entry.class}) to the local fantasy catalog.`,
        `Catalog entry: ${entry.index} | Price: ${entry.price} | Code: ${entry.code}`
      ]);
    } catch (error) {
      console.error('[FANTASY ADD] Could not update the character catalog:', error.message);
      await send(ctx, 'CATALOG UPDATE FAILED', ['The local character catalog could not be read or updated. Check the bot logs and catalog file, then try again.']);
    }
  }
};
