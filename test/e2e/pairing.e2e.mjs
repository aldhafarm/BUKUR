// اختبار الربط من طرف إلى طرف على محاكي Firebase (لا يلمس مشروع bukur8).
//   npx firebase-tools emulators:exec --only database,auth --project demo-bukur \
//     "node --experimental-eventsource test/e2e/pairing.e2e.mjs"
// ليس ضمن npm test لأنه يحتاج المحاكي (Java + firebase-tools).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firebaseClient, SERVER_TIME } from '../../app/tv/fb.js';
import { firebaseConfig } from '../../app/tv/firebase-config.js';
import { DEFAULTS, sanitizeSettings } from '../../app/tv/settings.js';
import { pairIdFrom, codeFrom } from '../../app/tv/pairing.js';
import { randomBytes } from 'node:crypto';

const cfg = firebaseConfig({ hostname: 'localhost', search: '?emu=1' });
const mem = () => { const m = new Map(); return { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; };
const tv = firebaseClient(cfg, mem()), phone = firebaseClient(cfg, mem()), stranger = firebaseClient(cfg, mem());
const pid = pairIdFrom(randomBytes(16)), code = codeFrom(randomBytes(6));
const raw = async (method, path, body, auth) => {
  const q = [auth ? `auth=${encodeURIComponent(auth)}` : '', cfg.dbQuery].filter(Boolean).join('&');
  const r = await fetch(`${cfg.databaseURL}/${path}.json?${q}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return r.status;
};
const tvDoc = (s, from = 'tv') => ({ s, at: SERVER_TIME, from });

test('التلفاز ينشر إعداداته ورمزاً قصيراً', async () => {
  await tv.put(`tv/${pid}`, tvDoc(DEFAULTS));
  await tv.put(`code/${code}`, { p: pid, at: SERVER_TIME });
  // رمز حيّ لا يُستولى عليه
  assert.equal(await raw('PUT', `code/${code}`, { p: pairIdFrom(randomBytes(16)), at: SERVER_TIME }, await stranger.idToken()), 401);
});

test('الجوال يجد المعرّف بالرمز ويقرأ الإعدادات الحالية', async () => {
  const c = await phone.get(`code/${code}`);
  assert.equal(c.p, pid);
  const d = await phone.get(`tv/${pid}`);
  assert.equal(d.from, 'tv');
  assert.deepEqual(sanitizeSettings(d.s), DEFAULTS);
});

test('ما يكتبه الجوال يصل إلى التلفاز فوراً، والتلفاز يؤكّد الاستلام', async () => {
  const got = [];
  const stop = tv.watch(`tv/${pid}`, (v) => got.push(v));
  await new Promise((r) => setTimeout(r, 800));
  const next = sanitizeSettings({ ...DEFAULTS, name: 'مسجد الحي', place: 'mosque', iq: { ...DEFAULTS.iq, fajr: 30 } });
  const t0 = Date.now();
  await phone.put(`tv/${pid}`, tvDoc(next, 'phone'));
  while (!got.some((v) => v && v.from === 'phone') && Date.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 50));
  stop();
  const v = got.find((x) => x && x.from === 'phone');
  assert.ok(v, 'لم يصل التحديث');
  assert.equal(v.s.name, 'مسجد الحي');
  assert.equal(v.s.iq.fajr, 30);
  console.log(`  وصل خلال ${Date.now() - t0} ms`);
  await tv.put(`tv/${pid}/ack`, SERVER_TIME);
  assert.equal(typeof (await phone.get(`tv/${pid}/ack`)), 'number');
});

test('القواعد ترفض: بلا دخول، والسرد، والمفاتيح الغريبة، والقيم خارج الحدود، والوقت المزوّر', async () => {
  const t = await stranger.idToken();
  const ok = sanitizeSettings(DEFAULTS);
  const cases = {
    'قراءة بلا دخول': ['GET', `tv/${pid}`, undefined, null],
    'سرد كل التلفزيونات': ['GET', 'tv', undefined, t],
    'سرد كل الرموز': ['GET', 'code', undefined, t],
    'معرّف قصير': ['PUT', 'tv/short', tvDoc(ok), t],
    'مفتاح إعداد غريب': ['PUT', `tv/${pid}`, tvDoc({ ...ok, evil: 'x' }), t],
    'إقامة ٩٩٩ دقيقة': ['PUT', `tv/${pid}`, tvDoc({ ...ok, iq: { ...ok.iq, fajr: 999 } }), t],
    'نص طويل جداً': ['PUT', `tv/${pid}`, tvDoc({ ...ok, events: 'x'.repeat(3001) }), t],
    'وقت من ساعة الجهاز': ['PUT', `tv/${pid}`, { s: ok, at: Date.now(), from: 'phone' }, t],
    'مصدر مجهول': ['PUT', `tv/${pid}`, { s: ok, at: SERVER_TIME, from: 'x' }, t],
    'حقل إضافي': ['PUT', `tv/${pid}`, { ...tvDoc(ok), extra: 1 }, t],
    'رمز بأحرف ملتبسة': ['PUT', 'code/ABCDE0', { p: pid, at: SERVER_TIME }, t],
    'رمز يشير إلى معرّف فاسد': ['PUT', `code/${codeFrom(randomBytes(6))}`, { p: '../x', at: SERVER_TIME }, t],
  };
  const wrong = [];
  for (const [name, [m, p, b, a]] of Object.entries(cases)) {
    const st = await raw(m, p, b, a);
    if (st !== 401) wrong.push(`${name}: ${st}`);
  }
  assert.deepEqual(wrong, []);
  // وما زالت الإعدادات كما كتبها الجوال
  assert.equal((await phone.get(`tv/${pid}`)).s.name, 'مسجد الحي');
});
