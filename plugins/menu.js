'use strict';

const { loadPlugins } = require('../plugin-loader');
const { getHeader, getActiveThemeName } = require('../lib/theme');
const { getImageUrl } = require('../lib/image-themes');

const CATEGORIES = [
  ['🔐 Security & Developer', ['passwordstrength','passphrase','hashcheck','securekey','uuidcheck','privacycheck','redact','countrycode','androidversion','markdownpreview','htmlstrip','jsondiff','jsonschema','regexreplace','mimetype']],
  ['🎮 New Challenges', ['wordscramble','quizbattle','reactiontest','numberbattle','emojiquiz','memorychallenge','riddlebattle']],
  ['⚡ Electrical Engineering', ["capacitorseries","capacitorparallel","capacitivereactance","inductivereactance","impedance","powerfactor","singlephasepower","threephasepower","transformerratio","transformerprimary","transformersecondary","frequencyperiod","angularfrequency","rmsvoltage","rmscurrent","peakvoltage","peakcurrent","energyjoules","wattstojoules","conductance","ohmslaw","voltagecalc","currentcalc","resistancecalc","electricpower","resistorcode","resistorvalue","seriesresistance","parallelresistance","kwhcost","voltagedivider","currentdivider","rctimeconstant","rltimeconstant","resonancefreq","resonancecheck","bandwidth","qualityfactor","capacitorcharge","capacitorenergy","kirchhoffvoltage","kirchhoffcurrent","motorspeed","motorslip","motorefficiency","motortorque","batteryruntime","batterieseries","batteriesparallel","ledresistor" ]],
  ['📚 Study & Education', ['gradecalc','marksneeded','gpa','attendance','studyplan','examplanner','timetable','flashcard','flashquiz','quizscore']],
  ['🌐 Website & Network', ['headers','metatags','ogpreview','sitemap','redirectcheck','favicon','emailcheck','mxlookup','ipv4validate','ipv6validate']],
  ['🎨 QR & Colour Studio', ['qrtext','wifiqr','vcardqr','colorhex','hexrgb','rgbhex','colorpalette','gradient','contrast']],
  ['📖 Language & Fun', ['define','synonyms','antonyms','rhymes','syllables','spellcheck','tonguetwister','wouldyourather','randomname','slogan']],
  ['⬇️ Downloaders', ['download','movie','movies','clip','vlipsy','ytsearch','ytv1','tiktoksearch','ttsearch','mediafire','mediafiredl','dlmediafire','gitclone','clonerepo','repoclonar','threads','thread','threaddl']],
  ['🌐 Social Media', ['fb','facebook','instagram','ig','tiktok','tt','twitter','tw','pinterest','pin','tiktokstalk','ttstalk']],
  ['🎵 Music & Audio', ['play','music','audius','soundcloud','jamendo','spotify','applemusic']],
  ['🎬 Netflix', ['netflix']],
  ['🎬 Anime', ['animeinfo','anime2','waifu']],
  ['🔧 Other Tools', ['morse','morce','hd','remini','enhance','horario','worldtime','timezones','getbio','get-bio','inspect','superinspect','tts','google','googlef','wikipedia','wiki','lyrics','qrcode','qr','calc','calculator','translate','translat','speedtest','testspeed','drivefolder','spotifysearch','lyricsgoogle','googlelyrics','tinyurl','short','acortar','ssweb','ss','readmore','leermas','cekresolution','cekreso','qualityimg','bininfo','binlookup','githubstalk','ghstalk','toimg','sticker2img','tovn','toptt','tovoice','audioeffect','bass','deep','nightcore','slow','fast','reverse','robot','blown','smooth','tupai','password','hash','base64','uuid','json','urlencode','rot13','binary','timestamp','percentage','wordcount','color','random','quote','info','textreverse','uppercase','lowercase','titlecase','sentencecase','replace','removewords','repeat','sortlist','shufflelist','dedupe','wrap','extractlinks','extractemails','extractnumbers','discount','tip','average','roman','days','palindrome','anagram','initials','acronym','vowelcount','consonantcount','reversewords','wordfrequency','longestword','shortestword','isprime','factorial','gcd','lcm','squareroot','power','randomteam','picknumber','hangman','wordguess','slug','emojify','unemojify','emojicount','censor','spoiler','ascii','hextext','octal','unicode','8ball','joke','riddle','trivia','fact','compliment','roast','fortune','countdown','stopwatch','caseflip','alternatingcase','emojiinfo','paragraphcount','removeaccents','duplicatewords','uniqueletters','wordlength','textcompare','textclean','mirror','removevowels','keepvowels','simpleinterest','compoundinterest','splitbill','fuelcost','workhours','salarycalc','vatcalc','guessnumber','mathquiz','quickquiz','unslugify','caesar','atbash','htmlencode','htmldecode','base32encode','base32decode','urlparse','utf8bytes','lettercount','wordposition','findword','removeblanklines','numberwords','ordinal','numberbase','decimalbinary','decimalhex','hexdecimal','dateadd','loanestimate','tictactoe','dnslookup','domaininfo','iplookup','ipcalc','whois','sslcheck','httpstatus','useragent','portcheck','robots','yamljson','jsonyaml','xmljson','jsonxml','jsbeautify','jsminify','cssbeautify','cssminify','regex','jwtdecode','todo','note','remind','pomodoro','habit','checklist','dailyquote','randomfact','moviequote','tvinfo','episodeinfo','characterinfo','bookinfo','authorinfo','mangainfo','gameinfo','gamerandom','animequote','timezone','worldclock','bmi','bmr','caloriecalc','unitprice','savingsgoal','sudoku','memorygame']],
  ['🖼️ Cards & Images', ['resize','imgresize','fullpp','fullppgroup','groupfullpp','wallpaper','wp','brat','ytcomment']],
  ['🔧 Utilities', ['weather','country','jid','vv','converctor','converter','tourl','to-doc','to-music','to-sticker','tovideo','tgstickers','update']],
  ['😄 Fun & Games', ['truth','dare','rps','afk','start','next','leave','dice','flip','choose']],
  ['🕌 Religion', ['bible']],
  ['👥 Group', ['add','kick','kickall','promote','demote','groupstatus','mute','open','adddescription','addstgroup','addstchannel','tagadmins','hidetag','staff','warn','unwarn','warnlist','warnreset','badwordadd']],
  ['📊 Bot Info', ['alive','ping','mode','imagetheme','setimage','statusview']],
  ['👑 Owner', ['owner','sudo']],
  ['🔧 Other', ['age','agecalculator','calcage','verse','scripture','kjv','channelid','chatid','uptime','countryinfo','groupinfo','group-info','img','linkgc','grouplink','gclink','help','poll','antidelete','antilink','resizeimg','song','style','font','textstyle','styler','tagall','everyone','tagme','tag','texttospeech','viewonce','vo','once','rvo','forecast']]
];

function getAvailableCategories() {
  const available = new Set(loadPlugins().keys());
  const seen = new Set();
  return CATEGORIES.map(([name, commands]) => ({
    name,
    commands: commands.filter(command => available.has(command) && !seen.has(command) && seen.add(command))
  })).filter(category => category.commands.length);
}

async function sendMenu(socket, jid, ctx) {
  const prefix = ctx.prefix || '.';
  const categories = getAvailableCategories();
  const lines = [
    'RED XMD MENU',
    'ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs',
    'ᴍᴀᴋᴇ ᴛʜɪɴɢs ᴄᴏᴏʟ',
    '🎨 IMAGE THEME: ' + getActiveThemeName(),
    '',
    ...getHeader(prefix),
    ''
  ];

  for (const category of categories) {
    lines.push('╭─「 ' + category.name + ' 」');
    for (const command of category.commands) lines.push('┃  ⌬ ─· `' + prefix + command + '`');
    lines.push('╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯');
    lines.push('');
  }

  lines.push('╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╮');
  lines.push('┃  💡 `' + prefix + 'info <command>`');
  lines.push('┃  © ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs');
  lines.push('╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯');
  lines.push('╰─ׁ━❍─↻𝙍𝙀𝘿 𝙓𝙈𝘿↺─❍━╯');
  lines.push('');
  lines.push('🔗 Pair WhatsApp: https://panel.reddragonrsa.com/pair');
  lines.push('© ʀᴇᴅ ᴅʀᴀɢᴏɴ ᴅғs');

  const menuImage = getImageUrl('menu');
  const message = {
    caption: lines.join('\n'),
    footer: 'RED XMD',
    contextInfo: ctx.sender ? { mentionedJid: [ctx.sender] } : undefined
  };

  if (menuImage) {
    message.image = { url: menuImage };
  } else {
    message.text = message.caption;
    delete message.caption;
  }

  await socket.sendMessage(jid, message, { quoted: ctx.msg });
}

module.exports = {
  commands: ['menu', 'help', 'list'],
  getCategories: getAvailableCategories,
  async run(ctx) {
    return sendMenu(ctx.socket, ctx.from, ctx);
  }
};
