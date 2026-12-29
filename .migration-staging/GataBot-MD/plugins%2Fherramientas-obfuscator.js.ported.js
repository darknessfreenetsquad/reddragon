'use strict';

const { redDragon } = require('../lib/response-style');

const MAX_SOURCE_LENGTH = 10000;
const MAX_OUTPUT_LENGTH = 60000;

module.exports = {
  // The original Spanish aliases are retained, with English aliases added.
  commands: ['ofuscar', 'ofuscador', 'obfuscate', 'obfuscator'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const source = (Array.isArray(args) ? args.join(' ') : typeof args === 'string' ? args : '').trim();

    if (!source) {
      await socket.sendMessage(from, {
        text: redDragon('JAVASCRIPT OBFUSCATOR', [`Usage: ${prefix}obfuscate <JavaScript code>`], footer)
      }, { quoted: msg });
      return;
    }

    if (source.length > MAX_SOURCE_LENGTH) {
      await socket.sendMessage(from, {
        text: redDragon('INPUT TOO LARGE', [`The source code limit is ${MAX_SOURCE_LENGTH.toLocaleString()} characters.`], footer)
      }, { quoted: msg });
      return;
    }

    try {
      // Load lazily so the plugin can still load if this optional dependency is not installed.
      const JavaScriptObfuscator = require('javascript-obfuscator');
      const result = JavaScriptObfuscator.obfuscate(source, {
        compact: false,
        controlFlowFlattening: true,
        deadCodeInjection: true,
        simplify: true,
        numbersToExpressions: true
      }).getObfuscatedCode();

      if (!result || result.length > MAX_OUTPUT_LENGTH) {
        await socket.sendMessage(from, {
          text: redDragon('OUTPUT TOO LARGE', ['The obfuscated result exceeds the supported message size. Try shorter source code.'], footer)
        }, { quoted: msg });
        return;
      }

      // Keep the generated code verbatim so formatting or theme markup cannot corrupt it.
      await socket.sendMessage(from, { text: result }, { quoted: msg });
    } catch (error) {
      const missingDependency = error && error.code === 'MODULE_NOT_FOUND';
      const message = missingDependency
        ? 'The optional javascript-obfuscator package is not installed. Install it before enabling this staged plugin.'
        : 'The source could not be obfuscated. Check that it is valid JavaScript and try again.';
      await socket.sendMessage(from, {
        text: redDragon('OBFUSCATION FAILED', [message], footer)
      }, { quoted: msg });
    }
  }
};
