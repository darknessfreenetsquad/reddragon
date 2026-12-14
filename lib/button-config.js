'use strict';

const BUTTONS_ENABLED_KEY = 'INTERACTIVE_BUTTONS_ENABLED';
const LEGACY_BUTTONS_ENABLED_KEY = 'MENU_BUTTONS_ENABLED';

function isInteractiveButtonsEnabled(config = {}) {
  if (Object.prototype.hasOwnProperty.call(config, BUTTONS_ENABLED_KEY)) {
    return config[BUTTONS_ENABLED_KEY] !== false;
  }
  return config[LEGACY_BUTTONS_ENABLED_KEY] !== false;
}

async function areInteractiveButtonsEnabled(context = {}) {
  const config = await context.getUserConfig?.() || {};
  return isInteractiveButtonsEnabled(config);
}

module.exports = {
  BUTTONS_ENABLED_KEY,
  LEGACY_BUTTONS_ENABLED_KEY,
  isInteractiveButtonsEnabled,
  areInteractiveButtonsEnabled
};
