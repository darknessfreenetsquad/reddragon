'use strict';

const fs = require('fs');
const path = require('path');

const THEMES_FILE = path.join(__dirname, '..', 'image-themes.json');
const config = require('../config');
const themes = JSON.parse(fs.readFileSync(THEMES_FILE, 'utf8'));
const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const selectionFile = path.join(dataDir, 'image-theme.json');

function normalizeName(name) {
  return String(name || '').trim().toLowerCase();
}

function readSavedTheme() {
  try {
    const saved = JSON.parse(fs.readFileSync(selectionFile, 'utf8'));
    return typeof saved.name === 'string' ? saved.name : null;
  } catch (_) {
    return null;
  }
}

function saveTheme(name) {
  fs.mkdirSync(dataDir, { recursive: true });
  const temporary = `${selectionFile}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ name, updatedAt: new Date().toISOString() }) + '\n', { mode: 0o600 });
    fs.renameSync(temporary, selectionFile);
    return true;
  } catch (error) {
    try { fs.unlinkSync(temporary); } catch (_) {}
    console.error('Could not persist image theme:', error.message);
    return false;
  }
}

let activeName = readSavedTheme() || process.env.IMAGE_THEME || config.IMAGE_THEME || 'Redragon';

function listImageThemes() {
  return Object.keys(themes).sort();
}

function getImageTheme(name = activeName) {
  const key = listImageThemes().find(item => normalizeName(item) === normalizeName(name));
  return key ? { name: key, ...themes[key] } : null;
}

function getActiveImageTheme() {
  return getImageTheme(activeName) || getImageTheme('Redragon');
}

function setActiveImageTheme(name) {
  const selected = getImageTheme(name);
  if (!selected || !saveTheme(selected.name)) return false;
  activeName = selected.name;
  return true;
}

function getImageUrl(kind, name) {
  const selected = getImageTheme(name) || getActiveImageTheme();
  const url = selected?.[kind];
  return typeof url === 'string' && /^https:\/\//.test(url) ? url : null;
}

module.exports = {
  listImageThemes,
  getImageTheme,
  getActiveImageTheme,
  setActiveImageTheme,
  getImageUrl
};
