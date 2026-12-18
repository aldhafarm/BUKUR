// مطابقة نص الآيات في الشاشة (منقول من أداة القرآن في الشاملة) مع نص مجمع الملك فهد (Quran.com، text_qpc_hafs).
// المقارنة بعد توحيد NFC: الفروق الوحيدة بين المصدرين ترتيب الحركات المركّبة (الشدة قبل الحركة أو بعدها)،
// ويونيكود يعدّ الترتيبين نصاً واحداً (canonical equivalence). ويُحذف رقم الآية في آخر نص المرجع.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEDTIME, KURSI, SHORT, MULK, SURAH_NUMBERS } from '../app/tv/quran.js';

const REF = JSON.parse(readFileSync(new URL('./fixtures/tv/quran-qpc-hafs.json', import.meta.url), 'utf8')).ayat;
const clean = (s) => s.replace(/[\s\u00a0]*[٠-٩]+\s*$/, '').normalize('NFC');

test('كل الآيات تطابق نص مجمع الملك فهد حرفاً بحرف (بعد NFC)', () => {
  const bad = [];
  for (const [surah, n, text] of BEDTIME) {
    const key = `${SURAH_NUMBERS[surah]}:${n}`;
    assert.ok(REF[key], `لا مرجع لـ ${key}`);
    if (text.normalize('NFC') !== clean(REF[key])) bad.push(key);
  }
  assert.deepEqual(bad, []);
});

test('السور كاملة ومرتبة: الكرسي، الإخلاص ٤، الفلق ٥، الناس ٦، الملك ٣٠', () => {
  assert.deepEqual(KURSI.map((v) => v[0] + v[1]), ['البقرة255']);
  const count = (s) => SHORT.filter((v) => v[0] === s).map((v) => v[1]);
  assert.deepEqual(count('الإخلاص'), [1, 2, 3, 4]);
  assert.deepEqual(count('الفلق'), [1, 2, 3, 4, 5]);
  assert.deepEqual(count('الناس'), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(MULK.map((v) => v[1]), Array.from({ length: 30 }, (_, i) => i + 1));
});
