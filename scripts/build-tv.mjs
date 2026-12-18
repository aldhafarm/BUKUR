// يجمع شاشة التلفاز (main.js وما يستورده من app/tv/ ومكتبة qrcode-generator) في app/tv/app.js — «npm run build:tv».
// الهدف Chromium 68: تلفزيونات سامسونج (Tizen 5.5، M69) وإل جي (webOS 5، Chromium 68) من ٢٠٢٠ فما بعد.
// رأس الملف يحمل بصمة المصادر، واختبار test/tv-build.test.mjs يفشل إن عُدّلت المصادر ولم يُعَد البناء.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { sourcesHash, TARGET } from './tv-sources.mjs';

const out = new URL('../app/tv/app.js', import.meta.url);
const r = await build({
  entryPoints: [new URL('../app/tv/main.js', import.meta.url).pathname],
  bundle: true, format: 'iife', target: TARGET, minify: true, legalComments: 'none', charset: 'utf8', write: false,
});
const banner = `/* شاشة البكور — ملف مبني، لا يُعدَّل يدوياً. المصادر: app/tv/*.js + qrcode-generator · ${TARGET} · sources:${sourcesHash()} */\n`;
writeFileSync(out, banner + r.outputFiles[0].text);
console.log('app/tv/app.js', (readFileSync(out).length / 1024).toFixed(1), 'KB');
