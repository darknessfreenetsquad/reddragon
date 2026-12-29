'use strict';

const { redDragon } = require('../lib/response-style');

// This plugin documents available commands; it does not execute them.
const MENUS = {
  audioefectomenu: {
    title: 'Audio effects',
    lines: [
      'bass', 'blown', 'deep', 'earrape', 'fast', 'fat', 'nightcore',
      'reverse', 'robot', 'slow', 'smooth', 'tupai'
    ]
  },
  buscarmenu: {
    title: 'Search',
    lines: [
      'animeinfo <text>', 'mangainfo <text>', 'ia / chatgpt <text>', 'iavoz',
      'dalle / ia2 <text>', 'google <text>', 'letra / lirik <text>',
      'ytsearch / yts <text>', 'spotifysearch', 'wiki / wikipedia <text>'
    ]
  },
  convertidormenu: {
    title: 'Converters',
    lines: [
      'toimg / img / jpg <sticker>', 'tomp3 / mp3 <video or voice note>',
      'tovn / vn <video or audio>', 'tovideo <audio>',
      'tourl <video or image>', 'toenlace <video, image, or audio>',
      'tts es <text>'
    ]
  },
  descargasmenu: {
    title: 'Downloads',
    lines: [
      'imagen / image <text>', 'pinterest / dlpinterest <text>',
      'wallpaper / wp <text>', 'play / play2 <text or link>',
      'play.1 <text or link>', 'play.2 <text or link>', 'ytmp3 / yta <link>',
      'ytmp4 / ytv <link>', 'playdoc / play3 <text or link>',
      'play4 / playdoc2 <text or link>', 'pdocaudio / ytadoc <link>',
      'pdocvideo / ytvdoc <link>', 'tw / twdl / twitter <link>',
      'spotify / music <text>', 'facebook / fb <link>',
      'instagram <video or image link>', 'verig / igstalk <username>',
      'ighistoria / igstory <username>', 'tiktok <link>',
      'tiktokfoto / tiktokphoto <username>',
      'vertiktok / tiktokstalk <username>',
      'mediafire / dlmediafire <link>', 'clonarepo / gitclone <link>',
      'clima <country and city>', 'advice', 'frase', 'phrase2',
      'morse encode <text>', 'morse decode <Morse code>', 'drive / dldrive <link>'
    ]
  },
  juegosmenu: {
    title: 'Games and fun',
    lines: [
      'mates / matemáticas / math', 'ppt <rock : paper : scissors>',
      'tictactoe / ttt <room>', 'deltictactoe / delttt', 'topgays', 'topotakus',
      'toppajer@s', 'topput@s', 'topintegrantes / topintegrante',
      'toplagrasa / topgrasa', 'toppanafrescos / toppanafresco',
      'topshiposters / topshipost', 'toplindos / toplind@s',
      'topfamosos / topfamos@s', 'topparejas / top5parejas', 'gay <@tag>',
      'gay2 <name : @tag>', 'lesbiana <name : @tag>', 'manca <name : @tag>',
      'manco <name : @tag>', 'pajero <name : @tag>', 'pajera <name : @tag>',
      'puto <name : @tag>', 'puta <name : @tag>', 'rata <name : @tag>',
      'love <name : @tag>', 'doxear <name : @tag>', 'doxxeame',
      'pregunta <text>', 'apostar / slot <amount>', 'formarpareja', 'acentijo',
      'cancion', 'adivinaza', 'pelicula', 'dado', 'verdad', 'reto',
      'multijuegos', 'ruleta', 'suerte', 'ruletadelban'
    ]
  },
  grupomenu: {
    title: 'Group administration',
    adminOnly: true,
    lines: [
      'add <phone number>', 'sacar / ban / kick <@tag>',
      'grupo <open : close>', 'group <open : close>',
      'daradmin / promote <@tag>', 'quitar / demote <@tag>',
      'banchat', 'unbanchat', 'banuser <@tag>', 'unbanuser <@tag>',
      'admins <text>', 'invocar <text>', 'hidetag <text>',
      'infogrupo / infogroup', 'grupotiempo / grouptime <amount>',
      'advertencia <@tag>', 'deladvertencia <@tag>', 'delwarn <@tag>',
      'crearvoto / startvoto <text>', 'sivotar / upvote', 'novotar / devote',
      'vervotos / cekvoto', 'delvoto / deletevoto', 'enlace / link',
      'newnombre / nuevonombre <text>', 'newdesc / descripcion <text>',
      'setwelcome / bienvenida <text>', 'setbye / despedida <text>',
      'nuevoenlace / resetlink', 'on', 'off'
    ]
  },
  menugrupo: { aliasOf: 'grupomenu' },
  herramientasmenu: {
    title: 'Tools',
    lines: [
      'afk <reason>', 'acortar <URL>', 'calc <math expression>',
      'del <reply to a bot message>', 'qrcode <text>',
      'readmore <text1|text2>', 'styletext <text>', 'traducir <text>',
      'morse encode <text>', 'morse decode <Morse code>',
      'encuesta / poll <topic>', 'horario'
    ]
  },
  infomenu: {
    title: 'Information',
    lines: [
      'cuentasgatabot / cuentasgb', 'gruposgb / grupos / groupgb',
      'donar / donate', 'listagrupos / grouplist', 'estado / heygata / status',
      'infogata / infobot', 'instalarbot / installbot', 'creadora / owner',
      'velocidad / ping', 'serbot / jadibot', 'serbot --code / jadibot --code',
      'bots / listjadibots', 'detener / stop', 'reporte <text>', 'terms and conditions'
    ]
  },
  makermenu: {
    title: 'Image makers',
    lines: [
      'logos <text effect>', 'simpcard <@tag>', 'ytcomment <text>',
      'itssostupid', 'pixelar', 'blur'
    ]
  },
  menulogos2: {
    title: 'Logo styles',
    lines: [
      'logocorazon <text>', '3dtext <text>', 'angels <text>',
      'batshalloween <text>', 'bear2 <text>', 'boom <text>',
      'graffiticartoon <text>', 'girlgamer <text>', 'firework <text>',
      'gold <text>', 'handlove <text>', 'heartcup <text>',
      'heartflashlight <text>', 'birthdaycake <text>', 'birthdaycake2 <text>',
      'birthdaycake3 <text>', 'facebooksilverplay <text>',
      'facebooksilverplay2 <text>', 'neonsantin <text>', 'womenday <text>',
      'summerysand <text>', 'wetglass <text>', 'mylove <text>',
      'pikachu <text>', 'logochristmas <text>', 'cardchristmas <text>',
      'flowercard <text>'
    ]
  },
  ownermenu: {
    title: 'Owner tools',
    ownerOnly: true,
    lines: [
      'join <link>', 'unete <link>', 'dardiamantes <amount>', 'darxp <amount>',
      'dargatacoins <amount>', 'addprem / userpremium <@tag> <amount>',
      'addprem2 / userpremium2 <@tag> <amount>',
      'addprem3 / userpremium3 <@tag> <amount>',
      'addprem4 / userpremium4 <@tag> <amount>', 'idioma / language <code>',
      'cajafuerte', 'delexp <@tag>', 'delgatacoins <@tag>',
      'deldiamantes <@tag>', 'reiniciar / restart', 'actualizar / update',
      'addprem / +prem <@tag>', 'delprem / -prem <@tag>',
      'listapremium / listprem', 'añadirdiamantes <@tag> <amount>',
      'añadirxp <@tag> <amount>', 'añadirgatacoins <@tag> <amount>'
    ]
  },
  randommenu: {
    title: 'Random images',
    lines: [
      'chica', 'chico', 'cristianoronaldo', 'messi', 'meme', 'meme2', 'itzy',
      'blackpink', 'kpop <blackpink : exo : bts>', 'navidad', 'ppcouple',
      'neko', 'waifu', 'akira', 'akiyama', 'anna', 'asuna',
      'ayuzawa', 'boruto', 'chiho', 'chitoge', 'deidara', 'erza', 'elaina',
      'eba', 'emilia', 'hestia', 'hinata', 'inori', 'isuzu', 'itachi', 'itori',
      'kaga', 'kagura', 'kaori', 'keneki', 'kotori', 'kurumi', 'madara',
      'mikasa', 'miku', 'minato', 'naruto', 'nezuko', 'sagiri', 'sasuke',
      'sakura', 'cosplay'
    ]
  },
  rpgmenu: {
    title: 'Role-playing and economy',
    lines: [
      'botemporal <link> <amount>', 'addbot <link> <amount>',
      'pase premium / pass premium', 'listapremium / listprem',
      'transfer <type amount @tag>', 'dar <type amount @tag>',
      'enviar <type amount @tag>', 'balance', 'cartera / wallet',
      'experiencia / exp', 'top / lb / leaderboard', 'nivel / level / lvl',
      'rol / rango', 'inventario / inventory', 'listaparejas / listship',
      'mipareja / mylove', 'pareja / couple <@tag>', 'aceptar / accept <@tag>',
      'rechazar / decline <@tag>', 'terminar / finish <@tag>',
      'aventura / adventure', 'caza / cazar / hunt', 'pescar / fishing',
      'animales', 'alimentos', 'curar / heal', 'buy', 'sell',
      'verificar / registrar', 'perfil / profile', 'myns',
      'unreg <serial number>', 'minardiamantes / minargemas',
      'minargatacoins / minarcoins', 'minarexperiencia / minarexp',
      'minar / minar2 / minar3', 'reclamar / regalo / claim',
      'cadahora / hourly', 'cadasemana / semanal / weekly',
      'cadames / mes / monthly', 'cofre / abrircofre / coffer',
      'trabajar / work', 'rob / robar', 'crime'
    ]
  },
  stickermenu: {
    title: 'Stickers',
    lines: [
      'sticker / s <image or video>', 'sticker / s <image URL>',
      'emojimix <emoji+emoji>', 'scircle / círculo <image>',
      'semoji / emoji <emoji type>', 'attp <text>', 'attp2 <text>',
      'ttp <text>', 'ttp2 <text>', 'ttp3 <text>', 'ttp4 <text>',
      'ttp5 <text>', 'ttp6 <text>', 'palmaditas / pat <@tag>',
      'bofetada / slap <@tag>', 'besar / kiss <@tag>',
      'alimentar / food <@tag>', 'dado', 'wm <packname|author>',
      'wm <text1|text2>', 'stickermarker <effect; reply to an image>',
      'stickerfilter <effect; reply to an image>', 'cs / cs2'
    ]
  }
};

const commands = [
  'audioefectomenu', 'buscarmenu', 'convertidormenu', 'descargasmenu',
  'juegosmenu', 'grupomenu', 'menugrupo', 'herramientasmenu', 'infomenu',
  'makermenu', 'menulogos2', 'ownermenu', 'randommenu', 'rpgmenu', 'stickermenu'
];

function formatMenu(title, lines, prefix, footer) {
  const content = [
    `Prefix: ${prefix}`,
    '',
    ...lines.map(line => `• ${prefix}${line}`)
  ];
  return redDragon(title, content, footer || '© RED DRAGON DFS');
}

async function run(ctx) {
  const {
    socket, from, msg, args = [], prefix = '.', footer = '', isOwner = false,
    isGroup = false, isGroupAdmin = false, isBotAdmin = false
  } = ctx || {};
  if (!socket || !from) return;

  const requested = String(ctx.command || args[0] || '').toLowerCase();
  let menu = MENUS[requested];
  if (!menu) return;

  if (menu.aliasOf) {
    menu = MENUS[menu.aliasOf];
    if (!menu) return;
  }

  if (menu.ownerOnly && !isOwner) {
    const text = redDragon('Access restricted', ['This menu is available to the bot owner only.'], footer);
    return socket.sendMessage(from, { text }, msg ? { quoted: msg } : {});
  }
  if (menu.adminOnly && (!isGroup || !isGroupAdmin || !isBotAdmin)) {
    const text = redDragon('Access restricted', ['Group administration menus require a group where you are an administrator and the bot is an administrator.'], footer);
    return socket.sendMessage(from, { text }, msg ? { quoted: msg } : {});
  }

  const text = formatMenu(menu.title, menu.lines, String(prefix || '.'), footer);
  return socket.sendMessage(from, { text }, msg ? { quoted: msg } : {});
}

module.exports = { commands, async run(ctx) { return run(ctx); } };
