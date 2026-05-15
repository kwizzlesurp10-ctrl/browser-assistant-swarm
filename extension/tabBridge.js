/** @typedef {{ action: string; actions?: object[] }} TabPayload */

const BF_CACHE_RE =
  /back\/forward cache|message channel is closed|receiving end does not exist|extension port/i;

/**
 * @param {unknown} error
 */
function isRecoverableChannelError(error) {
  const msg = error instanceof Error ? error.message : String(error);
  return BF_CACHE_RE.test(msg);
}

/**
 * @param {string | undefined} url
 */
function isRestrictedPageUrl(url) {
  if (!url) return true;
  try {
    const { protocol } = new URL(url);
    return protocol !== 'http:' && protocol !== 'https:';
  } catch {
    return true;
  }
}

/**
 * @param {number} ms
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Focus window + tab and poke the page (wakes many bfcache cases).
 * @param {number} tabId
 */
async function wakeTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab?.windowId) return;

  try {
    await chrome.windows.update(tab.windowId, { focused: true });
  } catch {
    /* ignore */
  }

  try {
    await chrome.tabs.update(tabId, { active: true });
  } catch {
    /* ignore */
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        try {
          window.focus();
          document.dispatchEvent(new Event('visibilitychange'));
          if (document.body) {
            document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
          }
        } catch {
          /* ignore */
        }
      },
    });
  } catch {
    /* may fail while frozen */
  }

  await delay(200);
}

/**
 * @param {number} tabId
 */
async function injectContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content.js'],
  });
}

/**
 * Run getDOM / executeActions via executeScript (no message port — survives bfcache).
 * @param {number} tabId
 * @param {'getDOM' | 'executeActions'} method
 * @param {object[] | null} actionList
 */
async function invokeTabApi(tabId, method, actionList) {
  const maxAttempts = 4;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await wakeTab(tabId);

      if (attempt > 1) {
        await injectContentScript(tabId);
        await delay(150 * attempt);
      } else {
        try {
          await injectContentScript(tabId);
        } catch {
          /* may already be present */
        }
        await delay(60);
      }

      const [frame] = await chrome.scripting.executeScript({
        target: { tabId },
        func: async (apiMethod, actions) => {
          const api = globalThis.__OPENCOMET_API__;
          if (!api) {
            throw new Error('OpenComet page API not loaded');
          }
          if (apiMethod === 'getDOM') {
            return api.capturePageForAssist();
          }
          if (apiMethod === 'executeActions') {
            await api.executeActions(actions || []);
            return { success: true };
          }
          throw new Error(`Unknown API method: ${apiMethod}`);
        },
        args: [method, actionList],
      });

      if (frame?.result !== undefined) {
        return frame.result;
      }
      throw new Error('Tab script returned no result');
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts - 1) {
        try {
          await reloadTabAndWait(tabId);
          await injectContentScript(tabId);
          await delay(300);
        } catch {
          /* continue final attempt */
        }
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Could not run actions on the page tab');
}

/**
 * @param {number} tabId
 * @param {TabPayload} payload
 */
async function sendMessageWithRecovery(tabId, payload) {
  const maxAttempts = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await wakeTab(tabId);
      if (attempt > 1) {
        await injectContentScript(tabId);
        await delay(120 * attempt);
      }
      return await chrome.tabs.sendMessage(tabId, payload);
    } catch (error) {
      lastError = error;
      if (!isRecoverableChannelError(error)) throw error;
    }
  }

  throw lastError;
}

/**
 * @param {number} tabId
 */
async function reloadTabAndWait(tabId) {
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    }, 15_000);

    /** @param {number} updatedId @param {chrome.tabs.TabChangeInfo} info */
    function onUpdated(updatedId, info) {
      if (updatedId !== tabId || info.status !== 'complete') return;
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.reload(tabId).catch(() => {
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    });
  });
  await delay(200);
}

/**
 * @param {number} tabId
 */
async function resolveTargetTab(tabId) {
  if (tabId) {
    return chrome.tabs.get(tabId);
  }
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  const focused = windows.find((w) => w.focused) || windows[0];
  const activeInWindow = focused?.tabs?.find((t) => t.active);
  if (activeInWindow) return activeInWindow;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

/**
 * @param {chrome.tabs.Tab} tab
 * @param {TabPayload} payload
 */
async function sendToTab(tab, payload) {
  if (!tab?.id) throw new Error('No active tab found');
  if (isRestrictedPageUrl(tab.url)) {
    throw new Error(
      'This page cannot be automated. Open an http(s) site (not chrome://, the Web Store, or a blank tab).'
    );
  }

  const tabId = tab.id;

  if (payload.action === 'getDOM') {
    try {
      return await invokeTabApi(tabId, 'getDOM', null);
    } catch (injectErr) {
      try {
        return await sendMessageWithRecovery(tabId, payload);
      } catch (msgErr) {
        throw formatTabError(injectErr, msgErr);
      }
    }
  }

  if (payload.action === 'executeActions') {
    try {
      return await invokeTabApi(tabId, 'executeActions', payload.actions || []);
    } catch (injectErr) {
      try {
        return await sendMessageWithRecovery(tabId, payload);
      } catch (msgErr) {
        throw formatTabError(injectErr, msgErr);
      }
    }
  }

  return sendMessageWithRecovery(tabId, payload);
}

/**
 * @param {unknown} primary
 * @param {unknown} secondary
 */
function formatTabError(primary, secondary) {
  const msg = [primary, secondary]
    .map((e) => (e instanceof Error ? e.message : String(e)))
    .find((m) => m && !/OpenComet page API not loaded/.test(m));

  if (msg && isRecoverableChannelError({ message: msg })) {
    return new Error(
      `${msg} — click the webpage (not the side panel), then send again. Avoid using the browser Back button right before running the assistant.`
    );
  }
  return primary instanceof Error ? primary : new Error(String(primary));
}

/**
 * @param {TabPayload} payload
 * @param {number} [tabId]
 */
async function sendToActiveTab(payload, tabId) {
  const tab = await resolveTargetTab(tabId);
  if (!tab) throw new Error('No active tab found');
  return sendToTab(tab, payload);
}

/**
 * Visible viewport screenshot of the active tab (Chrome API).
 * @param {number} [tabId]
 */
async function captureActiveTabScreenshot(tabId) {
  const tab = await resolveTargetTab(tabId);
  if (!tab?.id) throw new Error('No active tab found');
  if (isRestrictedPageUrl(tab.url)) {
    throw new Error(
      'Cannot capture this page. Open an http(s) website tab (not chrome:// or the extensions page).'
    );
  }

  await wakeTab(tab.id);
  await delay(120);

  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: 'png',
  });

  return compressScreenshotForVision(dataUrl, tab.url || '');
}

/**
 * Downscale + JPEG compress so llava/moondream does not OOM (GGML_ASSERT).
 * @param {string} dataUrl
 * @param {string} url
 */
async function compressScreenshotForVision(dataUrl, url) {
  const maxEdge = 1280;
  const quality = 0.82;

  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    return {
      dataUrl,
      base64,
      url,
      capturedAt: Date.now(),
      resized: false,
      byteLength: Math.ceil((base64.length * 3) / 4),
    };
  }

  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not compress screenshot (canvas unavailable)');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const jpegBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  const buffer = await jpegBlob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const base64 = btoa(binary);
  const outUrl = `data:image/jpeg;base64,${base64}`;

  return {
    dataUrl: outUrl,
    base64,
    url,
    capturedAt: Date.now(),
    resized: scale < 1 || blob.size > jpegBlob.size,
    width,
    height,
    byteLength: jpegBlob.size,
  };
}
