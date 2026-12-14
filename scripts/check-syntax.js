'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const ignoredDirectories = new Set(['.git', 'node_modules', 'coverage', 'dist']);

function collectJavaScriptFiles(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        collectJavaScriptFiles(path.join(directory, entry.name), files);
      }
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files;
}

const files = collectJavaScriptFiles(root).sort();
let failureCount = 0;

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], {
    cwd: root,
    encoding: 'utf8'
  });
  if (result.status === 0) continue;

  failureCount += 1;
  console.error(`Syntax error in ${path.relative(root, file)}:`);
  if (result.stdout) process.stderr.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
}

if (failureCount) {
  console.error(`${failureCount} of ${files.length} JavaScript files failed syntax checks.`);
  process.exitCode = 1;
} else {
  console.log(`Syntax check passed for all ${files.length} JavaScript files.`);
}
