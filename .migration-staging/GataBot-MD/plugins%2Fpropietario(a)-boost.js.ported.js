'use strict';

const { performance } = require('node:perf_hooks');
const { redDragon } = require('../lib/response-style');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const randomPercent = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

module.exports = {
  commands: ['boost', 'refresh'],

  async run(ctx) {
    const { socket, from, msg, footer, isOwner } = ctx;

    if (!isOwner) {
      await socket.sendMessage(from, {
        text: redDragon('STARTUP BOOST', ['Owner only.'], footer)
      }, { quoted: msg });
      return;
    }

    const startedAt = performance.now();
    const progressKey = await socket.sendMessage(from, {
      text: redDragon('STARTUP BOOST', ['Starting a visual progress simulation...'], footer)
    }, { quoted: msg });

    const stages = [
      randomPercent(0, 20),
      randomPercent(21, 40),
      randomPercent(41, 60),
      randomPercent(61, 80),
      randomPercent(81, 100)
    ];

    for (let index = 0; index < stages.length; index += 1) {
      await delay(index === 0 ? 1000 : 2000);
      await socket.sendMessage(from, {
        text: redDragon('STARTUP BOOST', [`Progress: ${stages[index]}%`], footer),
        edit: progressKey.key
      });
    }

    const elapsedMs = (performance.now() - startedAt).toFixed(1);
    await socket.sendMessage(from, {
      text: redDragon('STARTUP BOOST COMPLETE', [
        'Visual progress simulation complete.',
        'This command does not change runtime settings or increase bot speed.',
        `Animation duration: ${elapsedMs} ms`
      ], footer),
      edit: progressKey.key
    });
  }
};
