// فحص الإعدادات القادمة من الجوال، ورموز الربط، وتطابق قواعد القاعدة مع وصف الإعدادات.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, SCHEMA, TOP_KEYS, sanitizeSettings, checkValue } from '../app/tv/settings.js';
import { pairIdFrom, codeFrom, normalizeCode, PAIR_RE, CODE_RE, CODE_ALPHABET, remoteUrl } from '../app/tv/pairing.js';

const RULES = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8')).rules;
const MAIN = readFileSync(new URL('../app/tv/main.js', import.meta.url), 'utf8');

test('الافتراضي يمرّ كما هو', () => {
  assert.deepEqual(sanitizeSettings(DEFAULTS), DEFAULTS);
  assert.deepEqual(sanitizeSettings(undefined), DEFAULTS);
  assert.deepEqual(sanitizeSettings('x'), DEFAULTS);
});

test('كل مفتاح في الافتراضي موصوف، وكل وصف له افتراضي', () => {
  const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, p + k + '.') : [p + k]));
  assert.deepEqual(flat(DEFAULTS).sort(), SCHEMA.map(([k]) => k).sort());
  for (const [k, type, opt] of SCHEMA) {
    const v = k.split('.').reduce((o, p) => o[p], DEFAULTS);
    assert.deepEqual(checkValue(type, opt, v), v, `الافتراضي ${k} لا يمرّ بفحصه`);
  }
});

test('الأرقام: تُحوَّل من النص وتُقصّ إلى حدودها، وغير الرقم يُرفض', () => {
  const s = sanitizeSettings({ iq: { fajr: '30', isha: 999, asr: -5, dhuhr: 'abc' }, vol: 150, lat: 'NaN', tz: '' });
  assert.equal(s.iq.fajr, 30);
  assert.equal(s.iq.isha, 60);
  assert.equal(s.iq.asr, 1);
  assert.equal(s.iq.dhuhr, DEFAULTS.iq.dhuhr);
  assert.equal(s.vol, 100);
  assert.equal(s.lat, DEFAULTS.lat);
  assert.equal(s.tz, DEFAULTS.tz);
});

test('القوائم: قيمة معروفة فقط، ونوعها كنوع الوصف', () => {
  const s = sanitizeSettings({ place: 'mosque', city: 'cairo', method: 'evil', asr: '2', voice: '0', digits: 'en' });
  assert.equal(s.place, 'mosque');
  assert.equal(s.city, 'cairo');
  assert.equal(s.method, DEFAULTS.method);
  assert.equal(s.asr, 2);
  assert.equal(s.voice, 0);
  assert.equal(s.digits, 'en');
});

test('النصوص والأوقات: طول محدود، بلا محارف تحكّم، وأوقات صحيحة فقط', () => {
  const s = sanitizeSettings({ name: 'أ'.repeat(100) + '\u0007', events: 'سطر ١\nسطر ٢\u0000', bed: '25:00', musicFrom: '6:00', musicTo: '06:30' });
  assert.equal(s.name.length, 60);
  assert.equal(s.events, 'سطر ١\nسطر ٢');
  assert.equal(s.bed, DEFAULTS.bed);
  assert.equal(s.musicFrom, DEFAULTS.musicFrom);
  assert.equal(s.musicTo, '06:30');
  assert.equal(sanitizeSettings({ name: 'سطر\nثانٍ' }).name, 'سطرثانٍ');
});

test('المفاتيح غير المعروفة تُحذف، والأساس المعطى يُحترم', () => {
  const base = { ...DEFAULTS, name: 'المسجد' };
  const s = sanitizeSettings({ __proto__evil: 1, constructor: 'x', files: ['a'], toString: 'y' }, base);
  assert.deepEqual(Object.keys(s).sort(), TOP_KEYS.slice().sort());
  assert.equal(s.name, 'المسجد');
  assert.equal(sanitizeSettings(JSON.parse('{"__proto__":{"polluted":1}}')).polluted, undefined);
  assert.equal({}.polluted, undefined);
});

test('معرّف الربط: ٢٢ حرفاً base64url من ١٦ بايتاً', () => {
  assert.equal(pairIdFrom(new Uint8Array(16)), 'A'.repeat(22));
  assert.equal(pairIdFrom(new Uint8Array(16).fill(255)), '_'.repeat(21) + 'w');
  const id = pairIdFrom(Uint8Array.from({ length: 16 }, (_, i) => i * 17));
  assert.match(id, PAIR_RE);
  assert.throws(() => pairIdFrom(new Uint8Array(15)));
});

test('الرمز القصير: ٦ أحرف من أبجدية لا تلتبس، ويُوحَّد ما يكتبه المستخدم', () => {
  assert.equal(CODE_ALPHABET.length, 32);
  assert.equal(/[IO01]/.test(CODE_ALPHABET), false);
  assert.equal(codeFrom(Uint8Array.from([0, 31, 32, 63, 255, 100])), 'A9A99E');
  for (let i = 0; i < 50; i++) assert.match(codeFrom(Uint8Array.from({ length: 6 }, () => Math.floor(Math.random() * 256))), CODE_RE);
  assert.equal(normalizeCode(' ab3-k7q '), 'AB3K7Q');
  assert.equal(CODE_RE.test(normalizeCode('AB3K7O')), false);
  assert.equal(remoteUrl('https://x/remote.html', 'ID'), 'https://x/remote.html#ID');
});

test('قواعد القاعدة تسمح بمفاتيح الوصف فقط، وبنفس صيغة المعرّف والرمز', () => {
  const s = RULES.tv.$pid.s;
  const allowed = /\^\(([^)]*)\)\$/.exec(s.$k['.validate'])[1].split('|');
  assert.deepEqual(allowed.sort(), TOP_KEYS.filter((k) => k !== 'adj' && k !== 'iq').sort());
  assert.ok(s.adj && s.iq);
  assert.ok(RULES.tv.$pid['.read'].includes(PAIR_RE.source));
  assert.ok(RULES.code.$c['.write'].includes(CODE_RE.source));
  assert.equal(RULES['.read'], false);
  assert.equal(RULES['.write'], false);
});

test('الشاشة تستعمل الافتراضي نفسه', () => {
  assert.match(MAIN, /import \{[^}]*\bDEFAULTS\b[^}]*\} from '\.\/settings\.js'/);
  assert.equal(/const DEF=\{/.test(MAIN), false);
});
