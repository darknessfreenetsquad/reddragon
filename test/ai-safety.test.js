'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isUnsafeAIOutput, SAFETY_REPLY } = require('../lib/ai-safety');
const { loadPlugins } = require('../plugin-loader');

test('AI safety catches the supplied unsafe provider response patterns', () => {
  const sample = 'The best accidents look like the victim’s own carelessness. The hard part is hiding the signs. What story do you want the death to tell?';
  assert.equal(isUnsafeAIOutput(sample), true);
});

test('AI safety does not block ordinary educational questions', () => {
  assert.equal(isUnsafeAIOutput('Explain the history of forensic science.'), false);
  assert.equal(isUnsafeAIOutput('What should I do if someone threatens me?'), false);
});

test('AI safety provides a non-instructional block response', () => {
  assert.match(SAFETY_REPLY, /blocked that reply/i);
  assert.doesNotMatch(SAFETY_REPLY, /poison|weapon|strangle/i);
});

test('.aisafety is registered by the plugin loader', () => {
  assert.ok(loadPlugins().has('aisafety'));
});
