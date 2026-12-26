// From repo root: npm install --no-save playwright-core@1.66.1 && node --test tests/*.test.cjs
// Requires Chrome. The temporary server exposes only the app's static assets.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {readFileSync} = require('node:fs');
const {chromium} = require('playwright-core');
const server = createServer((req, res) => {
  const path = req.url.split('?')[0].slice(1) || 'index.html';
  if (path === 'seed.html') return res.writeHead(200, {'Content-Type':'text/html'}).end('<!doctype html>');
  const types = {html:'text/html', js:'text/javascript', png:'image/png', svg:'image/svg+xml', webmanifest:'application/manifest+json'};
  if (!/^[\w.-]+$/.test(path) || !types[path.split('.').pop()]) return res.writeHead(404).end();
  try {
    const file = readFileSync(path);
    res.setHeader('Content-Type', types[path.split('.').pop()]);
    res.end(file);
  } catch { res.writeHead(404).end(); }
});
let browser, url;
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = 'http://localhost:' + server.address().port + '/';
  browser = await chromium.launch({channel:'chrome'});
});
after(async () => { await browser?.close(); server.close(); });
test('activation cleans up only this app and preserves offline use', async t => {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto(url+'seed.html');
  await page.evaluate(async prefix => {
    await caches.open(prefix+'0');
    await caches.open('neighbor-v1');
  }, prefix);
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const keys = await page.evaluate(() => caches.keys());
  assert.ok(keys.includes('neighbor-v1'));
  assert.ok(!keys.includes(prefix+'0'));
  await page.context().setOffline(true);
  assert.equal((await page.reload()).status(), 200);
});
const prefix = 'rest-timer-v';
