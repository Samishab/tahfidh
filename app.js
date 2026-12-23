/* صاحب القرآن — واجهة المدير والمعلم وولي الأمر والطالب. البيانات من الخادم (api/index.php). */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GRADES = ['ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'إعادة'];
const gcls = g => 'g-' + g.replace(' ', '-');
const ROLE_AR = { solo: 'معلم مستقل', admin: 'مدير النظام', school_admin: 'مدير مدرسة', teacher: 'معلم', parent: 'ولي أمر', student: 'طالب' };

/* ---------- الاتصال بالخادم ---------- */
async function api(route, body, qs = '') {
  let r;
  try {
    r = await fetch(`api/index.php?r=${route}${qs}`, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Tahfidh': '1' }, body: body ? JSON.stringify(body) : undefined
    });
  } catch { throw new Error('تعذر الاتصال بالخادم، تحقق من الإنترنت'); }
  const j = await r.json().catch(() => ({ error: 'خطأ غير متوقع' }));
  if (r.status === 401 && route !== 'login') { db.me = null; render(); }
  if (r.status === 402) upgradeNudge();
  if (!r.ok) throw new Error(j.error || 'حدث خطأ');
  return j;
}

function upgradeNudge() {   // زر عائم يظهر لحظات عند بلوغ حد الباقة
  if (!db.me || db.me.role !== 'school_admin' || document.getElementById('upg')) return;
  const b = document.createElement('button'); b.id = 'upg'; b.className = 'btn'; b.dataset.act = 'upgrade'; b.textContent = '⭐ ترقية الباقة';
  b.style.cssText = 'position:fixed;inset-inline:16px;bottom:calc(86px + env(safe-area-inset-bottom));z-index:60;box-shadow:0 6px 20px rgba(0,0,0,.25)'; document.body.appendChild(b); setTimeout(() => b.remove(), 9000);
}

/* ---------- البيانات ---------- */
const blank = () => ({ me: null, app: null, school: null, schools: [], users: [], students: [], records: [], messages: [], reads: {}, dm: [], dm_reads: {}, contacts: { groups: [], users: {} }, requests: [], certs: [], enrollments: [] });
let db = blank();
let WS = 6;                                                                  // أول يوم في الأسبوع (من إعدادات المنصة)
const refresh = async () => { db = Object.assign(blank(), await api('bootstrap', null, st.fs ? '&school=' + encodeURIComponent(st.fs) : '')); if (db.app) WS = db.app.week_start; if (db.me) api('notif_list').then(r => setBell(r.unread)).catch(() => { }); await autoRef(); };
async function autoRef() {   // رمز إحالة جاء من رابط ?ref= ويُربط مرة واحدة بمدرسة مديرها لم يربط رمزاً بعد
  try { const c = localStorage.getItem('tahfidh_ref'); if (!c || !db.me || db.me.role !== 'school_admin') return; localStorage.removeItem('tahfidh_ref'); await api('ref_apply', { code: c }); } catch { }
}
const role = () => db.me.role;
const isAdmin = () => role() === 'admin';                         // مدير النظام (المنصة)
const isMgr = () => role() === 'admin' || role() === 'school_admin'; // مدير النظام أو مدير مدرسة
const staff = () => role() === 'admin' || role() === 'school_admin' || role() === 'teacher';
const roleLabel = u => u.solo ? 'معلم مستقل' : ROLE_AR[u.role];
const platformBrand = () => { const b = (db.app && db.app.brand) || (st.site && st.site.brand) || {}; return { name: b.name || 'صاحب القرآن', tagline: b.tagline || '', logo: b.logo || '', about: b.about || '', waqf: b.waqf !== undefined ? b.waqf : '' }; };
const brand = () => db.school || platformBrand();                           // مدير النظام: هوية المنصة؛ غيره: هوية مدرسته
const brandFor = id => db.schools.find(x => x.id === +id) || brand();          // هوية مدرسة الطالب في الكشوف المطبوعة
const teacherNames = s => (s.teachers || (s.teacher_id ? [s.teacher_id] : [])).map(id => (userById(id) || (+id === db.me.id ? db.me : null) || {}).name).filter(Boolean).join('، ');
const tObj = s => { const n = teacherNames(s); return n ? { name: n } : null; };
const student = id => db.students.find(s => s.id === +id);
const userById = id => db.users.find(u => u.id === +id);
const schoolName = id => (db.schools.find(s => s.id === id) || {}).name || '';

/* ---------- التاريخ (الأسبوع يبدأ السبت) ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const weekStart = d => addDays(d, -((d.getDay() - WS + 7) % 7));
const EN_UI = (() => { try { return localStorage.getItem('tahfidh_lang') === 'en'; } catch { return false; } })();
const L = EN_UI ? 'en-US' : 'ar-u-nu-latn';
const fmtDay = d => d.toLocaleDateString(L, { weekday: 'long' });
const fmtG = d => d.toLocaleDateString(L, { day: 'numeric', month: 'long', year: 'numeric' });
const dmy = d => `<bdi dir="rtl">${pad(d.getDate())}‏/‏${pad(d.getMonth() + 1)}‏/‏${d.getFullYear()}</bdi>`;
const fmtDMY = d => `${fmtDay(d)} <b>|</b> ${dmy(d)}`;
const fmtS = d => d.toLocaleDateString(L, { day: 'numeric', month: 'short' });
const fmtH = d => d.toLocaleDateString(EN_UI ? 'en-US-u-ca-islamic-umalqura' : 'ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtT = s => new Date(s).toLocaleString(L, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const today = () => ymd(new Date());

/* ---------- الحالة ---------- */
const st = { view: 'home', ready: false, sid: null, mode: 'week', off: 0, q: '', form: null, thread: null, draft: '', mt: 'requests', tmpLogo: null, ro: 0, pubSchools: [], tk: 0, signupDone: false, mo: -1, mschool: '', cid: null, verify: null,
  fs: (() => { try { return localStorage.getItem('tahfidh_fs') || ''; } catch { return ''; } })(), site: null, lm: '', otp: null, adm: {}, mtInit: false, cf: '', ct: '', sq: '' };

const rEnd = r => r.surahTo || r.surah;                                    // سورة نهاية التسميع
const ayahs = r => Q.abs(rEnd(r), r.to) - Q.abs(r.surah, r.from) + 1;      // عدد الآيات ولو امتد عدة سور
const rngName = r => rEnd(r) !== r.surah ? `${Q.name(r.surah)} <small class="an">${r.from}</small> ← ${Q.name(rEnd(r))} <small class="an">${r.to}</small>` : `${Q.name(r.surah)} <small class="an">${r.from}–${r.to}</small>`;
const inRange = (a, b) => db.records.filter(r => r.date >= a && r.date <= b);
function agg(recs) {
  const o = { h: 0, r: 0, q: 0, n: recs.length, days: new Set(), students: new Set() };
  recs.forEach(r => { r.type === 'hifz' ? o.h += ayahs(r) : r.type === 'qiraa' ? o.q += ayahs(r) : o.r += ayahs(r); o.days.add(r.date); o.students.add(r.studentId); });
  return o;
}
const enrOf = sid => db.enrollments.filter(e => e.studentId === +sid);
const enrById = id => db.enrollments.find(e => e.id === +id);
const activeEnr = sid => enrOf(sid).filter(e => e.status === 'active' && !e.prior);
function lastOf(sid, type, enr, until) {
  return db.records.filter(r => r.studentId === +sid && r.type === type && (!until || r.date <= until) && (enr ? r.enrollmentId === +enr : !r.enrollmentId))
    .sort((a, b) => (a.date + String(a.id).padStart(9, '0')).localeCompare(b.date + String(b.id).padStart(9, '0'))).pop();
}
const recKey = r => r.date + String(r.id).padStart(9, '0');
// المراجعة تنتقل إلى السورة التي أتمّ الطالب حفظها حديثاً (وتستمر عليها أياماً)، ويعيده زر «المراجعة السابقة» إلى موضعه قبلها
function revMode(sid, date) {
  const hs = db.records.filter(r => r.studentId === +sid && r.type === 'hifz' && !r.enrollmentId && (!date || r.date <= date) && r.to >= Q.count(rEnd(r))).sort((a, b) => recKey(a).localeCompare(recKey(b)));
  const F = hs.pop(); if (!F) return null;
  const fs = rEnd(F), revs = db.records.filter(r => r.studentId === +sid && r.type === 'review' && !r.enrollmentId && (!date || r.date <= date)).sort((a, b) => recKey(a).localeCompare(recKey(b)));
  const inF = r => recKey(r) > recKey(F) && r.surah === fs && rEnd(r) === fs, last = revs[revs.length - 1];
  const after = revs.filter(r => recKey(r) > recKey(F));
  if (after.length && !(last && inF(last))) return null;
  const prev = revs.filter(r => !inF(r)).pop();
  return { surah: fs, fresh: !after.length, last, prev };
}
function posFrom(l, type) {
  const qr = type === 'qiraa', P = o => ({ ...o, surahTo: o.surah }), ls = rEnd(l);
  if (l.to < Q.count(ls)) return P({ surah: ls, from: l.to + 1, to: '', hint: `آخر موضع: ${Q.name(ls)} آية ${l.to} — يبدأ من الآية ${l.to + 1}` });
  if (ls === 114) return P({ surah: 114, from: 1, to: '', hint: qr ? 'ما شاء الله! أتمّ الختمة 🎉' : 'ما شاء الله! أتمّ المصحف 🎉' });
  return P({ surah: ls + 1, from: 1, to: '', hint: `أنهى سورة ${Q.name(ls)} — اقتراح: ${Q.name(ls + 1)} من أولها` });
}
function nextPos(sid, type, enr, date) {
  if (type === 'review' && !enr) {
    const m = revMode(sid, date);
    if (m && m.fresh) return { surah: m.surah, surahTo: m.surah, from: 1, to: '', hint: `أتمّ حفظ ${Q.name(m.surah)} — اقتراح: مراجعتها من أولها` };
    if (m && m.last && m.last.to >= Q.count(m.surah)) return { surah: m.surah === 114 ? 114 : m.surah, surahTo: m.surah, from: 1, to: '', hint: `أتمّ مراجعة ${Q.name(m.surah)} — اضغط «↩ المراجعة السابقة» للعودة لموضعك قبلها` };
  }
  const l = lastOf(sid, type, enr, date), qr = type === 'qiraa', P = o => ({ ...o, surahTo: o.surah });
  if (!l && type === 'hifz') { const pn = priorNext(student(sid)?.priorMem); if (pn) return pn; }
  if (!l) return P({ surah: qr ? 1 : (type === 'hifz' ? 78 : 1), from: 1, to: '', hint: qr ? 'بداية الختمة من سورة الفاتحة' : '' });
  const ls = rEnd(l);
  if (l.to < Q.count(ls)) return P({ surah: ls, from: l.to + 1, to: '', hint: `آخر موضع: ${Q.name(ls)} آية ${l.to} — يبدأ من الآية ${l.to + 1}` });
  if (ls === 114) return P({ surah: 114, from: 1, to: '', hint: qr ? 'ما شاء الله! أتمّ الختمة 🎉' : 'ما شاء الله! أتمّ المصحف 🎉' });
  return P({ surah: ls + 1, from: 1, to: '', hint: `أنهى سورة ${Q.name(ls)} — اقتراح: ${Q.name(ls + 1)} من أولها` });
}
// البرنامج الحالي للطالب: آخر ما سُمِّع له، وإلا ختمته الجارية إن كان حافظاً أو في برنامج القراءات
function currentEnr(sid) {
  const act = activeEnr(sid), s = student(sid);
  const mine = db.records.filter(r => r.studentId === +sid).sort((a, b) => (b.date + String(b.id).padStart(9, '0')).localeCompare(a.date + String(a.id).padStart(9, '0')));
  const last = mine[0], lastQ = mine.find(r => r.type === 'qiraa' && enrById(r.enrollmentId));
  if (last && last.type === 'qiraa') return act.some(e => e.id === last.enrollmentId) ? last.enrollmentId : (act[0] ? act[0].id : (enrById(last.enrollmentId) ? last.enrollmentId : ''));
  if (s && s.program === 'qiraat') return act[0] ? act[0].id : (lastQ ? lastQ.enrollmentId : '');
  if (last) return '';
  return s && act.length && s.hafiz ? act[act.length - 1].id : '';
}
// تسميعات برنامج الطالب الحالي (ختمة القراءة الجارية أو الحفظ والمراجعة)
const progRecs = (sid, cur) => db.records.filter(r => r.studentId === +sid && (cur ? r.type === 'qiraa' && String(r.enrollmentId) === String(cur) : r.type !== 'qiraa'));
// أحدث تاريخ تسميع في البرنامج الحالي (للفتح المباشر على آخر فترة فيها تسميع)
const progLast = (sid, cur) => progRecs(sid, cur).map(r => r.date).sort().pop() || '';
function curLine(s) {
  const e = currentEnr(s.id), l = lastOf(s.id, e ? 'qiraa' : 'hifz', e), en = e ? enrById(e) : null;
  return `${en ? '📚 ' + en.label : (s.program === 'qiraat' ? '📚 قراءات' : '📖 حفظ ومراجعة')}${l ? ' • وصل: ' + Q.name(rEnd(l)) + ' آية ' + l.to : ''}`;
}
const getLD = () => { try { const v = sessionStorage.getItem('tahfidh_ld') || ''; return v && v <= today() ? v : ''; } catch { return ''; } };
const setLD = v => { try { v ? sessionStorage.setItem('tahfidh_ld', v) : sessionStorage.removeItem('tahfidh_ld'); } catch { } };
const newForm = (sid, type = 'hifz', enr = null, date = '') => {
  const s = student(sid);
  if (enr === null) enr = s ? currentEnr(s.id) : '';
  if (enr) type = 'qiraa';
  date = date || getLD() || today();
  return { id: null, sid: sid || '', type, enr: enr ? String(enr) : '', date, grade: '', note: '', redo: false, ...nextPos(sid, type, enr, date) };
};
// المحفوظ قبل التسجيل: من الناس صعوداً أو من الفاتحة نزولاً حتى سورة/آية، مع أجزاء متفرقة
function priorFill(m, p) {
  if (!p) return;
  const set = (a, b) => { for (let i = a; i <= b; i++) m[i - 1] = 1; };
  const s = +p.surah, a = s ? (+p.ayah || Q.count(s)) : 0;
  if (p.dir === 'nas' && s) { if (s < 114) set(Q.abs(s + 1, 1), Q.TOTAL); set(Q.abs(s, 1), Q.abs(s, a)); }
  if (p.dir === 'fatiha' && s) set(1, Q.abs(s, a));
  (p.juz || []).forEach(j => set(Q.juzAbs[j - 1], (Q.juzAbs[j] || Q.TOTAL + 1) - 1));
}
function priorNext(p) {   // موضع الحفظ التالي بعد المحفوظ السابق
  if (!p || !+p.surah) return null;
  const s = +p.surah, a = +p.ayah || Q.count(s), P = (surah, from, hint) => ({ surah, surahTo: surah, from, to: '', hint });
  const h = `المحفوظ قبل التسجيل حتى ${Q.name(s)} آية ${a}`;
  if (a < Q.count(s)) return P(s, a + 1, h);
  const n = p.dir === 'nas' ? s - 1 : s + 1;
  return n >= 1 && n <= 114 ? P(n, 1, h) : null;
}
function priorFields(s) {
  const p = (s && s.priorMem) || {};
  return `<div id="st_prior" class="gap" style="border:1.5px solid var(--line);border-radius:14px;padding:12px;background:#fff" ${s && s.hafiz ? 'hidden' : ''}>
    <label class="f" style="margin:0">📖 المحفوظ قبل التسجيل <span class="hint">(يظهر في خريطة الأجزاء)</span></label>
    <select name="pm_dir"><option value="">— لا يوجد —</option><option value="nas" ${p.dir === 'nas' ? 'selected' : ''}>من الناس صعوداً إلى</option><option value="fatiha" ${p.dir === 'fatiha' ? 'selected' : ''}>من الفاتحة إلى</option></select>
    <div class="row"><div><label class="f">السورة</label><select name="pm_surah"><option value="">—</option>${SURAHS.map((x, i) => `<option value="${i + 1}" ${+p.surah === i + 1 ? 'selected' : ''}>${i + 1} - ${x[0]}</option>`).join('')}</select></div>
      <div><label class="f">الآية <span class="hint">(فارغ = كامل السورة)</span></label><input name="pm_ayah" type="number" inputmode="numeric" min="1" max="286" value="${p.ayah || ''}"></div></div>
    <details ${(p.juz || []).length ? 'open' : ''}><summary class="hint" style="cursor:pointer">＋ أجزاء متفرقة محفوظة</summary><div class="juzpick">${Array.from({ length: 30 }, (_, i) => `<label><input type="checkbox" name="pm_juz" value="${i + 1}" ${(p.juz || []).includes(i + 1) ? 'checked' : ''}><span>${i + 1}</span></label>`).join('')}</div></details>
  </div>`;
}
// خريطة الحفظ: enr فارغ = حفظ المصحف، وإلا ختمة القراءة المحددة. raw = تجاهل علامة «حافظ» اليدوية
function memorized(sid, enr, raw) {
  const m = new Uint8Array(Q.TOTAL), s = student(sid);
  if (!enr && !raw && s && s.hafiz) { m.fill(1); return m; }
  if (!enr && s) priorFill(m, s.priorMem);
  db.records.filter(r => r.studentId === +sid && (enr ? r.type === 'qiraa' && r.enrollmentId === +enr : r.type === 'hifz' && !r.enrollmentId)).forEach(r => {
    for (let i = Q.abs(r.surah, r.from); i <= Q.abs(rEnd(r), r.to); i++) m[i - 1] = 1;
  });
  return m;
}
const rPages = r => Q.pages(r.surah, r.from, r.to, rEnd(r));
const pgText = r => { const p = rPages(r); return p % 1 ? (Math.floor(p) ? Math.floor(p) + '½' : '½') : String(p); };
const num = x => Number.isInteger(x) ? x : x.toFixed(1);
const maskPages = m => { let h = 0; for (let i = 0; i < m.length; i++) if (m[i]) h += PG_E[i] - PG_S[i]; return Math.round(h / 10) / 10; };
const weekPages = sid => { const ws = weekStart(new Date()), a = ymd(ws), b = ymd(addDays(ws, 6)); return db.records.filter(r => r.studentId === sid && r.date >= a && r.date <= b).reduce((x, r) => x + rPages(r), 0); };
// مؤشرات المتابعة بجانب خريطة الأجزاء
function followRows(s, cur, recs, m) {
  const ym = today().slice(0, 7), month = recs.filter(r => r.date.slice(0, 7) === ym);
  const from = ymd(addDays(new Date(), -27)), perWeek = recs.filter(r => r.date >= from && !r.redo).reduce((x, r) => x + rPages(r), 0) / 4;
  const gr = recs.map(r => GP[r.grade]).filter(Boolean), avg = gr.length ? gr.reduce((x, y) => x + y, 0) / gr.length : 0;
  const best = avg ? GRADES.reduce((a, g) => GP[g] && Math.abs(GP[g] - avg) < Math.abs(GP[a] - avg) ? g : a, GRADES[0]) : '—';
  const left = 604 - maskPages(m), weeks = perWeek ? Math.ceil(left / perWeek) : 0;
  return [['أيام التسميع هذا الشهر', new Set(month.map(r => r.date)).size], ['صفحات هذا الشهر', num(month.reduce((x, r) => x + rPages(r), 0))],
    ['متوسط الصفحات أسبوعياً (4 أسابيع)', num(Math.round(perWeek * 10) / 10)], ['متوسط التقدير', best], ['المتبقي من الصفحات', num(Math.round(left * 10) / 10)],
    ['الختم المتوقع بهذا المعدل', weeks && weeks < 520 ? fmtG(addDays(new Date(), weeks * 7)) : '—']];
}
function hafizCard(s, cur, total) {
  const e = cur ? enrById(cur) : null, rd = readingsDone(s.id);
  return `<div class="card hfz"><div class="hfz-seal"><small>﴿ بَلْ هُوَ آيَاتٌ بَيِّنَاتٌ فِي صُدُورِ الَّذِينَ أُوتُوا الْعِلْمَ ﴾</small><b>حافظٌ لكتاب الله</b><i>${esc(s.name)}</i>${s.hafizWhere ? `<small>${esc(s.hafizWhere)}</small>` : ''}</div>
    <div class="hfz-side">${e ? `<div><span>${e.status === 'completed' ? '✅ ختمة منجزة' : '📚 الختمة الجارية'}</span><b>${esc(e.label)}</b><div class="pbar"><i style="width:${Math.max(total * 100 / Q.TOTAL, 1)}%"></i></div><small>${(total * 100 / Q.TOTAL).toFixed(1)}%</small></div>` : ''}
      <div><span>القراءات المنجزة</span><b>${rd.qurra} من 10 قراء • ${rd.riwayat} من 20 رواية</b></div></div></div>`;
}
const typeAr = r => ({ hifz: 'حفظ', review: 'مراجعة', qiraa: 'قراءة' }[r.type]);
const typeCls = r => ({ hifz: 'h', review: 'r', qiraa: 'q' }[r.type]);
const qiraatOn = () => staff() && !!db.me.qiraat;
const qiraatAny = () => !!db.me.qiraat || db.users.some(u => u.role === 'teacher' && u.qiraat);
const rwOptions = sel => QURRA.map(([, qn, rs]) => `<optgroup label="${qn}">${rs.map(([k, n]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${n} عن ${qn}</option>`).join('')}</optgroup>`).join('');
const enrTag = r => r.enrollmentId && enrById(r.enrollmentId) ? `<span class="badge b-rw">${esc(enrById(r.enrollmentId).label)}</span>` : '';
const recText = r => rEnd(r) !== r.surah ? `من سورة ${Q.name(r.surah)} آية ${r.from} إلى سورة ${Q.name(rEnd(r))} آية ${r.to}`
  : `سورة ${Q.name(r.surah)} (${r.from === r.to ? 'آية ' + r.from : 'من آية ' + r.from + ' إلى ' + r.to})`;

/* ---------- الرسائل ---------- */
/* ---- الرسائل المباشرة ---- */
const peerOf = m => m.from === db.me.id ? m.to : m.from;
const dmOf = pid => db.dm.filter(m => peerOf(m) === +pid);
const cuInfo = id => (db.contacts.users || {})[id] || { n: 'مستخدم', r: '', s: 0, sub: '' };
const cuRole = i => i.s ? 'معلم مستقل' : (ROLE_AR[i.r] || '');
const canMsg = pid => db.contacts.groups.some(g => g.ids.includes(+pid));
const dmUnread = pid => dmOf(pid).filter(m => m.from !== db.me.id && m.id > ((db.dm_reads || {})[pid] || 0)).length;
const peersList = () => [...new Set(db.dm.map(peerOf))];
const unread = () => 0;
const totalUnread = () => peersList().reduce((n, p) => n + dmUnread(p), 0);
function markRead(pid) {
  const ms = dmOf(pid), last = ms.length ? ms[ms.length - 1].id : 0;
  if (last > ((db.dm_reads || {})[pid] || 0)) { db.dm_reads[pid] = last; api('chat_read', { peer: +pid, last }).catch(() => { }); updateTabbar(); }
}
/* ---------- أدوات واجهة ---------- */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600);
}
/* تأكيد الحذف برمز عشوائي: يكتب المستخدم الرمز الظاهر حتى لا يحذف بالخطأ */
function confirmDel(msg) {
  const c = String(Math.floor(1000 + Math.random() * 9000));
  const a = prompt(`${msg}\n\nللتأكيد اكتب هذا الرمز: ${c}`);
  if (a === null) return false;
  if (a.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)) !== c) { toast('الرمز غير صحيح، لم يتم الحذف'); return false; }
  return true;
}
function modal(html) {
  const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false;
  m.onclick = e => { if (e.target === m) closeModal(); };
}
const closeModal = () => { $('#modal').hidden = true; $('#modal').innerHTML = ''; };
const logoImg = (c = 'logo') => `<img class="${c}" data-act="site" style="cursor:pointer" title="موقع المنصة" src="${esc(brand().logo) || 'icon.svg'}" alt="شعار">`;
const initial = n => esc([...String(n).trim()][0] || '؟');
/* حفظ مكان المستخدم داخل التطبيق ليبقى فيه عند تحديث الصفحة (لكل الحسابات) */
const NAV_KEYS = ['form', 'fixed', 'view', 'sid', 'thread', 'mt', 'sec', 'ro', 'mo', 'sp', 'sfrom', 'sto', 'mode', 'off', 'cid', 'mschool'];
function saveNav() {
  try { if (!db.me || ['verify', 'signup', 'feedback'].includes(st.view)) return; const o = { uid: db.me.id, y: scrollY }; NAV_KEYS.forEach(k => { o[k] = st[k]; }); sessionStorage.setItem('tahfidh_nav', JSON.stringify(o)); } catch { }
}
const NAV_VIEWS = ['about', 'home', 'add', 'students', 'student', 'stats', 'search', 'settings', 'report', 'monthly', 'cert', 'statement', 'messages', 'manage', 'account', 'attendance', 'attreports', 'today'];
function restoreNav() {
  try {
    const o = JSON.parse(sessionStorage.getItem('tahfidh_nav') || 'null'); if (!o || o.uid !== db.me.id || !NAV_VIEWS.includes(o.view)) return;
    NAV_KEYS.forEach(k => { if (o[k] !== undefined) st[k] = o[k]; });
    if (st.sid && !student(st.sid)) { st.sid = null; if (['student', 'report', 'statement', 'cert'].includes(st.view)) st.view = 'home'; }
    if (st.thread && !(db.contacts.users || {})[st.thread]) st.thread = null;
    if (isAdmin() && st.mt) st.mtInit = true;
    if (o.y > 0) { let n = 0; const t = setInterval(() => { scrollTo(0, o.y); if (Math.abs(scrollY - o.y) < 4 || ++n > 12) clearInterval(t); }, 250); }   // العودة لنفس موضع التمرير بعد التحديث
  } catch { }
}
let _sy; addEventListener('scroll', () => { clearTimeout(_sy); _sy = setTimeout(() => { try { saveNav(); } catch { } }, 250); }, { passive: true });
const go = (v, extra = {}) => { Object.assign(st, extra, { view: v }); render(); scrollTo(0, 0); };
const empty = (ico, txt) => `<div class="empty"><span class="ico">${ico}</span>${txt}</div>`;
const waNum = p => { const d = String(p || '').replace(/\D/g, ''); return /^05\d{8}$/.test(d) ? '966' + d.slice(1) : d; };
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

/* ---------- حالة المنصة (تظهر في صفحتي الدخول والتسجيل؛ اجعلها null لإخفائها) ---------- */
const PLATFORM_STATUS = {
  badge: '🌿 نسخة تجريبية',
  note: 'المنصة لخدمة القرآن الكريم وأهله، وهي في مرحلة التجربة والتطوير. قد تُضاف ميزات جديدة وقد يتغير بعضها، وملاحظاتك تساعدنا على تحسينها.'
};
const beta = () => (st.site && st.site.beta) || PLATFORM_STATUS;
const betaPill = () => beta() && beta().badge ? `<span class="beta">${esc(beta().badge)}</span>` : '';
const betaNote = () => beta() && beta().note ? `<div class="betanote">ℹ️ ${esc(beta().note)}</div>` : '';

/* ---------- الدخول ---------- */
const LM = { email: ['📧 بالبريد', 'email'], wa: ['💬 واتساب', 'wa'], sms: ['📱 رسالة', 'sms'], pw: ['🔑 كلمة المرور', 'pw'] };
function loginMethods() {
  const m = (st.site && st.site.methods) || { password: true, email: true };
  return (m.password !== false ? ['pw'] : []).concat(['email', 'wa', 'sms'].filter(k => m[k]));
}
function renderLogin() {
  const lt = st.lt || 'email', ms = loginMethods(), cur = ms.includes(st.lm) ? st.lm : (ms[0] || 'pw'), br = platformBrand(), o = st.otp && st.otp.ch === cur ? st.otp : null;
  const otpBlock = !o || !o.sent ? `
      <form id="otpsend" class="gap">
        <div><label class="f">${cur === 'email' ? 'بريدك الإلكتروني' : 'رقم جوالك'}</label>
          <input name="ident" required value="${esc(o ? o.ident : '')}" ${cur === 'email' ? 'type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"' : 'type="tel" inputmode="tel" data-ph="1" autocomplete="tel" placeholder="رقم الجوال"'} autocapitalize="off" autofocus></div>
        <button class="btn block">إرسال رمز الدخول</button>
        <p class="hint" style="text-align:center;margin:0">سيصلك رمز من 6 أرقام ${cur === 'email' ? 'على بريدك' : cur === 'wa' ? 'على واتساب' : 'برسالة نصية'} — دون كلمة مرور.</p>
      </form>` : `
      <form id="otpform" class="gap">
        <div class="info" style="text-align:start">✅ أرسلنا رمزاً إلى <b dir="ltr">${esc(o.ident)}</b><br><small>أدخل الرمز المكوّن من 6 أرقام (صالح لفترة قصيرة).</small></div>
        <input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\d{6}" placeholder="••••••" style="text-align:center;font-size:26px;letter-spacing:10px;font-weight:800" autofocus>
        <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" name="rem" style="width:auto;flex:none" checked> تذكّر دخولي على هذا الجهاز</label>
        <button class="btn block">تأكيد ودخول</button>
        <div class="row"><button type="button" class="btn light sm" data-act="otp-resend" id="otp_resend">إعادة إرسال الرمز</button><button type="button" class="btn light sm" data-act="otp-change">تغيير ${cur === 'email' ? 'البريد' : 'الرقم'}</button></div>
      </form>`;
  const pwBlock = `
      <form id="login" class="gap">
        <div class="seg" style="margin-bottom:4px">${[['email','📧 البريد'],['phone','📱 الجوال'],['user','👤 اسم المستخدم']].map(k => `<button type="button" class="${lt === k[0] ? 'on' : ''}" data-act="lt" data-id="${k[0]}" style="font-size:13px">${k[1]}</button>`).join('')}</div>
        <div><label class="f">${lt === 'email' ? 'البريد الإلكتروني' : lt === 'phone' ? 'رقم الجوال' : 'اسم المستخدم'}</label><input name="username" required ${lt === 'email' ? 'type="email" inputmode="email" autocomplete="username" placeholder="name@example.com"' : lt === 'phone' ? 'type="tel" inputmode="tel" data-ph="1" placeholder="رقم الجوال"' : 'autocomplete="username" inputmode="text"'} autocapitalize="off" autofocus></div>
        <div><label class="f">كلمة المرور</label>
          <div class="pwbox"><input name="pw" id="pw" type="password" required autocomplete="current-password"><button type="button" data-act="showpw">👁</button></div></div>
        <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" name="rem" style="width:auto;flex:none" checked> تذكّر دخولي على هذا الجهاز</label>
        <button class="btn block">دخول</button>
        ${ms.includes('email') ? '<button type="button" class="btn light block sm" data-act="lm" data-id="email">نسيت كلمة المرور؟ ادخل برمز يصل بريدك</button>' : ''}
      </form>`;
  $('#app').innerHTML = `
  <div class="auth login-page">
    ${waqfTop()}
    <div class="verse top">﴿ وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ ﴾</div>
    <div class="brand">${logoImg()}<h1>${esc(br.name)}</h1><p>${esc(br.tagline || 'سجّل دخولك لمتابعة الحفظ والمراجعة')}</p><div class="hadith">يجيءُ صاحبُ القرآنِ يومَ القيامةِ فيقولُ القرآنُ يا ربِّ حَلِّه فيلبسُ تاجَ الكرامةِ ثمَّ يقولُ يا ربِّ زِدْه فيلبسُ حُلَّةَ الكرامةِ ثمَّ يقولُ يا ربِّ ارضَ عنه فيرضَى عنه فيُقالُ له اقرأْ وارقَ ويزدادُ بكلِّ آيةٍ حسنةً<small>رواه الترمذي</small></div></div>
    <div class="card">
      <h3>👋 تسجيل الدخول</h3>
      ${ms.length > 1 && cur !== 'pw' ? `<div class="seg" style="margin-bottom:12px">${ms.map(k => `<button class="${cur === k ? 'on' : ''}" data-act="lm" data-id="${k}" style="font-size:13px">${LM[k][0]}</button>`).join('')}</div>` : ''}
      ${ms.length ? (cur === 'pw' ? pwBlock : otpBlock) : '<div class="info err">الدخول متوقف مؤقتاً، حاول لاحقاً.</div>'}
      ${!st.site || st.site.reg_open !== false ? '<button type="button" class="btn ghost block" style="margin-top:12px" data-act="signup">📝 طلب تسجيل جديد</button><p class="hint" style="text-align:center;margin:8px 0 0">التسجيل الجديد يُفعَّل بعد موافقة الإدارة.</p>' : ''}
      <button type="button" class="btn gold block" style="margin-top:12px" data-act="feedback">💬 تواصل معنا</button>
    </div>
  </div>`;
}
const FB_KINDS = [['suggestion', '💡 اقتراح للتحسين'], ['contact', '✉️ تواصل'], ['issue', '🐞 مشكلة'], ['praise', '🌟 رأي / شكر']];
function feedbackForm() {
  const me = db.me;
  return `<form id="fbform" class="gap">
    <div><label class="f">نوع الرسالة</label><select name="kind">${FB_KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
    <div><label class="f">الاسم <span class="hint">(اختياري)</span></label><input name="name" maxlength="120" value="${esc(me ? me.name : '')}"></div>
    <div><label class="f">البريد الإلكتروني <span class="hint">(اختياري، إن أردت رداً)</span></label><input name="email" type="email" inputmode="email" autocapitalize="off" value="${esc((me && me.email) || '')}"></div>
    <div><label class="f">رسالتك</label><textarea name="message" rows="5" minlength="10" maxlength="2000" required placeholder="اكتب رأيك أو اقتراحك أو مشكلتك..."></textarea></div>
    <input class="hp" name="hpx" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn block gold">إرسال</button>
  </form>`;
}
function renderFeedback() {
  const d = st.fbDone;
  $('#app').innerHTML = `
  <div class="auth"><div class="brand">${logoImg()}<h1>تواصل معنا</h1><p>رأيك واقتراحك يساعدنا على تحسين المنصة</p></div>
    <div class="card">${d ? `<div class="empty"><span class="ico">✅</span><b>وصلتنا رسالتك، جزاك الله خيراً</b></div><button class="btn light block" data-act="to-login">رجوع</button>`
      : `${feedbackForm()}<button type="button" class="btn light block" style="margin-top:8px" data-act="to-login">رجوع</button>`}</div>
    ${waqfLine()}</div>`;
}
const ICON_EXIT = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/></svg>';
const waqfTop = () => { const b = platformBrand(); return `<div class="waqf-top"><button type="button" class="lnk" data-act="hadith-pop">منصة ${esc(b.name)}</button>${b.waqf ? ' <span class="sep">•</span> ' + esc(b.waqf) : ''}</div>`; };
const waqfLine = () => { const w = platformBrand().waqf; return w ? `<div class="waqf">${esc(w)}</div>` : ''; };
/* ---- صفحة «عن المنصة» + نموذج التواصل (عامة، تظهر قبل الدخول وبعده) ---- */
function aboutHtml(txt) {
  const out = []; let list = [];
  const flush = () => { if (list.length) { out.push(`<ul class="ab-ul">${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`); list = []; } };
  String(txt || '').split('\n').forEach(l => {
    const s = l.trim();
    if (!s) { flush(); return; }
    if (/^[-•]\s+/.test(s)) { list.push(s.replace(/^[-•]\s+/, '')); return; }
    flush();
    if (s.startsWith('# ')) out.push(`<h2 class="ab-sec">${esc(s.slice(2))}</h2>`);
    else if (s.startsWith('> ')) out.push(`<blockquote class="ab-q">${esc(s.slice(2))}`);
    else if (/^[—–]\s/.test(s) && out.length && out[out.length - 1].startsWith('<blockquote')) out[out.length - 1] += `<cite>${esc(s.replace(/^[—–]\s+/, ''))}</cite></blockquote>`;
    else if (s.startsWith('﴿')) out.push(`<div class="ab-ayah">${esc(s)}</div>`);
    else out.push(/[؟?:]$/.test(s) && s.length < 60 ? `<h3 class="ab-h">${esc(s)}</h3>` : `<p>${esc(s)}</p>`);
  });
  flush();
  return out.map(x => x.startsWith('<blockquote') && !x.endsWith('</blockquote>') ? x + '</blockquote>' : x).join('');
}
function aboutCards() {
  const b = platformBrand();
  return `<div class="card about"><div class="ab-top"><img class="logo" src="${esc(b.logo) || 'icon.svg'}" alt=""><div><h2>منصة ${esc(b.name)}</h2>${b.tagline ? `<small class="hint">${esc(b.tagline)}</small>` : ''}</div></div>
    <div class="ab-body">${aboutHtml(b.about)}</div></div>
  <div class="card"><h3>💬 راسلنا</h3>${st.fbDone ? `<div class="empty"><span class="ico">✅</span><b>وصلتنا رسالتك، جزاك الله خيراً</b></div>` : feedbackForm()}</div>`;
}
function viewAbout() { return aboutCards() + `<div class="card"><button class="btn light block" data-act="nav" data-id="home">رجوع للرئيسية</button></div>`; }
function renderAbout() {
  $('#app').innerHTML = `<div class="auth ab-page"><div class="ab-wrap">${waqfTop()}${aboutCards()}<button type="button" class="btn light block" data-act="to-login">رجوع إلى تسجيل الدخول</button></div></div>`;
}
function renderSignup() {
  const d = st.signupDone, br = platformBrand();
  $('#app').innerHTML = `
  <div class="auth"><div class="brand">${logoImg()}<h1>${st.pend ? 'أكمل تسجيلك' : 'تسجيل جديد'}</h1><p>${st.pend ? 'باقتك المدفوعة جاهزة وتُفعَّل فور تسجيلك' : 'سيُراجع طلبك ويُفعَّل بعد الموافقة'}</p>${betaPill()}</div>
    <div class="card">${d && st.pend ? `<div class="empty"><span class="ico">🎉</span><b>تم تفعيل حسابك وباقتك</b><br>ادخل الآن ببريدك وكلمة المرور التي اخترتها.</div><button class="btn block" data-act="to-login">تسجيل الدخول</button>` : d ? `<div class="empty"><span class="ico">✅</span><b>تم إرسال طلبك</b><br>ستراجعه الإدارة، وبعد الموافقة تصلك رسالة على بريدك وتدخل ببريدك برمز يصلك.</div><button class="btn block" data-act="to-login">العودة لتسجيل الدخول</button>` : `
    <form id="signupform" class="gap">
      ${st.pend ? `<div class="info" style="text-align:start">✅ باقتك: <b>${esc(st.pend.plan_name)} — ${st.pend.period === 'year' ? 'سنوي' : 'شهري'}</b><br><small>Hotmart بوابة دفع فقط، تجاهل رسائلها؛ تسجيلك وكل شيء هنا في المنصة.</small></div>` : ''}
      <div ${st.pend ? 'style="display:none"' : ''}><label class="f">نوع التسجيل</label><select name="role" id="su_role"><option value="solo">🧑‍🏫 معلم مستقل (حلقتي الخاصة)</option><option value="school">🏫 مدرسة / مقرأة (لها مدير ومعلمون)</option></select></div>
      <div><label class="f">الاسم الكامل</label><input name="name" required></div>
      <div><label class="f">البريد الإلكتروني <span class="hint">(اسم الدخول، وعليه يصلك رمز الدخول)</span></label><input name="email" type="email" required ${st.pend ? 'readonly value="' + esc(st.pend.email) + '"' : ''} inputmode="email" autocapitalize="off" autocomplete="email" placeholder="name@example.com"></div>
      <div><label class="f">رقم الجوال <span class="hint">(اختياري)</span></label><input name="phone" type="tel" inputmode="tel" placeholder="رقم الجوال"></div>
      <div id="su_sname"><label class="f" id="su_snl">اسم الحلقة <span class="hint">(اختياري)</span></label><input name="sname" maxlength="120" placeholder="مثال: حلقة الشيخ ..."></div>
      ${st.spOn ? `<div class="info" style="text-align:start"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="sp_want" checked style="width:auto"> 🤝 أرغب أن يكفل أحدٌ اشتراك حلقتي في المنصة</label><div class="hint" style="margin:6px 0">الكفالة تغطي الاشتراك فقط، وتظهر حلقتك للكافلين بعد موافقة الإدارة (بدون بريدك أو جوالك).</div><select name="sp_plan"><option value="teacher">باقة المعلم</option><option value="school">باقة المدرسة / الجمعية</option></select><textarea name="sp_about" rows="2" maxlength="400" placeholder="نبذة قصيرة عن حلقتك وحاجتك (اختياري)" style="margin-top:6px"></textarea></div>` : ''}
      <div><label class="f">كلمة المرور (٦ أحرف على الأقل)</label><input name="pw" type="password" minlength="6" required autocomplete="new-password"></div>
      <div><label class="f">تأكيد كلمة المرور</label><input name="pw2" type="password" minlength="6" required autocomplete="new-password"></div>
      <input class="hp" name="hpx" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="btn block gold">إرسال الطلب</button><button type="button" class="btn light block" data-act="to-login">رجوع</button>
    </form>`}</div>
    <div class="betanote">المعلمون والطلاب وأولياء الأمور لا يسجّلون بأنفسهم: يضيفهم مدير المدرسة أو المعلم المستقل، ثم يدخلون ببريدهم برمز يصلهم.</div>
    ${betaNote()}</div>`;
  if (st.pend && $('#su_role')) $('#su_role').value = st.pend.role;
}
function suToggle(r) {
  const sn = $('#su_sname input'), lb = $('#su_snl');
  if (sn) sn.required = r === 'school';
  if (lb) lb.innerHTML = r === 'school' ? 'اسم المدرسة / المقرأة' : 'اسم الحلقة <span class="hint">(اختياري)</span>';
}
function renderForce() {
  $('#app').innerHTML = `
  <div class="auth"><div class="brand">${logoImg()}<h1>مرحباً ${esc(db.me.name)}</h1><p>اختر كلمة مرور جديدة لحسابك قبل المتابعة</p></div>
    <div class="card"><form id="pwform" class="gap" data-force="1">
      <div><label class="f">كلمة المرور الحالية (المؤقتة)</label><input name="old" type="password" required autocomplete="current-password"></div>
      <div><label class="f">كلمة المرور الجديدة (٦ أحرف على الأقل)</label><input name="new" type="password" minlength="6" required autocomplete="new-password"></div>
      <button class="btn block gold">حفظ ومتابعة</button><button type="button" class="btn ghost block" data-act="skip-force">لاحقاً — سأغيّرها من «حسابي»</button><button type="button" class="btn light block sm" data-act="logout">تسجيل الخروج</button>
    </form></div></div>`;
}
async function logout() { try { await api('logout', {}); } catch { } try { sessionStorage.removeItem('tahfidh_nav'); sessionStorage.removeItem('tahfidh_ld'); } catch { } db = blank(); st.otp = null; st.view = 'home'; st.thread = null; st.form = null; st.skipForce = false; render(); }

/* ---------- الإطار ---------- */
const TITLES = {
  home: () => staff() ? ['الرئيسية', ''] : [role() === 'parent' ? 'أبنائي' : 'متابعتي', ''],
  add: () => ['تسجيل تسميع', 'حفظ جديد أو مراجعة'], students: () => ['الطلاب', ''], student: () => ['ملف الطالب', ''],
  ijaza: () => ['الإجازة', 'قابلة للطباعة PDF'], ijtpls: () => ['نماذج الإجازة', 'النصوص والأسانيد'], ijtpl: () => ['تعديل نموذج الإجازة', 'نصوص وأسانيد وشكل'],
  stats: () => ['الإحصائيات', 'أسبوعية وشهرية'], report: () => ['التقرير الشهري', 'قابل للطباعة PDF'], settings: () => ['الإعدادات', 'القراءات'], monthly: () => ['الكشف الشهري', 'إحصائيات الحلقة'], cert: () => ['الشهادة', 'قابلة للطباعة'], statement: () => ['كشف التسميع', 'للفترة المختارة'], messages: () => ['الرسائل', 'ملاحظات واستفسارات'],
  today: () => ['طلاب اليوم', 'متابعة اليوم'], attendance: () => ['التحضير', 'حضور وغياب الطلاب'], attreports: () => ['كشوف الحلقة', 'حضور وتسميع'],
  about: () => ['عن المنصة', ''], manage: () => ['الإعدادات', 'لوحة التحكم والحسابات'], account: () => ['الإعدادات', ''], search: () => ['البحث', 'في حدود صلاحياتك']
};
function tabsHtml() {
  const v = st.view, n = totalUnread();
  const on = (...k) => k.includes(v) ? 'on' : '';
  const t = (k, ic, l, key, badge) => `<button class="${on(...key)}" data-act="nav" data-id="${k}"><span>${ic}${badge ? `<em class="bdg">${badge}</em>` : ''}</span>${l}</button>`;
  if (staff()) return `
    ${t('home', '🏠', 'الرئيسية', ['home', 'monthly', 'stats'])}${t('students', '👥', 'الطلاب', ['students', 'student', 'report', 'cert', 'statement'])}${t('attendance', '✅', 'التحضير', ['attendance']) + `<button class="${on('attreports')} dkonly" data-act="nav" data-id="attreports"><span>🗂</span>الكشوف</button>`}
    <button class="fab" data-act="nav" data-id="add"><span></span>تسميع</button>
    ${t('messages', '💬', 'الرسائل', ['messages'], n)}${t(isMgr() ? 'manage' : 'account', '⚙️', 'الإعدادات', ['manage', 'account', 'settings'], isMgr() ? db.requests.length : 0)}<button class="dkonly" data-act="feedback"><span>💡</span>اقتراح</button>`;
  return `${t('home', '🏠', role() === 'parent' ? 'أبنائي' : 'متابعتي', ['home', 'student', 'report', 'cert', 'statement'])}${t('stats', '📊', 'إحصائيات', ['stats'])}
    ${t('messages', '💬', 'الرسائل', ['messages'], n)}${t('account', '⚙️', 'الإعدادات', ['account'])}<button class="dkonly" data-act="feedback"><span>💡</span>اقتراح</button>`;
}
function updateTabbar() { const t = $('.tabbar'); if (t) t.innerHTML = tabsHtml(); }
function shell(body) {
  const d = new Date(), [t, sub] = TITLES[st.view]();
  $('#app').innerHTML = `
  <header class="hdr">
    ${waqfTop()}
    <div class="hdr-row">${logoImg()}<div class="grow"><h1>${esc(brand().name)}</h1><small>${esc(db.me.name)} • ${roleLabel(db.me)}</small></div>
      <button class="hbtn bellbtn" data-act="bell" title="الإشعارات" aria-label="الإشعارات">🔔<em class="bellb" ${st.nfc ? '' : 'hidden'}>${st.nfc > 99 ? '99+' : st.nfc || ''}</em></button>
      <button class="hbtn" data-act="nav" data-id="search" title="بحث">🔍</button>
      <button class="hbtn" data-act="lang" title="Language" aria-label="Language" style="font-size:13px;font-weight:700">${EN_UI ? 'ع' : 'EN'}</button>
      <button class="hbtn xbtn" data-act="logout" title="تسجيل الخروج" aria-label="تسجيل الخروج">${ICON_EXIT}<span>خروج</span></button>
      <div class="hdate" style="text-align:end;font-size:12.5px;line-height:1.4"><b>${fmtDay(d)}</b><br><span>${fmtG(d)}</span><br><span>${fmtH(d)}</span></div></div>
    <div class="pagetitle">${t}${sub ? `<small>${sub}</small>` : ''}</div>
    ${isAdmin() && db.schools.length > 1 ? `<select id="fschool" class="fsel" title="تصفية بحسب المدرسة"><option value="">🏫 كل المدارس</option>${db.schools.map(x => `<option value="${x.id}" ${+st.fs === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
  </header>
  <main>${db.me.must_change ? '<div class="card" data-act="nav" data-id="account" style="border:1.5px solid var(--gold);background:var(--gold2);cursor:pointer"><b>🔑 كلمة مرورك مؤقتة</b><div class="hint">اضغط هنا لتغييرها متى شئت — لا يمنعك شيء من العمل.</div></div>' : ''}${body}</main>
  <nav class="tabbar">${tabsHtml()}</nav>`;
}

/* ---------- عناصر مشتركة ---------- */
function recCard(r, opts = {}) {
  const s = student(r.studentId), d = parse(r.date);
  return `<div class="rec ${r.type === 'review' ? 'review' : ''}">
    <div class="top"><span class="badge ${r.type === 'hifz' ? 'b-hifz' : r.type === 'qiraa' ? 'b-rw' : 'b-rev'}">${{ hifz: '📖 حفظ', review: '🔁 مراجعة', qiraa: '📚 قراءة' }[r.type]}</span>
      ${r.grade ? `<span class="badge ${gcls(r.grade)}">${r.grade}</span>` : ''}${r.redo ? '<span class="badge">↺ إعادة</span>' : ''}${enrTag(r)}
      ${opts.noName || !s ? '' : `<span class="who">${esc(s.name)}</span>`}</div>
    <div class="sn">${recText(r)}</div>
    <div class="meta">${ayahs(r)} آية • ${Q.juzText(r.surah, r.from, r.to, rEnd(r))} • ${fmtDMY(d)}</div>
    ${r.note ? `<div class="meta">📝 ${esc(r.note)}</div>` : ''}
    ${staff() ? `<div class="acts"><button class="btn light sm" data-act="edit-rec" data-id="${r.id}">تعديل</button><button class="btn red sm" data-act="del-rec" data-id="${r.id}">حذف</button></div>` : ''}
  </div>`;
}
function progressCard(s) {
  const total = memorized(s.id).reduce((x, y) => x + y, 0), p = total * 100 / Q.TOTAL;
  const ws = weekStart(new Date()), w = agg(inRange(ymd(ws), ymd(addDays(ws, 6))).filter(r => r.studentId === s.id));
  return { total, p, w };
}

/* ---------- الرئيسية (معلم / مدير) ---------- */
const annCard = () => db.app && db.app.announce ? `<div class="card" style="border:1.5px solid var(--gold);background:var(--gold2)"><h3>📢 ${esc(db.app.announce.title || 'إعلان')}</h3><div style="white-space:pre-wrap">${esc(db.app.announce.text)}</div></div>` : '';
function viewHome() {
  if (!staff()) return viewKids();
  const now = new Date(), ws = weekStart(now), a = ymd(ws), b = ymd(addDays(ws, 6));
  const tod = db.records.filter(r => r.date === today());
  const wk = agg(inRange(a, b)), td = agg(tod);
  const absent = db.students.filter(s => !td.students.has(s.id));
  const top = db.students.map(s => ({ s, a: agg(inRange(a, b).filter(r => r.studentId === s.id)) }))
    .filter(x => x.a.n).sort((x, y) => (y.a.h + y.a.r) - (x.a.h + x.a.r)).slice(0, 12);
  const un = totalUnread();
  return `
  ${annCard()}<div class="stats hs">
    <div class="stat"><b>${td.n}</b><span>تسميع اليوم</span></div>
    <div class="stat gold"><b>${wk.h}</b><span>آيات حفظ الأسبوع</span></div>
    <div class="stat blue"><b>${wk.r}</b><span>آيات مراجعة الأسبوع</span></div>
    <div class="stat"><b>${num(inRange(a, b).reduce((x, r) => x + rPages(r), 0))}</b><span>صفحات الأسبوع</span></div>
  </div>
  ${typeof subSoonBanner === 'function' ? subSoonBanner() : ''}
  <div class="bgrid" style="margin-bottom:12px">${(db.me.role === 'school_admin' && typeof subLoad === 'function' && (subLoad(), SUB.d && SUB.d.plan === 'free')) ? '<button class="btn" data-act="upgrade">⭐ ترقية الباقة</button>' : ''}<button class="btn ghost" data-act="nav" data-id="stats">📊 الإحصائيات</button><button class="btn ghost" data-act="nav" data-id="attendance">✅ التحضير</button><button class="btn ghost" data-act="nav" data-id="attreports">🗂 الكشوف</button><button class="btn ghost" data-act="open-monthly">📑 الشهري</button><button class="btn ghost" data-act="feedback">💡 اقتراح</button></div>
  ${new Date().getDate() <= 7 ? `<div class="card" data-act="open-monthly" style="cursor:pointer;border:1.5px solid var(--gold)"><h3>📑 كشف شهر ${monthRange(-1).label} جاهز <span class="more">عرض ›</span></h3></div>` : ''}
  ${un ? `<div class="card" data-act="nav" data-id="messages" style="cursor:pointer"><h3>💬 لديك ${un} رسالة جديدة <span class="more">عرض ›</span></h3></div>` : ''}
  ${!db.students.length ? `<div class="card">${empty('👥', isMgr() ? 'ابدأ بإنشاء مدرسة ومعلم وطلاب من الإعدادات' : 'لم يُسند إليك طلاب بعد، تواصل مع المدير')}${isMgr() ? '<button class="btn block" data-act="nav" data-id="manage">⚙️ الذهاب للإعدادات</button>' : ''}</div>` : `
  <div class="hrow">${db.students.length ? todayDonut() : ''}
  <div class="card"><h3>🌟 الأكثر نشاطاً</h3>
    ${top.length ? `<div class="topc">${top.map(({ s, a: x }, i) => `<div class="tc" data-act="open-student" data-id="${s.id}"><i>${['🥇', '🥈', '🥉'][i] || (i + 1)}</i><b>${esc(s.name)}</b><small>حفظ ${x.h} • مراجعة ${x.r}</small><small>${x.days.size} أيام</small></div>`).join('')}</div>` : empty('📭', 'لا يوجد نشاط هذا الأسبوع')}
  </div>
  </div>
  `}
  <div class="card"><h3>📋 تسميع اليوم</h3>
    ${tod.length ? recTable(tod, { who: true, filter: false }) : empty('📖', 'لا يوجد تسميع اليوم')}
  </div>`;
}

/* ---------- الرئيسية (ولي أمر / طالب) ---------- */
const viewKids = () => annCard() + viewKidsBody();
function viewKidsBody() {
  if (!db.students.length) return `<div class="card">${empty('🔗', 'لم يُربط أي طالب بحسابك بعد.<br>تواصل مع إدارة الحلقة.')}</div>`;
  if (db.students.length === 1) { st.sid = db.students[0].id; return viewStudent(); }
  return `<div class="list">${db.students.map(s => {
    const { total, p, w } = progressCard(s), un = unread(s.id);
    return `<div class="item" data-act="open-student" data-id="${s.id}"><div class="avatar">${initial(s.name)}</div>
      <div class="t"><b>${esc(s.name)}</b><small>${esc(schoolName(s.school_id))}${s.group ? ' • ' + esc(s.group) : ''}</small>
        <div class="pbar"><i style="width:${Math.max(p, 1)}%"></i></div><small>محفوظ ${total} آية (${p.toFixed(1)}%)</small></div>
      <div class="side"><b>${w.h + w.r + w.q}</b><small>آية/أسبوع</small>${un ? `<em class="bdg inl">${un}</em>` : ''}</div></div>`;
  }).join('')}</div>`;
}

/* ---------- تسجيل تسميع ---------- */
function viewAdd() {
  const f = st.form || (st.form = newForm(''));
  if (!db.students.length) return `<div class="card">${empty('👥', 'لا يوجد طلاب لتسجيل التسميع')}</div>`;
  const so = student(f.sid), s2 = +(f.surahTo || f.surah);
  let ac = so ? activeEnr(so.id) : [];
  if (so && f.enr && enrById(f.enr) && !ac.some(e => String(e.id) === String(f.enr))) ac = ac.concat(enrById(f.enr));
  const noRead = so && so.program === 'qiraat' && !so.allowHr && !ac.length;
  const progSel = so && !noRead && (ac.length || so.program === 'qiraat')
    ? `<select data-f="enr" title="البرنامج">${so.program !== 'qiraat' || so.allowHr ? `<option value="" ${!f.enr ? 'selected' : ''}>📖 حفظ ومراجعة</option>` : ''}${ac.map(e => `<option value="${e.id}" ${+f.enr === e.id ? 'selected' : ''}>📚 ${esc(e.label)}</option>`).join('')}</select>` : '';
  return `
  <div class="card tight">
    ${st.fixed && f.sid && so ? `<div class="cmp"><button type="button" class="btn light sm" data-act="nav" data-id="students" title="الطلاب">→</button>
        <div class="avatar" style="width:38px;height:38px;font-size:16px;border-radius:12px">${initial(so.name)}</div>
        <div style="flex:1;min-width:0"><b style="font-size:17px">${esc(so.name)}</b><div class="hint" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(curLine(so))}</div></div>
        <button type="button" class="btn light sm" data-act="open-student" data-id="${f.sid}" title="ملف الطالب">📂</button></div>`
      : `<select data-f="sid"><option value="">— اختر الطالب —</option>${db.students.map(x => `<option value="${x.id}" ${+f.sid === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`}
    ${noRead ? `<div class="info sm" style="margin:6px 0">📚 هذا الطالب في برنامج القراءات ولا توجد له قراءة جارية.<br><button type="button" class="btn sm" data-act="enr-new" data-id="${so.id}" style="margin-top:6px">＋ تسجيل قراءة جديدة (مثل أبي عمرو)</button></div>` : ''}
    <div id="datebanner">${dateBanner(f)}</div>
    <div class="cmp">${progSel}<input type="date" data-f="date" value="${f.date}" max="${today()}" style="${progSel ? 'width:150px;flex:none' : 'flex:1'}"><span id="dayname" hidden></span></div>
    ${!f.enr && !noRead ? `<div class="seg gold sm"><button class="${f.type === 'hifz' ? 'on' : ''}" data-act="type" data-id="hifz">📖 حفظ جديد</button><button class="${f.type === 'review' ? 'on' : ''}" data-act="type" data-id="review">🔁 مراجعة</button></div>` : ''}
    <div class="cmp"><b>من</b><select data-f="surah">${SURAHS.map((x, i) => `<option value="${i + 1}" ${+f.surah === i + 1 ? 'selected' : ''}>${i + 1} - ${x[0]}</option>`).join('')}</select>
      <input type="number" inputmode="numeric" data-f="from" value="${f.from}" min="1" max="${Q.count(+f.surah)}" placeholder="آية 1–${Q.count(+f.surah)}" title="رقم الآية"></div>
    <div class="cmp"><b>إلى</b><select data-f="surahTo">${SURAHS.map((x, i) => i + 1 >= +f.surah ? `<option value="${i + 1}" ${s2 === i + 1 ? 'selected' : ''}>${i + 1} - ${x[0]}</option>` : '').join('')}</select>
      <input type="number" inputmode="numeric" data-f="to" value="${f.to}" min="1" max="${Q.count(s2)}" placeholder="آية 1–${Q.count(s2)}" title="رقم الآية"></div>
    <div class="hscroll">${[5, 10, 15, 20].map(n => `<button type="button" class="chip" data-act="len" data-id="${n}">${n} آيات</button>`).join('')}<button type="button" class="chip" data-act="len" data-id="end">إلى نهاية السورة</button></div>
    ${f.hint ? `<div class="hint" id="poshint" style="margin:-2px 0">💡 ${esc(f.hint)}</div>` : ''}
    ${(() => { if (f.type !== 'review' || f.enr || f.id || !f.sid) return ''; const m = revMode(f.sid, f.date); return m && m.prev ? '<button type="button" class="btn light sm" data-act="rev-prev" style="margin:2px 0">↩ المراجعة السابقة</button>' : ''; })()}
    <div class="info sm" id="info"></div>
${!f.enr ? `<div class="hscroll" id="grades"><span class="hint" style="align-self:center">التقدير</span>${GRADES.map(g => `<button type="button" class="chip ${f.grade === g ? 'on' : ''}" data-act="grade" data-id="${g}">${g}</button>`).join('')}</div>
    <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" data-f="redo" style="width:auto;flex:none" ${f.redo ? 'checked' : ''}> ↺ إعادة <small class="hint">(تسميع مكرر لنفس المقطع في نفس اليوم)</small></label>` : ''}
    <input data-f="note" maxlength="500" value="${esc(f.note)}" placeholder="${f.enr ? 'ملاحظة (اختيارية)' : 'ملاحظة تظهر لولي الأمر (اختياري)'}">
    <button class="btn block gold" data-act="save-rec">${f.id ? '💾 حفظ التعديل' : '✅ حفظ التسميع'}</button>
    ${f.id ? '<button class="btn light block" data-act="cancel-edit">إلغاء التعديل</button>' : ''}
  </div>
  <div id="reclist">${recListHtml(f)}</div>`;
}
const dateBanner = f => f.date && f.date !== today() ? `<div class="info sm" style="text-align:start">📅 تسجّل بتاريخ <b>${fmtDMY(parse(f.date))}</b> <button type="button" class="btn light sm" data-act="date-today">↩ العودة إلى اليوم</button></div>` : '';
const RL_MODES = [['month', '📅 الشهر'], ['week', '🗓 الأسبوع'], ['day', '📌 اليوم'], ['last5', '🔢 آخر 5'], ['last10', '🔢 آخر 10'], ['all', '♾ الكل']];
function recListHtml(f) {
  if (!f.date || !f.sid || f.id) return '';
  const mode = st.rlmode || 'last5', mine = progRecs(f.sid, f.enr), d0 = parse(f.date);
  let base, label;
  if (mode === 'week') { const ws = weekStart(d0), a0 = ymd(ws), b0 = ymd(addDays(ws, 6)); base = mine.filter(r => r.date >= a0 && r.date <= b0); label = `${fmtS(ws)} – ${fmtS(addDays(ws, 6))}`; }
  else if (mode === 'day') { base = mine.filter(r => r.date === f.date); label = `${pad(d0.getDate())}/${pad(d0.getMonth() + 1)}/${d0.getFullYear()}`; }
  else if (mode === 'last5' || mode === 'last10') { base = mine.slice().sort(recSort).slice(0, mode === 'last5' ? 5 : 10); label = 'الأحدث بالتاريخ'; }
  else if (mode === 'all') { base = mine; label = 'كل التسميعات'; }
  else { const ym = String(f.date).slice(0, 7); base = mine.filter(r => r.date.slice(0, 7) === ym); label = d0.toLocaleDateString(L, { month: 'long', year: 'numeric' }); }
  const newest = mine.slice().sort((x, y) => y.id - x.id)[0], out = newest && !base.some(r => r.id === newest.id), rc = out ? base.concat(newest) : base;
  const sel = `<select id="rlmode" class="rl-sel" title="نطاق العرض">${RL_MODES.map(([k, l]) => `<option value="${k}" ${k === mode ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="card"><h3 class="rl-h">🕘 التسميعات ${sel}<small class="hint">${esc(label)} • ${base.length}</small></h3>
    ${out ? '<p class="hint" style="margin:0 0 6px">الصف الأصفر: آخر ما أدخلته (خارج النطاق المعروض)</p>' : ''}
    ${rc.length ? recTable(rc, { filter: false, noTrim: true, hl: newest && newest.id }) : empty('📖', 'لا يوجد تسميع في هذا النطاق')}</div>`;
}
function checkForm() {
  const f = st.form, s = +f.surah, s2 = +(f.surahTo || f.surah), a = +f.from, b = +f.to;
  if (!f.from || !f.to) return { ok: false, msg: `أدخل رقم الآية — سورة ${Q.name(s)} فيها ${Q.count(s)} آية` };
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) return { ok: false, msg: 'أرقام الآيات غير صحيحة' };
  if (a > Q.count(s)) return { ok: false, msg: `سورة ${Q.name(s)} عدد آياتها ${Q.count(s)} فقط` };
  if (b > Q.count(s2)) return { ok: false, msg: `سورة ${Q.name(s2)} عدد آياتها ${Q.count(s2)} فقط` };
  if (s2 < s || (s2 === s && a > b)) return { ok: false, msg: 'نهاية التسميع قبل بدايته' };
  const r = { surah: s, from: a, surahTo: s2, to: b };
  return { ok: true, msg: `${recText(r)} • ${ayahs(r)} آية • ${Q.juzText(s, a, b, s2)}` };
}
function updateInfo() {
  const i = $('#info'); if (!i) return;
  const c = checkForm(); i.textContent = c.msg; i.classList.toggle('err', !c.ok && !!(st.form.from || st.form.to));
  const dn = $('#dayname'); if (dn && st.form.date) { const d = parse(st.form.date); dn.textContent = `${fmtDay(d)} • ${fmtG(d)} • ${fmtH(d)}`; }
}
const absIdx = (s, a) => { let n = 0; for (let i = 1; i < s; i++) n += Q.count(i); return n + a; };
function overlapsFor(f) {
  const A0 = absIdx(+f.surah, +f.from), B0 = absIdx(+(f.surahTo || f.surah), +f.to);
  return db.records.filter(r => r.studentId === +f.sid && r.id !== f.id && r.type === f.type && String(r.enrollmentId || '') === String(f.enr || '') && (f.type !== 'review' || r.date === f.date))
    .filter(r => absIdx(r.surah, r.from) <= B0 && absIdx(rEnd(r), r.to) >= A0).sort((x, y) => y.date.localeCompare(x.date));
}
function overlapModal(ov) {
  modal(`<h2>⚠ آيات سُمِّعت من قبل</h2>
  <p class="hint" style="margin-top:0">هذا التسميع يتداخل مع تسميع مسجّل سابقاً، ولن يُحفظ إلا بعد التأكيد:</p>
  <div class="list" style="margin-bottom:12px">${ov.slice(0, 4).map(r => { const d = parse(r.date); return `<div class="item" style="cursor:default"><div class="t"><b>${recText(r)}</b><small>${typeAr(r)} • ${fmtDMY(d)}${r.note ? ' • ' + esc(r.note.slice(0, 30)) : ''}</small></div></div>`; }).join('')}${ov.length > 4 ? `<p class="hint">+ ${ov.length - 4} تسميعات أخرى</p>` : ''}</div>
  <form id="ovform" class="gap">
    <label class="row" style="gap:8px;font-weight:700"><input type="checkbox" name="ok" required style="width:auto;flex:none"> أؤكد أن هذا تسميع مكرر وأريد حفظه</label>
    <div><label class="f">السبب</label><select name="why"><option>إعادة</option><option>تصحيح خطأ</option><option>إدخال تسميع قديم</option><option value="">سبب آخر</option></select></div>
    <input name="why2" maxlength="120" placeholder="تفاصيل السبب (اختياري)">
    <button class="btn gold block">حفظ رغم التكرار</button><button type="button" class="btn light block" data-act="close">رجوع للتعديل</button>
  </form>`);
}
async function saveRec() {
  const f = st.form, c = checkForm();
  if (!f.sid) return toast('اختر الطالب أولاً');
  if (!f.date) return toast('اختر التاريخ');
  if (!c.ok) return toast(c.msg);
  const od = f.id ? db.records.find(x => x.id === f.id) : null, same = od && od.date === f.date && od.type === f.type && od.surah === +f.surah && od.from === +f.from && rEnd(od) === +(f.surahTo || f.surah) && od.to === +f.to;
  if (!f.redo && !same) { const ov = overlapsFor(f); if (ov.length) return overlapModal(ov); }
  const r = await api('record_save', { id: f.id, studentId: +f.sid, date: f.date, type: f.type, enrollmentId: +f.enr || null, surah: +f.surah, from: +f.from, surahTo: +(f.surahTo || f.surah), to: +f.to, grade: f.enr ? '' : f.grade, note: ((f.why ? `[${f.why}] ` : '') + f.note.trim()).trim(), redo: !!f.redo });
  db.records = db.records.filter(x => x.id !== r.record.id); db.records.push(r.record);
  let done = false;
  if (r.enrollment) { const old = enrById(r.enrollment.id); done = r.enrollment.status === 'completed' && (!old || old.status !== 'completed'); db.enrollments = db.enrollments.filter(e => e.id !== r.enrollment.id); db.enrollments.push(r.enrollment); }
  const was = f.id, sid = f.sid, type = f.type, date = f.date, enr = f.enr;
  const adv = ymd(addDays(parse(date), 1)), nd = !was && adv <= today() ? adv : date;   // اليوم التالي بعد كل تسجيل جديد
  setLD(nd === today() ? '' : nd);
  st.form = newForm(sid, type, enr, nd);
  if (was && st.editBack) { const b = st.editBack; st.editBack = null; toast('تم تعديل التسميع ✔'); go(b); return; }
  toast(done ? '🎉 أتمّ الختمة كاملة! أصدر له شهادة من ملفه' : was ? 'تم تعديل التسميع ✔' : 'تم حفظ التسميع ✔'); render();
}

/* ---------- الطلاب ---------- */
/* فلترة (مدير النظام): الكل / حسب المدرسة / حسب الحلقة */
function lstFilter() {
  if (!isAdmin()) return '';
  const gs = [...new Set(db.students.map(s => s.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  if (st.fg && !gs.includes(st.fg)) st.fg = '';
  return `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${db.schools.length > 1 ? `<select id="fschool2" class="fsel" style="flex:1;min-width:140px"><option value="">🏫 كل المدارس</option>${db.schools.map(x => `<option value="${x.id}" ${+st.fs === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}<select id="fgrp" class="fsel" style="flex:1;min-width:140px"><option value="">📖 كل الحلقات</option>${gs.map(g => `<option value="${esc(g)}" ${st.fg === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>`;
}
const inGrp = s => !isAdmin() || !st.fg || s.group === st.fg;
function viewStudents() {
  const list = db.students.filter(s => (s.name.includes(st.q) || (s.group || '').includes(st.q)) && inGrp(s));
  return `
  <p class="hint" style="margin:0 4px 8px">اضغط الطالب للتسميع على برنامجه الحالي، و📂 لملفه وسيرته.</p>
  <div class="card"><div class="row"><input id="q" placeholder="🔍 بحث عن طالب..." value="${esc(st.q)}"></div>${lstFilter()}${isMgr() ? '<button class="btn gold block" style="margin-top:10px" data-act="add-student">➕ إضافة طالب</button>' : ''}</div>
  ${list.length ? `<div class="list">${list.map(s => {
    const { total, w } = progressCard(s), t = tObj(s), un = unread(s.id);
    return `<div class="item" data-act="quick" data-id="${s.id}"><div class="avatar">${initial(s.name)}</div>
      <div class="t"><b>${esc(s.name)}</b><small>${esc(curLine(s))}${s.group ? ' • ' + esc(s.group) : ''}${isMgr() && t ? ' • ' + esc(t.name) : ''}</small></div>
      <div class="side"><b>${w.h + w.r + w.q}</b><small>آية/أسبوع</small>${un ? `<em class="bdg inl">${un}</em>` : ''}</div>
      <button class="btn light sm auto" data-act="open-student" data-id="${s.id}" title="ملف الطالب" style="margin-inline-start:6px">📂</button></div>`;
  }).join('')}</div>` : `<div class="card">${empty('👥', db.students.length ? 'لا توجد نتائج' : 'لا يوجد طلاب بعد')}</div>`}`;
}
function teacherChecks(school, sel) {
  const ts = db.users.filter(u => (u.role === 'teacher' || (u.role === 'school_admin' && u.solo)) && (!school || u.school_id === +school));
  return ts.length ? ts.map(t => `<label><input type="checkbox" name="tch" value="${t.id}" ${(sel || []).includes(t.id) ? 'checked' : ''}> ${esc(t.name)}${t.solo ? ' <small class="hint">معلم مستقل</small>' : ''}</label>`).join('') : '<p class="hint">لا يوجد معلمون في هذه المدرسة بعد.</p>';
}
function teacherOptions(school, sel) {
  const ts = db.users.filter(u => (u.role === 'teacher' || (u.role === 'school_admin' && u.solo)) && (!school || u.school_id === +school));
  return `<option value="">— بدون معلم —</option>` + ts.map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
}
function studentForm(s) {
  if (!db.schools.length) return toast('أنشئ مدرسة أولاً من الإعدادات');
  const parents = db.users.filter(u => u.role === 'parent'), su = s && s.user_id ? userById(s.user_id) : null;
  const sch = s ? s.school_id : db.schools[0].id;
  modal(`<h2>${s ? 'تعديل بيانات الطالب' : 'إضافة طالب'}</h2>
  <form id="stform" class="gap" data-id="${s ? s.id : ''}">
    <div><label class="f">اسم الطالب</label><input name="name" required value="${esc(s?.name)}"></div>
    ${isAdmin() ? `<div><label class="f">المدرسة</label><select name="school" id="st_school">${db.schools.map(x => `<option value="${x.id}" ${x.id === sch ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : `<input type="hidden" name="school" id="st_school" value="${sch}">`}
    <div><label class="f">المعلمون <span class="hint">(يمكن اختيار أكثر من معلم للطالب)</span></label><div class="checks" id="st_teachers">${teacherChecks(sch, s ? (s.teachers || []) : (db.me.solo ? [db.me.id] : []))}</div></div>
    <div><label class="f">البرنامج</label><select name="program" id="st_program"><option value="hifz" ${(s?.program || 'hifz') === 'hifz' ? 'selected' : ''}>📖 حفظ ومراجعة</option>${qiraatAny() || s?.program === 'qiraat' ? `<option value="qiraat" ${s?.program === 'qiraat' ? 'selected' : ''}>📚 قراءات (للحافظين فقط)</option>` : ''}</select></div>
    <label class="row" id="st_hr_row" style="gap:8px;font-size:14px" ${s?.program === 'qiraat' ? '' : 'hidden'}><input type="checkbox" name="allow_hr" style="width:auto;flex:none" ${s?.allowHr ? 'checked' : ''}> السماح بتسميع الحفظ والمراجعة لهذا الطالب <small class="hint">(مغلق افتراضياً لطالب القراءات)</small></label>
    <div style="border:1.5px solid var(--line);border-radius:14px;padding:12px;background:#fff">
      <label class="row" style="gap:8px"><input type="checkbox" name="hafiz" id="st_hafiz" style="width:auto;flex:none" ${s?.hafiz ? 'checked' : ''}> <b>أتمّ حفظ المصحف كاملاً مسبقاً</b></label>
      <div class="gap" style="margin-top:8px"><input name="hafwhere" maxlength="160" value="${esc(s?.hafizWhere)}" placeholder="أين أتمّه؟ (اختياري)"><textarea name="hafnote" maxlength="300" placeholder="ملاحظات (اختياري)">${esc(s?.hafizNote)}</textarea></div></div>
    ${priorFields(s)}
    ${!s ? `<div><label class="f">قراءات / روايات أتمّها سابقاً <span class="hint">(اختياري)</span></label><div class="jamgrid">${QURRA.map(([, qn, rs]) => `<div style="padding:3px 0"><b style="color:var(--g1);font-size:13px">${qn}</b> ${rs.map(([k, n]) => `<label><input type="checkbox" name="prk" value="${k}"> ${n}</label>`).join('')}</div>`).join('')}</div>
      <input name="prior_where" maxlength="160" style="margin-top:8px" placeholder="عند من / أين أتمّها؟ (اختياري)"></div>` : ''}
    <div><label class="f">المجموعة / الحلقة <span class="hint">(اختياري)</span></label><input name="group" value="${esc(s?.group)}" placeholder="مثال: حلقة الفجر"></div>
    <div class="row"><div><label class="f">تاريخ الالتحاق بالمدرسة</label><input type="date" name="join_school" value="${s ? s.joinSchool : today()}"></div>
      <div><label class="f">تاريخ الالتحاق بالحلقة <span class="hint">(اختياري)</span></label><input type="date" name="join_halaqa" value="${esc(s?.joinHalaqa)}"></div></div>
    <p class="hint" style="margin:-4px 0 0">ما قبل التاريخ لا يُحتسب حضوراً ولا غياباً. تاريخ الحلقة الفارغ يعني أنه مثل تاريخ المدرسة.</p>
    <div><label class="f">أولياء الأمور المرتبطون</label>
      ${parents.length ? `<div class="checks">${parents.map(p => `<label><input type="checkbox" name="par" value="${p.id}" ${s && s.parents.includes(p.id) ? 'checked' : ''}> ${esc(p.name)} <small class="hint">${esc(p.email || p.username)}</small>${s && s.parents.includes(p.id) && isMgr() ? ` <button type="button" class="btn light sm auto" data-act="edit-user" data-id="${p.id}">✏️ بياناته</button>` : ''}</label>`).join('')}</div>` : '<p class="hint">لا يوجد أولياء أمور مسجّلون بعد — أضف ولي الأمر هنا بالأسفل.</p>'}</div>
    <div id="np_box" class="gap" style="border:1.5px dashed var(--g2);border-radius:14px;padding:12px;background:var(--g3)"><label class="f" style="margin:0">➕ ولي أمر جديد <span class="hint">(بريده أو جواله — واحد منهما على الأقل. بالبريد يدخل برمز، وبالجوال تُعطى له كلمة مؤقتة)</span></label>
      <div class="np_row gap"><input name="np_name" placeholder="اسم ولي الأمر"><input name="np_email" type="email" inputmode="email" autocapitalize="off" placeholder="البريد الإلكتروني (اختياري)"><input name="np_phone" type="tel" placeholder="الجوال (إن لم يكن بريد)"></div>
      <button type="button" class="btn light sm" data-act="np-add">＋ ولي أمر آخر</button></div>
    <div><label class="f">دخول الطالب بنفسه <span class="hint">(اختياري — اسم مستخدم)</span></label>
      <input name="login" value="${esc(su?.username)}" placeholder="اتركه فارغاً إن لم يكن للطالب حساب" autocapitalize="off">
      <div class="row" style="margin-top:8px"><div><label class="f">بريد الطالب <span class="hint">(اختياري)</span></label><input name="semail" type="email" inputmode="email" autocapitalize="off" value="${esc(su?.email)}" dir="ltr"></div>
        <div><label class="f">جوال الطالب <span class="hint">(اختياري)</span></label><input name="sphone" type="tel" inputmode="tel" value="${esc(su?.phone)}" dir="ltr"></div></div>
      ${su ? `<button type="button" class="btn light sm" style="margin-top:8px" data-act="reset-pw" data-id="${su.id}">🔑 إعادة تعيين كلمة مرور الطالب</button>` : ''}</div>
    <button class="btn block">حفظ</button>
    ${s ? `<button type="button" class="btn red block" data-act="del-student" data-id="${s.id}">🗑 حذف الطالب وكل بياناته</button>` : ''}
    <button type="button" class="btn light block" data-act="close">إلغاء</button>
  </form>`);
}
function viewStudent() {
  const s = student(st.sid); if (!s) return staff() ? viewStudents() : viewKids();
  const act = activeEnr(s.id), cu0 = String(currentEnr(s.id)), shown = act.concat(cu0 && !act.some(e => String(e.id) === cu0) && enrById(cu0) ? [enrById(cu0)] : []), tabs = (s.program !== 'qiraat' || s.allowHr || !shown.length ? [{ k: '', l: '📖 حفظ ومراجعة' }] : []).concat(shown.map(e => ({ k: String(e.id), l: (e.status === 'completed' ? '✅ ' : '📚 ') + e.label })));
  const want = st.pe == null ? String(currentEnr(s.id)) : String(st.pe);
  const cur = tabs.some(x => x.k === want) ? want : (tabs[0] ? tabs[0].k : '');
  const m = memorized(s.id, cur), total = m.reduce((x, y) => x + y, 0), { w } = progressCard(s);
  const recs = db.records.filter(r => r.studentId === s.id).sort((a, b) => (b.date + String(b.id).padStart(9, '0')).localeCompare(a.date + String(a.id).padStart(9, '0')));
  const juz = Array.from({ length: 30 }, (_, i) => {
    const a = Q.juzAbs[i], e = (Q.juzAbs[i + 1] || Q.TOTAL + 1) - 1; let c = 0;
    for (let k = a; k <= e; k++) c += m[k - 1]; return Math.round(c * 100 / (e - a + 1));
  });
  const scoped = recs.filter(r => cur ? r.type === 'qiraa' && String(r.enrollmentId) === cur : r.type !== 'qiraa');
  const lastH = lastOf(s.id, cur ? 'qiraa' : 'hifz', cur), t = tObj(s), un = unread(s.id);
  const back = staff() ? 'students' : (db.students.length > 1 ? 'home' : '');
  const prog = scoped.filter(r => r.type !== 'review');
  const certs = db.certs.filter(c => c.studentId === s.id);
  const ready = staff() && memorized(s.id, '', true).reduce((x, y) => x + y, 0) === Q.TOTAL && !certs.some(c => c.kind === 'khatm');
  const doneEnr = staff() ? enrOf(s.id).filter(e => e.status === 'completed' && !e.prior && !certs.some(c => c.enrollmentId === e.id)) : [];
  const hafiz = ijHafiz(s);
  const actBtn = (act, ico, label, cls = '') => `<button class="sa-btn ${cls}" data-act="${act}" data-id="${act === 'nav' ? 'messages' : s.id}"><span>${ico}</span>${label}</button>`;
  return `
  <div class="card shd">
    <div class="shd-id">
      ${back ? `<button class="btn light sm auto" data-act="nav" data-id="${back}" title="رجوع">→</button>` : ''}
      <div class="avatar">${initial(s.name)}</div>
      <div class="t"><b>${esc(s.name)}</b><small>${[schoolName(s.school_id), s.group, t ? ((s.teachers || []).length > 1 ? 'المعلمون: ' : 'المعلم: ') + t.name : ''].filter(Boolean).map(esc).join(' • ')}</small></div>
      ${isMgr() ? `<button class="btn light sm auto" data-act="edit-student" data-id="${s.id}" title="بيانات الطالب وإعداداته">⚙️</button>` : ''}
    </div>
    <div class="shd-st">
      <div><b>${total}</b><span>${cur ? 'آية من الختمة' : 'آية محفوظة'}</span></div>
      <div><b>${num(maskPages(m))}</b><span>${cur ? 'صفحة من الختمة' : 'صفحة محفوظة'}</span></div>
      <div><b>${(total * 100 / Q.TOTAL).toFixed(1)}%</b><span>من القرآن</span></div>
      <div><b>${w.h + w.r + w.q}</b><span>آيات الأسبوع</span></div>
      <div><b>${num(weekPages(s.id))}</b><span>صفحات الأسبوع</span></div>
    </div>
    ${lastH ? `<div class="shd-last">📍 آخر موضع ${cur ? 'قراءة' : 'حفظ'}: <b>${recText(lastH)}</b></div>` : ''}
  </div>
  <div class="sa-bar">
    ${staff() ? actBtn('quick', '＋', 'تسميع جديد', 'main') : actBtn('chat-teacher', '💬', 'مراسلة المعلم', 'main')}
    ${actBtn('open-report', '📄', 'التقرير الشهري')}${actBtn('open-stmt', '📑', 'كشف التسميع')}${staff() ? actBtn('report', '📤', 'تقرير الأسبوع') + actBtn('nav', '💬', 'الرسائل') : ''}
  </div>
  ${tabs.length > 1 ? `<div class="chips ptabs">${tabs.map(x => `<button class="chip ${x.k === cur ? 'on' : ''}" data-act="pe" data-id="${x.k}">${esc(x.l)}</button>`).join('')}</div>` : ''}
  ${hafiz ? hafizCard(s, cur, total) : `<div class="mapgrid">
    <div class="card"><h3>🗺 خريطة الأجزاء <span class="hint">${juz.filter(p => p === 100).length} جزءاً كاملاً</span></h3>
      <div class="juzmap">${juz.map((p, i) => `<div class="${p === 100 ? 'full' : p ? 'part' : ''}" style="--p:${p}%" title="الجزء ${i + 1}: ${p}%"><b>${i + 1}</b><small>${p ? p + '%' : '·'}</small></div>`).join('')}</div></div>
    <div class="card"><h3>📊 المتابعة</h3><div class="kv">${followRows(s, cur, prog, m).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div></div>
  </div>`}
  ${progCard(s)}
  ${attCard(s)}
  <div class="card"><h3>🏆 الشهادات (${certs.length}) ${staff() ? `<button class="more" data-act="cert-new" data-id="${s.id}">＋ إصدار شهادة</button>` : ''}</h3>
    ${ready ? '<div class="info" style="margin-bottom:10px">🎉 أتمّ حفظ المصحف كاملاً — يمكنك إصدار شهادة الختم</div>' : ''}
    ${doneEnr.map(e => `<div class="info" style="margin-bottom:10px;text-align:start">🎉 أتمّ ${esc(e.label)} <button class="btn gold sm" style="margin-top:6px" data-act="cert-enr" data-id="${e.id}" data-sid="${s.id}">إصدار شهادة</button></div>`).join('')}
    ${certs.length ? `<div class="tiles">${certs.map(c => `<div class="tile" data-act="open-cert" data-id="${c.id}"><span>🏆</span><div><b>${esc(c.title)}</b><small>${fmtG(parse(c.date))}</small></div></div>`).join('')}</div>` : '<p class="hint" style="margin:0">لا توجد شهادات بعد</p>'}</div>
  ${ijCard(s)}
  ${readingsCard(s)}
  <div class="card"><h3>🕘 جدول التسميع (${st.recAll ? recs.length : scoped.length}) <button class="more" data-act="rec-all">${st.recAll ? 'عرض البرنامج الحالي فقط' : 'عرض كل التسميعات (' + recs.length + ')'}</button></h3>${st.recAll ? '' : `<p class="hint" style="margin:0 0 8px">${cur && enrById(cur) ? esc(enrById(cur).label) : 'الحفظ والمراجعة'} — آخر التسميعات في برنامجه الحالي</p>`}
    ${recTable(st.recAll ? recs : scoped, { limit: 80 })}</div>`;
}
const recSort = (x, y) => y.date.localeCompare(x.date) || y.id - x.id;
const SORT_VAL = {
  type: r => ({ hifz: 0, review: 1, qiraa: 2 }[r.type]), who: r => (student(r.studentId) || {}).name || '', range: r => absIdx(r.surah, r.from), ayahs: r => ayahs(r),
  date: r => r.date, pages: r => rPages(r), juz: r => Q.juz(r.surah, r.from, r.to, rEnd(r))[0] || 0, grade: r => GP[r.grade] || 0, note: r => r.note || '', reading: r => (enrById(r.enrollmentId) || {}).label || ''
};
/* ترتيب أي جدول تسميع: الافتراضي من الأقدم (أعلى) إلى الأحدث (أسفل) */
function sortRecs(rows, ss) {
  const k = (ss && ss.k) || 'date', d = (ss && ss.d) || 1, f = SORT_VAL[k] || SORT_VAL.date;
  return rows.slice().sort((a, b) => { const x = f(a), y = f(b); let c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar'); if (!c) c = a.date.localeCompare(b.date) || a.id - b.id; return c * d; });
}
const nextSort = (ss, k) => ss && ss.k === k ? { k, d: -ss.d } : { k, d: 1 };
const sortHead = (act, key, label, ss, extra = '', style = '') => { const on = ((ss && ss.k) || 'date') === key, dir = (ss && ss.d) || 1; return `<th class="sh ${extra}" ${style ? `style="${style}"` : ''} data-act="${act}" data-id="${key}" title="اضغط للترتيب">${label}<span class="sa noprint">${on ? (dir > 0 ? '▲' : '▼') : ''}</span></th>`; };
const gradeBadge = r => r.grade ? `<span class="badge ${gcls(r.grade)}">${r.grade}</span>` : '<span class="hint">—</span>';
function recTable(recs, o = {}) {
  const f = st.rf || 'all', ss = st.rs || { k: 'date', d: 1 };
  const filtered = recs.filter(r => f === 'all' || r.type === f).sort(recSort), cut = o.noTrim ? filtered : filtered.slice(0, o.limit || 60), rows = sortRecs(cut, ss);
  const seg = o.filter === false ? '' : `<div class="seg" style="margin-bottom:10px">${[['all', 'الكل'], ['hifz', '📖 حفظ'], ['review', '🔁 مراجعة']].concat(recs.some(r => r.type === 'qiraa') ? [['qiraa', '📚 قراءة']] : []).map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="rfilter" data-id="${k}">${l}</button>`).join('')}</div>`;
  if (!rows.length) return seg + empty('📖', 'لا يوجد تسميع مسجل');
  const sf = staff(), hasQ = rows.some(r => r.type === 'qiraa' && r.enrollmentId), hasG = rows.some(r => r.type !== 'qiraa' && r.grade);
  const H = (k, l, ex = '', st2 = '') => sortHead('rsort', k, l, ss, ex, st2);
  return seg + `<div class="tw"><table class="rt rt2"><tr>${H('type', 'النوع')}${o.who ? H('who', 'الطالب') : ''}${hasQ ? H('reading', 'القراءة', 'hm') : ''}${H('range', 'السورة والآيات', '', 'text-align:start')}${H('ayahs', 'آيات', 'hm')}${H('date', 'التاريخ')}${H('juz', 'الجزء', 'hm')}${hasG ? H('grade', 'التقدير', 'hm') : ''}${H('note', 'ملاحظة', 'hm', 'text-align:start')}<th></th></tr>
    ${rows.map(r => { const d = parse(r.date), s = student(r.studentId), en = r.enrollmentId ? enrById(r.enrollmentId) : null;
      return `<tr class="${o.hl === r.id ? 'hl' : ''}"><td><span class="badge ${r.type === 'hifz' ? 'b-hifz' : r.type === 'qiraa' ? 'b-rw' : 'b-rev'}"><span class="bi">${{ hifz: '📖', review: '🔁', qiraa: '📚' }[r.type]}</span><span class="bt"> ${typeAr(r)}</span></span>${r.redo ? ' <small title="إعادة">↺</small>' : ''}</td>
      ${o.who ? `<td>${s ? esc(s.name) : ''}</td>` : ''}${hasQ ? `<td class="hm">${en ? esc(en.label) : ''}</td>` : ''}
      <td style="text-align:start"><b>${rngName(r)}</b><small class="mo"> • ${ayahs(r)} آية</small></td><td class="hm">${ayahs(r)}</td>
      <td>${fmtDMY(d)}</td><td class="hm">${Q.juz(r.surah, r.from, r.to, rEnd(r)).join('–')}</td>${hasG ? `<td class="hm">${r.type === 'qiraa' ? '<span class="hint">—</span>' : gradeBadge(r)}</td>` : ''}
      <td class="hm nt" style="text-align:start" title="${esc(r.note)}">${r.note ? esc(r.note) : ''}</td>
      <td class="ra"><button class="ib" data-act="rec-view" data-id="${r.id}" title="عرض">👁</button>${sf ? `<button class="ib" data-act="edit-rec" data-id="${r.id}" title="تعديل">✏️</button><button class="ib" data-act="del-rec" data-id="${r.id}" title="حذف">🗑</button>` : `<button class="ib" data-act="msg-rec" data-id="${r.id}" title="أرسل ملاحظة للمعلم">💬</button>`}</td></tr>`; }).join('')}</table></div>${filtered.length > cut.length && f === 'all' ? `<p class="hint" style="text-align:center">يعرض آخر ${cut.length} من ${filtered.length} تسميع</p>` : ''}`;
}
function weekReport(s) {
  const ws = weekStart(new Date()), a = ymd(ws), b = ymd(addDays(ws, 6));
  const recs = inRange(a, b).filter(r => r.studentId === s.id).sort((x, y) => x.date.localeCompare(y.date)), g = agg(recs);
  let t = `📘 *${brandFor(s.school_id).name}*\nتقرير الطالب: *${s.name}*\nالأسبوع: ${fmtS(ws)} – ${fmtS(addDays(ws, 6))}\n\n`;
  t += recs.length ? recs.map(r => `• ${fmtDay(parse(r.date))}: ${typeAr(r)} ${recText(r)}${r.grade ? ' — ' + r.grade : ''}`).join('\n') : 'لا يوجد تسميع هذا الأسبوع';
  return t + `\n\n📖 حفظ: ${g.h} آية\n🔁 مراجعة: ${g.r} آية${g.q ? `\n📚 قراءة: ${g.q} آية` : ''}\n📅 أيام التسميع: ${g.days.size}\n\nالمعلم: ${db.me.name}`;
}

/* ---------- الإحصائيات ---------- */
const SMODES = [['week', 'أسبوع'], ['month', 'شهر'], ['quarter', '3 أشهر'], ['year', 'سنة'], ['custom', 'فترة محددة']];
function period() {
  const now = new Date(), m = st.mode, y = now.getFullYear(), mo = now.getMonth();
  if (m === 'week') { const a = addDays(weekStart(now), st.off * 7), e = addDays(a, 6); return { s: a, e, title: `${fmtS(a)} – ${fmtS(e)}`, sub: st.off === 0 ? 'هذا الأسبوع' : `قبل ${-st.off} أسبوع`, unit: 'day', head: 'النشاط اليومي' }; }
  if (m === 'quarter') { const q0 = Math.floor(mo / 3) * 3, a = new Date(y, q0 + st.off * 3, 1), e = new Date(y, q0 + st.off * 3 + 3, 0); return { s: a, e, title: `${a.toLocaleDateString(L, { month: 'short' })} – ${e.toLocaleDateString(L, { month: 'short', year: 'numeric' })}`, sub: st.off === 0 ? 'آخر 3 أشهر من هذا الفصل' : `قبل ${-st.off} فصل`, unit: 'week', head: 'النشاط الأسبوعي' }; }
  if (m === 'year') { const a = new Date(y + st.off, 0, 1), e = new Date(y + st.off, 11, 31); return { s: a, e, title: String(y + st.off), sub: st.off === 0 ? 'هذه السنة' : `قبل ${-st.off} سنة`, unit: 'month', head: 'النشاط الشهري' }; }
  if (m === 'custom') {
    const a = parse(st.cf || ymd(addDays(now, -29))), e = parse(st.ct || today()), n = Math.round((e - a) / 864e5) + 1;
    return { s: a, e, title: `${fmtS(a)} – ${fmtS(e)}`, sub: `${n} يوم`, unit: n > 93 ? 'month' : n > 31 ? 'week' : 'day', head: n > 93 ? 'النشاط الشهري' : n > 31 ? 'النشاط الأسبوعي' : 'النشاط اليومي', custom: true };
  }
  const a = new Date(y, mo + st.off, 1), e = new Date(a.getFullYear(), a.getMonth() + 1, 0);
  return { s: a, e, title: a.toLocaleDateString(L, { month: 'long', year: 'numeric' }), sub: st.off === 0 ? 'هذا الشهر' : `قبل ${-st.off} شهر`, unit: 'day', head: 'النشاط اليومي' };
}
function buckets(p) {
  const out = [];
  if (p.unit === 'day') for (let d = new Date(p.s); d <= p.e; d = addDays(d, 1)) out.push({ a: ymd(d), b: ymd(d), l: (p.e - p.s) / 864e5 < 7 ? fmtDay(d).replace('ال', '') : String(d.getDate()) });
  else if (p.unit === 'week') for (let d = weekStart(p.s); d <= p.e; d = addDays(d, 7)) out.push({ a: ymd(d), b: ymd(addDays(d, 6)), l: fmtS(d) });
  else for (let d = new Date(p.s.getFullYear(), p.s.getMonth(), 1); d <= p.e; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) out.push({ a: ymd(d), b: ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)), l: d.toLocaleDateString(L, { month: 'short' }) });
  return out;
}
function viewStats() {
  const p = period(), a = ymd(p.s), b = ymd(p.e), recs = inRange(a, b), g = agg(recs);
  const per = buckets(p).map(x => { const y = agg(recs.filter(r => r.date >= x.a && r.date <= x.b)); return { l: x.l, h: y.h, r: y.r, q: y.q }; });
  const mx = Math.max(1, ...per.map(x => x.h + x.r + x.q)), dense = per.length > 12;
  const grades = GRADES.map(n => [n, recs.filter(r => r.grade === n).length]).filter(x => x[1]);
  const rows = db.students.map(s => ({ s, a: agg(recs.filter(r => r.studentId === s.id)) })).sort((x, y) => (y.a.h + y.a.r + y.a.q) - (x.a.h + x.a.r + x.a.q));
  return `
  <div class="card">
    <div class="hscroll" style="margin-bottom:12px">${SMODES.map(([k, l]) => `<button class="chip ${st.mode === k ? 'on' : ''}" data-act="mode" data-id="${k}">${l}</button>`).join('')}</div>
    ${p.custom ? `<div class="row" style="margin-bottom:10px"><div><label class="f">من</label><input type="date" id="scf" value="${a}" max="${today()}"></div><div><label class="f">إلى</label><input type="date" id="sct" value="${b}" max="${today()}"></div></div><div class="hint" style="text-align:center;margin-bottom:10px">${p.title} • ${p.sub}</div>`
      : `<div class="nav-period"><button data-act="prev">›</button><div>${p.title}<small>${p.sub}</small></div><button data-act="next" ${st.off >= 0 ? 'disabled' : ''}>‹</button></div>`}
    <div class="stats two" style="margin:0">
      <div class="stat"><b>${g.h}</b><span>آيات الحفظ</span></div><div class="stat gold"><b>${g.r}</b><span>آيات المراجعة</span></div>${g.q ? `<div class="stat" style="grid-column:1/-1"><b style="color:#6b73d6">${g.q}</b><span>آيات القراءة (ختمات القراءات)</span></div>` : ''}
      <div class="stat blue"><b>${g.n}</b><span>عدد التسميعات</span></div><div class="stat"><b>${g.students.size}<small style="font-size:14px;color:var(--mut)">/${db.students.length}</small></b><span>الطلاب النشطون</span></div>
    </div>
  </div>
  <div class="card"><h3>📈 ${p.head}</h3>
    <div class="chart ${dense ? 'dense' : ''}">${per.map(x => `<div class="col"><b>${x.h + x.r + x.q || ''}</b><div class="bars">
      <i class="q" style="height:${x.q * 100 / mx}%"></i><i class="r" style="height:${x.r * 100 / mx}%"></i><i class="h" style="height:${x.h * 100 / mx}%"></i></div><small>${x.l}</small></div>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--g2)"></i>حفظ</span><span><i style="background:var(--gold)"></i>مراجعة</span>${recs.some(r => r.type === 'qiraa') ? '<span><i style="background:#6b73d6"></i>قراءة</span>' : ''}</div></div>
  ${grades.length ? `<div class="card"><h3>🏅 التقديرات</h3><div class="chips">${grades.map(([n, c]) => `<span class="badge ${gcls(n)}" style="font-size:14px;padding:5px 14px">${n}: ${c}</span>`).join('')}</div></div>` : ''}
  <div class="card"><h3>👥 ${staff() ? 'ترتيب الطلاب' : 'الأبناء'}</h3>${rows.length ? `<div class="tw"><table><tr><th>الطالب</th><th>حفظ</th><th>مراجعة</th><th>أيام</th></tr>
    ${rows.map(({ s, a: x }) => `<tr data-act="open-student" data-id="${s.id}" style="cursor:pointer"><td><b>${esc(s.name)}</b></td><td>${x.h}</td><td>${x.r}${x.q ? ` <small style="color:#6b73d6">+${x.q}ق</small>` : ''}</td><td>${x.days.size}</td></tr>`).join('')}</table></div>` : empty('👥', 'لا يوجد طلاب')}</div>`;
}

/* ---------- الرسائل ---------- */
const THREAD_SORT = (a, b) => b.last.id - a.last.id;
function viewMessages() {
  if (st.thread) return viewThread();
  const q = normS(st.cq || '');
  const convs = peersList().map(p => ({ p, last: dmOf(p).slice(-1)[0], un: dmUnread(p), i: cuInfo(p) })).sort(THREAD_SORT)
    .filter(c => !q || normS(c.i.n + ' ' + c.i.sub).includes(q));
  const has = db.contacts.groups.length > 0;
  const setBtn = role() === 'school_admin' ? `<button class="btn light sm auto" data-act="chat-cfg" title="صلاحيات التواصل">⚙️ صلاحيات التواصل</button>` : '';
  return `<div class="row" style="margin-bottom:12px">${has ? '<button class="btn gold" data-act="msg-new">✉️ رسالة جديدة</button>' : ''}${setBtn}</div>
  ${peersList().length > 6 ? `<input id="cq" type="search" placeholder="🔍 بحث في المحادثات..." value="${esc(st.cq || '')}" style="margin-bottom:10px">` : ''}
  ${convs.length ? `<div class="list">${convs.map(({ p, last, un, i }) => `<div class="item" data-act="open-thread" data-id="${p}"><div class="avatar">${initial(i.n)}</div>
    <div class="t"><b>${esc(i.n)}</b><small>${esc((last.from === db.me.id ? 'أنت: ' : '') + last.body.slice(0, 44))}</small></div>
    <div class="side"><small>${fmtT(last.at)}</small>${un ? `<em class="bdg inl">${un}</em>` : ''}</div></div>`).join('')}</div>`
    : `<div class="card">${empty('💬', has ? 'لا توجد محادثات بعد — اضغط «رسالة جديدة» لاختيار من تراسله' : 'لا توجد جهات يمكنك مراسلتها حالياً')}</div>`}`;
}
function viewThread() {
  const pid = +st.thread, i = cuInfo(pid), ms = dmOf(pid), can = canMsg(pid);
  setTimeout(() => { const b = $('#bub'); if (b) b.scrollTop = b.scrollHeight; markRead(pid); }, 0);
  return `<div class="card">
    <div class="row" style="margin-bottom:10px;align-items:center"><button class="btn light sm auto" data-act="close-thread">→ رجوع</button>
      <div style="flex:1;min-width:0"><b>${esc(i.n)}</b><small class="hint" style="display:block">${esc(cuRole(i))}${i.sub ? ' • ' + esc(i.sub) : ''}</small></div></div>
    <div class="bub" id="bub">${ms.length ? ms.map(m => `<div class="m ${m.from === db.me.id ? 'mine' : ''}"><p>${esc(m.body)}</p><small>${fmtT(m.at)}</small></div>`).join('') : empty('💬', 'محادثة جديدة — اكتب رسالتك الأولى')}</div>
    ${can ? `<form id="msgform" class="row" style="margin-top:10px;align-items:flex-end"><textarea id="msgin" rows="2" maxlength="1000" placeholder="اكتب رسالتك...">${esc(st.draft)}</textarea><button class="btn auto">إرسال</button></form>`
      : '<p class="hint" style="margin:10px 0 0">🔒 لا يمكنك إرسال رسائل جديدة إلى هذه الجهة حالياً، والرسائل السابقة محفوظة.</p>'}
  </div>`;
}
/* اختيار جهة جديدة: قوائم بحسب مستواك، ثم محادثة قديمة إن وُجدت أو جديدة */
function pickerHtml() {
  const gs = db.contacts.groups, cur = gs.find(g => g.key === st.pg) || gs.find(g => g.ids.length) || gs[0], q = normS(st.pq || '');
  const list = cur.ids.map(id => ({ id, i: cuInfo(id) })).filter(x => !q || normS(x.i.n + ' ' + x.i.sub).includes(q)).sort((a, b) => a.i.n.localeCompare(b.i.n, 'ar'));
  return `<h2>✉️ رسالة جديدة</h2>
  <div class="hscroll" style="margin-bottom:10px">${gs.map(g => `<button type="button" class="chip ${g.key === cur.key ? 'on' : ''}" data-act="pick-g" data-id="${g.key}">${esc(g.label)} (${g.ids.length})</button>`).join('')}</div>
  <input id="pk_q" type="search" placeholder="🔍 بحث بالاسم..." value="${esc(st.pq || '')}" style="margin-bottom:10px" autocomplete="off">
  <div class="list" id="pk_list" style="max-height:52vh;overflow:auto">${list.length ? list.map(({ id, i }) => `<div class="item" data-act="open-thread" data-id="${id}"><div class="avatar">${initial(i.n)}</div>
    <div class="t"><b>${esc(i.n)}</b><small>${esc(cuRole(i))}${i.sub ? ' • ' + esc(i.sub) : ''}</small></div><div class="side">${dmOf(id).length ? '<small>💬 محادثة سابقة</small>' : ''}</div></div>`).join('') : empty('🔍', !q && !cur.ids.length && ['students', 'parents'].includes(cur.key) ? (cur.key === 'students' ? 'لا يوجد طلاب لديهم حساب دخول.<br>المراسلة تحتاج حساباً: افتح بيانات الطالب «تعديل»، واكتب اسم مستخدم في «دخول الطالب بنفسه» ثم احفظ.' : 'لا يوجد أولياء أمور مرتبطون.<br>أضف ولي الأمر من بيانات الطالب «تعديل».') : 'لا نتائج')}</div>
  <button type="button" class="btn light block" style="margin-top:10px" data-act="close">إغلاق</button>`;
}
function chatCfgHtml(sid) {
  const sc = db.schools.find(x => x.id === +sid) || db.schools[0] || {}, c = sc.chat || {};
  const sw2 = (n, l, on, h) => `<label class="sw"><span>${l}<small>${h}</small></span><input type="checkbox" name="${n}" ${on ? 'checked' : ''}></label>`;
  return `<h2>⚙️ صلاحيات التواصل</h2>
  <form id="ccform" class="gap" data-sid="${sc.id || ''}">
    ${sc.name ? `<p class="hint" style="margin:0">${esc(sc.name)} — الصلاحيات يضبطها مدير المدرسة (أو المعلم المستقل) وحده</p>` : ''}
    ${sw2('st_teachers', 'الطالب يراسل بقية المعلمين', c.st_teachers, 'إضافة إلى معلميه ومدير المدرسة وولي أمره (يعمل دائماً)')}
    ${sw2('st_students', 'الطالب يراسل الطلاب الآخرين', c.st_students, 'طلاب المدرسة الذين لهم حسابات')}
    ${sw2('pa_teachers', 'ولي الأمر يراسل بقية المعلمين', c.pa_teachers, 'إضافة إلى معلمي أبنائه وإدارة المدرسة (يعمل دائماً)')}
    <p class="hint" style="margin:0">عند الإيقاف تبقى الرسائل القديمة ظاهرة، لكن لا يمكن إرسال رسائل جديدة إلى هذه الجهات.</p>
    <button class="btn block">حفظ</button><button type="button" class="btn light block" data-act="close">إلغاء</button></form>`;
}

/* ---------- الإدارة (مدير) ---------- */
const soloSchool = s => !!s.is_solo || db.users.some(u => u.school_id === s.id && u.solo);
const mgrOf = s => s.mgr_id ? { id: s.mgr_id, name: s.mgr_name } : (db.users.find(u => u.role === 'school_admin' && u.school_id === s.id) || null);
const PLAN_AR = { free: 'مجاني', trial: 'تجريبي', paid: 'مدفوع' };
const schoolState = s => s.active === false ? '⛔ موقوفة' : (s.expires_at && s.expires_at < today() ? '⌛ منتهية' : '');
const schoolLogoImg = s => s.logo ? `<img class="logo" style="width:44px;height:44px;border-radius:12px" src="${esc(s.logo)}">` : '<div class="avatar">🏫</div>';
function manageSection() {
  const rq = ['requests', `📨 الطلبات${db.requests.length ? ' (' + db.requests.length + ')' : ''}`];
  const T = isAdmin() ? [['overview', '📊 نظرة عامة'], rq, ['schools', '🏫 المدارس'], ['solo', '🧑‍🏫 المعلمون المستقلون'], ['school_admin', '👔 مدراء المدارس'], ['teacher', '👨‍🏫 المعلمون'], ['parent', '👪 أولياء الأمور'], ['admin', '🛡 مدراء النظام'], ['inbox', '💬 الرسائل'], ['auth', '🔐 الدخول والرموز'], ['platform', '⚙️ المنصة'], ['subs', '💳 الاشتراكات'], ['aff', '🤝 الشركاء'], ['audit', '🧾 السجل والنسخ']]
    : db.me.solo ? [['parent', 'أولياء الأمور'], ['myschool', 'حلقتي']] : [[rq[0], 'الطلبات' + (db.requests.length ? ' (' + db.requests.length + ')' : '')], ['teacher', 'المعلمون'], ['parent', 'أولياء الأمور'], ['myschool', 'مدرستي']];
  if (isAdmin() && !st.mtInit) { st.mt = 'overview'; st.mtInit = true; }
  if (!T.some(x => x[0] === st.mt)) st.mt = T[0][0];
  const chips = st.shell ? '' : isAdmin() ? `<div class="hsw"><button type="button" class="hsa" data-act="hs" data-id="1" aria-label="السابق">›</button><div class="hscroll" id="mtabs">${T.map(([k, l]) => `<button class="chip ${st.mt === k ? 'on' : ''}" data-act="mtab" data-id="${k}">${l}</button>`).join('')}</div><button type="button" class="hsa" data-act="hs" data-id="-1" aria-label="التالي">‹</button></div>`
    : `<div class="seg" style="margin-bottom:12px;flex-wrap:wrap">${T.map(([k, l]) => `<button class="${st.mt === k ? 'on' : ''}" data-act="mtab" data-id="${k}" style="font-size:13px">${l}</button>`).join('')}</div>`;
  if (['overview', 'inbox', 'auth', 'platform', 'audit', 'aff', 'subs'].includes(st.mt)) return adminSection(st.mt);
  let list, addBtn = '', filt = '';
  if (st.mt === 'requests') {
    list = db.requests.length ? db.requests.map(r => `<div class="item" data-act="view-request" data-id="${r.id}"><div class="avatar">${{ parent: '👪', teacher: '👨‍🏫', school: '🏫', solo: '🧑‍🏫' }[r.role]}</div>
      <div class="t"><b>${esc(r.name)}</b><small>${r.role === 'school' ? 'تسجيل مدرسة: ' + esc(r.school_name) : ROLE_AR[r.role]} • ${esc(r.email || r.username)}${r.children ? ' • الأبناء: ' + esc(r.children) : ''}</small></div><div class="side"><small>${fmtT(r.at)}</small></div></div>`).join('')
      : empty('📭', 'لا توجد طلبات تسجيل جديدة');
    addBtn = '<p class="hint" style="margin:0">اضغط الطلب لمراجعته والموافقة أو الرفض.</p>';
  } else if (st.mt === 'myschool') {
    list = db.school ? `<div class="item" data-act="edit-school" data-id="${db.school.id}">${schoolLogoImg(db.school)}
      <div class="t"><b>${esc(db.school.name)}</b><small>اضغط لتعديل الاسم والشعار • ${db.students.length} طالب</small></div></div>` : empty('🏫', 'لا توجد مدرسة');
    addBtn = '<p class="hint" style="margin:0">مدرستك وكل من فيها تُدار من هنا، ولا يرى غيرك بياناتها.</p>';
  } else if (st.mt === 'schools' || st.mt === 'solo') {
    const solo = st.mt === 'solo', ss = db.schools.filter(x => soloSchool(x) === solo);
    list = ss.length ? ss.map(x => {
      const m = mgrOf(x), stt = schoolState(x), ns = x.ns ?? db.students.filter(y => y.school_id === x.id).length, nt = x.nt ?? 0;
      return `<div class="item" data-act="${solo && m ? 'edit-user' : 'edit-school'}" data-id="${solo && m ? m.id : x.id}">${schoolLogoImg(x)}
        <div class="t"><b>${esc(solo && m ? m.name : x.name)} ${stt ? `<span class="badge g-إعادة">${stt}</span>` : ''}</b>
          <small>${solo ? '🧑‍🏫 معلم مستقل • ' + esc(x.name) : '👔 ' + (m ? esc(m.name) : 'بلا مدير') + ' • ' + nt + ' معلم'} • ${ns} طالب</small></div>
        ${m ? `<button class="btn light sm auto" data-act="reset-pw" data-id="${m.id}" title="إعادة تعيين كلمة المرور">🔑</button>` : ''}
        ${solo ? `<button class="btn light sm auto" data-act="edit-school" data-id="${x.id}" title="الاشتراك والإعدادات">⚙️</button>` : ''}</div>`;
    }).join('') : empty(solo ? '🧑‍🏫' : '🏫', solo ? 'لا يوجد معلمون مستقلون بعد' : 'لا توجد مدارس — أضف أول مدرسة');
    addBtn = solo ? '<button class="btn block gold" data-act="add-user">＋ إضافة معلم مستقل</button>' : '<button class="btn block gold" data-act="add-school">＋ إضافة مدرسة</button>';
  } else {
    let us = db.users.filter(u => st.mt === 'teacher' ? u.role === 'teacher' : st.mt === 'school_admin' ? (u.role === 'school_admin' && !u.solo) : u.role === st.mt);
    if (isAdmin() && st.fg && (st.mt === 'teacher' || st.mt === 'parent')) us = us.filter(u => db.students.some(s => s.group === st.fg && (st.mt === 'teacher' ? (s.teachers || []).includes(u.id) : s.parents.includes(u.id))));
    if (isAdmin() && st.fs && st.mt !== 'admin') us = us.filter(u => u.school_id === +st.fs);
    filt = ['teacher', 'parent', 'school_admin'].includes(st.mt) ? lstFilter() : '';
    list = us.length ? us.map(u => {
      const kids = u.role === 'parent' ? db.students.filter(s => s.parents.includes(u.id)).map(s => s.name) : [];
      const sub = u.role === 'school_admin' ? schoolName(u.school_id) : u.role === 'teacher' ? `${schoolName(u.school_id)} • ${db.students.filter(s => (s.teachers || []).includes(u.id)).length} طالب` : u.role === 'parent' ? (kids.length ? 'الأبناء: ' + kids.join('، ') : 'غير مرتبط بطالب') : '';
      return `<div class="item" data-act="edit-user" data-id="${u.id}"><div class="avatar">${initial(u.name)}</div>
        <div class="t"><b>${esc(u.name)} ${u.active ? '' : '<span class="badge g-إعادة">معطّل</span>'}</b><small>${esc(u.email || u.username)}${sub ? ' • ' + esc(sub) : ''}</small></div>
        ${u.role === 'teacher' || (u.role === 'school_admin' && u.solo) ? `<button class="btn light sm auto" data-act="rw-user" data-id="${u.id}" title="الروايات التي يُقرئ بها">📚</button>` : ''}
        <button class="btn light sm auto" data-act="reset-pw" data-id="${u.id}" title="إعادة تعيين كلمة المرور">🔑</button></div>`;
    }).join('') : empty('👤', 'لا توجد حسابات في هذا القسم');
    addBtn = `<button class="btn block gold" data-act="add-user">＋ إضافة ${{ school_admin: 'مدير مدرسة', teacher: 'معلم', parent: 'ولي أمر', admin: 'مدير نظام' }[st.mt]}</button>`;
  }
  return `
  <div class="card">${addBtn}${filt}</div>
  <div class="list" style="margin-bottom:14px">${list}</div>
  `;
}
function requestModal(r) {
  if (!r) return;
  const kids = r.role === 'parent' ? db.students.filter(x => x.school_id === r.school_id) : [];
  const ic = { parent: '👪', teacher: '👨‍🏫', school: '🏫', solo: '🧑‍🏫' }[r.role], own = r.role === 'school' || r.role === 'solo';
  modal(`<h2>${ic} طلب تسجيل ${r.role === 'school' ? 'مدرسة' : ROLE_AR[r.role]}</h2>
  <div class="creds"><div><small>الاسم</small><b>${esc(r.name)}</b></div><div><small>${r.email ? 'البريد الإلكتروني (اسم الدخول)' : 'رقم الجوال (اسم الدخول)'}</small><b dir="ltr">${esc(r.email || r.username)}</b></div>${r.phone ? `<div><small>الجوال</small><b dir="ltr">${esc(r.phone)}</b></div>` : ''}
    ${r.sp_plan ? `<div><small>🤝 كفالة</small><b>يطلب كفالة ${r.sp_plan === 'school' ? 'باقة المدرسة' : 'باقة المعلم'}${r.sp_about ? ' — ' + esc(r.sp_about) : ''}</b></div>` : ''}<div><small>${r.role === 'school' ? 'اسم المدرسة المطلوبة' : own ? 'اسم الحلقة' : 'المدرسة'}</small><b>${esc(own ? (r.school_name || 'حلقة ' + r.name) : schoolName(r.school_id)) || '—'}</b></div>${r.children ? `<div><small>الأبناء حسب كتابته</small><b>${esc(r.children)}</b></div>` : ''}</div>
  ${r.role === 'parent' ? `<label class="f">اربطه بأبنائه (اختر من طلاب المدرسة)</label>${kids.length ? `<div class="checks">${kids.map(x => `<label><input type="checkbox" name="rs" value="${x.id}"> ${esc(x.name)}</label>`).join('')}</div>` : '<p class="hint">لا يوجد طلاب بعد — يمكنك الموافقة وربطه لاحقاً من نموذج الطالب.</p>'}`
    : r.role === 'school' ? '<p class="hint">عند الموافقة تُنشأ المدرسة ويصبح صاحب الطلب مديرها، يدير معلميها وطلابها وأولياء أمرها.</p>'
    : r.role === 'solo' ? '<p class="hint">عند الموافقة تُنشأ له حلقة مستقلة (مدرسة قائمة بذاتها) يديرها بنفسه معلماً ومديراً، ويضيف طلابه وأولياء أمرهم.</p>'
    : '<p class="hint">سيُفعَّل المعلم في مدرسته، ثم أسند إليه الطلاب من نموذج الطالب.</p>'}
  <div class="gap" style="margin-top:12px"><button class="btn block" data-act="req-approve" data-id="${r.id}">✅ موافقة وتفعيل الحساب</button>
  <button class="btn red block" data-act="req-reject" data-id="${r.id}">✖ رفض</button><button class="btn light block" data-act="close">إغلاق</button></div>`);
}
function schoolForm(s) {
  st.tmpLogo = s ? s.logo : '';
  const adm = isAdmin(), m = s ? mgrOf(s) : null;
  modal(`<h2>${s ? 'تعديل المدرسة' : 'إضافة مدرسة'}</h2>
  <form id="schform" class="gap" data-id="${s ? s.id : ''}">
    <div class="logo-pick"><img class="logo" id="schprev" src="${esc(st.tmpLogo) || 'icon.svg'}"><div style="flex:1"><label class="f">شعار المدرسة</label><input type="file" id="schlogo" accept="image/*" style="padding:8px"></div></div>
    <div><label class="f">اسم المدرسة / الحلقة</label><input name="name" required value="${esc(s?.name)}"></div>
    <div><label class="f">الدولة <span class="hint">(اختياري)</span></label><select name="country">${ccOptions(s?.country || '')}</select></div>
    ${adm ? `<input type="hidden" name="plan" value="${s?.plan || 'free'}"><input type="hidden" name="exp" value="${esc(s?.expires_at || '')}">
      <div><label class="f">أقصى عدد طلاب <span class="hint">(فارغ = بلا حد)</span></label><input type="number" name="maxs" min="0" inputmode="numeric" value="${s?.max_students || ''}"></div>
      <label class="row" style="gap:8px"><input type="checkbox" name="sactive" style="width:auto;flex:none" ${s && s.active === false ? '' : 'checked'}> الحلقة مفعّلة <small class="hint">(إيقافها يمنع دخول كل من فيها)</small></label>
      <div><label class="f">ملاحظات داخلية <span class="hint">(لا تظهر لأحد غيرك)</span></label><textarea name="snotes" maxlength="300">${esc(s?.notes || '')}</textarea></div>` : ''}
    ${s && m ? `<div class="creds"><div><small>${soloSchool(s) ? 'المعلم المستقل' : 'مدير المدرسة'}</small><b>${esc(m.name)}</b></div></div>
      <div class="row"><button type="button" class="btn ghost sm" data-act="reset-pw" data-id="${m.id}">🔑 إعادة تعيين كلمة المرور</button>${adm ? `<button type="button" class="btn light sm" data-act="edit-user" data-id="${m.id}">✏️ تعديل الحساب</button>` : ''}</div>` : (s && adm ? '<p class="hint">لا يوجد مدير لهذه المدرسة — أضفه من «مدراء المدارس».</p>' : '')}
    <button class="btn block">حفظ</button>
    ${s && adm ? `<button type="button" class="btn red block" data-act="del-school" data-id="${s.id}">🗑 حذف المدرسة</button>` : ''}
    <button type="button" class="btn light block" data-act="close">إلغاء</button>
  </form>`);
}
function userForm(u) {
  const r = u ? (u.role === 'school_admin' && u.solo ? 'solo' : u.role) : st.mt, isParent = r === 'parent', soloNew = r === 'solo' && !u, soloOld = r === 'solo' && u;
  const sch = id => schoolName(id), multi = isAdmin() && db.schools.length > 1;
  modal(`<h2>${u ? 'تعديل' : 'إضافة'} ${r === 'solo' ? 'معلم مستقل' : ROLE_AR[r]}</h2>
  <form id="usform" class="gap" data-id="${u ? u.id : ''}" data-role="${soloNew ? 'solo' : (u ? u.role : r)}">
    <div><label class="f">الاسم</label><input name="name" required value="${esc(u?.name)}"></div>
    <div><label class="f">البريد الإلكتروني ${isParent && !u ? '<span class="hint">(بريد أو جوال — واحد منهما على الأقل)</span>' : '<span class="hint">(لتسجيل الدخول برمز)</span>'}</label><input name="email" type="email" inputmode="email" autocapitalize="off" value="${esc(u?.email)}" placeholder="name@example.com"></div>
    <div><label class="f">الجوال <span class="hint">${isParent && !u ? '(بديل عن البريد)' : '(اختياري)'}</span></label><input name="phone" type="tel" inputmode="tel" value="${esc(u?.phone)}" placeholder="رقم الجوال"></div>
    ${isParent ? '' : `<div><label class="f">اسم المستخدم <span class="hint">(اختياري إن كان له بريد)</span></label><input name="username" value="${esc(u?.username)}" autocapitalize="off"></div>`}
    ${soloNew ? '<div><label class="f">اسم الحلقة <span class="hint">(اختياري)</span></label><input name="sname" maxlength="120" placeholder="مثال: حلقة الشيخ ..."></div>'
      : soloOld ? `<input type="hidden" name="school" value="${u.school_id}">`
      : isAdmin() && r !== 'admin' && !isParent ? `<div><label class="f">المدرسة</label><select name="school">${db.schools.map(x => `<option value="${x.id}" ${u && u.school_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
    ${isParent && isAdmin() && st.fs ? `<div class="info" style="text-align:start">القائمة تعرض طلاب «${esc(sch(+st.fs))}» فقط لأن تصفية المدرسة مفعّلة في الأعلى. <button type="button" class="btn gold sm" style="margin-top:6px" data-act="fs-all">عرض طلاب كل المدارس</button></div>` : ''}
    ${isParent ? `<div><label class="f">الأبناء المرتبطون <span class="hint">(مطلوب طالب واحد على الأقل)</span></label>
      ${db.students.length ? `<div class="checks">${db.students.map(s => `<label><input type="checkbox" name="ps" value="${s.id}" ${u && s.parents.includes(u.id) ? 'checked' : ''}> ${esc(s.name)}${multi ? ` <small class="hint">${esc(sch(s.school_id))}</small>` : ''}</label>`).join('')}</div>` : '<p class="hint">أضف طلاباً أولاً من تبويب «الطلاب» ثم اربط ولي الأمر بهم.</p>'}</div>` : ''}
    ${u ? `<label class="row" style="gap:8px"><input type="checkbox" name="active" style="width:auto;flex:none" ${u.active ? 'checked' : ''}> الحساب مفعّل</label>` : `<p class="hint">${isParent ? 'ستصله دعوة على بريده، ويدخل ببريده برمز يصله — دون كلمة مرور.' : 'ستُنشأ كلمة مرور مؤقتة تظهر لك بعد الحفظ لترسلها له (ويصله بريد ترحيب إن أدخلت بريده).'}</p>`}
    <button class="btn block">حفظ</button>
    ${u ? `<button type="button" class="btn ghost block" data-act="reset-pw" data-id="${u.id}">🔑 إعادة تعيين كلمة المرور</button>
    <button type="button" class="btn red block" data-act="del-user" data-id="${u.id}">🗑 حذف الحساب</button>` : ''}
    <button type="button" class="btn light block" data-act="close">إلغاء</button>
  </form>`);
}
const mailLine = (mail, email) => mail ? (mail.ok ? `<div class="info" style="margin-bottom:10px">📧 أُرسلت رسالة ترحيب إلى <b dir="ltr">${esc(email)}</b></div>` : `<div class="info err" style="margin-bottom:10px">تعذر إرسال البريد: ${esc(mail.error)}</div>`) : '';
function showCreds(name, username, password, phone, mail, email) {
  const txt = `مرحباً ${name}\nتم إنشاء حسابك في «${brand().name}» لمتابعة الحفظ والمراجعة.\n\nالرابط: ${appUrl()}\nاسم المستخدم: ${username}\nكلمة المرور المؤقتة: ${password}\n\nيرجى تغيير كلمة المرور بعد أول دخول.`;
  modal(`<h2>✅ بيانات الدخول</h2>${mailLine(mail, email)}
  <div class="creds"><div><small>الرابط</small><b>${esc(appUrl())}</b></div><div><small>اسم المستخدم</small><b dir="ltr">${esc(username)}</b></div><div><small>كلمة المرور المؤقتة</small><b dir="ltr">${esc(password)}</b></div></div>
  <p class="hint">احفظها الآن — لن تظهر كلمة المرور مرة أخرى (يمكنك إعادة تعيينها).</p>
  <div class="gap"><button class="btn block" data-act="wa-creds" data-txt="${esc(txt)}" data-phone="${esc(phone || username)}">📲 إرسال بالواتساب</button>
  <button class="btn light block" data-act="copy" data-txt="${esc(txt)}">📋 نسخ الرسالة</button><button class="btn ghost block" data-act="close">إغلاق</button></div>`);
}
function showInvite(name, email, mail) {
  modal(`<h2>${mail && mail.ok ? '✅ تم إنشاء الحساب' : '⚠️ تم إنشاء الحساب'}</h2>${mailLine(mail, email)}
  <p class="hint">${mail && mail.ok ? `ستصل ${esc(name)} دعوة فيها طريقة الدخول: يكتب بريده ثم الرمز الذي يصله.` : 'الحساب جاهز، وسيستطيع الدخول برمز على بريده بعد إصلاح إعدادات البريد من «الإدارة ← الدخول والرموز».'}</p>
  <button class="btn block" data-act="close">حسناً</button>`);
}

/* ---------- حسابي ---------- */
function viewSettings() { st.sec = 'riwayat'; return viewSettingsHub(); }
function accountView() {
  return `
  <div class="card"><h3>👤 ${esc(db.me.name)}</h3><p class="hint" style="margin:0">${ROLE_AR[role()]} • ${esc(db.me.username)}</p></div>
  ${staff() ? `<div class="card" data-act="nav" data-id="settings" style="cursor:pointer"><h3>📚 إعدادات القراءات <span class="more">فتح ›</span></h3><p class="hint" style="margin:0">الإقراء بالقراءات العشر بالإضافة إلى حفص — في صفحة مستقلة.</p></div>` : ''}
  <div class="card"><h3>📧 بريدك الإلكتروني</h3>
    <p class="hint" style="margin:0 0 10px">${db.me.email ? `بريدك الحالي: <b dir="ltr">${esc(db.me.email)}</b>` : 'لم تضف بريداً بعد.'} بالبريد تدخل برمز يصلك، وتسترجع حسابك إن نسيت كلمة المرور.</p>
    ${st.emv && st.emv.sent ? `<form id="emcode" class="gap"><div class="info" style="text-align:start">أرسلنا رمزاً إلى <b dir="ltr">${esc(st.emv.email)}</b></div>
      <input name="code" required inputmode="numeric" maxlength="6" pattern="\d{6}" placeholder="••••••" style="text-align:center;font-size:22px;letter-spacing:6px">
      <button class="btn block">تأكيد البريد</button><button type="button" class="btn light block sm" data-act="em-cancel">إلغاء</button></form>`
      : `<form id="emform" class="gap"><input name="email" type="email" required inputmode="email" autocapitalize="off" placeholder="name@example.com" dir="ltr"><button class="btn block light">${db.me.email ? 'تغيير البريد' : 'إضافة البريد'} — إرسال رمز التحقق</button></form>`}</div>
  <div class="card"><h3>🔑 تغيير كلمة المرور</h3>
    <form id="pwform" class="gap"><input name="old" type="password" placeholder="كلمة المرور الحالية" required autocomplete="current-password">
      <input name="new" type="password" placeholder="كلمة المرور الجديدة (٦ أحرف على الأقل)" minlength="6" required autocomplete="new-password"><button class="btn block">تغيير</button></form></div>
  <div class="card"><h3>💬 تواصل واقتراحات</h3><p class="hint" style="margin:0 0 10px">رأيك يهمنا: اقتراح، مشكلة، أو كلمة شكر.</p><button class="btn block light" data-act="feedback">إرسال رسالة</button></div>
  <div class="card"><button class="btn block ghost" data-act="logout">🚪 تسجيل الخروج</button></div>`;
}
function resizeLogo(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
      const k = Math.max(n / img.width, n / img.height), w = img.width * k, h = img.height * k;
      c.getContext('2d').drawImage(img, (n - w) / 2, (n - h) / 2, w, h); URL.revokeObjectURL(url); res(c.toDataURL('image/png'));
    };
    img.onerror = rej; img.src = url;
  });
}

/* ---------- الرسم ---------- */
/* hCaptcha في نماذج الزائر غير المسجّل (تواصل وتسجيل) */
let HCL = 0;
function hcTok(f) { try { return f._hc !== undefined && window.hcaptcha ? window.hcaptcha.getResponse(f._hc) : ''; } catch { return ''; } }
function hcMount() {
  const site = st.site && st.site.captcha && st.site.captcha.site; if (!site || db.me) return;
  if (!HCL) { HCL = 1; const sc = document.createElement('script'); sc.src = 'https://js.hcaptcha.com/1/api.js?render=explicit'; sc.async = true; sc.onload = hcMount; document.head.appendChild(sc); return; }
  if (!window.hcaptcha) return;
  ['signupform', 'fbform'].forEach(id => { const f = document.getElementById(id); if (!f || f.querySelector('.h-captcha')) return;
    const d = document.createElement('div'); d.className = 'h-captcha'; d.style.margin = '10px 0'; const b = f.querySelector('button:not([type=button])'); b.parentNode.insertBefore(d, b); f._hc = window.hcaptcha.render(d, { sitekey: site }); });
}
function render() {
  setTimeout(hcMount, 0);
  const fa = document.activeElement && document.activeElement.id;
  try { document.title = (db.me ? brand() : platformBrand()).name; } catch { }
  if (!st.ready) { $('#app').innerHTML = `<div class="auth"><div class="brand">${logoImg()}<h1>${esc(platformBrand().name)}</h1><p>جارٍ التحميل...</p></div></div>`; return; }
  if (st.view === 'verify') return renderVerify();
  if (!db.me) { if (st.view === 'about') return renderAbout(); if (st.view === 'feedback') return renderFeedback(); if (st.view === 'signup') { renderSignup(); suToggle((($('#su_role') || {}).value) || 'solo'); return; } return renderLogin(); }
  const views = { about: viewAbout, home: viewHome, add: viewAdd, students: viewStudents, student: viewStudent, today: viewToday, attendance: viewAttendance, attreports: viewAttReports, stats: viewStats, search: viewSearch, settings: viewSettings, report: viewReport, monthly: viewMonthly, cert: viewCert, ijaza: viewIjaza, ijtpls: viewIjTpls, ijtpl: viewIjTpl, statement: viewStatement, messages: viewMessages, manage: viewSettingsHub, account: viewSettingsHub };
  if (!staff() && ['attendance', 'attreports', 'add', 'students', 'manage', 'monthly', 'settings', 'ijtpls', 'ijtpl'].includes(st.view)) st.view = 'home';
  if (!isMgr() && st.view === 'manage') st.view = 'account';
  shell(views[st.view]());
  saveNav();
  if (st.view === 'add') updateInfo();
  if (['report', 'monthly', 'cert', 'statement', 'attreports'].includes(st.view)) fitReport();
  if (st.view === 'ijaza') ijPost();
  { const c = $('#mtabs .chip.on'); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  if (st.view === 'manage' && isAdmin()) loadAdminTab();
  if (st.view === 'search') { const q = $('#sq'); if (q && document.activeElement !== q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  if (fa === 'msgin' && $('#msgin')) { const m = $('#msgin'); m.focus(); m.setSelectionRange(m.value.length, m.value.length); }
}

/* ---------- الأحداث ---------- */
const run = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message || 'حدث خطأ'); } };
const acts = {
  lt: id => { st.lt = id; render(); },
  site: () => { location.href = '/?site=1'; },
  'hadith-pop': () => {
    document.getElementById('hpop')?.remove(); const d = document.createElement('div'); d.id = 'hpop'; d.className = 'hpop'; d.dataset.act = 'hadith-close';
    const b = platformBrand(); d.innerHTML = '<div class="hp-card about"><div class="ab-top"><img class="logo" src="' + (esc(b.logo) || 'icon.svg') + '" alt=""><div><h2>منصة ' + esc(b.name) + '</h2></div></div><div class="ab-body">' + aboutHtml(b.about) + '</div><div class="hint" style="text-align:center">المس أي مكان للإغلاق</div></div>'; document.body.appendChild(d);
  },
  'hadith-close': () => document.getElementById('hpop')?.remove(),
  upgrade: () => { document.getElementById('upg')?.remove(); acts.nav('manage'); acts['set-open']('mysub'); },
  nav: id => { if (id === 'manage' || id === 'account') st.sec = null; st.fixed = false; if (id === 'add' && (!st.form || st.form.id)) st.form = newForm(''); go(id, { thread: null }); },
  showpw: () => { const p = $('#pw'); p.type = p.type === 'password' ? 'text' : 'password'; },
  close: closeModal,
  'rev-prev': () => { const f = st.form, m = revMode(f.sid, f.date); if (!m || !m.prev) return; Object.assign(f, posFrom(m.prev, 'review')); render(); },
  type: id => { st.form.type = id; if (!st.form.id && st.form.sid) Object.assign(st.form, nextPos(st.form.sid, id, '')); render(); },
  grade: id => { st.form.grade = st.form.grade === id ? '' : id; document.querySelectorAll('#grades .chip').forEach(c => c.classList.toggle('on', c.dataset.id === st.form.grade)); },
  len: id => {
    const f = st.form, mx = Q.count(+f.surah); if (!f.from) f.from = 1;
    f.surahTo = f.surah; f.to = id === 'end' ? mx : Math.min(+f.from + +id - 1, mx); render();
  },
  'save-rec': saveRec,
  'cancel-edit': () => { const b = st.editBack; st.editBack = null; st.form = newForm(''); go(b || 'home'); },
  rsort: id => { st.rs = nextSort(st.rs || { k: 'date', d: 1 }, id); render(); },
  ssort: id => { st.ss = nextSort(st.ss || { k: 'date', d: 1 }, id); render(); },
  'rec-view': id => { const r = db.records.find(x => x.id === +id); if (r) modal(`<h2>📋 تفاصيل التسميع</h2><div class="recbig">${recCard(r)}</div><button class="btn light block" style="margin-top:10px" data-act="close">إغلاق</button>`); },
  'edit-rec': id => { closeModal(); if (st.view !== 'add') st.editBack = st.view; const r = db.records.find(x => x.id === +id); st.form = { id: r.id, sid: r.studentId, type: r.type, enr: r.enrollmentId || '', date: r.date, surah: r.surah, surahTo: rEnd(r), from: r.from, to: r.to, grade: r.grade || '', note: r.note || '' }; go('add'); },
  'del-rec': async id => { if (!confirmDel('حذف هذا التسميع؟')) return; closeModal(); await api('record_delete', { id: +id }); db.records = db.records.filter(r => r.id !== +id); render(); toast('تم الحذف'); },
  quick: id => { st.form = newForm(id); st.fixed = true; go('add'); },
  'rec-all': () => { st.recAll = !st.recAll; render(); },
  'open-student': id => { st.fixed = false; st.recAll = false; go('student', { sid: +id, pe: null }); },
  report: id => {
    const s = student(id), p = db.users.find(u => s.parents.includes(u.id) && u.phone);
    window.open(`https://wa.me/${p ? waNum(p.phone) : ''}?text=${encodeURIComponent(weekReport(s))}`, '_blank');
  },
  rfilter: id => { st.rf = id; render(); },
  mode: id => { st.mode = id; st.off = 0; render(); },
  prev: () => { st.off--; render(); },
  next: () => { if (st.off < 0) { st.off++; render(); } },
  pe: id => { st.pe = id; render(); },
  'enr-new': id => enrollForm(id, false),
  'enr-prior': id => enrollForm(id, true),
  'enr-done': async id => { const e = enrById(id); const r = await api('enrollment_save', { id: +id, studentId: e.studentId, status: 'completed', completed_at: today(), started_at: e.startedAt, shaykh: e.shaykh, note: e.note }); Object.assign(e, r.enrollment); render(); toast('🎉 سُجّل إتمام القراءة'); },
  'enr-reopen': async id => { const e = enrById(id); const r = await api('enrollment_save', { id: +id, studentId: e.studentId, status: 'active', started_at: e.startedAt, shaykh: e.shaykh, note: e.note }); Object.assign(e, r.enrollment); render(); },
  'enr-del': async id => { const n = db.records.filter(r => r.enrollmentId === +id).length; if (n) { const a = prompt(`⚠️ سيُحذف هذا البرنامج و ${n} تسميعاً معه.
للتأكيد اكتب عدد التسميعات (${n}):`); if (a === null || +a !== n) { toast('أُلغي الحذف'); return; } } else if (!confirmDel('حذف هذا البرنامج؟')) return; await api('enrollment_delete', { id: +id }); db.enrollments = db.enrollments.filter(e => e.id !== +id); db.records = db.records.filter(r => r.enrollmentId !== +id); render(); toast('تم الحذف'); },
  'edit-hafiz': id => hafizForm(student(id)),
  'cert-enr': (id, el) => certForm(+el.dataset.sid, +id),
  'jam-all': () => document.querySelectorAll('[name=jam]').forEach(c => { c.checked = ALL20.includes(c.value); }),
  'jam-none': () => document.querySelectorAll('[name=jam]').forEach(c => { c.checked = false; }),
  'open-report': id => { const ld = progLast(id, currentEnr(id)), n = new Date(); let ro = n.getDate() <= 7 ? -1 : 0; if (ld) { const d = parse(ld); ro = Math.min(0, (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth()); } go('report', { sid: +id, ro }); },
  rprev: () => { st.ro--; render(); },
  rnext: () => { if (st.ro < 0) { st.ro++; render(); } },
  rback: () => go('student'),
  print: () => {
    const t = document.title, v = st.view, sty = document.createElement('style');
    document.title = v === 'attreports' ? 'كشف الحلقة' : v === 'statement' ? `كشف التسميع - ${(student(st.sid) || {}).name}` : v === 'monthly' ? `الكشف الشهري - ${monthRange(st.mo).label}` : v === 'cert' ? `شهادة ${(db.certs.find(c => c.id === st.cid) || {}).student || ''}` : `تقرير ${(student(st.sid) || {}).name || ""} - ${monthRange(st.ro).label}`;
    if (v === 'statement') { sty.textContent = '@page{size:A4;margin:10mm 0 16mm;@bottom-center{content:"صفحة " counter(page) " من " counter(pages);font:11px Tahoma,sans-serif;color:#6b7d75}}.rpt.flow{min-height:0!important}'; document.head.appendChild(sty); }
    if (v === 'ijaza') { sty.textContent = document.querySelector('.ijl') ? '@page{size:A4 landscape;margin:0}' : '@page{size:A4;margin:0}'; document.head.appendChild(sty); }
    if (v === 'attreports') { const pt = st.atr && st.atr.tab === 'week', rp = $('#rpt'), z = rp ? Math.min(1, (pt ? 1020 : 720) / Math.max(1, rp.scrollHeight)) : 1; sty.textContent = (pt ? '@page{size:A4;margin:7mm}' : '@page{size:A4 landscape;margin:7mm}') + (z < 1 ? `.rpt.att{zoom:${z.toFixed(3)}}` : ''); document.head.appendChild(sty); document.title = 'كشف الحلقة'; }
    if (v === 'cert') { sty.textContent = '@page{size:A4 landscape;margin:0}'; document.head.appendChild(sty); }
    window.print(); setTimeout(() => { document.title = t; sty.remove(); }, 800);
  },
  'chat-teacher': (id, el, draft) => {
    const s = student(id), c = s ? [...(s.teachers || []), s.teacher_id].filter(Boolean).find(canMsg) : null;
    if (!c) return toast('لا يمكنك مراسلة معلم هذا الطالب حالياً');
    if (draft) st.draft = draft; go('messages', { thread: c });
  },
  'msg-rec': id => {
    const r = db.records.find(x => x.id === +id); if (!r) return;
    acts['chat-teacher'](r.studentId, null, `بخصوص تسميع ${recText(r)} بتاريخ ${r.date}: `);
    setTimeout(() => { const m = $('#msgin'); if (m) { m.focus(); m.setSelectionRange(m.value.length, m.value.length); } }, 60);
  },
  'open-stmt': id => { const cu = String(currentEnr(id)), s = student(id), ld = progLast(id, cu), n = new Date(), mk = d => d.slice(0, 7); let sp = n.getDate() <= 7 ? 'last' : 'month';
    if (cu) sp = 'all'; else if (ld && ld.slice(0, 7) < ymd(new Date(n.getFullYear(), n.getMonth() - 1, 1)).slice(0, 7)) sp = 'all';
    go('statement', { sid: +id, sp, stype: cu ? 'e:' + cu : (s && s.program === 'qiraat' ? 'qiraa' : (enrOf(id).length ? 'hq' : '')) }); },
  'date-today': () => { st.form.date = today(); setLD(''); render(); },
  stype: id => { st.stype = id; render(); },
  sp: id => { if (id === 'custom') { const r = stmtRange(); if (r.a >= '2000') { st.sfrom = st.sfrom || r.a; st.sto = st.sto || r.b; } } st.sp = id; render(); },
  'csv-stmt': () => stmtCsv(),
  'csv-monthly': () => monthlyCsv(),
  'open-monthly': () => go('monthly', { mo: -1 }),
  mprev: () => { st.mo--; render(); },
  mnext: () => { if (st.mo < 0) { st.mo++; render(); } },
  'open-cert': id => go('cert', { cid: +id }),
  'cert-new': id => certForm(id),
  'del-cert': async id => { if (!confirmDel('حذف هذه الشهادة نهائياً؟')) return; await api('cert_delete', { id: +id }); db.certs = db.certs.filter(c => c.id !== +id); go('student'); toast('تم حذف الشهادة'); },
  'open-thread': id => { closeModal(); go('messages', { thread: +id }); },
  'close-thread': () => { st.thread = null; st.draft = ''; render(); },
  logout,
  lm: id => { st.lm = id; render(); },
  'otp-change': () => { st.otp = null; render(); },
  'otp-resend': async () => { const o = st.otp; if (!o) return; await api('otp_send', o.ch === 'email' ? { channel: 'email', email: o.ident } : { channel: o.ch, phone: o.ident }); toast('أُعيد إرسال الرمز ✔'); },
  'fs-all': async () => { st.fs = ''; try { localStorage.setItem('tahfidh_fs', ''); } catch { } await refresh(); st.adm = {}; closeModal(); render(); toast('تم عرض كل المدارس — افتح «إضافة ولي أمر» من جديد'); },
  'msg-new': () => { st.pg = null; st.pq = ''; modal(pickerHtml()); },
  'pick-g': id => { st.pg = id; modal(pickerHtml()); },
  'chat-cfg': () => modal(chatCfgHtml(db.me.school_id || (db.schools[0] || {}).id)),
  'em-cancel': () => { st.emv = null; render(); },
  hs: (d, el) => { const s = el.parentElement.querySelector('.hscroll'); if (s) s.scrollBy({ left: +d * 220, behavior: 'smooth' }); },
  about: async () => { const r = await api('feedback_token'); st.tk = r.tk; st.fbDone = false; if (db.me) go('about'); else { st.view = 'about'; render(); scrollTo(0, 0); } },
  feedback: async () => {
    const r = await api('feedback_token'); st.tk = r.tk; st.fbDone = false;
    if (db.me) modal(`<h2>💬 تواصل واقتراحات</h2>${feedbackForm()}`); else { st.view = 'feedback'; render(); }
  },
  signup: async () => { const r = await api('signup_token'); st.tk = r.tk; st.signupDone = false; st.view = 'signup'; render(); },
  'to-login': () => { st.view = 'home'; st.signupDone = false; st.pend = null; render(); },
  'view-request': id => requestModal(db.requests.find(r => r.id === +id)),
  'req-approve': async id => {
    const ids = [...document.querySelectorAll('[name=rs]:checked')].map(x => +x.value);
    await api('request_approve', { id: +id, student_ids: ids }); await refresh(); closeModal(); render(); toast('تمت الموافقة وتفعيل الحساب ✔');
  },
  'req-reject': async id => { if (!confirmDel('رفض هذا الطلب وحذفه؟')) return; await api('request_reject', { id: +id }); await refresh(); closeModal(); render(); toast('تم رفض الطلب'); },
  /* الإدارة */
  mtab: id => { st.mt = id; render(); },
  bell: async () => { try { await nfReload(); } catch { } },
  'nf-readall': async () => { await api('notif_read', {}); await nfReload(); },
  'nf-clear': async () => { await api('notif_del', { all: 1 }); await nfReload(); },
  'nf-del': async id => { await api('notif_del', { id: +id }); await nfReload(); },
  'nf-open': async (id, el) => {
    const link = (el && el.dataset && el.dataset.link) || '';
    try { await api('notif_read', { id: +id }); } catch { }
    closeModal();
    if (link === 'sub') { acts.nav('manage'); acts['set-open']('mysub'); }
    else if (['requests', 'inbox', 'subs'].includes(link)) { acts.nav('manage'); st.mt = link; render(); }
    try { const r = await api('notif_list'); setBell(r.unread); } catch { }
  },
  'np-add': () => { const b = $('#np_box'); if (b.querySelectorAll('.np_row').length >= 4) return toast('الحد 4 أولياء أمور في المرة'); const d = document.createElement('div'); d.className = 'np_row gap'; d.innerHTML = '<input name="np_name" placeholder="اسم ولي الأمر"><input name="np_email" type="email" inputmode="email" autocapitalize="off" placeholder="البريد الإلكتروني (اختياري)"><input name="np_phone" type="tel" placeholder="الجوال (إن لم يكن بريد)">'; b.insertBefore(d, b.lastElementChild); },
  'add-school': () => schoolForm(),
  'edit-school': id => schoolForm(db.schools.find(s => s.id === +id)),
  'del-school': async id => { if (!confirmDel('حذف هذه المدرسة؟')) return; await api('school_delete', { id: +id }); await refresh(); closeModal(); render(); toast('تم الحذف'); },
  'add-user': () => { if (st.mt !== 'admin' && st.mt !== 'solo' && !db.schools.length) return toast('أنشئ مدرسة أولاً'); userForm(); },
  'skip-force': () => { st.skipForce = true; render(); },
  'edit-user': id => { const u = userById(id); if (!u) return toast('الحساب غير ظاهر مع فلتر المدرسة الحالي — اختر «كل المدارس»'); userForm(u); },
  'del-user': async id => { if (!confirmDel('حذف هذا الحساب نهائياً؟')) return; await api('user_delete', { id: +id }); await refresh(); closeModal(); render(); toast('تم الحذف'); },
  'reset-pw': id => {
    const u = userById(id) || {};
    modal(`<h2>🔑 كلمة مرور ${esc(u.name || '')}</h2>
    <form id="rpform" class="gap" data-id="${+id}">
      <div><label class="f">كلمة المرور الجديدة <span class="hint">(٦ أحرف على الأقل — اتركها فارغة لتوليد كلمة مؤقتة تلقائياً)</span></label><input name="pw" type="text" minlength="6" autocomplete="off" autocapitalize="off" dir="ltr" placeholder="اكتبها بنفسك أو اتركها فارغة"></div>
      <label class="row" style="gap:8px;font-size:14px"><input type="checkbox" name="must" style="width:auto;flex:none" checked> يغيّرها صاحب الحساب عند أول دخول</label>
      <p class="hint" style="margin:0">ستتوقف كلمة المرور الحالية فور الحفظ.</p>
      <button class="btn block">حفظ</button><button type="button" class="btn light block" data-act="close">إلغاء</button></form>`);
  },
  'add-student': () => studentForm(),
  'edit-student': id => studentForm(student(id)),
  'del-student': async id => { const s = student(id); if (!confirmDel(`حذف الطالب "${s.name}" وكل تسميعاته ورسائله نهائياً؟`)) return; await api('student_delete', { id: +id }); await refresh(); closeModal(); go('students'); toast('تم حذف الطالب'); },
  'wa-creds': (id, el) => window.open(`https://wa.me/${waNum(el.dataset.phone)}?text=${encodeURIComponent(el.dataset.txt)}`, '_blank'),
  copy: async (id, el) => { try { await navigator.clipboard.writeText(el.dataset.txt); toast('تم النسخ ✔'); } catch { toast('تعذر النسخ'); } }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = acts[el.dataset.act]; if (fn) run(fn)(el.dataset.id, el);
});

document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.tg) st[d.dataset.tg] = d.open; }, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'pk_q') { st.pq = t.value; const l = $('#pk_list'); if (l) { const h = pickerHtml(); const d = document.createElement('div'); d.innerHTML = h; l.innerHTML = d.querySelector('#pk_list').innerHTML; } return; }
  if (t.id === 'cq') { st.cq = t.value; const p = t.selectionStart; render(); const c = $('#cq'); if (c) { c.focus(); c.setSelectionRange(p, p); } return; }
  if (t.id === 'q') { st.q = t.value; const p = t.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(p, p); return; }
  if (t.id === 'msgin') { st.draft = t.value; return; }
  if (!t.dataset.f || !st.form) return;
  st.form[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.f === 'redo') return;
  if (t.dataset.f === 'date') {
    setLD(t.value && t.value !== today() ? t.value : '');
    const b = $('#datebanner'), l = $('#reclist'); if (b) b.innerHTML = dateBanner(st.form); if (l) l.innerHTML = recListHtml(st.form);   // بلا إعادة بناء الحقل حتى لا يضيع المؤشر أثناء الكتابة
    return;
  }
  if (t.dataset.f === 'sid' && !st.form.id) { const nf = newForm(t.value, 'hifz', null, st.form.date); Object.assign(st.form, { sid: t.value, type: nf.type, enr: nf.enr, surah: nf.surah, surahTo: nf.surahTo, from: nf.from, to: nf.to, hint: nf.hint }); render(); return; }
  if (t.dataset.f === 'enr') { st.form.type = t.value ? 'qiraa' : 'hifz'; if (t.value) { st.form.grade = ''; st.form.redo = false; } if (!st.form.id) Object.assign(st.form, nextPos(st.form.sid, st.form.type, t.value, st.form.date)); render(); return; }
  if (t.dataset.f === 'surah') { st.form.surahTo = st.form.surah; st.form.from = 1; st.form.to = ''; st.form.hint = ''; render(); return; }
  if (t.dataset.f === 'surahTo') { st.form.to = ''; st.form.hint = ''; render(); return; }
  if ((t.dataset.f === 'from' || t.dataset.f === 'to') && t.value !== '') {
    const sx = t.dataset.f === 'to' ? +(st.form.surahTo || st.form.surah) : +st.form.surah, mx = Q.count(sx);   // لا يتجاوز آخر آية في السورة
    if (+t.value > mx) { t.value = mx; st.form[t.dataset.f] = String(mx); toast(`سورة ${Q.name(sx)} فيها ${mx} آية فقط`); }
    else if (+t.value < 1) { t.value = 1; st.form[t.dataset.f] = '1'; }
  }
  updateInfo();
});

document.addEventListener('submit', run(async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'otpsend') {
    const cur = st.lm && loginMethods().includes(st.lm) ? st.lm : loginMethods()[0], ident = f.ident.value.trim();
    await api('otp_send', cur === 'email' ? { channel: 'email', email: ident } : { channel: cur, phone: ident });
    st.otp = { ch: cur, ident, sent: true }; render(); return;
  }
  if (f.id === 'otpform') {
    const o = st.otp;
    await api('otp_verify', { ...(o.ch === 'email' ? { channel: 'email', email: o.ident } : { channel: o.ch, phone: o.ident }), code: f.code.value, remember: f.rem.checked });
    st.otp = null; await refresh(); st.view = 'home'; render(); return;
  }
  if (f.id === 'login') {
    await api('login', { username: f.username.value, password: f.pw.value, remember: f.rem.checked });
    await refresh(); st.view = 'home'; render(); return;
  }
  if (f.id === 'pwform') {
    await api('change_password', { old: f.old.value, new: f.new.value });
    f.reset(); db.me.must_change = false; render();
    toast('تم تغيير كلمة المرور ✔'); return;
  }
  if (f.id === 'emform') {
    const email = f.email.value.trim().toLowerCase(); await api('email_code', { email });
    st.emv = { sent: true, email }; render(); toast('أرسلنا الرمز إلى بريدك'); return;
  }
  if (f.id === 'emcode') {
    const r = await api('email_confirm', { email: st.emv.email, code: f.code.value }); db.me.email = r.email; st.emv = null; render(); toast('تم حفظ بريدك ✔'); return;
  }
  if (f.id === 'fbform') {
    await api('feedback_send', { kind: f.kind.value, name: f.name.value, email: f.email.value, message: f.message.value, website: f.hpx.value, tk: st.tk, hc: hcTok(f) });
    if (st.view === 'about') { st.fbDone = true; render(); toast('وصلتنا رسالتك، جزاك الله خيراً ✔'); } else if (db.me) { closeModal(); toast('وصلتنا رسالتك، جزاك الله خيراً ✔'); } else { st.fbDone = true; render(); }
    return;
  }
  if (f.id === 'rpform') {
    const id = +f.dataset.id, r = await api('reset_password', { id, password: f.pw.value.trim(), must_change: f.must.checked }), u = userById(id) || {};
    showCreds(u.name || r.username, r.username, r.password, u.phone, null, u.email); return;
  }
  if (f.id === 'msgform') {
    const text = $('#msgin').value.trim(); if (!text) return;
    const r = await api('chat_send', { to: +st.thread, body: text });
    db.dm.push(r.message); st.draft = ''; render(); return;
  }
  if (f.id === 'ccform') {
    const r = await api('chat_settings', { st_teachers: f.st_teachers.checked, st_students: f.st_students.checked, pa_teachers: f.pa_teachers.checked });
    const sc = db.schools.find(x => x.id === r.school_id); if (sc) sc.chat = r.chat; closeModal(); toast('تم حفظ صلاحيات التواصل ✔'); return;
  }
  if (f.id === 'signupform') {
    if (f.pw.value !== f.pw2.value) return toast('كلمتا المرور غير متطابقتين');
    await api('signup_request', { role: f.role.value, name: f.name.value, email: f.email.value, phone: f.phone.value, password: f.pw.value,
      school_name: f.sname.value, website: f.hpx.value, tk: st.tk, hc: hcTok(f), sp_want: !!(f.sp_want && f.sp_want.checked), sp_plan: f.sp_plan ? f.sp_plan.value : '', sp_about: f.sp_about ? f.sp_about.value : '', pk: st.pend ? st.pk : '' });
    st.signupDone = true; render(); return;
  }
  if (f.id === 'certform') {
    const sid0 = +f.dataset.sid, k0 = f.kind.value, scope = ['hifz', 'review'].includes(k0) ? certScope(sid0, k0, f.pf.value, f.pt.value) : '';
    const r = await api('cert_issue', { studentId: sid0, kind: k0, label: scope, title: f.title.value, enrollmentId: f.enr ? +f.enr.value : null,
      period_from: f.pf.value || null, period_to: f.pt.value || null, grade: f.grade.value, note: f.note.value, date: f.date.value });
    db.certs.unshift(r.cert); closeModal(); go('cert', { cid: r.cert.id }); toast('تم إصدار الشهادة ✔'); return;
  }
  if (f.id === 'enrform') {
    if (f.hafnow && f.hafnow.checked) { await api('student_hafiz', { id: +f.dataset.sid, hafiz: true, where: f.hafw.value, note: '' }); Object.assign(student(f.dataset.sid), { hafiz: true, hafizWhere: f.hafw.value }); }
    const kind = f.kind.value; let keys;
    if (kind === 'riwaya') keys = [f.riwaya.value]; else if (kind === 'qiraa') keys = qariRawis(f.qari.value); else keys = [...f.querySelectorAll('[name=jam]:checked')].map(x => x.value);
    if (kind === 'jam' && keys.length < 2) return toast('اختر روايتين على الأقل للجمع');
    const r = await api('enrollment_save', { studentId: +f.dataset.sid, kind, riwayat: keys, label: enrLabel(kind, keys), prior: f.dataset.prior === '1',
      started_at: f.sd ? f.sd.value : null, completed_at: f.cd ? f.cd.value : null, shaykh: f.shaykh ? f.shaykh.value : '', note: f.note.value });
    db.enrollments.push(r.enrollment); closeModal();
    if (!r.enrollment.prior && f.cs && f.cs.value && f.ca.value) {          // رصيد سابق: من الفاتحة إلى حيث وصل
      const cs = +f.cs.value, ca = +f.ca.value;
      if (ca < 1 || ca > Q.count(cs)) { toast(`سورة ${Q.name(cs)} عدد آياتها ${Q.count(cs)} فقط`); render(); return; }
      const rr = await api('record_save', { studentId: +f.dataset.sid, date: f.sd.value || today(), type: 'qiraa', enrollmentId: r.enrollment.id, surah: 1, from: 1, surahTo: cs, to: ca, grade: '', note: 'رصيد سابق: ما قُرئ قبل التسجيل في النظام' });
      db.records.push(rr.record); if (rr.enrollment) Object.assign(r.enrollment, rr.enrollment);
    }
    if (r.enrollment.prior) { render(); toast('تمت الإضافة ✔'); return; }
    st.form = newForm(f.dataset.sid, 'qiraa', r.enrollment.id); st.fixed = true; go('add'); toast('تم تسجيل البرنامج — ابدأ التسميع ✔'); return;
  }
  if (f.id === 'hafform') {
    await api('student_hafiz', { id: +f.dataset.sid, hafiz: f.hafiz.checked, where: f.where.value, note: f.note.value });
    Object.assign(student(f.dataset.sid), { hafiz: f.hafiz.checked, hafizWhere: f.where.value, hafizNote: f.note.value }); closeModal(); render(); toast('تم الحفظ ✔'); return;
  }
  if (f.id === 'ovform') {
    const w = (f.why2.value.trim() || f.why.value).trim(); closeModal(); st.form.redo = true; st.form.why = w; await saveRec(); return;
  }
  if (f.id === 'stform') {
    const r = await api('student_save', {
      id: +f.dataset.id || 0, name: f.name.value, school_id: +f.school.value, teacher_ids: [...f.querySelectorAll('[name=tch]:checked')].map(x => +x.value), group: f.group.value,
      new_parents: [...f.querySelectorAll('.np_row')].map(r => ({ name: r.querySelector('[name=np_name]').value.trim(), email: r.querySelector('[name=np_email]').value.trim(), phone: r.querySelector('[name=np_phone]').value.trim() })).filter(x => x.name || x.email), program: f.program.value, hafiz: f.hafiz.checked || f.program.value === 'qiraat', hafiz_where: f.hafwhere.value, hafiz_note: f.hafnote.value,
      prior_mem: { dir: f.pm_dir.value, surah: +f.pm_surah.value || 0, ayah: +f.pm_ayah.value || 0, juz: [...f.querySelectorAll('[name=pm_juz]:checked')].map(x => +x.value) },
      prior_list: [...f.querySelectorAll('[name=prk]:checked')].map(x => ({ kind: 'riwaya', riwayat: [x.value], label: RW[x.value].label })), prior_where: f.prior_where ? f.prior_where.value : '',
      parent_ids: [...f.querySelectorAll('[name=par]:checked')].map(x => +x.value), login_username: f.login.value, student_email: f.semail.value, student_phone: f.sphone.value, join_school: f.join_school.value, join_halaqa: f.join_halaqa.value, allow_hr: !!(f.allow_hr && f.allow_hr.checked)
    });
    await refresh(); closeModal(); render(); toast('تم الحفظ ✔');
    if (r.login) showCreds(f.name.value, r.login.username, r.login.password, '');
    else if (r.parent_creds && r.parent_creds.length) { const c = r.parent_creds[0]; showCreds(c.name, c.username, c.password, c.phone); if (r.parent_creds.length > 1) toast('أُنشئ ' + r.parent_creds.length + ' أولياء أمور، أعد تعيين كلمة مرور الباقين من «الأولياء» عند الحاجة'); }
    return;
  }
  if (f.id === 'schform') {
    await api('school_save', { id: +f.dataset.id || 0, name: f.name.value, logo: st.tmpLogo || '', country: f.country ? f.country.value : '',
      ...(f.plan ? { plan: f.plan.value, expires_at: f.exp.value || null, max_students: +f.maxs.value || 0, active: f.sactive.checked, notes: f.snotes.value } : {}) });
    await refresh(); closeModal(); render(); toast('تم الحفظ ✔'); return;
  }
  if (f.id === 'usform') {
    const id = +f.dataset.id || 0, role = f.dataset.role, isParent = role === 'parent';
    const sids = isParent ? [...f.querySelectorAll('[name=ps]:checked')].map(x => +x.value) : [];
    if (isParent && !sids.length) return toast('اربط ولي الأمر بطالب واحد على الأقل');
    const email = f.email.value.trim();
    const r = await api('user_save', { id, role, name: f.name.value, username: f.username ? f.username.value : '', email, phone: f.phone.value,
      school_id: f.school ? +f.school.value : 0, active: f.active ? f.active.checked : true, student_ids: sids, school_name: f.sname ? f.sname.value : '' });
    await refresh(); closeModal(); render();
    if (r.password) showCreds(f.name.value, r.username, r.password, f.phone.value, r.mail, email);
    else if (r.mail) showInvite(f.name.value, email, r.mail);
    else toast('تم الحفظ ✔');
  }
}));

document.addEventListener('change', run(async e => {
  const t = e.target;
  if (t.id === 'st_hafiz') { const b = $('#st_prior'); if (b) b.hidden = t.checked; }
  if (t.id === 'rlmode') { st.rlmode = t.value; const l = $('#reclist'); if (l) l.innerHTML = recListHtml(st.form); return; }
  if (t.id === 'schlogo' && t.files[0]) { st.tmpLogo = await resizeLogo(t.files[0]); $('#schprev').src = st.tmpLogo; }
  if (t.id === 'qiraatchk') { await api('set_qiraat', { on: t.checked }); db.me.qiraat = t.checked; render(); toast(t.checked ? 'تم تفعيل القراءات' : 'تم الرجوع إلى حفص فقط'); }
  if (t.id === 'cf_kind') { $('#cf_period').style.display = ['period', 'hifz', 'review'].includes(t.value) ? '' : 'none'; $('#cf_enr').style.display = t.value === 'qiraat' ? '' : 'none'; $('#cf_title').placeholder = certDefaultTitle(t.value); }
  if (t.id === 'en_kind') { $('#en_riwaya').style.display = t.value === 'riwaya' ? '' : 'none'; $('#en_qiraa').style.display = t.value === 'qiraa' ? '' : 'none'; $('#en_jam').style.display = t.value === 'jam' ? '' : 'none'; }
  if (t.id === 'st_program') { if (t.value === 'qiraat') $('#st_hafiz').checked = true; const hr = $('#st_hr_row'); if (hr) hr.hidden = t.value !== 'qiraat'; }
  if (t.id === 'mschool') { st.mschool = t.value; render(); }
  if (t.id === 'sfrom' || t.id === 'sto') { st[t.id] = t.value; render(); }
  if (t.id === 'smonth' && t.value) { st.sp = t.value; render(); }
  if (t.id === 'scf' || t.id === 'sct') { st[t.id === 'scf' ? 'cf' : 'ct'] = t.value; render(); }
  if (t.id === 'su_role') suToggle(t.value);
  if (t.id === 'st_school') $('#st_teachers').innerHTML = teacherChecks(t.value, []);
  if (t.id === 'fgrp') { st.fg = t.value; render(); return; }
  if (t.id === 'fschool2') { st.fg = ''; t.id = 'fschool'; }
  if (t.id === 'fschool') { st.fs = t.value; try { localStorage.setItem('tahfidh_fs', st.fs); } catch { } await refresh(); st.adm = {}; render(); }
}));

/* ---------- تنبيه الرسائل الجديدة ---------- */
function setBell(n) {
  st.nfc = n; const e = document.querySelector('.bellb'); if (!e) return;
  e.textContent = n > 99 ? '99+' : n || ''; e.hidden = !n;
}
const NF_IC = { signup: '📝', contact: '✉️', sponsor: '🤝', sub: '💳' };
function nfModal(r) {
  const it = r.items;
  modal(`<h2>🔔 الإشعارات${r.unread ? ' (' + r.unread + ')' : ''}</h2>
  ${it.length ? `<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn light sm" data-act="nf-readall">✔ تعليم الكل كمقروء</button><button class="btn light sm" data-act="nf-clear">🗑 مسح الكل</button></div>
  <div class="list" style="max-height:60vh;overflow:auto">${it.map(n => `<div class="item" data-act="nf-open" data-id="${n.id}" data-link="${esc(n.link)}" style="${n.read ? 'opacity:.6' : 'border-inline-start:3px solid var(--gold)'}">
    <div class="avatar">${NF_IC[n.kind] || '🔔'}</div><div class="t"><b>${esc(n.title)}</b><small>${esc(n.body)}${n.body ? ' • ' : ''}${fmtT(n.at)}</small></div>
    <button class="btn light sm auto" data-act="nf-del" data-id="${n.id}" title="حذف" aria-label="حذف">✕</button></div>`).join('')}</div>` : empty('🔕', 'لا توجد إشعارات')}
  <button class="btn light block" style="margin-top:10px" data-act="close">إغلاق</button>`);
}
async function nfReload() { const r = await api('notif_list'); setBell(r.unread); nfModal(r); }
async function pollOnce() {
  if (!db.me || document.hidden) return;
  try {
    const dmSince = db.dm.reduce((m, x) => Math.max(m, x.id), 0);
    const r = await api('poll', null, '&dm_since=' + dmSince);
    if (typeof r.nfc === 'number') { if (r.nfc > (st.nfc || 0) && st.nfc !== undefined) toast('🔔 إشعار جديد'); setBell(r.nfc); }
    if (r.role !== db.me.role || !!r.solo !== !!db.me.solo) { await refresh(); st.mt = 'requests'; render(); toast('تم تحديث صلاحياتك'); return; }
    if (isMgr() && r.pending !== db.requests.length) { await refresh(); updateTabbar(); if (st.view === 'manage') render(); else toast('📝 طلب تسجيل جديد'); return; }
    if (!r.dm || !r.dm.length) return;
    const have = new Set(db.dm.map(x => x.id)); const nw = r.dm.filter(x => !have.has(x.id)); if (!nw.length) return;
    db.dm.push(...nw);
    const fresh = nw.some(m => m.from !== db.me.id);
    if (st.view === 'messages') render(); else { updateTabbar(); if (fresh) toast('📩 وصلتك رسالة جديدة'); }
  } catch { }
}
setInterval(pollOnce, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollOnce(); });   // عند العودة للتطبيق

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
(async () => {
  try { st.site = await api('site_info'); } catch { }
  const code = new URLSearchParams(location.search).get('verify');
  if (code) {
    st.verify = { code: code.toUpperCase().slice(0, 24) }; st.view = 'verify'; st.ready = true; render();
    try { st.verify.res = await api('cert_verify', null, '&code=' + encodeURIComponent(st.verify.code)); } catch { st.verify.res = { valid: false }; }
    try { await refresh(); } catch { }
    render(); return;
  }
  try { await refresh(); if (db.me) restoreNav(); } catch { }
  // روابط «ابدأ مجاناً» من الموقع: /app/?signup=1 → فورم طلب التسجيل مباشرة (لغير المسجّلين)
  if (new URLSearchParams(location.search).get('sp')) st.spOn = true;
  const pk0 = new URLSearchParams(location.search).get('pk');
  if (!db.me && pk0 && /^[a-f0-9]{32}$/.test(pk0)) { try { const pi = await api('pending_info', null, '&pk=' + pk0); if (pi.ok) { st.pend = pi; st.pk = pk0; } } catch { } }
  if (!db.me && (st.pend || new URLSearchParams(location.search).get('signup')) && (st.pend || !st.site || st.site.reg_open !== false)) {
    try { const r = await api('signup_token'); st.tk = r.tk; st.signupDone = false; st.view = 'signup'; } catch { }
  }
  st.ready = true; render();
})();
