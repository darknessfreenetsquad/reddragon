'use strict';

const ENCODE = {
  a:'•-',b:'-•••',c:'-•-•',d:'-••',e:'•',f:'••-•',g:'--•',h:'••••',i:'••',j:'•---',
  k:'-•-',l:'•-••',m:'--',n:'-•',o:'---',p:'•--•',q:'--•-',r:'•-•',s:'•••',t:'-',
  u:'••-',v:'•••-',w:'•--',x:'-••-',y:'-•--',z:'--••',
  0:'-----',1:'•----',2:'••---',3:'•••--',4:'••••-',5:'•••••',6:'-••••',7:'--•••',8:'---••',9:'----•',
  '?':'••--••','!':'-•-•--','.':'•-•-•- ', ',':'--••--',';':'-•-•-•',':':'---•••','+':'•-•-•','-':'-••••-','/':'-••-•','=':'-•••-'
};
const DECODE = Object.fromEntries(Object.entries(ENCODE).map(([k,v]) => [v.trim(), k]));
module.exports = {
  commands: ['morse','morce'],
  async run(ctx) {
    const { socket, from, msg, args = [], text = '', command, footer } = ctx;
    const mode = String(args[0] || '').toLowerCase();
    const body = String(text).replace(/^\S+\s*/, '').trim();
    let output;
    if (!body) {
      output = 'Usage:\n.morse encode Hello world\n.morse decode •••• • •-•• •-•• --- / •-- --- •-• •-•• -••';
    } else if (['encode','codificar','enc'].includes(mode)) {
      output = [...body.toLowerCase()].map(ch => ch === ' ' ? '/' : (ENCODE[ch] || ch)).join(' ');
    } else if (['decode','decodificar','dec'].includes(mode)) {
      output = body.replace(/[.]/g,'•').trim().split(/\s+/).map(token => token === '/' ? ' ' : (DECODE[token] || token)).join('').replace(/ {2,}/g,' ');
    } else {
      output = 'Choose encode or decode.\n.morse encode Hello\n.morse decode •••• • •-•• •-•• ---';
    }
    await socket.sendMessage(from, { text: '╭─「 MORSE CODE 」\n' + output + (footer ? '\n\n' + footer : '') }, { quoted: msg });
  }
};
