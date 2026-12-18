// إعدادات شاشة البكور: القيم الافتراضية، ووصف كل إعداد (النوع والحدود والتسمية)،
// وفحص ما يصل من الجوال قبل تطبيقه على التلفاز. دوال نقية — test/tv-settings.test.mjs.
import { CITIES, METHODS } from './core.js';

export const DEFAULTS = {
  name: 'بيت العائلة', place: 'home', city: 'riyadh', lat: 24.7136, lng: 46.6753, tz: 3, method: 'umm', asr: 1, hijriAdj: 0,
  adj: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, iq: { fajr: 25, dhuhr: 20, asr: 20, maghrib: 10, isha: 20 }, prayMin: 12,
  pre: 10, iqRemind: 5, voice: 1, wirdOn: 1, wird: 15, afterMin: 10, musicOn: 1, musicFrom: '07:00', musicTo: '08:00',
  bed: '22:30', sleepH: 3, wakeOn: 20, vol: 70, h12: 1, digits: 'ar',
  events: '2026-12-20 | زيارة الجدة بعد العصر\n2026-12-25 | محاضرة في الجامع بعد العشاء\n2027-01-03 | بدء حلقة التحفيظ للأطفال',
};

const P5 = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PN = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const yesNo = [[1, 'نعم'], [0, 'لا']];

/**
 * وصف الإعدادات بالترتيب الذي يظهر به في نموذج الجوال.
 * [المفتاح، النوع، خيارات، التسمية، القسم]
 *   num: {min, max, step} · enum: [[قيمة، تسمية]…] · str: {max} · time: «HH:MM»
 * المفاتيح المركّبة (adj.fajr) تُخزَّن داخل كائن.
 */
export const SCHEMA = [
  ['name', 'str', { max: 60 }, 'الاسم على الشاشة', 'عام'],
  ['place', 'enum', [['home', 'البيت'], ['mosque', 'المسجد']], 'مكان التشغيل', 'عام'],
  ['city', 'enum', Object.entries(CITIES).map(([k, v]) => [k, v[0]]), 'المدينة', 'الموقع والتقويم'],
  ['lat', 'num', { min: -90, max: 90, step: 0.0001 }, 'خط العرض', 'الموقع والتقويم'],
  ['lng', 'num', { min: -180, max: 180, step: 0.0001 }, 'خط الطول', 'الموقع والتقويم'],
  ['tz', 'num', { min: -12, max: 14, step: 0.5 }, 'فرق التوقيت عن غرينتش', 'الموقع والتقويم'],
  ['method', 'enum', Object.entries(METHODS).map(([k, v]) => [k, v[0]]), 'طريقة الحساب', 'الموقع والتقويم'],
  ['asr', 'enum', [[1, 'الجمهور'], [2, 'الحنفي']], 'العصر', 'الموقع والتقويم'],
  ['hijriAdj', 'num', { min: -2, max: 2, step: 1 }, 'تعديل التاريخ الهجري (أيام)', 'الموقع والتقويم'],
  ...P5.map((p) => [`adj.${p}`, 'num', { min: -30, max: 30, step: 1 }, `تعديل ${PN[p]} (دقائق)`, 'تعديل المواقيت']),
  ...P5.map((p) => [`iq.${p}`, 'num', { min: 1, max: 60, step: 1 }, `الإقامة بعد أذان ${PN[p]} (دقائق)`, 'الإقامة']),
  ['prayMin', 'num', { min: 1, max: 60, step: 1 }, 'مدة الصلاة (دقائق)', 'الإقامة'],
  ['pre', 'num', { min: 0, max: 60, step: 1 }, 'تنبيه قبل الأذان (دقائق)', 'التنبيهات'],
  ['iqRemind', 'num', { min: 0, max: 30, step: 1 }, 'تذكير قبل الإقامة (دقائق)', 'التنبيهات'],
  ['voice', 'enum', [[1, 'صوت ناطق'], [0, 'نغمة فقط']], 'التنبيه', 'التنبيهات'],
  ['vol', 'num', { min: 0, max: 100, step: 5 }, 'مستوى الصوت ٪', 'التنبيهات'],
  ['wirdOn', 'enum', yesNo, 'وِرد قبل كل صلاة', 'البرنامج'],
  ['wird', 'num', { min: 5, max: 60, step: 1 }, 'مدة الورد (دقائق)', 'البرنامج'],
  ['afterMin', 'num', { min: 3, max: 60, step: 1 }, 'أذكار بعد الصلاة (دقائق)', 'البرنامج'],
  ['musicOn', 'enum', yesNo, 'موسيقى الفطور (البيت فقط)', 'البرنامج'],
  ['musicFrom', 'time', null, 'الموسيقى من', 'البرنامج'],
  ['musicTo', 'time', null, 'الموسيقى إلى', 'البرنامج'],
  ['bed', 'time', null, 'موعد النوم', 'الليل'],
  ['sleepH', 'num', { min: 0.5, max: 8, step: 0.5 }, 'قرآن قبل النوم (ساعات)', 'الليل'],
  ['wakeOn', 'num', { min: 5, max: 120, step: 5 }, 'تعمل الشاشة قبل الفجر بـ (دقائق)', 'الليل'],
  ['h12', 'enum', [[1, '١٢ ساعة'], [0, '٢٤ ساعة']], 'نظام الساعة', 'العرض'],
  ['digits', 'enum', [['ar', '٠١٢٣'], ['en', '0123']], 'الأرقام', 'العرض'],
  ['events', 'str', { max: 3000, lines: true }, 'مناسبات خاصة (سطر لكل مناسبة: 2026-12-20 | العنوان)', 'المناسبات'],
];

/** المفاتيح العليا المسموح بها (لقواعد قاعدة البيانات والاختبار). */
export const TOP_KEYS = [...new Set(SCHEMA.map(([k]) => k.split('.')[0]))];

const getPath = (o, k) => k.split('.').reduce((v, p) => (v == null ? undefined : v[p]), o);
function setPath(o, k, v) {
  const ps = k.split('.'), last = ps.pop();
  let t = o;
  for (const p of ps) t = t[p] = t[p] && typeof t[p] === 'object' ? t[p] : {};
  t[last] = v;
}

/** يفحص قيمة واحدة: تُرجع القيمة المصحّحة أو undefined إن رُفضت. */
export function checkValue(type, opt, v) {
  if (type === 'num') {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    if (!Number.isFinite(n)) return undefined;
    return Math.min(opt.max, Math.max(opt.min, n));
  }
  if (type === 'enum') { const hit = opt.find(([x]) => String(x) === String(v)); return hit ? hit[0] : undefined; }
  if (type === 'str') {
    if (typeof v !== 'string') return undefined;
    // لا محارف تحكّم (ما عدا السطر الجديد في النص متعدد الأسطر).
    const s = v.replace(opt.lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, '');
    return s.slice(0, opt.max);
  }
  if (type === 'time') return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined;
  return undefined;
}

/**
 * إعدادات آمنة من مدخل غير موثوق (الجوال أو التخزين): كل مفتاح معروف يُفحص، وما رُفض أو غاب
 * يأخذ قيمته من base، وما ليس في الوصف يُحذف.
 */
export function sanitizeSettings(raw, base = DEFAULTS) {
  const out = JSON.parse(JSON.stringify(base));
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const [k, type, opt] of SCHEMA) {
    const v = checkValue(type, opt, getPath(src, k));
    if (v !== undefined) setPath(out, k, v);
  }
  for (const k of Object.keys(out)) if (!TOP_KEYS.includes(k)) delete out[k];
  return out;
}
