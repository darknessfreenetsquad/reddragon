'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPlugins } = require('../plugin-loader');

test('active plugins load without duplicate command aliases', () => {
  const plugins = loadPlugins();
  assert.ok(plugins.has('auto'));
  assert.ok(plugins.has('alive'));
  assert.ok(plugins.has('ping'));
  assert.equal(plugins.get('auto'), require('../plugins/auto'));
  assert.equal(plugins.get('alive'), require('../plugins/core'));
});
