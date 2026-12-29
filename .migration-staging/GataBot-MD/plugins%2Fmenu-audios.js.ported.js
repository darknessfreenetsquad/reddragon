'use strict';

const path = require('path');
const responseStylePath = path.join(
  __dirname,
  __dirname.includes('.migration-staging') ? '../../lib/response-style' : '../lib/response-style'
);
const { redDragon } = require(responseStylePath);

// This menu catalogs the source project's audio names. Playback handlers are not part of this plugin.
const AUDIO_ITEMS = [
  'Peaceful night',
  'Good morning',
  'Hentai audio (adult)',
  'Admin party',
  'Admin party 2',
  'Administrator party',
  'Friday',
  'Bot insult',
  'I forgot',
  'Banned',
  'Merry Christmas',
  'Nobody cares',
  'Sex (adult)',
  'Go away',
  'Ara ara',
  'Hello',
  'A duck',
  'Nyanpasu',
  'I love you',
  'Yamete',
  'Gay diagnosis joke',
  'Who is your senpai, little bot? 7w7',
  'Take a bath',
  'Long live the newlyweds',
  'Who are you calling gay? (source insult)',
  'Insult (explicit)',
  'The Bible',
  'Big brother (anime phrase)',
  'Bot insult (explicit)',
  'Happy birthday',
  'Send the bot a private pack',
  'Attention, group',
  'Chinese Homer parody',
  'Oh, I am coming (adult)',
  'The group has died',
  'Siuuu',
  'Rawr',
  'UwU',
  ':c',
  'a',
  'Hey',
  'Angry (male voice)',
  'Angry (female voice)',
  'Goodbye',
  'Hentai (adult)',
  'Sad',
  'I am sad',
  'My balls itch (vulgar)',
  'Context',
  'I am leaving',
  'I am wearing the admin’s underwear',
  'Epic entrance',
  'This is going to be epic, folks',
  'Enter epically',
  'Bv',
  'Yoshi',
  'Do not say that, buddy',
  'Admin party (massive)',
  'Massive',
  'Based (male)',
  'Based (female)',
  'Classy, gentlemen',
  'You really thought I cheated on you',
  'Sus',
  'Good morning (Japanese)',
  'The male voice',
  'But this…',
  'Well thought out, Woody',
  'Jesus Christ',
  'What the…',
  'A question',
  'What is happening?',
  'Talk to me',
  'Pikachu',
  'Niconico',
  'I do not know',
  'Oh my God',
  'Nobody asked you',
  'Well, yes',
  'You are under arrest',
  'Do not talk to me',
  'No, get lost',
  'El Pepe meme',
  'Pokémon',
  'Do not make me use this',
  'This is for you',
  'Abduct them',
  'Damn it',
  'Let us talk, cousins',
  'Mmm',
  'Come on',
  'Anonymous is looking for me',
  'Blackpink in your area',
  'Switch to Movistar',
  'XD moment',
  'Everything is fine',
  'You like cucumber',
  'The toxic one',
  'Moshi moshi',
  'Quiet, BTS fan',
  'How is it going, group?',
  'Guys',
  'It is sleepy time',
  'Perverted Goku (adult)',
  'Potaxio',
  'Nico nico',
  'Fernanfloo rap',
  'Maybe',
  'Cut, cut',
  'Good night',
  'Why are you so sad?',
  'You are strong',
  'All right, master',
  'Stop it already',
  'Bring him a skirt',
  'They are laughing at me',
  'Your stupidity level',
  'Welcome',
  'Elmo knows where you live',
  'Explicit slang audio',
  'Who is this guy?',
  'Motivation',
  'In case of an investigation',
  'Good day, group',
  'Group rules',
  'Hey (chicken sound)',
  'The girl’s Instagram',
  'Gaspi quote',
  'Let us go!',
  'It got serious',
  'Goal!'
];

const PAGE_SIZE = 24;

module.exports = {
  commands: ['menu2', 'audios', 'menú2', 'memu2', 'menuaudio', 'menuaudios', 'memuaudios', 'memuaudio', 'audio'],

  async run(ctx) {
    const { socket, from, msg, args = [], prefix = '.', footer = '' } = ctx;
    const requestedPage = String(args[0] || '').toLowerCase() === 'page' ? args[1] : args[0];
    const parsedPage = Number.parseInt(requestedPage, 10);
    const pageCount = Math.ceil(AUDIO_ITEMS.length / PAGE_SIZE);
    const page = Number.isFinite(parsedPage) && parsedPage > 0
      ? Math.min(parsedPage, pageCount)
      : 1;
    const start = (page - 1) * PAGE_SIZE;
    const entries = AUDIO_ITEMS.slice(start, start + PAGE_SIZE);

    const lines = [
      'Browse the audio names listed by the source plugin.',
      'This menu is informational; matching audio playback handlers are not included.',
      `Page ${page}/${pageCount} • Items ${start + 1}–${start + entries.length} of ${AUDIO_ITEMS.length}`,
      '',
      ...entries.map((name, index) => `${start + index + 1}. ${name}`),
      '',
      page < pageCount ? `Next page: ${prefix}audios ${page + 1}` : 'End of catalog.'
    ];

    await socket.sendMessage(from, {
      text: redDragon('AUDIO MENU', lines, footer)
    }, msg ? { quoted: msg } : {});
  }
};
