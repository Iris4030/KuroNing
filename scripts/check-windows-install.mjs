// Exercise the Windows installer output in the disposable CI desktop session.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const endpoint = 'http://127.0.0.1:9223/json/list';
const waitFor = async (label, read, timeout = 25_000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const value = await read();
    if (value) return value;
    await delay(200);
  }
  throw new Error(`Timed out waiting for ${label}`);
};

async function openPage(predicate, optional = false) {
  let reachable = false;
  const target = await waitFor('installed WithNing webview', async () => {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(1000) });
      if (!response.ok) return null;
      reachable = true;
      return (await response.json()).find(target => target.type === 'page' &&
        /^((https?:\/\/tauri\.localhost)|(tauri:\/\/localhost))(\/|$)/.test(target.url) &&
        predicate(target));
    } catch {
      return null;
    }
  }, 35_000).catch(error => {
    if (!optional || reachable) throw error;
    return null;
  });
  if (!target) return null;
  const connection = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    connection.addEventListener('open', resolve, { once: true });
    connection.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  connection.addEventListener('message', event => {
    const result = JSON.parse(event.data);
    pending.get(result.id)?.(result);
  });
  const evaluate = async expression => {
    const id = ++sequence;
    const response = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Installed webview did not respond'));
      }, 5000);
      pending.set(id, result => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(result);
      });
      connection.send(JSON.stringify({
        id, method: 'Runtime.evaluate',
        params: { expression, awaitPromise: true, returnByValue: true },
      }));
    });
    if (response.error || response.result.exceptionDetails) {
      throw new Error(response.error?.message ?? response.result.exceptionDetails.exception?.description ??
        response.result.exceptionDetails.text);
    }
    return response.result.result.value;
  };
  return { evaluate, close: () => connection.close() };
}

const main = await openPage(({ url }) => !url.includes('menu.html'), true);
if (!main) {
  console.error('The WebView2 debugger was unavailable. The workflow will check the native window.');
  process.exit(77);
}
let menu;
try {
  const evaluate = main.evaluate;
  await waitFor('default widgets', () => evaluate(`['clock-widget', 'water-widget'].every(id => {
    const widget = document.getElementById(id);
    return widget && !widget.closest('[hidden]');
  })`));
  const settings = await evaluate("window.__TAURI_INTERNALS__.invoke('get_settings')");
  assert.equal(await evaluate("window.__TAURI_INTERNALS__.invoke('get_app_version')"), '1.0.0');
  assert.equal(settings.catBreed, 'test-boy');
  assert.equal(settings.keyboardLayout, '65');
  assert.equal(settings.tabletMode, 'mouse');
  assert.equal(settings.autostart, true);
  assert.equal(await evaluate("document.querySelector('#water-widget').dataset.cup"), 'empty');

  await evaluate("window.__TAURI_INTERNALS__.invoke('open_context_menu')");
  menu = await openPage(({ url }) => url.includes('menu.html'));
  const inMenu = menu.evaluate;
  await waitFor('settings tabs and defaults', () => inMenu(`document.querySelector('.settings-body') &&
    document.querySelector('[data-kblayout="65"]').classList.contains('active')`));
  assert.equal(await inMenu("document.querySelectorAll('.menu-tabs [role=tab]').length"), 4);
  assert.equal(await inMenu("document.querySelector('#input-monitoring-permission').classList.contains('hidden')"), true);

  const click = selector => inMenu(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await click('[data-tab="interact"]');
  await click('#sw-daily-count');
  await waitFor('keystroke visibility setting', () => evaluate("localStorage.getItem('kuroning-ning-count-visible') === 'false'"));
  await click('#sw-daily-count');
  await click('[data-tab="widgets"]');
  await waitFor('widget settings', () => inMenu(`document.querySelector('#sw-dog').getAttribute('aria-checked') === 'true' &&
    document.querySelector('[data-water-mode="always"]').getAttribute('aria-pressed') === 'true' &&
    document.querySelector('#sunflower-enabled').getAttribute('aria-checked') === 'true'`));
  await click('#clock-settings-toggle');
  assert.equal(await inMenu("document.querySelector('#clock-config').hidden"), false);
  await click('#clock-settings-toggle');

  await click('#clock-test');
  await waitFor('actual timer countdown', () => evaluate("/^00:0[1-5]$/.test(document.querySelector('#clock-digits').textContent)"));
  await click('#boy-clock-reset');
  await click('#water-test');
  await waitFor('water reminder on the desktop', () => evaluate("document.querySelector('#water-widget').dataset.cup === 'full'"));
  console.log('Installed Windows webviews: appearance and widgets loaded, defaults verified, timer and water tests reached the desktop.');
} finally {
  menu?.close();
  main.close();
}
