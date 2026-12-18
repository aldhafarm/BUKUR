// app/tv/app.js مبني من المصادر؟ (يفشل إن عُدّل main/core/quran ولم يُشغَّل «npm run build:tv»)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourcesHash, TARGET } from '../scripts/tv-sources.mjs';

const app = readFileSync(new URL('../app/tv/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../app/tv/index.html', import.meta.url), 'utf8');

test('app.js محدَّث مع مصادره', () => {
  const m = /sources:([0-9a-f]{16})/.exec(app.split('\n')[0]);
  assert.ok(m, 'رأس app.js بلا بصمة');
  assert.equal(m[1], sourcesHash(), 'المصادر تغيّرت: شغّل npm run build:tv');
  assert.ok(app.startsWith('/*') && app.split('\n')[0].includes(TARGET));
});

test('الصفحة تحمّل الحزمة وحدها، ولا تطلب أي نطاق خارجي', () => {
  const scripts = html.match(/<script[^>]*>/g);
  assert.deepEqual(scripts, ['<script src="app.js" defer>']);
  // معرّف فضاء أسماء SVG ليس طلباً شبكياً.
  assert.equal(/https?:\/\//.test(html.replaceAll('http://www.w3.org/2000/svg', '')), false);
  assert.equal(/https?:\/\//.test(readFileSync(new URL('../app/tv/fonts.css', import.meta.url), 'utf8')), false);
});

test('CSS: لكل clamp() بديل قبله لمتصفحات أقدم من Chromium 79', () => {
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  const missing = [...css.matchAll(/([\w-]+):clamp\(([^,()]+),([^,()]+),/g)]
    .filter((m) => !css.includes(`${m[1]}:${m[3]}`)).map((m) => m[0]);
  assert.deepEqual(missing, []);
  assert.equal(/\binset:/.test(css), false);
});

test('بصمة البناء تشمل كل ملف محلي تستورده الشاشة', async () => {
  const { SOURCES } = await import('../scripts/tv-sources.mjs');
  const missing = [];
  for (const f of SOURCES) {
    const src = readFileSync(new URL(`../app/tv/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/from '\.\/([\w-]+\.js)'/g)) if (!SOURCES.includes(m[1])) missing.push(`${f} → ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});
