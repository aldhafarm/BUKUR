// واجهة شاشة البكور: العرض والصوت والتخزين. الحسابات في core.js والآيات في quran.js.
// لا تُحمَّل مباشرة: «npm run build:tv» يجمعها في app.js بصيغة تفهمها متصفحات التلفاز منذ ٢٠٢٠ (Chromium 68).
import {CITIES,METHODS,prayerTimes,hijri,HIJRI_OCCASIONS,BUKUR_NAMES,BUKUR_PHASES,bukurHour,bukurPhase,PRAYER_NAMES,P5,prayerName,daySegments,prayerPhase,quranSlides,wirdChunk as chunk} from './core.js';
import {MULK,BEDTIME} from './quran.js';
import {DEFAULTS,sanitizeSettings} from './settings.js';
import {pairIdFrom,codeFrom,remoteUrl,PAIR_RE} from './pairing.js';
import {firebaseClient,SERVER_TIME} from './fb.js';
import {firebaseConfig,REMOTE_PAGE} from './firebase-config.js';
import qrcode from 'qrcode-generator';
{
const $=id=>document.getElementById(id);
const K='bukur-tv-v1';
const clone=o=>JSON.parse(JSON.stringify(o));
const DEF=DEFAULTS;
let S;
try{S=Object.assign(clone(DEF),JSON.parse(localStorage.getItem(K)||'{}'))}catch(e){S=clone(DEF)}
S.adj=Object.assign({},DEF.adj,S.adj);S.iq=Object.assign({},DEF.iq,S.iq);
const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}};

/* ---------- astronomy, hijri, Bukur time, day program: ./core.js (pure, tested in test/tv-core.test.mjs) ---------- */
/* trig helpers for the dial */
const R=Math.PI/180,sin=d=>Math.sin(d*R),cos=d=>Math.cos(d*R);
/* ---------- hijri ---------- */
const HM=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
const GM=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const WD=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const hij=ms=>hijri(ms,S.hijriAdj);
const HOCC=HIJRI_OCCASIONS;

const times=mid=>prayerTimes(mid,S);

/* ---------- format ---------- */
const num=s=>S.digits==='ar'?String(s).replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]):String(s);
const ar=s=>String(s).replace(/\d/g,c=>'٠١٢٣٤٥٦٧٨٩'[c]);
const pad=n=>String(n).padStart(2,'0');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hm(ms){const d=new Date(ms);let h=d.getUTCHours();const m=d.getUTCMinutes();if(+S.h12){const s=h<12?'ص':'م';h=h%12||12;return{t:num(h+':'+pad(m)),s}}return{t:num(pad(h)+':'+pad(m)),s:''}}
const hmS=ms=>{const x=hm(ms);return x.t+(x.s?' '+x.s:'')};
function cd(ms){let s=Math.max(0,Math.ceil(ms/1000));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);s%=60;return num(h?h+':'+pad(m)+':'+pad(s):pad(m)+':'+pad(s))}
const hijStr=ms=>{const h=hij(ms);return num(h.d)+' '+HM[h.m-1]+' '+num(h.y)+' هـ'};
const gStr=ms=>{const d=new Date(ms);return WD[d.getUTCDay()]+' '+num(d.getUTCDate())+' '+GM[d.getUTCMonth()]+' '+num(d.getUTCFullYear())+' م'};

const BNAMES=BUKUR_NAMES,PHASES=BUKUR_PHASES,bukurH=bukurHour,phaseOf=bukurPhase;

/* ---------- content ---------- */
const PN=PRAYER_NAMES;
const AD={
 am:[['أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير','مرة واحدة','رواه مسلم'],
  ['اللهم بك أصبحنا، وبك أمسينا، وبك نحيا، وبك نموت، وإليك النشور','مرة واحدة','رواه الترمذي وأبو داود'],
  ['بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم','ثلاث مرات','رواه أبو داود والترمذي'],
  ['رضيت بالله رباً، وبالإسلام ديناً، وبمحمد ﷺ نبياً','ثلاث مرات','رواه أبو داود والترمذي'],
  ['سبحان الله وبحمده','مائة مرة','رواه مسلم']],
 pm:[['أمسينا وأمسى الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير','مرة واحدة','رواه مسلم'],
  ['اللهم بك أمسينا، وبك أصبحنا، وبك نحيا، وبك نموت، وإليك المصير','مرة واحدة','رواه الترمذي وأبو داود'],
  ['أعوذ بكلمات الله التامات من شر ما خلق','ثلاث مرات','رواه مسلم'],
  ['بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء وهو السميع العليم','ثلاث مرات','رواه أبو داود والترمذي'],
  ['سبحان الله وبحمده','مائة مرة','رواه مسلم']],
 after:[['أستغفر الله، أستغفر الله، أستغفر الله. اللهم أنت السلام ومنك السلام، تباركت يا ذا الجلال والإكرام','بعد السلام','رواه مسلم'],
  ['لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير. اللهم لا مانع لما أعطيت، ولا معطي لما منعت، ولا ينفع ذا الجد منك الجد','بعد السلام','متفق عليه'],
  ['سبحان الله، والحمد لله، والله أكبر','ثلاثاً وثلاثين لكل منها','متفق عليه']]
};
/* Quran text: ./quran.js (Shamela Quran, Hafs, Madinah-mushaf rendering; checked against the King Fahd Complex text) */
const BEDQ=BEDTIME,wirdChunk=i=>chunk(MULK,i),qSlides=quranSlides;
const qHTML=g=>`<div class="qv">${g.map(v=>`${v[2]} <i>﴿${ar(v[1])}﴾</i>`).join(' ')}</div>`;

const KC={am:'#e8c27e',pm:'#e8a87e',after:'#a7c4c1',wird:'#5fd6c6',music:'#b9a3e3',sleep:'#6f8fd8',off:'#33434a',idle:'#5fd6c6'};

/* ---------- state ---------- */
let dayKey=-1,T0,Tm,Tp,segs=[],upc=null,si=0,preview=null,wakeUntil=0,ac=null,curSeg=null,lastSegKey='',slides=[],toastT=0;
const fired=new Set();
const nowL=()=>Date.now()+S.tz*36e5;
const home=()=>S.place==='home';
const pName=prayerName;

const segsFor=(T,Tn,mid,onlyNight)=>daySegments(T,Tn,mid,onlyNight,S);
function ensureDay(n){const mid=Math.floor(n/864e5)*864e5;if(mid!==dayKey){dayKey=mid;T0=times(mid);Tm=times(mid-864e5);Tp=times(mid+864e5);
  segs=[...segsFor(Tm,T0,mid-864e5,1),...segsFor(T0,Tp,mid,0)].sort((a,b)=>a.s-b.s);upc=null;renderStatic();prevP='';dialKey=''}}
function segAt(n){
  if(preview&&Date.now()<preview.until)return preview.seg;preview=null;
  if(n<wakeUntil){const c=segs.filter(x=>x.s<=n&&n<x.e&&x.k!=='off'&&x.k!=='sleep').pop();return c||{k:'idle',t:'برنامج اليوم'}}
  return segs.filter(x=>x.s<=n&&n<x.e).pop()||{k:'idle',t:'برنامج اليوم'};
}
function nextPrayer(n){for(const p of P5)if(T0[p]>n)return{p,t:T0[p],T:T0};return{p:'fajr',t:Tp.fajr,T:Tp}}
function phase(n){
  if(preview&&!preview.ph&&Date.now()<preview.until)return{k:''};
  if(preview&&preview.ph&&Date.now()<preview.until){const el=Date.now()-preview.at,p=preview.p,k=preview.ph;
    if(k==='pre')return{k,p,A:n+S.pre*6e4-el};if(k==='adhan')return{k,p,A:n-el,I:n-el+S.iq[p]*6e4};return{k:'iqama',p,I:n+90e3-el}}
  return prayerPhase(n,T0,S);
}

/* ---------- audio: chime, voice, adhan, playlists (files kept in IndexedDB) ---------- */
const FILES={adhan:[],quran:[],music:[]};
let db=null;
function idb(){return new Promise(res=>{try{const r=indexedDB.open('bukur-tv',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)}catch(e){res(null)}})}
async function loadFiles(){db=await idb();if(!db)return;for(const k in FILES){await new Promise(res=>{const q=db.transaction('f').objectStore('f').get(k);q.onsuccess=()=>{FILES[k]=(q.result||[]).map(f=>({name:f.name,url:URL.createObjectURL(f)}));res()};q.onerror=res})}filesNote()}
function storeFiles(k,list){FILES[k].forEach(f=>URL.revokeObjectURL(f.url));FILES[k]=list.map(f=>({name:f.name,url:URL.createObjectURL(f)}));
  if(db)try{db.transaction('f','readwrite').objectStore('f').put(list,k)}catch(e){}filesNote();lastList=''}
const filesNote=()=>{$('filesNote').textContent='المحفوظ: أذان '+num(FILES.adhan.length)+' · تلاوة '+num(FILES.quran.length)+' · موسيقى '+num(FILES.music.length)+' (تبقى في هذا المتصفح)'};
const adhan=new Audio(),player=new Audio();let lastList='',trk=0;
player.addEventListener('ended',()=>{trk++;playList(lastList,1)});
function playList(k,force){if(!force&&k===lastList)return;lastList=k;const L=FILES[k]||[];if(!k||!L.length){player.pause();return}
  player.src=L[trk%L.length].url;player.play().catch(()=>{})}
function chime(c=3){if(!ac)return;let t=ac.currentTime+.05;for(let i=0;i<c;i++){for(const f of[880,660]){const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;o.connect(g);g.connect(ac.destination);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.35,t+.03);g.gain.exponentialRampToValueAtTime(.001,t+.55);o.start(t);o.stop(t+.6);t+=.32}t+=.35}}
function say(text){toast(text);chime(2);if(!+S.voice||!('speechSynthesis'in window))return;
  setTimeout(()=>{try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ar-SA';u.rate=.9;u.volume=Math.min(1,S.vol/100+.2);
    const v=speechSynthesis.getVoices().find(v=>/^ar/i.test(v.lang));if(v)u.voice=v;speechSynthesis.speak(u)}catch(e){}},1400)}
function toast(t){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,12000)}
const minsWord=n=>n===1?'دقيقة واحدة':n===2?'دقيقتان':n<=10?num(n)+' دقائق':num(n)+' دقيقة';

function events(n,ph){
  for(const p of P5){const A=T0[p],I=A+S.iq[p]*6e4,nm=pName(p,dayKey),key=dayKey+p;
    if(S.pre>0&&n>=A-S.pre*6e4&&n<A-S.pre*6e4+6e4&&!fired.has(key+'pre')){fired.add(key+'pre');say('بقي '+minsWord(+S.pre)+' على أذان '+nm)}
    if(n>=A&&n<A+6e4&&!fired.has(key+'adh')){fired.add(key+'adh');
      if(home()&&FILES.adhan.length){player.pause();adhan.src=FILES.adhan[0].url;adhan.volume=S.vol/100;adhan.play().catch(()=>{});toast('حان الآن وقت صلاة '+nm)}
      else say('حان الآن وقت صلاة '+nm)}
    if(S.iqRemind>0&&n>=I-S.iqRemind*6e4&&n<I-S.iqRemind*6e4+6e4&&!fired.has(key+'iqr')){fired.add(key+'iqr');say('بقي '+minsWord(+S.iqRemind)+' على إقامة صلاة '+nm)}
  }
}

/* ---------- Bukur dial ---------- */
const C=200,ptA=(r,a)=>[C+r*sin(a),C-r*cos(a)];
const angOf=ms=>bukurH(ms)/24*360;
function arc(r1,r2,a1,a2){let d=a2-a1;if(d<=0)d+=360;if(d>=359.99)d=359.99;const e=a1+d,L=d>180?1:0,[x1,y1]=ptA(r2,a1),[x2,y2]=ptA(r2,e),[x3,y3]=ptA(r1,e),[x4,y4]=ptA(r1,a1);
  return`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r2} ${r2} 0 ${L} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${r1} ${r1} 0 ${L} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`}
let dialKey='';
function drawDial(n){
  const b=bukurH(n),bi=Math.floor(b),ph=phaseOf(b),key=dayKey+'|'+bi+'|'+S.digits+'|'+segs.length+S.place+S.bed+S.musicFrom+S.wird;
  if(key!==dialKey){dialKey=key;let s='';
    s+=`<circle cx="200" cy="200" r="198" fill="#041f22"/>`;
    s+=`<path d="${arc(150,196,angOf(T0._maghrib),angOf(Tp._sunrise))}" fill="#020f12"/>`;
    for(let i=0;i<24;i++){const a=i*15,[x,y]=ptA(184,a),[x1,y1]=ptA(196,a+7.5),[x2,y2]=ptA(190,a+7.5);
      s+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2c5a5e" stroke-width="1.5"/>`;
      s+=`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${i===0?17:12}" font-weight="${i===bi?800:600}" fill="${i===0?'#ff6b5a':i===bi?'#f4efe4':'#8fb2ae'}">${i===0?'∞':num(i)}</text>`}
    for(const p of PHASES)s+=`<path d="${arc(160,170,p[0]*15+.6,p[1]*15-.6)}" fill="${p[3]}" opacity="${p===ph?1:.45}"/>`;
    const day=segs.filter(x=>x.e>dayKey+5*36e5&&x.s<dayKey+32*36e5);
    for(const x of day)if(x.k!=='off')s+=`<path d="${arc(124,152,angOf(x.s),angOf(Math.min(x.e,x.s+23.9*36e5)))}" fill="${KC[x.k]}" opacity=".85"/>`;
    for(const p of ['fajr','sunrise','dhuhr','asr','maghrib','isha']){const a=angOf(T0[p]),[x1,y1]=ptA(118,a),[x2,y2]=ptA(156,a),[tx,ty]=ptA(104,a);
      s+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#f4efe4" stroke-width="2"/><text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#cfe3e0">${PN[p]}</text>`}
    s+=`<text x="200" y="150" text-anchor="middle" font-size="12" fill="#8fb2ae">ساعة البكور</text>`;
    s+=`<text x="200" y="196" text-anchor="middle" font-size="46" font-weight="800" fill="#f4efe4">${bi===0?'∞':num(bi)}</text>`;
    s+=`<text x="200" y="228" text-anchor="middle" font-size="16" font-weight="600" fill="#e8c27e">${BNAMES[bi]}</text>`;
    s+=`<text x="200" y="252" text-anchor="middle" font-size="13" font-weight="600" fill="${ph[3]}">مرحلة ${ph[2]}</text>`;
    s+=`<g id="hand"><line x1="200" y1="200" x2="200" y2="20" stroke="#ff6b5a" stroke-width="3" stroke-linecap="round"/><circle cx="200" cy="20" r="5" fill="#ff6b5a"/></g><circle cx="200" cy="200" r="5" fill="#ff6b5a"/>`;
    $('dial').innerHTML=s}
  $('hand').setAttribute('transform',`rotate(${angOf(n).toFixed(2)} 200 200)`);
}

/* ---------- cards ---------- */
function upcoming(){if(upc)return upc;const L=[];
  for(let i=0;i<390;i++){const ms=dayKey+i*864e5,h=hij(ms);for(const o of HOCC)if(o[0]===h.m&&o[1]===h.d)L.push({ms,t:o[2]})}
  for(const l of S.events.split('\n')){const m=l.match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*\|\s*(.+)$/);if(m){const ms=Date.UTC(+m[1],m[2]-1,+m[3]);if(ms>=dayKey)L.push({ms,t:m[4].trim()})}}
  return upc=L.sort((a,b)=>a.ms-b.ms).slice(0,4)}
const inDays=ms=>{const d=Math.round((ms-dayKey)/864e5);return d===0?'اليوم':d===1?'غداً':d===2?'بعد يومين':'بعد '+num(d)+(d<=10?' أيام':' يوماً')};
const dh=(k,x)=>`<div class="dh"><div class="k">${k}</div><p>${x[0]}</p><div class="meta"><b>${x[1]}</b><span>${x[2]}</span></div></div>`;
function buildSlides(seg){
  const L=[],head=(t,sub)=>`<div class="k">${t}<span>${sub||''}</span></div>`;
  if(seg.k==='am'||seg.k==='pm'||seg.k==='after')AD[seg.k].forEach(x=>L.push(dh(seg.t,x)));
  else if(seg.k==='wird')qSlides(wirdChunk(seg.i??0)).forEach(g=>L.push(head(seg.t,'سورة الملك · الجزء '+num((seg.i??0)+1)+' من ٥')+qHTML(g)));
  else if(seg.k==='music'){const f=FILES.music;L.push(head(seg.t,f.length?f[trk%f.length].name:'')+`<div class="music">${'<span></span>'.repeat(14).replace(/<span>/g,(m,i)=>m)}</div><p class="big2">${f.length?'تُعزف الآن':'اختر ملفات موسيقى هادئة من الإعدادات'}</p><div class="meta"><span>تتوقف قبل أي تنبيه للصلاة</span><span>حتى ${hmS(seg.e)}</span></div>`)}
  else{const ph=phaseOf(bukurH(nowL()));
    L.push(head('المناسبات القادمة')+`<ul class="occ">${upcoming().map(e=>`<li><div>${esc(e.t)}<span>${hijStr(e.ms)} · ${gStr(e.ms)}</span></div><b>${inDays(e.ms)}</b></li>`).join('')}</ul>`);
    L.push(head('ساعة البكور','الساعة ∞ = ٨ صباحاً')+`<p class="big2" style="color:${ph[3]}">مرحلة ${ph[2]}</p><div class="meta" style="font-size:clamp(14px,1.3vw,26px)"><span>${PHASES.map(p=>p[2]+' '+num(p[0])+'–'+num(p[1])).join(' · ')}</span></div>`);
    AD.after.slice(2).forEach(x=>L.push(dh('ذكر',x)))}
  return L;
}
function showSlide(){if(!slides.length)return;const el=$('slide'),html=slides[si%slides.length];si++;el.classList.add('fade');
  setTimeout(()=>{el.innerHTML=html;el.classList.remove('fade')},matchMedia('(prefers-reduced-motion:reduce)').matches?0:400)}
function renderPlan(n){const L=segs.filter(x=>x.e>n&&x.k!=='off').slice(0,4);
  $('plan').innerHTML=L.map(x=>`<div style="--c:${KC[x.k]}"><b>${x.t}</b><span>${x.s<=n?'الآن · حتى '+hmS(x.e):hmS(x.s)}</span></div>`).join('')}

/* ---------- render ---------- */
function renderStatic(){$('mName').textContent=S.name;
  $('loc').textContent=(home()?'البيت':'المسجد')+' · '+(CITIES[S.city]||CITIES.custom)[0]+' · تقويم '+(METHODS[S.method]||METHODS.umm)[0]+(T0.ram?' · رمضان':'');
  $('hijri').textContent=hijStr(dayKey);$('greg').textContent=gStr(dayKey)}
let prevP='';
function renderPrayers(n){const nx=nextPrayer(n),key=nx.p+nx.t;if(key===prevP)return;prevP=key;
  $('prayers').innerHTML=['fajr','sunrise','dhuhr','asr','maghrib','isha'].map(p=>{const a=hm(T0[p]),isN=nx.T===T0&&p===nx.p,done=p!=='sunrise'&&T0[p]<n&&!isN;
    return`<div class="pc${isN?' nx':''}${done?' p':''}"><h3>${pName(p,dayKey)}</h3><div class="t">${a.t}${a.s?` <small>${a.s}</small>`:''}</div><div class="i">${p==='sunrise'?'شروق الشمس':'الإقامة '+hmS(T0[p]+S.iq[p]*6e4)}</div></div>`}).join('')}
function renderOverlay(ph,n){const ov=$('ov');document.body.classList.toggle('pre',ph.k==='pre');
  if(!ph.k||ph.k==='pre'){ov.hidden=true;return}
  ov.hidden=false;ov.className='ov'+(ph.k==='pray'?' pray':'');const nm=pName(ph.p,dayKey);
  if(ph.k==='adhan')ov.innerHTML=`<p>${hijStr(dayKey)}</p><h2>حان الآن موعد أذان صلاة ${nm}</h2><div class="big">${hm(n).t}</div><p>الإقامة بعد ${cd(ph.I-n)}</p>`;
  else if(ph.k==='iqama')ov.innerHTML=`<h2>الإقامة لصلاة ${nm} بعد</h2><div class="big">${cd(ph.I-n)}</div><p>${home()?'توضّؤوا واستعدّوا للصلاة':'سوّوا صفوفكم، وأغلقوا الجوالات'}</p>`;
  else ov.innerHTML=`<h2>الصلاة قائمة</h2><p>${hmS(n)}</p>`}
let nightSlides=[],nightI=0,nightAt=0;
function renderNight(seg,n,ph){const nt=$('night'),off=$('off');
  off.hidden=!(seg.k==='off')||!!ph.k;
  if(seg.k!=='sleep'||ph.k){nt.hidden=true;return}
  nt.hidden=false;const prog=Math.min(1,Math.max(0,(n-seg.s)/(seg.e-seg.s)));
  if(!nightSlides.length)nightSlides=qSlides(BEDQ);
  if(Date.now()-nightAt>20000){nightAt=Date.now();nightI=(nightI+1)%nightSlides.length}
  const g=nightSlides[nightI];
  nt.innerHTML=`<div style="opacity:${(1-prog*.6).toFixed(2)};display:grid;gap:2vh;justify-items:center"><small>${g[0][0]==='البقرة'?'آية الكرسي':'سورة '+g[0][0]}</small>${qHTML(g)}<small>${hmS(n)} · الصوت ${num(Math.round(vol(seg,n)*100))}٪ · ينتهي ${hmS(seg.e)} وتنطفئ الشاشة</small></div>`}
function vol(seg,n){const base=S.vol/100;if(seg.k!=='sleep')return base;const prog=Math.min(1,Math.max(0,(n-seg.s)/(seg.e-seg.s)));return base*(1-.88*prog)}

function tick(){
  const n=nowL();ensureDay(n);
  const c=hm(n),d=new Date(n);
  $('clock').innerHTML=`${c.t}<small>${num(pad(d.getUTCSeconds()))}${c.s?' '+c.s:''}</small>`;
  const ph=phase(n),nx=nextPrayer(n),seg=segAt(n);
  if(ph.k==='pre'){$('nextLbl').textContent='أذان '+pName(ph.p,dayKey)+' بعد';$('nextCd').textContent=cd(ph.A-n)}
  else if(ph.k==='adhan'||ph.k==='iqama'){$('nextLbl').textContent='الإقامة بعد';$('nextCd').textContent=cd(ph.I-n)}
  else{$('nextLbl').textContent='الصلاة القادمة: '+pName(nx.p,nx.t);$('nextCd').textContent=cd(nx.t-n)}
  const sk=seg.k+(seg.s||'')+(seg.p||'');
  if(sk!==lastSegKey){lastSegKey=sk;curSeg=seg;slides=buildSlides(seg);si=0;$('card').style.setProperty('--kc',KC[seg.k]);showSlide()}
  if(!preview)events(n,ph);
  // audio routing
  const busy=!adhan.paused||ph.k==='adhan'||ph.k==='iqama'||ph.k==='pray'||ph.k==='pre'&&n>=ph.A-6e4;
  const want=busy||!home()?'':seg.k==='wird'||seg.k==='sleep'?'quran':seg.k==='music'?'music':'';
  playList(want);player.volume=Math.max(0,Math.min(1,vol(seg,n)));
  drawDial(n);renderPrayers(n);renderPlan(n);renderOverlay(ph,n);renderNight(seg,n,ph);
}

/* ---------- settings ---------- */
$('f-city').innerHTML=Object.entries(CITIES).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('');
$('f-method').innerHTML=Object.entries(METHODS).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('');
const fields=[...document.querySelectorAll('[data-k]')];
const getK=k=>k.split('.').reduce((o,x)=>o[x],S);
const setK=(k,v)=>{const p=k.split('.');if(p.length>1)S[p[0]][p[1]]=v;else S[k]=v};
const fill=()=>{fields.forEach(f=>f.value=getK(f.dataset.k));$('volv').textContent=num(S.vol)+'٪'};
fill();
const refresh=()=>{save();dayKey=-1;lastSegKey='';tick();publishSoon()};
fields.forEach(f=>f.addEventListener(f.tagName==='SELECT'||f.type==='time'?'change':'input',()=>{
  let v=f.value;if(f.type==='number'||f.type==='range'){v=parseFloat(v);if(isNaN(v))return}
  setK(f.dataset.k,v);
  if(f.dataset.k==='city'&&CITIES[v][1]!=null){const c=CITIES[v];S.lat=c[1];S.lng=c[2];S.tz=c[3];S.method=c[4];fill()}
  if(['lat','lng'].includes(f.dataset.k)){S.city='custom';$('f-city').value='custom'}
  if(f.dataset.k==='vol')$('volv').textContent=num(v)+'٪';
  refresh()}));
/* ---------- phone pairing (Firebase Realtime Database; see docs/tv.md) ---------- */
// التلفاز يملك معرّف ربط سرياً (QR) ورمزاً قصيراً مؤقتاً. ما يكتبه الجوال يُفحص (sanitizeSettings) قبل تطبيقه.
const FB=firebaseConfig(location),PK='bukur-tv-pair',PA='bukur-tv-pair-at';
const lsStore={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
let fbc=null,pid=lsStore.get(PK),stopWatch=null,pubT=0,pairState='';
if(pid&&!PAIR_RE.test(pid))pid=null;
const rnd=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return a};
const client=()=>fbc||(fbc=firebaseClient(FB,lsStore));
const pairNote=()=>{$('pairNote').textContent=!FB?'الربط غير مفعّل بعد في هذا الإصدار.':!pid?'لا جوال مربوط.':
  pairState==='live'?'مربوط ومتصل: ما تغيّره في الجوال يظهر هنا فوراً.':pairState==='denied'?'رُفض الاتصال بقاعدة البيانات.':'مربوط؛ بانتظار الإنترنت.';
  $('unpairBtn').hidden=!pid};
function applyRemote(v){if(!v||v.from!=='phone'||typeof v.at!=='number')return;
  if(v.at<=(+lsStore.get(PA)||0))return;lsStore.set(PA,String(v.at));
  S=sanitizeSettings(v.s,S);fill();save();dayKey=-1;lastSegKey='';tick();
  toast('وصلت إعدادات جديدة من الجوال');client().put('tv/'+pid+'/ack',SERVER_TIME).catch(()=>{})}
function startSync(){if(!FB||!pid||stopWatch)return;stopWatch=client().watch('tv/'+pid,applyRemote,st=>{pairState=st;pairNote()})}
const publish=()=>{if(FB&&pid)client().put('tv/'+pid,{s:sanitizeSettings(S),at:SERVER_TIME,from:'tv'}).catch(()=>{})};
function publishSoon(){if(!FB||!pid)return;clearTimeout(pubT);pubT=setTimeout(publish,3000)}
async function showPair(){
  if(!FB){pairNote();return}
  $('pair').hidden=false;$('pairCode').textContent='…';$('pairMsg').textContent='جارٍ تجهيز الرمز…';$('pairQR').innerHTML='';
  try{
    if(!pid){pid=pairIdFrom(rnd(16));lsStore.set(PK,pid);lsStore.set(PA,'0')}
    await client().put('tv/'+pid,{s:sanitizeSettings(S),at:SERVER_TIME,from:'tv'});
    let code='';for(let i=0;i<3&&!code;i++){const c=codeFrom(rnd(6));try{await client().put('code/'+c,{p:pid,at:SERVER_TIME});code=c}catch(e){}}
    if(!code)throw new Error('code');
    const base=/^https?:$/.test(location.protocol)?new URL('remote.html',location.href).href:REMOTE_PAGE;
    const q=qrcode(0,'M');q.addData(remoteUrl(base,pid));q.make();
    $('pairQR').innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});
    $('pairUrl').textContent=base.replace(/^https?:\/\//,'');
    $('pairCode').textContent=code.slice(0,3)+' '+code.slice(3);$('pairMsg').textContent='الرمز صالح ١٠ دقائق';
    startSync();pairNote();
  }catch(e){$('pairMsg').textContent='تعذّر الاتصال بالإنترنت؛ حاول لاحقاً.';$('pairCode').textContent=''}
  $('pairClose').focus()}
const hidePair=()=>{$('pair').hidden=true;if(!$('set').hidden)$('pairBtn').focus()};
$('pairBtn').addEventListener('click',showPair);$('pairClose').addEventListener('click',hidePair);
$('unpairBtn').addEventListener('click',()=>{if(stopWatch){stopWatch();stopWatch=null}pid=null;try{localStorage.removeItem(PK)}catch(e){}pairState='';pairNote();
  toast('فُصلت الجوالات: الرمز القديم لم يعد يعمل')});
pairNote();startSync();

document.querySelectorAll('[data-file]').forEach(i=>i.addEventListener('change',()=>{const l=[...i.files];if(l.length)storeFiles(i.dataset.file,l)}));
const PREV={am:{k:'am',t:'أذكار الصباح'},pm:{k:'pm',t:'أذكار المساء'},after:{k:'after',t:'أذكار بعد الصلاة'},wird:{k:'wird',i:0,t:'وِرد قبل صلاة الفجر'},music:{k:'music',t:'موسيقى هادئة · وقت الفطور'},sleep:{k:'sleep',t:'قرآن قبل النوم'},off:{k:'off',t:'الشاشة مطفأة'}};
document.querySelectorAll('[data-prev]').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.prev,n=nowL(),p=nextPrayer(n).p;
  if(PREV[k]){const seg=Object.assign({s:n,e:n+(k==='sleep'?36e5:30*6e4)},PREV[k]);preview={seg,until:Date.now()+25000}}
  else{preview={seg:segAt(n),ph:k,p,at:Date.now(),until:Date.now()+20000};
    const nm=pName(p,dayKey);if(k==='pre')say('بقي '+minsWord(+S.pre)+' على أذان '+nm);else if(k==='adhan'){if(home()&&FILES.adhan.length){adhan.src=FILES.adhan[0].url;adhan.play().catch(()=>{})}else say('حان الآن وقت صلاة '+nm)}else say('بقي '+minsWord(+S.iqRemind)+' على إقامة صلاة '+nm)}
  closeSet();lastSegKey='';tick()}));
$('reset').addEventListener('click',()=>{S=clone(DEF);fill();refresh()});
const openSet=()=>{$('set').hidden=false;$('f-name').focus()};
const closeSet=()=>{$('set').hidden=true;$('gear').focus()};
$('gear').addEventListener('click',openSet);$('close').addEventListener('click',closeSet);
const wake=()=>{if(!$('off').hidden||!$('night').hidden){wakeUntil=nowL()+30*6e4;preview=null;lastSegKey='';tick();return true}};
$('off').addEventListener('click',wake);$('night').addEventListener('click',wake);
/* ---------- remote control: Samsung Tizen, LG webOS, keyboard ---------- */
// رجوع: Tizen 10009 · webOS 461 · Escape. الأحمر 403 (كلاهما). يُسجَّل الأحمر في Tizen ليصل إلى الصفحة.
const TIZEN=typeof tizen!=='undefined';
if(TIZEN)try{tizen.tvinputdevice.registerKey('ColorF0Red')}catch(e){}
// سامسونج: لا شاشة توقف فوق الساعة (webapis يحمّلها الجهاز؛ تُجرَّب على جهاز حقيقي).
if(typeof webapis!=='undefined')try{webapis.appcommon.setScreenSaver(webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF)}catch(e){}
const keyAction=e=>{const c=e.keyCode,k=e.key;
  if(c===10009||c===461||k==='Escape'||k==='GoBack'||k==='XF86Back')return'back';
  if(c===403||k==='ColorF0Red'||k==='s'||k==='S'||k==='س')return'settings';
  if(k==='ArrowUp'||c===38)return'up';if(k==='ArrowDown'||c===40)return'down';
  if(k==='ArrowLeft'||c===37||k==='ArrowRight'||c===39)return'side';
  if(k==='f'||k==='F')return'full';return''};
const focusables=()=>[...$('set').querySelectorAll('input,select,textarea,button')].filter(x=>!x.disabled&&x.offsetParent!==null);
const moveFocus=d=>{const L=focusables();if(!L.length)return;const i=L.indexOf(document.activeElement);L[Math.max(0,Math.min(L.length-1,i<0?0:i+d))].focus()};
document.addEventListener('keydown',e=>{const a=keyAction(e),inSet=!$('set').hidden,typing=e.target.matches('input,textarea,select');
  if(typing&&!(a==='back'||((a==='up'||a==='down')&&!e.target.matches('textarea'))))return;
  if(a!=='back'&&wake())return;
  if(a==='settings')inSet?closeSet():openSet();
  else if(a==='back'){e.preventDefault();
    if(!$('pair').hidden){hidePair();return}if(inSet){closeSet();return}const busy=!!preview||!adhan.paused;preview=null;adhan.pause();lastSegKey='';
    if(!busy&&!wake()&&TIZEN)try{tizen.application.getCurrentApplication().exit()}catch(x){}}
  else if((a==='up'||a==='down')&&inSet){e.preventDefault();moveFocus(a==='up'?-1:1)}
  else if(a==='full')document.documentElement.requestFullscreen?.().catch(()=>{});
  else if(a==='side'&&!inSet)showSlide()});
$('go').addEventListener('click',()=>{
  try{ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}
  try{speechSynthesis.getVoices()}catch(e){}
  document.documentElement.requestFullscreen?.().catch(()=>{});
  $('start').hidden=true;lastList='';tick()});

loadFiles();tick();
try{$('go').focus()}catch(e){}
setInterval(tick,1000);setInterval(showSlide,15000);
}
