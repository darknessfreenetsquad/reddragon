'use strict';

const { redDragon } = require('../lib/response-style');

const PROMPTS_KEY = 'AUTO_RESPONDER_PROMPTS';
const MAX_PROMPT_LENGTH = 4000;

module.exports = {
  commands: ['autorespond', 'autoresponder'],

  async run(ctx) {
    const {
      socket,
      from,
      msg,
      args = [],
      prefix = '.',
      footer,
      isOwner,
      isGroup,
      isGroupAdmin,
      getUserConfig,
      setUserConfig
    } = ctx;

    const send = lines => socket.sendMessage(from, {
      text: redDragon('AUTORESPONDER PROMPT', lines, footer)
    }, { quoted: msg });

    // The original permits bot owners and chat administrators. In this bot,
    // group administrators are recognized only inside groups.
    if (!isOwner && !(isGroup && isGroupAdmin)) {
      return send(['Only the bot owner or a group admin can change this chat prompt.']);
    }

    if (typeof getUserConfig !== 'function' || typeof setUserConfig !== 'function') {
      return send(['Configuration storage is unavailable; no changes were made.']);
    }

    const prompt = args.join(' ').trim();
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return send([`Prompts must be ${MAX_PROMPT_LENGTH} characters or fewer.`]);
    }

    const config = { ...((await getUserConfig()) || {}) };
    const storedPrompts = config[PROMPTS_KEY];
    const prompts = storedPrompts && typeof storedPrompts === 'object' && !Array.isArray(storedPrompts)
      ? { ...storedPrompts }
      : {};
    const currentPrompt = typeof prompts[from] === 'string' ? prompts[from] : '';

    if (prompt) {
      if (currentPrompt) {
        return send([
          'A prompt is already set for this chat:',
          '',
          currentPrompt,
          '',
          `Run ${prefix}autoresponder with no text to clear it, then set a new prompt.`
        ]);
      }

      prompts[from] = prompt;
      config[PROMPTS_KEY] = prompts;
      await setUserConfig(config);
      return send([
        'A new prompt has been saved for this chat.',
        `To clear it, run ${prefix}autoresponder with no text.`,
        'This stores prompt configuration only; an autoresponder handler must consume it before automatic replies can use it.'
      ]);
    }

    if (currentPrompt) {
      delete prompts[from];
      if (Object.keys(prompts).length) config[PROMPTS_KEY] = prompts;
      else delete config[PROMPTS_KEY];
      await setUserConfig(config);
      return send(['The prompt for this chat was cleared.']);
    }

    return send([
      'No prompt is set for this chat.',
      `Set one by running ${prefix}autoresponder followed by instructions for the bot.`,
      `Example: ${prefix}autoresponder Offer supportive, non-clinical emotional support.`
    ]);
  }
};
