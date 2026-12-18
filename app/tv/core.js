// نواة شاشة البكور — دوال نقية بلا DOM، منقولة من app/tv/index.html دون تغيير في الحساب.
// الأوقات بالملّي ثانية في «الوقت المحلي المزاح»: منتصف ليل اليوم المحلي = mid (مضاعف 864e5)،
// وتُقرأ بدوال getUTC*. أي أن 08:00 بتوقيت المكان = mid + 8 × 36e5 مهما كانت منطقة الجهاز.

/* ---------- المدن والطرق ---------- */
// [الاسم، العرض، الطول، فرق التوقيت، الطريقة]
export const CITIES = {riyadh:['الرياض',24.7136,46.6753,3,'umm'],makkah:['مكة المكرمة',21.4225,39.8262,3,'umm'],madinah:['المدينة المنورة',24.4672,39.6024,3,'umm'],jeddah:['جدة',21.5433,39.1728,3,'umm'],dammam:['الدمام',26.4207,50.0888,3,'umm'],abha:['أبها',18.2164,42.5053,3,'umm'],kuwait:['الكويت',29.3759,47.9774,3,'kuwait'],doha:['الدوحة',25.2854,51.531,3,'qatar'],manama:['المنامة',26.2285,50.586,3,'mwl'],dubai:['دبي',25.2048,55.2708,4,'mwl'],muscat:['مسقط',23.588,58.3829,4,'mwl'],cairo:['القاهرة',30.0444,31.2357,2,'egypt'],amman:['عمّان',31.9539,35.9106,3,'mwl'],custom:['موقع مخصص']};
// [الاسم، زاوية الفجر، العشاء: زاوية أو «دقائق بعد المغرب» نصاً]
export const METHODS = {umm:['أم القرى',18.5,'90'],mwl:['رابطة العالم الإسلامي',18,17],egypt:['الهيئة المصرية',19.5,17.5],kuwait:['الكويت',18,17.5],qatar:['قطر',18,'90'],karachi:['كراتشي',18,18],isna:['أمريكا الشمالية',15,15]};

/* ---------- الفلك (طريقة PrayTimes.org) ---------- */
const R = Math.PI / 180;
const sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R), tan = (d) => Math.tan(d * R);
const asin = (x) => Math.asin(x) / R, acos = (x) => Math.acos(x) / R, atan2 = (y, x) => Math.atan2(y, x) / R;
const acot = (x) => Math.atan(1 / x) / R;
const fixA = (a) => a - 360 * Math.floor(a / 360), fixH = (a) => a - 24 * Math.floor(a / 24);

export function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/** ميل الشمس ومعادلة الزمن (بالساعات) ليوم جولياني. */
export function sunPosition(jd) {
  const D = jd - 2451545, g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
  const L = fixA(q + 1.915 * sin(g) + 0.02 * sin(2 * g)), e = 23.439 - 0.00000036 * D;
  const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fixH(RA) };
}

/* ---------- الهجري (تقويم أم القرى من Intl، وإلا الهجري الحسابي) ---------- */
let HF;
try {
  HF = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
  if (!/islamic/.test(HF.resolvedOptions().calendar)) throw 0;
} catch (e) {
  HF = new Intl.DateTimeFormat('en-u-ca-islamic-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
}
const hcache = new Map();
/** التاريخ الهجري {d, m, y} لوقت مزاح، مع تعديل بالأيام. */
export function hijri(ms, adj = 0) {
  const k = ms + adj * 864e5;
  if (hcache.has(k)) return hcache.get(k);
  const p = {};
  for (const x of HF.formatToParts(new Date(k))) p[x.type] = x.value;
  const r = { d: +p.day, m: +p.month, y: parseInt(p.year) };
  hcache.set(k, r);
  return r;
}
/** المناسبات الهجرية الثابتة: [الشهر، اليوم، الاسم]. */
export const HIJRI_OCCASIONS = [[1, 1, 'رأس السنة الهجرية'], [1, 10, 'يوم عاشوراء'], [9, 1, 'بداية شهر رمضان'], [10, 1, 'عيد الفطر'], [12, 9, 'يوم عرفة'], [12, 10, 'عيد الأضحى']];

/* ---------- المواقيت ---------- */
/**
 * مواقيت يومٍ يبدأ عند mid. cfg = {lat, lng, tz, method, asr (١ الجمهور، ٢ الحنفية), adj:{fajr…}, hijriAdj}.
 * تُرجع لكل وقت مقرَّباً لأقرب دقيقة (مع التعديل اليدوي)، و«_وقت» غير مقرَّب، و ram (هل اليوم من رمضان).
 */
export function prayerTimes(mid, cfg) {
  const dt = new Date(mid), y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
  const lat = +cfg.lat, lng = +cfg.lng, tz = +cfg.tz, M = METHODS[cfg.method] || METHODS.umm, adj = cfg.adj || {};
  const jd = julian(y, m, d) - lng / 360, sp = (t) => sunPosition(jd + t), m12 = (t) => fixH(12 - sp(t).eqt);
  const ang = (a, t, ccw) => {
    const de = sp(t).decl, T = acos((-sin(a) - sin(de) * sin(lat)) / (cos(de) * cos(lat))) / 15;
    return m12(t) + (ccw ? -T : T);
  };
  const asrT = (f, t) => { const de = sp(t).decl; return ang(-acot(f + tan(Math.abs(lat - de))), t); };
  const r = { fajr: ang(M[1], 5 / 24, 1), sunrise: ang(0.833, 6 / 24, 1), dhuhr: m12(0.5), asr: asrT(+(cfg.asr ?? 1), 13 / 24), maghrib: ang(0.833, 18 / 24) };
  const ram = hijri(mid, cfg.hijriAdj || 0).m === 9;
  // أم القرى: العشاء بعد المغرب بـ٩٠ دقيقة، و١٢٠ في رمضان.
  r.isha = typeof M[2] === 'string' ? r.maghrib + (+M[2] + (ram && cfg.method === 'umm' ? 30 : 0)) / 60 : ang(M[2], 18 / 24);
  const o = { ram, mid };
  for (const k in r) {
    const raw = mid + (r[k] + tz - lng / 15) * 36e5;
    o[k] = Math.round((raw + (adj[k] || 0) * 6e4) / 6e4) * 6e4;
    o['_' + k] = raw;
  }
  return o;
}

/* ---------- توقيت البكور (من مستودع BUKUR: الساعة ٠ = ٠٨:٠٠، خمسة أطوار، ٢٤ اسماً) ---------- */
export const BUKUR_NAMES = ['ساعة الصفر', 'ساعة البداية', 'ساعة النشاط', 'ساعة العمل', 'ساعة الذروة', 'ساعة الجسر', 'ساعة الوصل', 'ساعة الإبداع', 'ساعة التأمل', 'ساعة الراحة', 'ساعة الغروب', 'ساعة الأُفُق', 'ساعة المراجعة', 'ساعة السكينة', 'ساعة الهدوء', 'ساعة الليل', 'ساعة العمق', 'ساعة الصمت', 'ساعة السر', 'ساعة الفجر', 'ساعة السَحَر', 'ساعة النور', 'ساعة الإشراق', 'ساعة الختم'];
/** [من، إلى، الاسم، اللون] بساعات البكور. */
export const BUKUR_PHASES = [[0, 5, 'البَدء', '#D4AF37'], [5, 10, 'الوُصلة', '#8B5CF6'], [10, 14, 'الكَشف', '#DC2626'], [14, 18, 'الوَقفة', '#2563EB'], [18, 24, 'الرُجوع', '#059669']];
/** ساعة البكور العشرية (٠–٢٤) لوقت مزاح: BUKUR = (الساعة − ٨ + ٢٤) mod ٢٤. */
export const bukurHour = (ms) => ((ms % 864e5) / 36e5 - 8 + 24) % 24;
export const bukurPhase = (b) => BUKUR_PHASES.find((p) => b >= p[0] && b < p[1]);

/* ---------- برنامج اليوم ---------- */
export const PRAYER_NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
export const P5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
/** اسم الصلاة، والظهر يوم الجمعة «الجمعة». */
export const prayerName = (p, ms) => (p === 'dhuhr' && new Date(ms).getUTCDay() === 5 ? 'الجمعة' : PRAYER_NAMES[p]);
/** نهاية الصلاة: الأذان + مدة الإقامة + مدة الصلاة. */
export const prayerEnd = (T, p, S) => T[p] + (S.iq[p] + S.prayMin) * 6e4;
/** «HH:MM» ← دقائق من منتصف الليل، أو null. */
export const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };

/**
 * فقرات يومٍ: T مواقيته، Tn مواقيت اليوم التالي، mid بدايته. onlyNight = فقرات الليل فقط (النوم والإطفاء).
 * كل فقرة {k, s, e, t} و k من: wird · after · am · music · pm · sleep · off.
 */
export function daySegments(T, Tn, mid, onlyNight, S) {
  const L = [];
  if (!onlyNight) {
    P5.forEach((p, i) => {
      const nm = prayerName(p, mid);
      if (+S.wirdOn) L.push({ k: 'wird', p, i, s: T[p] - S.wird * 6e4, e: T[p], t: 'وِرد قبل صلاة ' + nm });
      L.push({ k: 'after', p, s: prayerEnd(T, p, S), e: prayerEnd(T, p, S) + S.afterMin * 6e4, t: 'أذكار بعد صلاة ' + nm });
    });
    L.push({ k: 'am', s: prayerEnd(T, 'fajr', S) + S.afterMin * 6e4, e: T.sunrise + 20 * 6e4, t: 'أذكار الصباح' });
    const mf = toMin(S.musicFrom), mt = toMin(S.musicTo);
    if (S.place === 'home' && +S.musicOn && mf != null && mt != null) L.push({ k: 'music', s: mid + mf * 6e4, e: mid + mt * 6e4, t: 'موسيقى هادئة · وقت الفطور' });
    L.push({ k: 'pm', s: prayerEnd(T, 'asr', S) + S.afterMin * 6e4, e: T.maghrib - (+S.wirdOn ? S.wird : 0) * 6e4, t: 'أذكار المساء' });
  }
  const bm = toMin(S.bed);
  if (bm != null) {
    // موعد نوم قبل الظهر يُعدّ من الليلة التالية (مثل ٠٠:٣٠).
    const bed = mid + bm * 6e4 + (bm < 720 ? 864e5 : 0), wake = Tn.fajr - S.wakeOn * 6e4, se = Math.min(bed + S.sleepH * 36e5, wake);
    L.push({ k: 'sleep', s: bed, e: se, t: 'قرآن قبل النوم' });
    L.push({ k: 'off', s: se, e: wake, t: 'الشاشة مطفأة' });
  }
  return L.filter((x) => x.e > x.s);
}

/** فقرات أمس (ليله) واليوم مرتبة — ما تعرضه الشاشة ليوم mid. */
export const dayProgram = (Tm, T0, Tp, mid, S) =>
  [...daySegments(Tm, T0, mid - 864e5, 1, S), ...daySegments(T0, Tp, mid, 0, S)].sort((a, b) => a.s - b.s);

/** الفقرة الحالية: أحدث فقرة بدأت ولم تنتهِ. */
export const segmentAt = (segs, n) => segs.filter((x) => x.s <= n && n < x.e).pop() || null;

/**
 * طور الصلاة عند n: pre (قبل الأذان) · adhan (أول ٤ دقائق أو مدة الإقامة إن قلّت) · iqama (عدّ الإقامة) · pray · ''.
 * A وقت الأذان، I وقت الإقامة.
 */
export function prayerPhase(n, T, S) {
  for (const p of P5) {
    const A = T[p], I = A + S.iq[p] * 6e4, ad = Math.min(4, S.iq[p]) * 6e4;
    if (n >= A - S.pre * 6e4 && n < A) return { k: 'pre', p, A, I };
    if (n >= A && n < A + ad) return { k: 'adhan', p, A, I };
    if (n >= A + ad && n < I) return { k: 'iqama', p, I };
    if (n >= I && n < I + S.prayMin * 6e4) return { k: 'pray', p };
  }
  return { k: '' };
}

/* ---------- عرض الآيات ---------- */
/** تجميع الآيات [السورة، الرقم، النص] في شرائح: سورة واحدة لكل شريحة، وحتى ~٢٣٠ حرفاً. */
export function quranSlides(list, max = 230) {
  const out = []; let cur = [], len = 0;
  for (const v of list) {
    if (cur.length && (len + v[2].length > max || cur[0][0] !== v[0])) { out.push(cur); cur = []; len = 0; }
    cur.push(v); len += v[2].length;
  }
  if (cur.length) out.push(cur);
  return out;
}
/** الجزء i (٠–٤) من سورة: ٦ آيات لكل صلاة، فتُختم سورة الملك (٣٠ آية) في اليوم. */
export const wirdChunk = (ayat, i, per = 6) => ayat.slice(i * per, i * per + per);
