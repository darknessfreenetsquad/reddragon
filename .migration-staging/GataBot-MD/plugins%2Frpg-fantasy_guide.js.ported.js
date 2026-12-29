'use strict';

const { redDragon } = require('../lib/response-style');

module.exports = {
  // The source's accented alias is omitted because the target loader accepts
  // ASCII command names only. The unaccented Spanish alias remains available.
  commands: ['fantasyguia', 'fyguia', 'fantasyguide', 'fyguide'],

  async run(ctx) {
    const { socket, from, msg, prefix, footer } = ctx;
    const command = name => `\`${prefix || '.'}${name}\``;
    const lines = [
      '*Welcome to the Fantasy RPG guide!*',
      'This is an informational reference for the original GataBot Fantasy RPG suite. This command only displays documentation; it does not install or provide the RPG commands listed below in RedDragon.',
      '',
      '*What is Fantasy RPG?*',
      'In the original suite, Fantasy RPG is a dynamic experience where users collect characters by purchasing character images.',
      '',
      '*Character image classes*',
      '*Common* — Simple, easy-to-find images.',
      '```Chance: 100%```',
      '```Cost: 100–200```',
      '*Uncommon* — Unique, novel images at an accessible cost.',
      '```Chance: 90%```',
      '```Cost: 300–500```',
      '*Rare* — Decent-quality, less frequent and popular images.',
      '```Chance: 75%```',
      '```Cost: 600–700```',
      '*Epic* — Sometimes exceptionally well-presented and impressive images.',
      '```Chance: 80%```',
      '```Cost: 800–1,500```',
      '*Legendary* — May include the chance to obtain a favorite character.',
      '```Chance: 50%```',
      '```Cost: 1,600–3,000```',
      '*Sacred* — A god-blessed tier that grants substantial Premium time when exchanged.',
      '```Chance: 40%```',
      '```Cost: 3,100–9,999```',
      '*Supreme* — Rare, with notable bonuses and very high quality.',
      '```Chance: 20%```',
      '```Cost: 10,000–30,000```',
      '*Transcendental* — The most exclusive and expensive tier.',
      '```Chance: 10%```',
      '```Cost: over 30,000```',
      '',
      '*Image tags*',
      'Each image is categorized with keywords that describe its content and help users search for or understand a character.',
      '',
      '*Viewing and buying characters*',
      `In the original suite, use ${command('fantasy')} or ${command('fy')} to browse characters. To buy one, you need enough in-game money; reply to its image with “c”, “🛒”, or “🐱”. A confirmation indicates that you acquired it. Otherwise, the character may already have been claimed or you may not have enough money.`,
      '',
      '*Suggesting characters*',
      `Use ${command('fyadd')} or ${command('fyagregar')} in the original suite and follow its submission guide. Developers may review suggestions for inclusion.`,
      '',
      '*Rating characters*',
      'The original guide says you must own a character before rating. You can rate characters marked sold or available by replying to one with an allowed emoji:',
      '- Like: 👍 👍🏻 👍🏼 👍🏽 👍🏾 👍🏿',
      '- Love: 🩷 ❤️ 🧡 💛 💚 🩵 💙 💜 🖤 🩶 🤍 🤎',
      '- Dislike: 👎 👎🏻 👎🏼 👎🏽 👎🏾 👎🏿',
      'A later rating replaces your previous rating for the same character. Changing only the skin tone keeps the same rating and updates its tone.',
      '',
      '*Rating and price changes*',
      'Ratings can affect a character’s price. For example, a like on a character costing 200 increases its price by 2%, to 204. If sold, the new price applies the next time it becomes available; if available, it applies the next time it appears.',
      '- Like: price increases by 2%.',
      '- Love: price increases by 5%.',
      '- Dislike: price decreases by 1%.',
      '',
      '*Rewards and progress*',
      `Use ${command('fantasymy')} or ${command('fymy')} to review rating progress. ${command('fytendencia')} or ${command('fyranking')} shows leading users and the requesting user’s progress. The original guide says rewards are credited through the inventory commands ${command('inventario')} or ${command('inventory')}; completing more missions can multiply future rewards. Use ${command('fantasy')} or ${command('fymy')} to view available missions.`,
      '',
      '*Other Fantasy commands in the original suite*',
      `- Browse the full character list and categories: ${command('fylista')} or ${command('fyl')}.`,
      `- Get character details by name or code, including suggested questions and AI-assisted information: ${command('fantasyinfo')} or ${command('fyinfo')} <name or code>.`,
      `- Transfer a purchased character by naming it and mentioning the recipient, or replying to their message: ${command('fyentregar')} or ${command('fytr')}.`
    ];

    await socket.sendMessage(from, {
      text: redDragon('FANTASY RPG GUIDE', lines, footer)
    }, { quoted: msg });
  }
};
