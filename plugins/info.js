'use strict';

const { loadPlugins } = require('../plugin-loader');
const { redDragon } = require('../lib/response-style');

const HELP = {
  info: ['Show instructions for a command.', '.info <command>', 'Example: .info brat'],
  brat: ['Create a Brat-style green text image.', '.brat <text>', 'Example: .brat RED XMD IS ONLINE'],
  ytcomment: ['Create a mock YouTube-style comment image. It is not posted to YouTube.', '.ytcomment <name> | <comment>', '.ytcomment RedDragon | This bot is amazing!'],
  tovideo: ['Convert a replied-to video into MP4 format.', 'Reply to a video and send .tovideo', 'Input limit: 20 MB. Output limit: 64 MB.'],
  dice: ['Roll a random dice.', '.dice [sides]', 'Example: .dice 20 (2 to 100 sides)'],
  flip: ['Flip a virtual coin.', '.flip', 'Returns Heads or Tails.'],
  choose: ['Pick one option at random.', '.choose <option 1> | <option 2> | ...', 'Example: .choose Pizza | Burger | KFC'],
  password: ['Generate a random password locally.', '.password <length>', 'Example: .password 20 (8 to 64 characters)'],
  hash: ['Create a SHA-256 hash from text.', '.hash <text>', 'Example: .hash RED XMD'],
  base64: ['Encode text or decode Base64.', '.base64 encode <text> or .base64 decode <base64>', 'Example: .base64 encode RED XMD'],
  uuid: ['Generate a random UUID version 4.', '.uuid', 'Creates a UUID locally.'],
  json: ['Validate and pretty-print JSON.', '.json <JSON text>', 'Example: .json {"name":"RedDragon"}'],
  urlencode: ['Encode or decode URL text.', '.urlencode encode <text> or .urlencode decode <encoded text>', 'Example: .urlencode encode hello world'],
  rot13: ['Apply the ROT13 letter substitution.', '.rot13 <text>', 'Run it again to reverse the result.'],
  binary: ['Convert text to 8-bit binary or binary back to text.', '.binary encode <text> or .binary decode <8-bit groups>', 'Example: .binary encode Hello'],
  timestamp: ['Convert a Unix timestamp to UTC and ISO dates.', '.timestamp <seconds or milliseconds>', 'Example: .timestamp 1735689600'],
  percentage: ['Calculate a percentage or find what percentage one number is of another.', '.percentage 15% of 200 or .percentage of 30 150', 'Examples return 30 or 20%.'],
  wordcount: ['Count words, characters, sentences and lines.', '.wordcount <text>', 'Example: .wordcount RedDragon is online!'],
  color: ['Convert HEX or RGB color values and show HSL.', '.color <HEX or RGB>', 'Examples: .color #12ABEF or .color rgb(18,171,239)'],
  random: ['Generate a cryptographically random whole number in a range.', '.random <minimum> <maximum>', 'Example: .random 1 100'],
  quote: ['Send a random original RedDragon motivational quote.', '.quote', 'Quotes are stored locally.'],
  textreverse: ['Reverse the order of characters in text.', '.textreverse <text>', 'Example: .textreverse RED XMD'],
  uppercase: ['Convert text to uppercase.', '.uppercase <text>', 'Example: .uppercase hello red dragon'],
  lowercase: ['Convert text to lowercase.', '.lowercase <text>', 'Example: .lowercase HELLO RED DRAGON'],
  titlecase: ['Capitalize the first letter of each word.', '.titlecase <text>', 'Example: .titlecase red dragon bot'],
  sentencecase: ['Capitalize the beginning of sentences.', '.sentencecase <text>', 'Example: .sentencecase hello. welcome back!'],
  replace: ['Replace every occurrence of one phrase with another.', '.replace <old> | <new> | <source text>', 'Example: .replace cat | dog | cat is here'],
  removewords: ['Remove selected words or phrases from text.', '.removewords <word, phrase> | <source text>', 'Example: .removewords bad, ugly | this is bad'],
  repeat: ['Repeat text between 1 and 20 times.', '.repeat <1-20> <text>', 'Example: .repeat 3 RED XMD'],
  sortlist: ['Sort items alphabetically. Separate items with | or new lines.', '.sortlist <item 1> | <item 2> | ...', 'Example: .sortlist banana | apple | cherry'],
  shufflelist: ['Shuffle a list of items randomly.', '.shufflelist <item 1> | <item 2> | ...', 'Example: .shufflelist red | blue | green'],
  dedupe: ['Remove duplicate items from a list.', '.dedupe <item 1> | <item 2> | ...', 'Example: .dedupe apple | pear | apple'],
  wrap: ['Wrap text into lines of a chosen width.', '.wrap <10-200 width> <text>', 'Example: .wrap 30 RedDragon makes things cool'],
  extractlinks: ['Extract HTTP and HTTPS links from text.', '.extractlinks <text>', 'Example: .extractlinks Visit https://example.com'],
  extractemails: ['Find email addresses in text.', '.extractemails <text>', 'Example: .extractemails Contact team@example.com'],
  extractnumbers: ['Extract integer and decimal numbers from text.', '.extractnumbers <text>', 'Example: .extractnumbers Order 12 costs 45.50'],
  discount: ['Calculate savings and final price after a discount.', '.discount <price> <percent>', 'Example: .discount 250 15'],
  tip: ['Calculate a tip and split the total between people.', '.tip <bill> <tip percent> [people]', 'Example: .tip 300 10 3'],
  average: ['Calculate the arithmetic mean of a list of numbers.', '.average <number 1> <number 2> ...', 'Example: .average 10 20 30'],
  roman: ['Convert a number to Roman numerals or a Roman numeral to a number.', '.roman <number or Roman numeral>', 'Example: .roman 2026 or .roman MMXXVI'],
  days: ['Calculate the number of days between two dates.', '.days <YYYY-MM-DD> <YYYY-MM-DD>', 'Example: .days 2026-01-01 2026-12-31'],
  palindrome: ['Check whether text reads the same forwards and backwards.', '.palindrome <text>', 'Example: .palindrome Never odd or even'],
  anagram: ['Check whether two phrases contain the same letters.', '.anagram <text 1> | <text 2>', 'Example: .anagram listen | silent'],
  initials: ['Create initials from a name or phrase.', '.initials <name or phrase>', 'Example: .initials Red Dragon WhatsApp Bot'],
  acronym: ['Create an acronym from the first letters of words.', '.acronym <phrase>', 'Example: .acronym National Aeronautics Space Administration'],
  vowelcount: ['Count vowels in text.', '.vowelcount <text>', 'Counts A, E, I, O and U.'],
  consonantcount: ['Count consonants in text.', '.consonantcount <text>', 'Counts letters other than A, E, I, O and U.'],
  reversewords: ['Reverse the order of words in a sentence.', '.reversewords <text>', 'Example: .reversewords Red Dragon is online'],
  wordfrequency: ['Count how often each word appears.', '.wordfrequency <text>', 'Shows the most frequent words first.'],
  longestword: ['Find the longest word in text.', '.longestword <text>', 'Example: .longestword RedDragon is powerful'],
  shortestword: ['Find the shortest word in text.', '.shortestword <text>', 'Example: .shortestword RedDragon is powerful'],
  isprime: ['Check whether a whole number is prime.', '.isprime <number>', 'Example: .isprime 97'],
  factorial: ['Calculate the factorial of a whole number from 0 to 170.', '.factorial <number>', 'Example: .factorial 5 returns 120.'],
  gcd: ['Calculate the greatest common divisor of integers.', '.gcd <number 1> <number 2> [more]', 'Example: .gcd 24 36'],
  lcm: ['Calculate the least common multiple of integers.', '.lcm <number 1> <number 2> [more]', 'Example: .lcm 4 6'],
  squareroot: ['Calculate the square root of a non-negative number.', '.squareroot <number>', 'Example: .squareroot 144'],
  power: ['Raise a base number to an exponent.', '.power <base> <exponent>', 'Example: .power 2 8 returns 256.'],
  randomteam: ['Shuffle participants into random teams.', '.randomteam <team size> | <name 1>, <name 2>, ...', 'Example: .randomteam 2 | Thalente, Amahle, John, Sam'],
  picknumber: ['Pick one or more unique random numbers from a range.', '.picknumber <minimum> <maximum> [count]', 'Example: .picknumber 1 100 3'],
  hangman: ['Play Hangman by guessing a hidden word one letter at a time.', '.hangman start, .hangman <letter>, .hangman status, or .hangman quit', 'Six wrong guesses are allowed. Game state resets when the bot restarts.'],
  wordguess: ['Play a hidden-word guessing game, one letter at a time.', '.wordguess start, .wordguess <letter>, .wordguess status, or .wordguess quit', 'Six wrong guesses are allowed. Game state resets when the bot restarts.'],
  slug: ['Convert text into a URL-friendly slug.', '.slug <text>', 'Example: .slug Red Dragon WhatsApp Bot'],
  emojify: ['Replace supported words with matching emojis.', '.emojify <text>', 'Example: .emojify I love music and pizza'],
  unemojify: ['Remove emojis from text.', '.unemojify <text>', 'Example: .unemojify Hello 😊🔥'],
  emojicount: ['Count emojis in text and list unique emojis.', '.emojicount <text>', 'Example: .emojicount Hi 😎🔥😎'],
  censor: ['Replace selected words or phrases with asterisks.', '.censor <word, phrase> | <text>', 'Example: .censor secret, bad | This secret is bad'],
  spoiler: ['Wrap text in WhatsApp spoiler markers.', '.spoiler <text>', 'Example: .spoiler The surprise is ready'],
  ascii: ['Encode text as decimal character codes or decode codes.', '.ascii encode <text> or .ascii decode <codes>', 'Example: .ascii encode Hello'],
  hextext: ['Convert text to hexadecimal code points and back.', '.hextext encode <text> or .hextext decode <codes>', 'Example: .hextext encode Hello'],
  octal: ['Convert text to octal code points and back.', '.octal encode <text> or .octal decode <codes>', 'Example: .octal encode Hello'],
  unicode: ['Show Unicode code points for each character.', '.unicode <text>', 'Example: .unicode RED'],
  '8ball': ['Ask the Magic 8-Ball a question.', '.8ball <question>', 'Example: .8ball Will I pass my exam?'],
  joke: ['Send a random clean joke stored locally.', '.joke', 'No API key required.'],
  riddle: ['Send a riddle and its answer.', '.riddle', 'The answer is included in the same reply.'],
  trivia: ['Send a general-knowledge question and answer.', '.trivia', 'The answer is included in the same reply.'],
  fact: ['Send a random interesting fact.', '.fact', 'Facts are stored locally.'],
  compliment: ['Send a positive, friendly compliment.', '.compliment', 'Compliments are stored locally.'],
  roast: ['Send a light, harmless roast.', '.roast', 'Playful jokes only.'],
  fortune: ['Send a random positive fortune.', '.fortune', 'Fortunes are stored locally.'],
  countdown: ['Calculate time remaining until a date or date/time.', '.countdown <YYYY-MM-DD or ISO date/time>', 'Example: .countdown 2027-01-01'],
  stopwatch: ['Run a per-user stopwatch in memory.', '.stopwatch start|stop|status|reset', 'Example: .stopwatch start. Stopwatch data resets if the bot restarts.'],
  caseflip: ["Switch uppercase letters to lowercase and lowercase letters to uppercase.",".caseflip <text>","Example: .caseflip RedDragon"],
  alternatingcase: ["Convert letters into alternating uppercase and lowercase.",".alternatingcase <text>","Example: .alternatingcase red dragon"],
  emojiinfo: ["Show emojis found in text and their Unicode code points.",".emojiinfo <text>","Example: .emojiinfo Hello 🔥"],
  paragraphcount: ["Count paragraphs separated by blank lines.",".paragraphcount <text>","Separate paragraphs with a blank line in your message."],
  removeaccents: ["Remove accent marks from letters.",".removeaccents <text>","Example: .removeaccents café déjà vu"],
  duplicatewords: ["Find words repeated in a piece of text.",".duplicatewords <text>","Example: .duplicatewords red dragon red"],
  uniqueletters: ["List each distinct letter used in text.",".uniqueletters <text>","Example: .uniqueletters banana"],
  wordlength: ["Show the character length of each word.",".wordlength <text>","Example: .wordlength Red Dragon"],
  textcompare: ["Compare two texts for exact and case-insensitive equality.",".textcompare <text 1> | <text 2>","Example: .textcompare Hello | hello"],
  textclean: ["Remove invisible characters and clean excess spaces.",".textclean <text>","Example: .textclean Hello     RedDragon"],
  mirror: ["Reverse text and convert supported letters to mirrored forms.",".mirror <text>","Example: .mirror RED DRAGON"],
  removevowels: ["Remove A, E, I, O and U from text.",".removevowels <text>","Example: .removevowels RedDragon"],
  keepvowels: ["Keep only A, E, I, O and U from text.",".keepvowels <text>","Example: .keepvowels RedDragon"],
  simpleinterest: ["Calculate simple interest and the final amount.",".simpleinterest <principal> <annual rate %> <years>","Example: .simpleinterest 1000 10 2"],
  compoundinterest: ["Calculate compound interest with optional compounding frequency.",".compoundinterest <principal> <annual rate %> <years> [periods/year]","Example: .compoundinterest 1000 10 2 12"],
  splitbill: ["Split a bill equally between people.",".splitbill <bill amount> <people>","Example: .splitbill 450 3"],
  fuelcost: ["Estimate fuel required and its cost for a trip.",".fuelcost <distance km> <L/100km> <price per litre>","Example: .fuelcost 250 7.5 24.50"],
  workhours: ["Calculate duration between two 24-hour times, including overnight shifts.",".workhours <HH:MM start> <HH:MM end>","Example: .workhours 18:00 02:30"],
  salarycalc: ["Estimate gross pay from hours worked and hourly rate.",".salarycalc <hours> <hourly rate>","Example: .salarycalc 40 35"],
  vatcalc: ["Calculate VAT and the total including VAT. Default rate is 15%.",".vatcalc <amount> [VAT rate %]","Example: .vatcalc 1000 or .vatcalc 1000 15"],
  guessnumber: ["Play a number guessing game from 1 to 100.",".guessnumber [start] or .guessnumber <guess>","Example: .guessnumber start, then .guessnumber 50"],
  mathquiz: ["Start a multiple-choice quiz, then submit your answer.",".mathquiz to start; .mathquiz <answer> to answer","Game state resets when the bot restarts."],
  quickquiz: ["Start a short general-knowledge quiz, then submit your answer.",".quickquiz to start; .quickquiz <answer> to answer","Game state resets when the bot restarts."],
  unslugify: ["Convert a URL slug into readable words.",".unslugify <slug>","Example: .unslugify red-dragon-whatsapp-bot"],
  caesar: ["Encrypt or decrypt text using a Caesar shift from 0 to 25.",".caesar encode|decode <shift> <text>","Example: .caesar encode 3 RED DRAGON"],
  atbash: ["Encode or decode text using the Atbash letter substitution.",".atbash <text>","Run it again to reverse the transformation."],
  htmlencode: ["Convert HTML-sensitive characters into safe HTML entities.",".htmlencode <text>","Example: .htmlencode Red & Dragon"],
  htmldecode: ["Decode common named and numeric HTML entities.",".htmldecode <entities>","Example: .htmldecode Tom &amp; Jerry"],
  base32encode: ["Encode text as Base32.",".base32encode <text>","Example: .base32encode RedDragon"],
  base32decode: ["Decode Base32 text.",".base32decode <Base32>","Example: .base32decode KRSXG5A="],
  urlparse: ["Inspect the components of an absolute HTTP or HTTPS URL.",".urlparse <URL>","Example: .urlparse https://example.com/path?q=1"],
  queryencode: ["Percent-encode text for a URL query value.",".queryencode <text>","Example: .queryencode hello world & friends"],
  querydecode: ["Decode percent-encoded URL query text.",".querydecode <encoded text>","Example: .querydecode hello%20world"],
  utf8bytes: ["Count UTF-8 bytes and compare character/code-unit counts.",".utf8bytes <text>","Example: .utf8bytes Hello 🌍"],
  lettercount: ["Count letters while excluding spaces, digits and symbols.",".lettercount <text>","Example: .lettercount Red Dragon 2026!"],
  wordposition: ["List words in order with their position numbers.",".wordposition <sentence>","Example: .wordposition Red Dragon is online"],
  findword: ["Find a word or phrase and list its occurrence positions.",".findword <word> | <text>","Example: .findword dragon | Red Dragon and Dragon Bot"],
  removeblanklines: ["Remove empty or whitespace-only lines from text.",".removeblanklines <text>","Paste text with line breaks after the command."],
  numberwords: ["Write a whole number in English words.",".numberwords <whole number>","Example: .numberwords 12504"],
  ordinal: ["Convert an integer into ordinal form.",".ordinal <integer>","Example: .ordinal 21 returns 21st"],
  numberbase: ["Convert an integer between bases 2 to 36.",".numberbase <integer> <from base> <to base>","Example: .numberbase FF 16 2"],
  decimalbinary: ["Convert a decimal integer into binary.",".decimalbinary <integer>","Example: .decimalbinary 42 returns 101010"],
  decimalhex: ["Convert a decimal integer into hexadecimal.",".decimalhex <integer>","Example: .decimalhex 255 returns FF"],
  hexdecimal: ["Convert a hexadecimal integer into decimal.",".hexdecimal <hex integer>","Example: .hexdecimal FF returns 255"],
  dateadd: ["Add or subtract days, weeks or months from a date.",".dateadd <YYYY-MM-DD> <amount> <days|weeks|months>","Example: .dateadd 2026-12-20 3 days"],
  loanestimate: ["Estimate fixed monthly loan repayments from amount, annual rate and term.",".loanestimate <amount> <annual rate %> <months>","Example: .loanestimate 10000 12 24. Excludes fees and insurance."],
  tictactoe: ["Play Tic-Tac-Toe against RedDragon. You are X; the bot is O.",".tictactoe start, .tictactoe <1-9>, or .tictactoe quit","Game state resets when the bot restarts."],
};

module.exports = {
  commands: ['info'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer, prefix = '.' } = ctx;
    const requested = String(args[0] || '').toLowerCase().replace(/^\./, '');
    if (!requested) {
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', ['Usage: ' + prefix + 'info <command>', 'Example: ' + prefix + 'info brat', 'Try .info dice, .info base64, or .info tovideo.'], footer) }, { quoted: msg });
      return;
    }
    const plugin = loadPlugins().get(requested);
    if (!plugin) {
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', ['Unknown command: ' + requested, 'Use ' + prefix + 'menu to see available commands.'], footer) }, { quoted: msg });
      return;
    }
    const details = HELP[requested];
    if (!details) {
      const aliases = plugin.commands.filter(alias => alias !== requested);
      await socket.sendMessage(from, { text: redDragon('COMMAND INFO', [
        'Command: ' + prefix + requested,
        'This command is registered in RED XMD.',
        aliases.length ? 'Aliases: ' + aliases.map(alias => prefix + alias).join(', ') : 'No aliases.',
        'Detailed usage has not been added yet.'
      ], footer) }, { quoted: msg });
      return;
    }
    await socket.sendMessage(from, { text: redDragon('COMMAND INFO: ' + requested.toUpperCase(), [
      details[0],
      'Usage: ' + details[1],
      details[2],
      'More commands: ' + prefix + 'menu'
    ], footer) }, { quoted: msg });
  }
};
