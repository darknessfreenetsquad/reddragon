'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const localStore = require('../local-store');
const { redDragon } = require('../lib/response-style');

const SETTINGS_PATH = path.join(localStore.DATA_DIR, 'anti-international-groups.json');
let pendingWrite = Promise.resolve();

async function readSettings() {
  try {
    const value = JSON.parse(await fs.readFile(SETTINGS_PATH, 'utf8'));
    return value && typeof value === 'object' && value.groups && typeof value.groups === 'object'
      ? value
      : { groups: {} };
  } catch (error) {
    if (error.code === 'ENOENT') return { groups: {} };
    throw new Error(`Unable to read group prefix settings: ${error.message}`);
  }
}

async function updateSettings(update) {
  const operation = pendingWrite.catch(() => {}).then(async () => {
    const settings = await readSettings();
    update(settings);
    await fs.mkdir(localStore.DATA_DIR, { recursive: true });
    const temporaryPath = `${SETTINGS_PATH}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporaryPath, SETTINGS_PATH);
    return settings;
  });

  pendingWrite = operation;
  return operation;
}

function parsePrefixes(input) {
  const entries = String(input || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!entries.length || entries.length > 100) return null;

  const prefixes = [];
  for (const entry of entries) {
    // Accept country calling codes or a specific numeric phone prefix, with
    // optional plus signs and WhatsApp mention markers; store digits only.
    const digits = entry.replace(/[^0-9]/g, '');
    if (!digits || digits.length > 15) return null;
    prefixes.push(digits);
  }

  return [...new Set(prefixes)];
}

function showPrefixes(values) {
  return values.length ? values.map(value => `+${value}`).join(', ') : '(none)';
}

async function send(ctx, lines) {
  await ctx.socket.sendMessage(ctx.from, {
    text: redDragon('ANTI-INTERNATIONAL PREFIXES', lines, ctx.footer)
  }, { quoted: ctx.msg });
}

module.exports = {
  commands: ['editarantifake', 'editarfake', 'editantifake', 'editfake'],

  async run(ctx) {
    const {
      socket, from, msg, args = [], isOwner, isGroup, isGroupAdmin, footer
    } = ctx;

    if (!isGroup) {
      await send({ socket, from, msg, footer }, ['This command only works inside a WhatsApp group.']);
      return;
    }

    if (!isOwner && !isGroupAdmin) {
      await send({ socket, from, msg, footer }, ['Only a group admin or the bot owner can change this group policy.']);
      return;
    }

    const input = args.join(' ').trim();
    const firstSpace = input.search(/\s/);
    const firstToken = (firstSpace === -1 ? input : input.slice(0, firstSpace)).toLowerCase();
    const remainder = firstSpace === -1 ? '' : input.slice(firstSpace).trim();
    const action = ['add', 'replace', 'clear', 'cancel'].includes(firstToken) ? firstToken : 'add';
    const prefixInput = action === 'add' && firstToken === 'add'
      ? remainder
      : action === 'replace' ? remainder
        : action === 'add' ? input : '';

    if (action === 'cancel') {
      await send({ socket, from, msg, footer }, ['No changes were made.']);
      return;
    }

    if (action === 'clear') {
      await updateSettings(settings => {
        settings.groups[from] = { countryPrefixes: [] };
      });
      await send({ socket, from, msg, footer }, [
        'The custom prefix list has been cleared.',
        'This plugin does not perform member removal; enforcement requires a separate compatible group handler.'
      ]);
      return;
    }

    const prefixes = parsePrefixes(prefixInput);
    if (!prefixes) {
      await send({ socket, from, msg, footer }, [
        `Usage: ${ctx.prefix || '.'}${ctx.command} [+country code or number, ...]`,
        `Add: ${ctx.prefix || '.'}${ctx.command} add +57, +212`,
        `Replace: ${ctx.prefix || '.'}${ctx.command} replace +57, +212`,
        `Clear: ${ctx.prefix || '.'}${ctx.command} clear`,
        'Enter up to 100 comma-separated numeric prefixes (1–15 digits each).'
      ]);
      return;
    }

    let updated;
    try {
      const settings = await updateSettings(value => {
        const current = Array.isArray(value.groups[from]?.countryPrefixes)
          ? value.groups[from].countryPrefixes
          : [];
        const next = action === 'replace'
          ? prefixes
          : [...new Set([...current, ...prefixes])];
        value.groups[from] = { countryPrefixes: next };
      });
      updated = settings.groups[from].countryPrefixes;
    } catch (error) {
      console.error('Could not save anti-international settings:', error.message);
      await send({ socket, from, msg, footer }, ['The settings could not be saved. Please try again later.']);
      return;
    }

    await send({ socket, from, msg, footer }, [
      action === 'replace' ? 'The custom prefixes have been replaced.' : 'The prefixes have been added.',
      `Current prefixes: ${showPrefixes(updated)}`,
      'This plugin stores policy only; it does not remove members. A separate compatible group handler is required for enforcement.'
    ]);
  }
};
