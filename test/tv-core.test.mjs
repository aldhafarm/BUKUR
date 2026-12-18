// اختبارات نواة شاشة التلفاز (app/tv/core.js).
// المراجع محفوظة في test/fixtures/tv/ ويُعاد جلبها بـ scripts/tv-refs.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  prayerTimes, hijri, bukurHour, bukurPhase, BUKUR_NAMES, BUKUR_PHASES, daySegments, dayProgram,
  segmentAt, prayerPhase, prayerName, toMin, quranSlides, wirdChunk, CITIES,
} from '../app/tv/core.js';
import { MULK, BEDTIME } from '../app/tv/quran.js';

const REF = JSON.parse(readFileSync(new URL('./fixtures/tv/umm-alqura-2027.json', import.meta.url), 'utf8'));
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const H = 36e5, M = 6e4;
const at = (mid, h, m = 0) => mid + h * H + m * M;
const minOfDay = (ms, mid) => Math.round((ms - mid) / M);
const midOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

// إعدادات الشاشة الافتراضية (DEF في index.html).
const S = {
  place: 'home', lat: 24.7136, lng: 46.6753, tz: 3, method: 'umm', asr: 1, hijriAdj: 0,
  adj: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, iq: { fajr: 25, dhuhr: 20, asr: 20, maghrib: 10, isha: 20 },
  prayMin: 12, pre: 10, wirdOn: 1, wird: 15, afterMin: 10, musicOn: 1, musicFrom: '07:00', musicTo: '08:00',
  bed: '22:30', sleepH: 3, wakeOn: 20,
};

test('المواقيت: ٥ مدن × ٣٦٥ يوماً (٢٠٢٧) بفارق لا يزيد على دقيقة عن مرجع أم القرى', () => {
  let n = 0, exact = 0;
  const worst = [];
  for (const [city, { lat, lng, tz, days }] of Object.entries(REF.cities)) {
    assert.deepEqual([CITIES[city][1], CITIES[city][2], CITIES[city][3]], [lat, lng, tz], `إحداثيات ${city}`);
    assert.equal(days.length, 365, city);
    for (const row of days) {
      const mid = midOf(row[0]), T = prayerTimes(mid, { lat, lng, tz, method: 'umm', asr: 1 });
      KEYS.forEach((k, i) => {
        const [hh, mm] = row[i + 1].split(':').map(Number), diff = minOfDay(T[k], mid) - (hh * 60 + mm);
        n++; if (diff === 0) exact++;
        if (Math.abs(diff) > 1) worst.push(`${city} ${row[0]} ${k}: ${diff}`);
      });
    }
  }
  assert.equal(n, 5 * 365 * 6);
  assert.deepEqual(worst, []);
  // عند كتابة الاختبار: كل الأوقات مطابقة تماماً ما عدا العصر (٩٠٦ من ١٨٢٥ بفارق دقيقة تقريباً).
  assert.ok(exact / n > 0.85, `المطابقة التامة ${exact}/${n}`);
});

test('العشاء في أم القرى: ٩٠ دقيقة بعد المغرب، و١٢٠ في رمضان (يغطيها المرجع)', () => {
  const { lat, lng, tz, days } = REF.cities.riyadh;
  let ramadan = 0;
  for (const row of days) {
    const mid = midOf(row[0]), T = prayerTimes(mid, { lat, lng, tz, method: 'umm' });
    assert.equal((T.isha - T.maghrib) / M, T.ram ? 120 : 90, row[0]);
    if (T.ram) ramadan++;
  }
  assert.ok(ramadan >= 29 && ramadan <= 30, `أيام رمضان في المرجع: ${ramadan}`);
});

test('التعديل اليدوي يزيح الوقت المقرَّب فقط', () => {
  const mid = Date.UTC(2027, 0, 15), base = prayerTimes(mid, S);
  const moved = prayerTimes(mid, { ...S, adj: { ...S.adj, fajr: 3, isha: -2 } });
  assert.equal(moved.fajr - base.fajr, 3 * M);
  assert.equal(moved.isha - base.isha, -2 * M);
  assert.equal(moved._fajr, base._fajr);
  assert.equal(moved.dhuhr, base.dhuhr);
});

test('العصر عند الحنفية (ظل المثلين) بعد عصر الجمهور', () => {
  const mid = Date.UTC(2027, 5, 1);
  assert.ok(prayerTimes(mid, { ...S, asr: 2 }).asr > prayerTimes(mid, S).asr);
});

test('الهجري يطابق تقويم أم القرى في المرجع لكل أيام ٢٠٢٧', () => {
  const bad = [];
  for (const row of REF.cities.riyadh.days) {
    const h = hijri(midOf(row[0])), [y, m, d] = row[7].split('-').map(Number);
    if (h.y !== y || h.m !== m || h.d !== d) bad.push(`${row[0]}: ${h.y}-${h.m}-${h.d} ≠ ${row[7]}`);
  }
  assert.deepEqual(bad, []);
  const mid = Date.UTC(2027, 0, 1);
  assert.equal(hijri(mid, 1).d === hijri(mid + 864e5).d, true, 'تعديل يوم = اليوم التالي');
});

test('توقيت البكور: ٠٨:٠٠ = ∞ (الساعة ٠)، وعقارب الساعة', () => {
  const mid = Date.UTC(2027, 0, 1);
  assert.equal(bukurHour(at(mid, 8)), 0);
  assert.equal(bukurHour(at(mid, 7)), 23);
  assert.equal(bukurHour(at(mid, 0)), 16);
  assert.ok(Math.abs(bukurHour(at(mid, 10, 10)) - (2 + 10 / 60)) < 1e-9);
  assert.equal(BUKUR_NAMES.length, 24);
  assert.equal(BUKUR_NAMES[0], 'ساعة الصفر');
  assert.equal(BUKUR_NAMES[23], 'ساعة الختم');
});

test('أطوار البكور الخمسة تغطي اليوم بلا فجوة', () => {
  assert.equal(BUKUR_PHASES[0][0], 0);
  assert.equal(BUKUR_PHASES.at(-1)[1], 24);
  for (let i = 1; i < BUKUR_PHASES.length; i++) assert.equal(BUKUR_PHASES[i][0], BUKUR_PHASES[i - 1][1]);
  assert.equal(bukurPhase(0)[2], 'البَدء');
  assert.equal(bukurPhase(4.99)[2], 'البَدء');
  assert.equal(bukurPhase(5)[2], 'الوُصلة');
  assert.equal(bukurPhase(23.99)[2], 'الرُجوع');
});

test('برنامج اليوم: الورد ينتهي عند الأذان، والأذكار بعد انتهاء الصلاة', () => {
  const mid = Date.UTC(2027, 0, 15), T = prayerTimes(mid, S), Tn = prayerTimes(mid + 864e5, S);
  const L = daySegments(T, Tn, mid, 0, S);
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    const w = L.find((x) => x.k === 'wird' && x.p === p), a = L.find((x) => x.k === 'after' && x.p === p);
    assert.equal(w.e, T[p]);
    assert.equal(w.e - w.s, 15 * M);
    assert.equal(a.s, T[p] + (S.iq[p] + S.prayMin) * M);
    assert.equal(a.e - a.s, 10 * M);
  }
  const am = L.find((x) => x.k === 'am'), pm = L.find((x) => x.k === 'pm');
  assert.equal(am.e, T.sunrise + 20 * M);
  assert.equal(pm.e, T.maghrib - 15 * M);
  assert.equal(L.find((x) => x.k === 'music').s, at(mid, 7));
});

test('برنامج اليوم: لا موسيقى في المسجد، ولا ورد إن أُطفئ', () => {
  const mid = Date.UTC(2027, 0, 15), T = prayerTimes(mid, S), Tn = prayerTimes(mid + 864e5, S);
  const L = daySegments(T, Tn, mid, 0, { ...S, place: 'mosque', wirdOn: 0 });
  assert.equal(L.some((x) => x.k === 'music'), false);
  assert.equal(L.some((x) => x.k === 'wird'), false);
  assert.equal(L.find((x) => x.k === 'pm').e, T.maghrib);
});

test('النوم: ٣ ساعات من موعده ثم إطفاء حتى قبل الفجر بـ٢٠ دقيقة', () => {
  const mid = Date.UTC(2027, 0, 15), T = prayerTimes(mid, S), Tn = prayerTimes(mid + 864e5, S);
  const L = daySegments(T, Tn, mid, 1, S);
  assert.deepEqual(L.map((x) => x.k), ['sleep', 'off']);
  assert.equal(L[0].s, at(mid, 22, 30));
  assert.equal(L[0].e, at(mid, 25, 30));
  assert.equal(L[1].e, Tn.fajr - 20 * M);
  // موعد نوم بعد منتصف الليل يُعدّ من الليلة التالية، ويُقصّ عند الاستيقاظ.
  const late = daySegments(T, Tn, mid, 1, { ...S, bed: '02:30' });
  assert.equal(late[0].s, at(mid, 26, 30));
  assert.equal(late[0].e, Tn.fajr - 20 * M);
  assert.equal(late.length, 1, 'لا فقرة إطفاء طولها صفر');
});

test('الفقرة الحالية: أحدث فقرة بدأت، وليل الأمس يمتد بعد منتصف الليل', () => {
  const mid = Date.UTC(2027, 0, 15);
  const T0 = prayerTimes(mid, S), Tm = prayerTimes(mid - 864e5, S), Tp = prayerTimes(mid + 864e5, S);
  const segs = dayProgram(Tm, T0, Tp, mid, S);
  for (let i = 1; i < segs.length; i++) assert.ok(segs[i].s >= segs[i - 1].s);
  assert.equal(segmentAt(segs, at(mid, 0, 30)).k, 'sleep');
  assert.equal(segmentAt(segs, at(mid, 3)).k, 'off');
  assert.equal(segmentAt(segs, at(mid, 7, 30)).k, 'music');
  assert.equal(segmentAt(segs, T0.dhuhr - M).k, 'wird');
  assert.equal(segmentAt(segs, at(mid, 13, 30)), null);
});

test('طور الصلاة: تنبيه، أذان، إقامة، صلاة', () => {
  const mid = Date.UTC(2027, 0, 15), T = prayerTimes(mid, S), A = T.dhuhr, I = A + 20 * M;
  assert.equal(prayerPhase(A - 11 * M, T, S).k, '');
  assert.equal(prayerPhase(A - 10 * M, T, S).k, 'pre');
  assert.equal(prayerPhase(A, T, S).k, 'adhan');
  assert.equal(prayerPhase(A + 4 * M, T, S).k, 'iqama');
  assert.equal(prayerPhase(I - 1, T, S).I, I);
  assert.equal(prayerPhase(I, T, S).k, 'pray');
  assert.equal(prayerPhase(I + 12 * M, T, S).k, '');
  // إقامة أقصر من ٤ دقائق: الأذان بطولها.
  const S2 = { ...S, iq: { ...S.iq, maghrib: 2 } };
  assert.equal(prayerPhase(T.maghrib + 2 * M, T, S2).k, 'pray');
});

test('اسم الصلاة: ظهر الجمعة «الجمعة»', () => {
  assert.equal(prayerName('dhuhr', Date.UTC(2027, 0, 15)), 'الجمعة'); // جمعة
  assert.equal(prayerName('dhuhr', Date.UTC(2027, 0, 14)), 'الظهر');
  assert.equal(prayerName('fajr', Date.UTC(2027, 0, 15)), 'الفجر');
});

test('toMin', () => {
  assert.equal(toMin('07:05'), 425);
  assert.equal(toMin('7:05'), 425);
  assert.equal(toMin(''), null);
  assert.equal(toMin('7h'), null);
});

test('الورد: سورة الملك كاملة على الصلوات الخمس، ٦ آيات لكل صلاة', () => {
  const all = [0, 1, 2, 3, 4].flatMap((i) => wirdChunk(MULK, i));
  assert.deepEqual(all, MULK);
  assert.equal(MULK.length, 30);
  for (let i = 0; i < 5; i++) assert.equal(wirdChunk(MULK, i).length, 6);
});

test('شرائح الآيات: سورة واحدة لكل شريحة، والطول محدود ما لم تكن آية واحدة', () => {
  const slides = quranSlides(BEDTIME);
  assert.deepEqual(slides.flat(), BEDTIME);
  for (const g of slides) {
    assert.equal(new Set(g.map((v) => v[0])).size, 1);
    if (g.length > 1) assert.ok(g.reduce((n, v) => n + v[2].length, 0) <= 230);
  }
});
