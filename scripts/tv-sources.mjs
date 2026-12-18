// بصمة مصادر شاشة التلفاز — يستعملها البناء والاختبار (بلا اعتماديات).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const TARGET = 'chrome68';
export const SOURCES = ['main.js', 'core.js', 'quran.js', 'settings.js', 'pairing.js', 'fb.js', 'firebase-config.js'];

export function sourcesHash() {
  const h = createHash('sha256');
  for (const f of SOURCES) h.update(f + '\0' + readFileSync(new URL(`../app/tv/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n') + '\0');
  // المكتبات المجمّعة: يكفي إصدارها المثبّت في package.json (node_modules غير موجود في CI).
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  h.update('qrcode-generator@' + pkg.devDependencies['qrcode-generator']);
  return h.digest('hex').slice(0, 16);
}
