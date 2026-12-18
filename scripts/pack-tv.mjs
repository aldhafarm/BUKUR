// يجهّز تطبيقَي التلفاز من app/tv/ (بعد «npm run build:tv») — «npm run pack:tv».
//   dist/tv-tizen/  ← سامسونج: يُحزَّم ويُوقَّع بـ Tizen Studio (شهادة المطوّر لا تكون في هذا المستودع العام):
//                      tizen package -t wgt -s <ملف-الشهادة> -- dist/tv-tizen
//   dist/tv-webos/  ← إل جي: يُحزَّم هنا تلقائياً إن وُجد ares-package (npm i -g @webos-tools/cli)
// التطبيقان يعملان بلا إنترنت: كل الملفات داخل الحزمة (الخطوط، والحزمة app.js).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const P = (p) => new URL(p, root).pathname;
const html = readFileSync(P('app/tv/index.html'), 'utf8');
const css = readFileSync(P('app/tv/fonts.css'), 'utf8');
const fonts = [...css.matchAll(/url\(\.\.\/fonts\/([^)]+)\)/g)].map((m) => m[1]);
const licenses = readdirSync(P('app/fonts')).filter((f) => /^OFL-(amiri|amiriquran|notokufiarabic)\.txt$/.test(f));

for (const t of ['tizen', 'webos']) {
  const out = P(`dist/tv-${t}/`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out + 'fonts', { recursive: true });
  // سامسونج: مكتبة webapis (لإيقاف شاشة التوقف) يوفّرها الجهاز نفسه.
  const page = t === 'tizen' ? html.replace('<script src="app.js" defer></script>', '<script src="$WEBAPIS/webapis/webapis.js"></script>\n<script src="app.js" defer></script>') : html;
  writeFileSync(out + 'index.html', page);
  cpSync(P('app/tv/app.js'), out + 'app.js');
  writeFileSync(out + 'fonts.css', css.replaceAll('../fonts/', 'fonts/'));
  for (const f of [...fonts, ...licenses]) cpSync(P('app/fonts/' + f), out + 'fonts/' + f);
  cpSync(P(`tv-apps/${t}/`), out, { recursive: true });
  console.log(`dist/tv-${t}/`, readdirSync(out).join(' '));
}

try {
  execFileSync('ares-package', [P('dist/tv-webos'), '-o', P('dist/')], { stdio: 'inherit' });
} catch (e) {
  console.log('ares-package غير متاح: ثبّته بـ npm i -g @webos-tools/cli ثم أعد التشغيل لإنتاج ملف ipk.');
}
