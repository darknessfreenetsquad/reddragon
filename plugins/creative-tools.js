'use strict';
const crypto = require('crypto');
const { redDragon } = require('../lib/response-style');
const commands = ['slug','emojify','unemojify','emojicount','censor','spoiler','ascii','hextext','octal','unicode','8ball','joke','riddle','trivia','fact','compliment','roast','fortune','countdown','stopwatch'];
const pools = {
 joke:['Why did the developer go broke? Because they used up all their cache.','Why do JavaScript developers wear glasses? Because they do not C#.','I told my computer I needed a break. It said it would go to sleep.','Why was the math book sad? It had too many problems.'],
 riddle:[['What has keys but cannot open locks?','A piano.'],['What gets wetter the more it dries?','A towel.'],['What has a face and two hands but no arms or legs?','A clock.'],['What must be broken before you can use it?','An egg.']],
 trivia:[['Which planet is known as the Red Planet?','Mars.'],['What is the largest ocean on Earth?','The Pacific Ocean.'],['How many sides does a hexagon have?','Six.'],['Which animal is the largest mammal?','The blue whale.']],
 fact:['Octopuses have three hearts.','A day on Venus is longer than its year.','Honey can remain edible for an extremely long time when properly sealed.','The Eiffel Tower can become slightly taller in hot weather.'],
 compliment:['Your effort matters, even when nobody sees it.','You bring a perspective nobody else can copy.','You are learning and improving step by step.','Your kindness can make someone’s day brighter.'],
 roast:['Your Wi-Fi signal has more commitment than your plans.','You bring loading-screen energy to a one-click task.','Your alarm clock has stopped believing in you.','You are not slow. You are running on scenic mode.'],
 fortune:['A useful opportunity may arrive through a conversation.','Small steps today can open a bigger door tomorrow.','Stay curious. The answer is closer than you think.','A fresh start is available whenever you choose.']
};
const emojiWords={love:'❤️',happy:'😊',sad:'😢',fire:'🔥',cool:'😎',good:'👍',yes:'✅',no:'❌',money:'💰',music:'🎵',party:'🎉',laugh:'😂',wow:'😮',star:'⭐',heart:'💖',food:'🍔',pizza:'🍕',dog:'🐶',cat:'🐱',sun:'☀️',moon:'🌙',school:'🏫',phone:'📱',computer:'💻',friend:'🤝',family:'👨‍👩‍👧‍👦',dragon:'🐉',red:'🔴'};
const watches=new Map();
const pick=a=>a[crypto.randomInt(0,a.length)];
const key=ctx=>String(ctx.sender||ctx.from||'unknown');
function validDate(s){const d=new Date(s);if(!s||!Number.isFinite(d.getTime()))throw Error('Use a valid date, e.g. .countdown 2027-01-01');return d;}
module.exports={commands,async run(ctx){
 const {socket,from,msg,command,args=[],footer,prefix='.'}=ctx,raw=args.join(' ').trim();
 const send=(title,lines)=>socket.sendMessage(from,{text:redDragon(title,lines,footer)},{quoted:msg});
 try{
  if(command==='slug'){if(!raw)throw Error('Usage: .slug <text>');return send('URL SLUG',[raw.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'No letters or numbers found.']);}
  if(command==='emojify'){if(!raw)throw Error('Usage: .emojify <text>');return send('EMOJIFIED TEXT',[raw.replace(/\b[a-z]+\b/gi,w=>emojiWords[w.toLowerCase()]||w).slice(0,3500)]);}
  if(command==='unemojify'||command==='emojicount'){
   if(!raw)throw Error('Usage: .'+command+' <text>');
   const re=/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu, found=raw.match(re)||[];
   if(command==='emojicount')return send('EMOJI COUNT',['Emojis found: '+found.length,found.length?[...new Set(found)].join(' '):'No emojis found.']);
   return send('EMOJI REMOVER',[raw.replace(re,'').replace(/[ \t]{2,}/g,' ').trim()||'No text remains after removing emojis.']);
  }
  if(command==='censor'){
   const p=raw.split('|');if(p.length<2||!p[0].trim())throw Error('Usage: .censor <word, phrase> | <text>');
   const terms=p.shift().split(',').map(x=>x.trim()).filter(Boolean);let value=p.join('|');
   for(const term of terms){const escaped=term.replace(/[.*+?^|()[\]\\$]/g,'\\$&');value=value.replace(new RegExp(escaped,'gi'),m=>'*'.repeat(Math.min(Array.from(m).length,20)));}
   return send('CENSORED TEXT',[value.slice(0,3500)]);
  }
  if(command==='spoiler'){if(!raw)throw Error('Usage: .spoiler <text>');return send('SPOILER TEXT',['||'+raw.slice(0,3000)+'||','Copy and send the spoiler-marked text.']);}
  if(['ascii','hextext','octal'].includes(command)){
   const mode=String(args[0]||'').toLowerCase(),value=args.slice(1).join(' ');if(!['encode','decode'].includes(mode)||!value)throw Error('Usage: .'+command+' encode <text> or .'+command+' decode <codes>');
   const radix=command==='ascii'?10:command==='hextext'?16:8;
   if(mode==='encode')return send(command.toUpperCase()+' ENCODE',[Array.from(value).map(ch=>ch.codePointAt(0).toString(radix).toUpperCase()).join(' ').slice(0,3500)]);
   const tokens=value.trim().split(/[\s,]+/);if(tokens.length>1000||tokens.some(t=>!(radix===16?/^[0-9a-f]+$/i:radix===8?/^[0-7]+$/:/^\d+$/).test(t)))throw Error('Invalid code sequence.');
   const decoded=tokens.map(t=>{const n=parseInt(t,radix);if(!Number.isInteger(n)||n<0||n>0x10FFFF||(n>=0xD800&&n<=0xDFFF))throw Error('Code point out of range.');return String.fromCodePoint(n);}).join('');
   return send(command.toUpperCase()+' DECODE',[decoded.slice(0,3500)]);
  }
  if(command==='unicode'){if(!raw)throw Error('Usage: .unicode <text>');return send('UNICODE CODE POINTS',Array.from(raw).slice(0,100).map(ch=>ch+' = U+'+ch.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')));}
  if(command==='8ball'){if(!raw)throw Error('Ask a question: .8ball <question>');return send('MAGIC 8-BALL 🎱',['Question: '+raw.slice(0,180),pick(['It is certain.','Without a doubt.','Yes, definitely.','Most likely.','The signs point to yes.','Ask again later.','Cannot predict now.','Do not count on it.','My reply is no.','Very doubtful.'])]);}
  if(['joke','fact','compliment','roast','fortune'].includes(command))return send(command.toUpperCase(),[pick(pools[command])]);
  if(command==='riddle'||command==='trivia'){const [q,a]=pick(pools[command]);return send(command.toUpperCase(),['Question: '+q,'Answer: '+a]);}
  if(command==='countdown'){const target=validDate(raw),diff=target.getTime()-Date.now();if(diff<=0)return send('COUNTDOWN',['That date/time has already passed.']);const t=Math.floor(diff/1000),d=Math.floor(t/86400),h=Math.floor(t%86400/3600),m=Math.floor(t%3600/60),s=t%60;return send('COUNTDOWN',['Target: '+target.toISOString(),d+' days, '+h+' hours, '+m+' minutes, '+s+' seconds remaining.']);}
  if(command==='stopwatch'){
   const action=String(args[0]||'status').toLowerCase(),k=key(ctx),w=watches.get(k);
   if(action==='start'){if(w?.startedAt)throw Error('Already running. Use .stopwatch stop.');watches.set(k,{startedAt:Date.now(),elapsed:w?.elapsed||0});return send('STOPWATCH',['Started. Use .stopwatch stop to pause.']);}
   if(action==='stop'){if(!w?.startedAt)throw Error('Not running. Use .stopwatch start.');w.elapsed+=Date.now()-w.startedAt;w.startedAt=null;return send('STOPWATCH',['Paused at '+(w.elapsed/1000).toFixed(2)+' seconds.']);}
   if(action==='reset'){watches.delete(k);return send('STOPWATCH',['Reset to 00:00.00.']);}
   if(action==='status'){if(!w)return send('STOPWATCH',['Not started. Use .stopwatch start.']);const ms=w.elapsed+(w.startedAt?Date.now()-w.startedAt:0),min=Math.floor(ms/60000),sec=Math.floor(ms/1000)%60,cs=Math.floor(ms%1000/10);return send('STOPWATCH',[(w.startedAt?'Running':'Paused')+': '+String(min).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+String(cs).padStart(2,'0')]);}
   throw Error('Use .stopwatch start, stop, status, or reset.');
  }
 }catch(e){return send('TOOL ERROR',[e.message||'Invalid input.']);}
}};
