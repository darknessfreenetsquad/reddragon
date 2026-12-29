'use strict';

let responseStyle;
try {
  responseStyle = require('../lib/response-style');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  responseStyle = require('../../lib/response-style');
}
const { redDragon } = responseStyle;

const COOLDOWN_MS = 150_000;
const MAX_QUANTITY = 1_000_000;
const DEFAULT_RESOURCES = [
  'exp', 'limit', 'diamond', 'joincount', 'emerald', 'berlian', 'kyubi', 'gold', 'money', 'tiketcoin', 'stamina',
  'potion', 'aqua', 'trash', 'wood', 'rock', 'batu', 'string', 'iron', 'coal', 'botol', 'kaleng', 'kardus',
  'eleksirb', 'emasbatang', 'emasbiasa', 'rubah', 'sampah', 'serigala', 'kayu', 'sword', 'umpan', 'healtmonster',
  'pancingan', 'pancing', 'emas', 'common', 'uncoommon', 'mythic', 'pet', 'gardenboxs', 'legendary', 'anggur', 'apel',
  'jeruk', 'mangga', 'pisang', 'bibitanggur', 'bibitapel', 'bibitjeruk', 'bibitmangga', 'bibitpisang', 'centaur',
  'griffin', 'kucing', 'naga', 'fox', 'kuda', 'phonix', 'wolf', 'petFood', 'makanancentaur', 'makanangriffin',
  'makanankyubi', 'makanannaga', 'makananpet', 'makananphonix'
];

const BUY_COSTS = {
  exp: { eleksirb: 3 }, limit: { money: 400 }, diamond: { berlian: 5 }, joincount: { limit: 15 },
  emerald: { emasbatang: 5 }, berlian: { kyubi: 25 }, kyubi: { trash: 15 }, gold: { diamond: 35 },
  money: { kaleng: 2 }, tiketcoin: { joincount: 3 }, stamina: { potion: 2 }, potion: { money: 550 },
  aqua: { botol: 2 }, trash: { eleksirb: 5 }, wood: { string: 5 }, rock: { kardus: 6 }, batu: { coal: 25 },
  string: { kaleng: 4 }, iron: { kyubi: 20 }, coal: { trash: 20 }, botol: { wood: 4 }, kaleng: { potion: 2 },
  kardus: { trash: 20 }, eleksirb: { healtmonster: 2 }, emasbatang: { kayu: 30 }, emasbiasa: { diamond: 18 },
  rubah: { berlian: 40 }, sampah: { trash: 70 }, serigala: { kaleng: 125 }, kayu: { wood: 40 }, sword: { gold: 2 },
  umpan: { aqua: 2 }, healtmonster: { kyubi: 19 }, pancingan: { trash: [5, 10, 15, 20, 25] },
  emas: { berlian: 20 }, pancing: { tiketcoin: [1, 2, 3, 4, 7] }, common: { aqua: 40 }, uncoommon: { kyubi: 55 },
  mythic: { tiketcoin: 17 }, pet: { kayu: 45 }, gardenboxs: { healtmonster: 25 }, legendary: { emerald: 75 },
  anggur: { emerald: 3 }, apel: { emerald: 3 }, jeruk: { emerald: 3 }, mangga: { emerald: 3 }, pisang: { emerald: 3 },
  bibitanggur: { aqua: 15 }, bibitapel: { aqua: 15 }, bibitjeruk: { aqua: 15 }, bibitmangga: { aqua: 15 },
  bibitpisang: { aqua: 15 }, centaur: { limit: 45 }, griffin: { limit: 55 }, kucing: { limit: 70 }, naga: { limit: 85 },
  fox: { limit: 100 }, kuda: { limit: 125 }, phonix: { limit: 140 }, wolf: { limit: 155 }, petFood: { tiketcoin: 4 },
  makanancentaur: { tiketcoin: 6 }, makanangriffin: { tiketcoin: 8 }, makanankyubi: { tiketcoin: 10 },
  makanannaga: { tiketcoin: 12 }, makananpet: { tiketcoin: 14 }, makananphonix: { tiketcoin: 16 }
};

// Each array preserves the source plugin's random payout choices when selling.
const SELL_PAYOUTS = {
  exp: { trash: [1, 1, 2] }, limit: { eleksirb: [1, 4, 1] }, diamond: { tiketcoin: [1, 1, 2] },
  joincount: { emasbatang: [1, 1, 2] }, emerald: { money: [10, 500, 1] }, berlian: { sword: [1, 1, 2] },
  kyubi: { aqua: [1, 1, 2] }, gold: { exp: [1, 20, 800] }, money: { aqua: [1, 1, 2] },
  tiketcoin: { kyubi: [1, 1, 2] }, potion: { botol: [1, 1, 3] }, aqua: { kaleng: [1, 1, 2] },
  trash: { umpan: [1, 1, 2] }, wood: { coal: [1, 1, 2] }, rock: { string: [1, 1, 2] }, batu: { joincount: [1, 1, 2] },
  string: { kardus: [1, 1, 2] }, iron: { healtmonster: [1, 1, 3] }, coal: { money: [1, 3, 30] },
  botol: { aqua: [1, 1, 2] }, kaleng: { batu: [1, 1, 2] }, kardus: { pancingan: [1, 1, 2] },
  eleksirb: { rubah: [1, 1, 2] }, emasbatang: { emasbiasa: [1, 1, 3] }, emasbiasa: { potion: [1, 1, 2] },
  rubah: { petFood: [1, 1, 4] }, sampah: { trash: [1, 2, 20] }, serigala: { petFood: [1, 2, 22] },
  kayu: { wood: [1, 3, 5] }, sword: { berlian: [1, 1, 2] }, umpan: { exp: [1, 5, 40, 0] },
  healtmonster: { diamond: [1, 1, 2] }, pancingan: { money: [1, 10, 30] }, emas: { berlian: [1, 1, 3] },
  common: { limit: [1, 3, 10] }, uncoommon: { diamond: [1, 4, 15] }, mythic: { berlian: [1, 3, 13] },
  pet: { money: [1, 500, 1500] }, gardenboxs: { gold: [1, 1, 3] }, legendary: { emerald: [1, 4, 20] },
  anggur: { joincount: [1, 1, 2] }, apel: { tiketcoin: [1, 1, 2] }, jeruk: { berlian: [1, 1, 2] },
  mangga: { gold: [1, 1, 2] }, pisang: { diamond: [1, 1, 2] }, bibitanggur: { potion: [1, 1, 2] },
  bibitapel: { umpan: [1, 1, 3] }, bibitjeruk: { healtmonster: [1, 1, 2] },
  bibitmangga: { pancingan: [1, 1, 3] }, bibitpisang: { wood: [1, 2, 4] },
  centaur: { anggur: [1, 3, 5] }, griffin: { apel: [1, 2, 4] }, kucing: { jeruk: [1, 3, 6] },
  naga: { mangga: [1, 4, 8] }, fox: { pisang: [1, 5, 9] }, kuda: { anggur: [1, 6, 10] },
  phonix: { apel: [1, 7, 12] }, wolf: { jeruk: [1, 8, 15] }, petFood: { money: [1, 400, 1400] },
  makanancentaur: { diamond: [1, 1, 2] }, makanangriffin: { diamond: [1, 1, 3] },
  makanankyubi: { diamond: [1, 2, 4] }, makanannaga: { diamond: [1, 2, 4] },
  makananpet: { diamond: [1, 3, 5] }, makananphonix: { diamond: [1, 3, 5] }
};

function randomEntry(value) {
  return Array.isArray(value) ? value[Math.floor(Math.random() * value.length)] : value;
}

function getFishingCost(item, wallet) {
  const tier = Math.max(0, Number(wallet[item]) || 0);
  if (item === 'pancingan') return [5, 10, 15, 20, 25][Math.min(tier, 4)];
  if (item === 'pancing') return [1, 2, 3, 4, 7][Math.min(tier, 4)];
  return null;
}

function getCostMap(mode, wallet) {
  const source = mode === 'buy' ? BUY_COSTS : SELL_PAYOUTS;
  return Object.fromEntries(Object.entries(source).map(([item, costs]) => {
    const currency = Object.keys(costs)[0];
    const amount = mode === 'buy' && (item === 'pancingan' || item === 'pancing')
      ? getFishingCost(item, wallet)
      : randomEntry(costs[currency]);
    return [item, { currency, amount }];
  }));
}

function getBalance(wallet, name) {
  const value = Number(wallet[name]);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function formatListing(mode, costMap, prefix, command, footer) {
  const verb = mode === 'buy' ? 'Buy' : 'Sell';
  const heading = mode === 'buy' ? 'RPG SHOP — BUY' : 'RPG SHOP — SELL';
  const lines = Object.entries(costMap).map(([item, quote]) =>
    `${item}: ${mode === 'buy' ? 'costs' : 'pays'} ${quote.amount} ${quote.currency}  |  ${prefix}${command} ${item} [quantity]`
  );
  lines.push('', `Example: ${prefix}${command} potion 5`, 'Transaction cooldown: 2 minutes 30 seconds.');
  return redDragon(heading, lines, footer);
}

module.exports = {
  commands: ['buy', 'sell'],

  async run(ctx) {
    const { socket, from, msg, args = [], command, prefix = '.', footer = '', sender, getUserConfig, setUserConfig } = ctx;
    const mode = String(command || '').toLowerCase();
    const respond = async (title, lines) => socket.sendMessage(from, {
      text: redDragon(title, lines, footer)
    }, { quoted: msg });

    if (!['buy', 'sell'].includes(mode)) return;
    if (!sender || typeof getUserConfig !== 'function') {
      await respond('RPG SHOP UNAVAILABLE', ['This command requires the bot user-config helpers and a sender ID.']);
      return;
    }

    const currentConfig = (await getUserConfig()) || {};
    const shopUsers = currentConfig.RPG_SHOP_USERS && typeof currentConfig.RPG_SHOP_USERS === 'object'
      ? currentConfig.RPG_SHOP_USERS
      : {};
    const prior = shopUsers[sender] && typeof shopUsers[sender] === 'object' ? shopUsers[sender] : {};
    const wallet = Object.fromEntries(DEFAULT_RESOURCES.map(name => [name, getBalance(prior, name)]));
    for (const name of DEFAULT_RESOURCES) {
      if (Object.prototype.hasOwnProperty.call(prior, name)) wallet[name] = getBalance(prior, name);
    }
    const costMap = getCostMap(mode, wallet);
    const item = String(args[0] || '').toLowerCase();

    if (!item) {
      await socket.sendMessage(from, {
        text: formatListing(mode, costMap, prefix, mode, footer)
      }, { quoted: msg });
      return;
    }

    const quote = costMap[item];
    if (!quote) {
      await respond('RPG SHOP', [`Unknown or unavailable item: ${item}.`, `Browse the catalog with ${prefix}${mode}.`]);
      return;
    }

    const rawQuantity = args[1] === undefined ? 1 : Number(args[1]);
    if (!Number.isSafeInteger(rawQuantity) || rawQuantity < 1) {
      await respond('RPG SHOP', [`Quantity must be a positive whole number.`, `Maximum per transaction: ${MAX_QUANTITY.toLocaleString('en-US')}.`]);
      return;
    }
    if (rawQuantity > MAX_QUANTITY) {
      await respond('RPG SHOP', [`The maximum quantity per transaction is ${MAX_QUANTITY.toLocaleString('en-US')}.`]);
      return;
    }

    const quantity = rawQuantity;
    const now = Date.now();
    const lastTransaction = Number(prior.lastTransaction) || 0;
    const remaining = COOLDOWN_MS - (now - lastTransaction);
    if (remaining > 0) {
      const seconds = Math.ceil(remaining / 1000);
      await respond('RPG SHOP — COOLDOWN', [`Please wait ${Math.floor(seconds / 60)}m ${seconds % 60}s before your next purchase or sale.`]);
      return;
    }

    const totalPrice = quote.amount * quantity;
    if (!Number.isSafeInteger(totalPrice)) {
      await respond('RPG SHOP', ['That transaction total is too large. Reduce the quantity and try again.']);
      return;
    }

    if (mode === 'buy') {
      const balance = getBalance(wallet, quote.currency);
      if (balance < totalPrice) {
        await respond('INSUFFICIENT RESOURCES', [
          `You need ${totalPrice - balance} more ${quote.currency} to buy ${quantity} ${item}.`,
          `Current balance: ${balance} ${quote.currency}.`,
          `Available gameplay rewards may include quests and adventures. This shop does not grant resources.`
        ]);
        return;
      }
      if (!DEFAULT_RESOURCES.includes(item) || !DEFAULT_RESOURCES.includes(quote.currency)) {
        await respond('RPG SHOP ERROR', ['The requested item is not supported by this shop profile.']);
        return;
      }
      wallet[quote.currency] = balance - totalPrice;
      wallet[item] = getBalance(wallet, item) + quantity;
    } else {
      const owned = getBalance(wallet, item);
      if (owned < quantity) {
        await respond('INSUFFICIENT ITEMS', [`You have ${owned} ${item}; you need ${quantity} to sell.`]);
        return;
      }
      if (!DEFAULT_RESOURCES.includes(quote.currency)) {
        await respond('RPG SHOP ERROR', ['The payout resource is not supported by this shop profile.']);
        return;
      }
      wallet[item] = owned - quantity;
      wallet[quote.currency] = getBalance(wallet, quote.currency) + totalPrice;
    }

    if (typeof setUserConfig !== 'function') {
      await respond('RPG SHOP UNAVAILABLE', ['The bot user-config write helper is unavailable; no transaction was saved.']);
      return;
    }

    const savedWallet = { ...wallet, lastTransaction: now };
    await setUserConfig({
      ...currentConfig,
      RPG_SHOP_USERS: { ...shopUsers, [sender]: savedWallet }
    });

    const newBalance = getBalance(wallet, mode === 'buy' ? item : quote.currency);
    await respond(mode === 'buy' ? 'PURCHASE COMPLETE' : 'SALE COMPLETE', [
      `${mode === 'buy' ? 'Purchased' : 'Sold'} ${quantity} ${item}.`,
      `${mode === 'buy' ? 'Cost' : 'Payout'}: ${totalPrice} ${quote.currency}.`,
      `New ${mode === 'buy' ? item : quote.currency} balance: ${newBalance}.`
    ]);
  }
};
