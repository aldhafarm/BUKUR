// عميل Firebase صغير بلا مكتبة Google: دخول مجهول + Realtime Database عبر REST وEventSource.
// لماذا بلا SDK: يعمل على متصفحات تلفزيونات ٢٠٢٠ (Chromium 68) ويبقى الحجم صغيراً،
// والبث (EventSource) يوصل تغييرات الجوال إلى التلفاز فوراً دون استعلام متكرر.
//
// cfg = { apiKey, databaseURL, authOrigin?, dbQuery? }
//   authOrigin: أصل خدمة الدخول (المحاكي: http://127.0.0.1:9099/) — افتراضاً خوادم Google.
//   dbQuery:    معاملات إضافية لعناوين القاعدة (المحاكي: ns=<المشروع>).
// store = { get(k), set(k, v) } لحفظ رمز الدخول (localStorage عادة).

export function firebaseClient(cfg, store) {
  const AUTH = cfg.authOrigin || 'https://';
  const TOKEN_KEY = 'bukur-fb-token';
  let tok = null;
  try { tok = JSON.parse(store.get(TOKEN_KEY) || 'null'); } catch (e) { tok = null; }
  const keep = (t) => { tok = t; try { store.set(TOKEN_KEY, JSON.stringify(t)); } catch (e) { /* ignore */ } };

  async function post(url, body, form) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || `HTTP ${r.status}`);
    return j;
  }

  /** رمز دخول صالح: من الذاكرة، أو بالتجديد، أو بدخول مجهول جديد. */
  async function idToken(force) {
    if (!force && tok && tok.id && tok.exp - 60e3 > Date.now()) return tok.id;
    if (tok && tok.refresh) {
      try {
        const j = await post(`${AUTH}securetoken.googleapis.com/v1/token?key=${cfg.apiKey}`, { grant_type: 'refresh_token', refresh_token: tok.refresh }, true);
        keep({ id: j.id_token, refresh: j.refresh_token, exp: Date.now() + (+j.expires_in || 3600) * 1e3, uid: j.user_id });
        return tok.id;
      } catch (e) { /* سقط التجديد: دخول جديد */ }
    }
    const j = await post(`${AUTH}identitytoolkit.googleapis.com/v1/accounts:signUp?key=${cfg.apiKey}`, { returnSecureToken: true });
    keep({ id: j.idToken, refresh: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1e3, uid: j.localId });
    return tok.id;
  }

  const url = (path, id) => `${cfg.databaseURL.replace(/\/$/, '')}/${path}.json?auth=${encodeURIComponent(id)}${cfg.dbQuery ? '&' + cfg.dbQuery : ''}`;

  async function req(method, path, body) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(url(path, await idToken(attempt > 0)), { method, body: body === undefined ? undefined : JSON.stringify(body) });
      if (r.status === 401 && attempt === 0) continue; // رمز منتهٍ: جدّد وأعد
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error((j && j.error) || `HTTP ${r.status}`);
      return j;
    }
  }

  /**
   * بث مسار: onValue(القيمة كاملة) عند الاتصال وعند كل تغيير. يعيد الاتصال تلقائياً
   * (انتهاء الرمز، انقطاع الشبكة) بتأخير متزايد حتى دقيقة. يُرجع دالة الإيقاف.
   */
  function watch(path, onValue, onState) {
    let es = null, stopped = false, wait = 2e3, timer = 0;
    const state = (s) => { try { onState && onState(s); } catch (e) { /* ignore */ } };
    const refetch = () => req('GET', path).then((v) => { wait = 2e3; onValue(v); }).catch(() => {});
    async function open(force) {
      if (stopped) return;
      let id;
      try { id = await idToken(force); } catch (e) { return retry(); }
      es = new EventSource(url(path, id));
      es.onopen = () => state('live');
      // put/patch قد تحمل جزءاً من المسار؛ الأبسط والأصحّ إعادة قراءة القيمة كاملة.
      es.addEventListener('put', refetch);
      es.addEventListener('patch', refetch);
      es.addEventListener('auth_revoked', () => { es.close(); open(true); });
      es.addEventListener('cancel', () => { es.close(); state('denied'); retry(); });
      es.onerror = () => { es.close(); retry(); };
    }
    function retry() { if (stopped) return; state('offline'); clearTimeout(timer); timer = setTimeout(() => open(true), wait); wait = Math.min(wait * 2, 60e3); }
    open(false);
    return () => { stopped = true; clearTimeout(timer); if (es) es.close(); };
  }

  return {
    idToken,
    get: (p) => req('GET', p),
    put: (p, v) => req('PUT', p, v),
    watch,
  };
}

/** قيمة «وقت الخادم» في Realtime Database. */
export const SERVER_TIME = { '.sv': 'timestamp' };
