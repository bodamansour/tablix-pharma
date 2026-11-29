// The public pages (about, privacy, terms, windows7) read prices and the support number without signing in.
// The API refuses any POST without X-Saydaliti: 1 (worker/src/index.js), so the page must send it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the public pages send the header the API asks for', () => {
  const js = readFileSync(new URL('../src/public.js', import.meta.url), 'utf8');
  const call = js.slice(js.indexOf("fetch('./api/db'"), js.indexOf("fetch('./api/db'") + 200);
  assert.match(call, /'X-Saydaliti': '1'/);
  assert.match(call, /'Content-Type': 'application\/json'/);
});
