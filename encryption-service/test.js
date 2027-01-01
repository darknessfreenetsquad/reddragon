'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const axios = require('axios');
const FormData = require('form-data');
const yazl = require('yazl');
const yauzl = require('yauzl');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

function makeZip(files) {
  return new Promise((resolve, reject) => {
    const zip = new yazl.ZipFile();
    const chunks = [];
    zip.outputStream.on('data', chunk => chunks.push(chunk));
    zip.outputStream.once('error', reject);
    zip.outputStream.once('end', () => resolve(Buffer.concat(chunks)));
    for (const [name, content] of Object.entries(files)) zip.addBuffer(Buffer.from(content), name);
    zip.end();
  });
}

function readZip(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(error);
      const files = {};
      zip.on('error', reject);
      zip.on('entry', entry => {
        zip.openReadStream(entry, (err, stream) => {
          if (err) return reject(err);
          const chunks = [];
          stream.on('data', chunk => chunks.push(chunk));
          stream.once('error', reject);
          stream.once('end', () => {
            files[entry.fileName] = Buffer.concat(chunks);
            zip.readEntry();
          });
        });
      });
      zip.once('end', () => resolve(files));
      zip.readEntry();
    });
  });
}

async function postFile(url, token, buffer, filename) {
  const form = new FormData();
  form.append('file', buffer, { filename, contentType: 'application/octet-stream' });
  const response = await axios.post(url, form, {
    responseType: 'arraybuffer',
    headers: { Authorization: 'Bearer ' + token, ...form.getHeaders() },
    maxBodyLength: 12 * 1024 * 1024,
    maxContentLength: 12 * 1024 * 1024,
    timeout: 30000
  });
  return Buffer.from(response.data);
}

async function waitForHealth(url, child) {
  const until = Date.now() + 25000;
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error('Encryption service exited before becoming healthy.');
    try {
      const response = await axios.get(url + '/health', { timeout: 1000 });
      if (response.data?.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Encryption service did not become healthy in time.');
}

(async () => {
  const port = await freePort();
  const token = 'test-token-' + require('node:crypto').randomBytes(32).toString('hex');
  const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reddragon-keys-'));
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: { ...process.env, PORT: String(port), REDDRAGON_ENCRYPTION_TOKEN: token, REDDRAGON_KEY_DIR: keyDir },
    stdio: 'ignore'
  });
  const base = 'http://127.0.0.1:' + port;
  try {
    await waitForHealth(base, child);
    const source = Buffer.from("'use strict';\nmodule.exports = 'RedDragon round trip';\n");
    const encrypted = await postFile(base + '/v1/encrypt', token, source, 'sample.js');
    assert.equal(encrypted.subarray(0, 8).toString(), 'RDRGNC01');

    const decrypted = await postFile(base + '/v1/decrypt', token, encrypted, 'sample.js.rdenc');
    assert.deepEqual(decrypted, source);

    const inputZip = await makeZip({
      'src/index.js': "console.log('zip round trip');",
      'README.md': '# Keep this file unchanged'
    });
    const encryptedZip = await postFile(base + '/v1/encrypt', token, inputZip, 'project.zip');
    const encryptedEntries = await readZip(encryptedZip);
    assert.ok(encryptedEntries['src/index.js.rdenc'], 'JavaScript file should be encrypted and renamed');
    assert.equal(encryptedEntries['README.md'].toString(), '# Keep this file unchanged');

    const decryptedZip = await postFile(base + '/v1/decrypt', token, encryptedZip, 'reddragon-encrypted.zip');
    const restoredEntries = await readZip(decryptedZip);
    assert.equal(restoredEntries['src/index.js'].toString(), "console.log('zip round trip');");
    assert.equal(restoredEntries['README.md'].toString(), '# Keep this file unchanged');

    console.log('RedDragon encryption smoke tests passed (single file + ZIP round trip).');
  } finally {
    child.kill('SIGTERM');
    fs.rmSync(keyDir, { recursive: true, force: true });
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
