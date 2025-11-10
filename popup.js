// Messaging-based execution with a persistent content script
async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentInjected(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => !!window.__CSS_STRESS__
    });
    const hasStress = Array.isArray(results) && results[0] && results[0].result === true;
    if (!hasStress) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content.js']
      });
    }
  } catch (e) {
    console.error('Failed to ensure content script:', e);
    throw e;
  }
}

async function sendToggle(test) {
  const tab = await getActiveTab();
  await ensureContentInjected(tab.id);
  return chrome.tabs.sendMessage(tab.id, { type: 'CSS_STRESS_TOGGLE', test });
}

async function sendRunOnce(test) {
  const tab = await getActiveTab();
  await ensureContentInjected(tab.id);
  return chrome.tabs.sendMessage(tab.id, { type: 'CSS_STRESS_RUN_ONCE', test });
}

async function sendResetSoft() {
  const tab = await getActiveTab();
  await ensureContentInjected(tab.id);
  return chrome.tabs.sendMessage(tab.id, { type: 'CSS_STRESS_RESET_SOFT' });
}

async function getStates() {
  const tab = await getActiveTab();
  await ensureContentInjected(tab.id);
  return chrome.tabs.sendMessage(tab.id, { type: 'CSS_STRESS_GET_STATE' });
}

async function reloadPage() {
  const tab = await getActiveTab();
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => location.reload()
  });
}

function bind(id, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', handler);
}

// Toggle button labels and UI handling
const toggleConfig = {
  darkMode:      { id: 'darkMode',      off: 'Force Dark Mode',           on: 'Force Light Mode' },
  focusOutlines: { id: 'focusOutlines', off: 'Force Focus Outlines',      on: 'Disable Focus Outlines' },
  systemFont:    { id: 'systemFont',    off: 'Force System Font',         on: 'Restore Fonts' },
  hideImages:    { id: 'hideImages',    off: 'Hide Images & Media',       on: 'Show Images & Media' },
  layoutOutlines:{ id: 'layoutOutlines',off: 'Outline Layout (all elements)', on: 'Hide Layout Outlines' },
  nerdyMode:     { id: 'nerdyMode',     off: ' Enhance UI', on: 'Disable Nerdy Mode' }
};

function setButtonState(key, isOn) {
  const cfg = toggleConfig[key];
  if (!cfg) return;
  const el = document.getElementById(cfg.id);
  if (!el) return;
  el.classList.toggle('toggled', !!isOn);
  el.textContent = isOn ? cfg.on : cfg.off;
  el.setAttribute('aria-pressed', isOn ? 'true' : 'false');
}

async function syncToggleStates() {
  try {
    const res = await getStates();
    if (res && res.ok && res.states) {
      Object.keys(toggleConfig).forEach(key => {
        setButtonState(key, !!res.states[key]);
      });
    }
  } catch (e) {
  }
}

function bindToggle(key) {
  const cfg = toggleConfig[key];
  if (!cfg) return;
  const el = document.getElementById(cfg.id);
  if (!el) return;
  el.addEventListener('click', async () => {
    const res = await sendToggle(key);
    if (res && res.ok) {
      setButtonState(key, !!res.toggledOn);
    }
  });
}

// Existing tests: mapped to toggle/run-once
bind('randomColors', () => sendRunOnce('randomColors'));
bind('allRandom', () => sendRunOnce('allRandom'));

bindToggle('darkMode');

// New tests
bindToggle('focusOutlines');
bindToggle('systemFont');
bindToggle('hideImages');
bindToggle('layoutOutlines');
bindToggle('nerdyMode');

// Resets
bind('reset', async () => {
  const res = await sendResetSoft();
  if (res && res.ok) {
    // Reset UI to "off"
    Object.keys(toggleConfig).forEach(key => setButtonState(key, false));
  }
});
bind('reload', () => reloadPage());

// Initial sync when popup opens
(async function init() {
  await syncToggleStates();
})();