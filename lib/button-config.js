'use strict';

// Interactive WhatsApp buttons are disabled permanently in this build.
const BUTTONS_ENABLED_KEY = 'INTERACTIVE_BUTTONS_ENABLED';
const LEGACY_BUTTONS_ENABLED_KEY = 'MENU_BUTTONS_ENABLED';

function isInteractiveButtonsEnabled() {
  return false;
}

async function areInteractiveButtonsEnabled() {
  return false;
}

module.exports = {
  BUTTONS_ENABLED_KEY,
  LEGACY_BUTTONS_ENABLED_KEY,
  isInteractiveButtonsEnabled,
  areInteractiveButtonsEnabled
};
