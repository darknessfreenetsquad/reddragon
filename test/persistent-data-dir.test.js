'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'red-mini-persistent-data-'));
process.env.DATA_DIR = DATA_DIR;

const userGroupData = require('../lib');
const protection = require('../plugins/protection');

after(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

test('plugin state files follow the configured persistent DATA_DIR', async () => {
  await userGroupData.addSudo('27800000000@s.whatsapp.net');
  await protection.run({
    socket: { async sendMessage() {} },
    from: '123@g.us',
    msg: { key: { remoteJid: '123@g.us' } },
    args: ['on'],
    command: 'antidelete',
    footer: 'Red Dragon',
    isOwner: true
  });

  const groupData = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'userGroupData.json'), 'utf8'));
  const protectionConfig = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'protection.json'), 'utf8'));
  assert.deepEqual(groupData.sudo, ['27800000000@s.whatsapp.net']);
  assert.equal(protectionConfig.antidelete, true);
});
