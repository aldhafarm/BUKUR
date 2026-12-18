// إعدادات Firebase لمشروع bukur8 — عامة بطبيعتها (Firebase يضعها في كل صفحة؛ الحماية في قواعد القاعدة).
// المصدر: https://bukur8.web.app/__/firebase/init.json
// databaseURL فارغ حتى ينشئ المالك Realtime Database؛ وحتى ذلك الحين يظهر الربط «غير مفعّل» ويعمل كل ما سواه.
export const FIREBASE = {
  apiKey: 'AIzaSyDNJNldFYvqY9QelU0V-ltJeYjqMqnjM7M',
  databaseURL: '',
};

/** صفحة الجوال حين تعمل الشاشة من حزمة التلفاز (file://) لا من الموقع. */
export const REMOTE_PAGE = 'https://bukur.mind8x.com/app/tv/remote.html';

/**
 * للاختبار المحلي فقط: على localhost مع ?emu=1 يُستعمل محاكي Firebase
 * (firebase emulators:start --only database,auth). لا أثر له على الموقع المنشور أو التلفاز.
 */
export function firebaseConfig(loc) {
  if (loc && /^(localhost|127\.0\.0\.1)$/.test(loc.hostname) && /[?&]emu=1\b/.test(loc.search)) {
    return { apiKey: 'demo-key', databaseURL: 'http://127.0.0.1:9000', authOrigin: 'http://127.0.0.1:9099/', dbQuery: 'ns=demo-bukur-default-rtdb' };
  }
  return FIREBASE.databaseURL ? FIREBASE : null;
}
