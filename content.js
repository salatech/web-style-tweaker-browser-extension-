// Content script for Style Tweaker
(function initCssStressTester() {
  if (window.__CSS_STRESS__) return;

  const STYLE_PREFIX = 'css-stress-style-';
  const state = {
    styles: new Map(),
    toggles: new Set()
  };

  function ensureStyle(id, css) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.textContent = css;
      document.documentElement.appendChild(el);
    }
    return el;
  }

  function addStyle(id, css) {
    ensureStyle(id, css);
    state.styles.set(id, true);
  }

  function removeStyle(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
    state.styles.delete(id);
  }

  function toggleStyle(key, css) {
    const id = STYLE_PREFIX + key;
    if (state.styles.has(id)) {
      removeStyle(id);
      state.toggles.delete(key);
      return false;
    } else {
      addStyle(id, css);
      state.toggles.add(key);
      return true;
    }
  }

  function toggleDarkMode() {
    return toggleStyle('darkmode', `
      html { filter: invert(1) hue-rotate(180deg) !important; background: #111 !important; }
      img, video, picture, canvas, svg, [style*="background-image"] {
        filter: invert(1) hue-rotate(180deg) !important;
      }
    `);
  }

  function toggleFocusOutlines() {
    return toggleStyle('focusoutlines', `
      :focus, :focus-visible, *[tabindex]:focus, a:focus, button:focus, input:focus, select:focus, textarea:focus {
        outline: 3px solid #ffbf00 !important;
        outline-offset: 2px !important;
      }
    `);
  }

  function toggleLayoutOutlines() {
    return toggleStyle('layoutoutlines', `
      * { outline: 1px solid rgba(255, 0, 0, 0.25) !important; }
      * * { outline-color: rgba(0, 128, 0, 0.25) !important; }
      * * * { outline-color: rgba(0, 0, 255, 0.25) !important; }
    `);
  }

  function toggleHideImages() {
    return toggleStyle('hideimages', `
      img, picture, video, svg, canvas { display: none !important; }
    `);
  }

  function toggleSystemFont() {
    return toggleStyle('systemfont', `
      html, body, * {
        font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", sans-serif !important;
      }
    `);
  }

  async function toggleNerdyMode() {
    const id = STYLE_PREFIX + 'nerdymode';
    if (state.styles.has(id)) {
      removeStyle(id);
      state.toggles.delete('nerdymode');
      return false;
    } else {
      try {
        // Load CSS from file
        const cssUrl = chrome.runtime.getURL('nerdy-mode.css');
        const response = await fetch(cssUrl);
        const css = await response.text();
        addStyle(id, css);
        state.toggles.add('nerdymode');
        return true;
      } catch (err) {
        console.error('Failed to load nerdy-mode.css:', err);
      
        state.toggles.add('nerdymode');
        return true;
      }
    }
  }

  // One-off stressors (not guaranteed to be fully reversible)
  function randomColorsOnce() {
    const elements = document.querySelectorAll('*');
    elements.forEach(el => {
      el.style.color = `hsl(${Math.random() * 360}, 70%, ${Math.random() * 40 + 30}%)`;
      el.style.backgroundColor = `hsl(${Math.random() * 360}, 70%, ${Math.random() * 40 + 30}%)`;
    });
  }

  function allRandomOnce() {
    const elements = document.querySelectorAll('*');
    const props = ['color', 'backgroundColor', 'fontSize', 'margin', 'padding', 'borderRadius', 'opacity', 'transform', 'letterSpacing', 'lineHeight'];
    elements.forEach(el => {
      const numChanges = Math.floor(Math.random() * 3) + 1;
      for (let i = 0; i < numChanges; i++) {
        const prop = props[Math.floor(Math.random() * props.length)];
        const values = [
          `hsl(${Math.random() * 360}, 70%, 60%)`,
          `${Math.random() * 40 + 8}px`,
          `${Math.random() * 30}px`,
          `rotate(${(Math.random() - 0.5) * 15}deg)`,
          `${Math.random() * 0.7 + 0.3}`,
          `${Math.random() * 10}px`,
          `${Math.random() * 1.5 + 0.8}`
        ];
        el.style[prop] = values[Math.floor(Math.random() * values.length)];
      }
    });
  }

  function resetSoft() {
    // Remove injected styles
    Array.from(state.styles.keys()).forEach(id => removeStyle(id));
    state.styles.clear();
    state.toggles.clear();
    // Clear inline styles that may have been applied by one-off tests
    // This removes styles like color, backgroundColor, fontSize, margin, padding, etc.
    const elements = document.querySelectorAll('*');
    const propsToClear = ['color', 'backgroundColor', 'fontSize', 'margin', 'padding', 'borderRadius', 'opacity', 'transform', 'letterSpacing', 'lineHeight'];
    elements.forEach(el => {
      if (el.style && el.style.length > 0) {
        propsToClear.forEach(prop => {
          if (el.style[prop]) {
            el.style[prop] = '';
          }
        });
        // Also clear any transform-related properties
        if (el.style.transform) {
          el.style.transform = '';
        }
      }
    });
  }

  const api = {
    toggle: {
      darkMode: toggleDarkMode,
      focusOutlines: toggleFocusOutlines,
      layoutOutlines: toggleLayoutOutlines,
      hideImages: toggleHideImages,
      systemFont: toggleSystemFont,
      nerdyMode: toggleNerdyMode
    },
    runOnce: {
      randomColors: randomColorsOnce,
      allRandom: allRandomOnce
    },
    resetSoft
  };

  window.__CSS_STRESS__ = { state, api };

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    try {
      if (!msg || !msg.type) return;
      if (msg.type === 'CSS_STRESS_TOGGLE' && api.toggle[msg.test]) {
        // Handle async toggle functions (like nerdyMode)
        const toggleFn = api.toggle[msg.test];
        const result = toggleFn();
        if (result instanceof Promise) {
          result.then(toggledOn => {
            sendResponse({ ok: true, toggledOn });
          }).catch(err => {
            sendResponse({ ok: false, error: String(err) });
          });
          return true; // Keep channel open for async response
        } else {
          sendResponse({ ok: true, toggledOn: result });
          return true;
        }
      }
      if (msg.type === 'CSS_STRESS_RUN_ONCE' && api.runOnce[msg.test]) {
        api.runOnce[msg.test]();
        sendResponse({ ok: true });
        return true;
      }
      if (msg.type === 'CSS_STRESS_RESET_SOFT') {
        api.resetSoft();
        sendResponse({ ok: true });
        return true;
      }
      if (msg.type === 'CSS_STRESS_GET_STATE') {
        const states = {};
        // Style-based toggles - convert camelCase to lowercase to match actual IDs
        const keyMap = {
          darkMode: 'darkmode',
          focusOutlines: 'focusoutlines',
          layoutOutlines: 'layoutoutlines',
          hideImages: 'hideimages',
          systemFont: 'systemfont',
          nerdyMode: 'nerdymode'
        };
        Object.keys(keyMap).forEach(key => {
          states[key] = !!document.getElementById(STYLE_PREFIX + keyMap[key]);
        });
        sendResponse({ ok: true, states });
        return true;
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
  });
})(); 


