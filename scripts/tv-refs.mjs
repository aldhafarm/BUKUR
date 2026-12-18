// يجلب مراجع اختبارات شاشة التلفاز ويحفظها في test/fixtures/tv/ — فتعمل الاختبارات بلا إنترنت.
//   node scripts/tv-refs.mjs            (خلف وكيل: NODE_USE_ENV_PROXY=1 node scripts/tv-refs.mjs)
//
// ١) المواقيت: AlAdhan API بطريقة «أم القرى» (method=4) وتقويمها الهجري (calendarMethod=UAQ).
//    ⚠️ هذا تطبيق مستقل للحساب نفسه، لا الجدول الرسمي المنشور من جامعة أم القرى (موقعها لم يكن متاحاً).
// ٢) نص القرآن: Quran.com API، الحقل text_qpc_hafs (نص مجمع الملك فهد، رواية حفص) — مصدر مستقل
//    عن أداة القرآن في الشاملة التي نُسخ منها نص الشاشة.
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = new URL('../test/fixtures/tv/', import.meta.url);
const YEAR = 2027;
// المدن الخمس بإحداثيات core.js نفسها.
const CITIES = {
  riyadh: [24.7136, 46.6753], makkah: [21.4225, 39.8262], madinah: [24.4672, 39.6024],
  jeddah: [21.5433, 39.1728], dammam: [26.4207, 50.0888],
};
const AYAT = { '2:255': '2:255', 112: 'chapter', 113: 'chapter', 114: 'chapter', 67: 'chapter' };

async function json(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'bukur-tv-refs' } });
      if (r.ok) return r.json();
      if (r.status < 500 && r.status !== 429) throw new Error(`${r.status} ${url}`);
    } catch (e) { if (i === 3) throw e; }
    await new Promise((res) => setTimeout(res, 1000 * 2 ** i));
  }
  throw new Error(`failed ${url}`);
}

const hm = (s) => s.slice(0, 5); // "05:08 (+03)" ← "05:08"

async function prayers() {
  const out = { source: 'https://api.aladhan.com/v1/calendar (method=4, calendarMethod=UAQ)', fetched: new Date().toISOString().slice(0, 10), year: YEAR, cities: {} };
  for (const [k, [lat, lng]] of Object.entries(CITIES)) {
    const days = [];
    for (let m = 1; m <= 12; m++) {
      const j = await json(`https://api.aladhan.com/v1/calendar/${YEAR}/${m}?latitude=${lat}&longitude=${lng}&method=4&calendarMethod=UAQ`);
      for (const d of j.data) {
        const t = d.timings, g = d.date.gregorian, h = d.date.hijri;
        if (d.meta.timezone !== 'Asia/Riyadh') throw new Error(`unexpected timezone ${d.meta.timezone}`);
        days.push([`${g.year}-${String(g.month.number).padStart(2, '0')}-${g.day}`,
          hm(t.Fajr), hm(t.Sunrise), hm(t.Dhuhr), hm(t.Asr), hm(t.Maghrib), hm(t.Isha),
          `${h.year}-${h.month.number}-${+h.day}`]);
      }
    }
    out.cities[k] = { lat, lng, tz: 3, days };
    console.log(k, days.length);
  }
  return out;
}

async function quran() {
  const out = { source: 'https://api.quran.com/api/v4/quran/verses/qpc_hafs', fetched: new Date().toISOString().slice(0, 10), ayat: {} };
  for (const [k, kind] of Object.entries(AYAT)) {
    const q = kind === 'chapter' ? `chapter_number=${k}` : `verse_key=${k}`;
    const j = await json(`https://api.quran.com/api/v4/quran/verses/qpc_hafs?${q}`);
    for (const v of j.verses) out.ayat[v.verse_key] = v.text_qpc_hafs;
  }
  console.log('ayat', Object.keys(out.ayat).length);
  return out;
}

await mkdir(OUT, { recursive: true });
await writeFile(new URL('quran-qpc-hafs.json', OUT), JSON.stringify(await quran(), null, 1) + '\n');
await writeFile(new URL('umm-alqura-2027.json', OUT), JSON.stringify(await prayers()) + '\n');
