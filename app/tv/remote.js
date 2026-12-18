// صفحة الجوال: تُربط بالتلفاز (رابط QR أو الرمز القصير)، وتعرض الإعدادات وترسلها.
// متصفحات الجوال حديثة، فتُحمَّل الوحدات مباشرة بلا حزمة.
import { SCHEMA, sanitizeSettings } from './settings.js';
import { CITIES } from './core.js';
import { PAIR_RE, CODE_RE, normalizeCode } from './pairing.js';
import { firebaseClient, SERVER_TIME } from './fb.js';
import { firebaseConfig } from './firebase-config.js';

const $ = (id) => document.getElementById(id);
const KEY = 'bukur-remote-pair';
const store = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) };
const show = (id, on) => $(id).classList.toggle('hide', !on);
const status = (t, cls = '') => { $('status').textContent = t; $('status').className = cls; };

const cfg = firebaseConfig(location);
let fb = null, pid = null, current = null;

const getPath = (o, k) => k.split('.').reduce((v, p) => (v == null ? undefined : v[p]), o);

function buildForm(s) {
  const form = $('form');
  form.textContent = '';
  const sections = new Map();
  for (const [k, type, opt, label, section] of SCHEMA) {
    if (!sections.has(section)) {
      const fs = document.createElement('fieldset'), lg = document.createElement('legend');
      lg.textContent = section; fs.append(lg); form.append(fs); sections.set(section, fs);
    }
    const id = 'k-' + k.replace('.', '-'), wrap = document.createElement('div');
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = label;
    let el;
    if (type === 'enum') {
      el = document.createElement('select');
      for (const [v, t] of opt) { const o = document.createElement('option'); o.value = String(v); o.textContent = t; el.append(o); }
    } else if (type === 'str' && opt.lines) {
      el = document.createElement('textarea');
    } else {
      el = document.createElement('input');
      if (type === 'num') { el.type = 'number'; el.inputMode = 'decimal'; el.min = opt.min; el.max = opt.max; el.step = opt.step; }
      else if (type === 'time') el.type = 'time';
      else el.maxLength = opt.max;
    }
    el.id = id; el.dataset.k = k;
    const v = getPath(s, k); el.value = v == null ? '' : String(v);
    wrap.append(lab, el); sections.get(section).append(wrap);
  }
  // اختيار مدينة يملأ إحداثياتها وطريقتها (كما في التلفاز).
  form.querySelector('[data-k="city"]').addEventListener('change', (e) => {
    const c = CITIES[e.target.value];
    if (!c || c[1] == null) return;
    for (const [k, v] of [['lat', c[1]], ['lng', c[2]], ['tz', c[3]], ['method', c[4]]]) form.querySelector(`[data-k="${k}"]`).value = String(v);
  });
  for (const k of ['lat', 'lng']) form.querySelector(`[data-k="${k}"]`).addEventListener('input', () => { form.querySelector('[data-k="city"]').value = 'custom'; });
  show('form', true); show('bar', true);
}

function readForm() {
  const raw = {};
  for (const el of $('form').querySelectorAll('[data-k]')) {
    const ks = el.dataset.k.split('.');
    if (ks.length > 1) (raw[ks[0]] = raw[ks[0]] || {})[ks[1]] = el.value; else raw[ks[0]] = el.value;
  }
  return sanitizeSettings(raw, current);
}

async function load() {
  status('جارٍ التحميل…');
  const d = await fb.get(`tv/${pid}`);
  if (!d || !d.s) throw new Error('none');
  current = sanitizeSettings(d.s);
  $('who').textContent = `مربوط بشاشة «${current.name}».`;
  buildForm(current);
  status('');
}

async function save() {
  const next = readForm();
  $('save').disabled = true;
  status('جارٍ الإرسال…');
  try {
    const w = await fb.put(`tv/${pid}`, { s: next, at: SERVER_TIME, from: 'phone' });
    current = next;
    status('أُرسلت؛ بانتظار التلفاز…');
    const sentAt = w && typeof w.at === 'number' ? w.at : 0;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const ack = await fb.get(`tv/${pid}/ack`).catch(() => null);
      if (typeof ack === 'number' && ack >= sentAt) { status('طُبّقت على التلفاز ✓', 'ok'); return; }
    }
    status('حُفظت، وستُطبَّق حين يتصل التلفاز بالإنترنت.');
  } catch (e) {
    status('تعذّر الإرسال: تحقّق من الاتصال.', 'err');
  } finally { $('save').disabled = false; }
}

async function byCode() {
  const c = normalizeCode($('code').value);
  $('codeErr').textContent = '';
  if (!CODE_RE.test(c)) { $('codeErr').textContent = 'الرمز ٦ أحرف كما يظهر على التلفاز.'; return; }
  $('codeGo').disabled = true;
  try {
    const d = await fb.get(`code/${c}`);
    if (!d || !PAIR_RE.test(d.p)) throw new Error('no');
    pid = d.p; localStorage.setItem(KEY, pid);
    show('codeBox', false);
    await load();
  } catch (e) {
    $('codeErr').textContent = 'الرمز غير صحيح أو انتهت صلاحيته؛ اعرض رمزاً جديداً على التلفاز.';
  } finally { $('codeGo').disabled = false; }
}

$('codeGo').addEventListener('click', byCode);
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') byCode(); });
$('save').addEventListener('click', save);
$('forget').addEventListener('click', () => {
  localStorage.removeItem(KEY); history.replaceState(null, '', location.pathname + location.search);
  pid = null; current = null; show('form', false); show('bar', false); show('codeBox', true);
  $('who').textContent = 'فُصل هذا الجوال.';
});

(async () => {
  if (!cfg) { show('off', true); return; }
  fb = firebaseClient(cfg, store);
  const h = location.hash.slice(1);
  if (PAIR_RE.test(h)) { pid = h; localStorage.setItem(KEY, pid); } else if (PAIR_RE.test(localStorage.getItem(KEY) || '')) pid = localStorage.getItem(KEY);
  if (!pid) { show('codeBox', true); return; }
  // المعرّف لا يبقى في شريط العنوان (لئلا يُشارك الرابط بالخطأ)؛ يكفي حفظه في الجوال.
  history.replaceState(null, '', location.pathname + location.search);
  try { await load(); } catch (e) { status('تعذّر الوصول إلى الشاشة؛ اعرض رمزاً جديداً على التلفاز.', 'err'); show('codeBox', true); }
})();
