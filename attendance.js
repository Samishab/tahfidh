/* التحضير (حضور / غياب / تأخر) وكشوف الحلقة: الحضور الأسبوعي، الإنجاز اليومي، التسميع الأسبوعي */

const AD = n => (typeof EN_UI !== 'undefined' && EN_UI) ? String(n) : String(n).replace('.', '٫').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const DAYN = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
/* إعدادات التحضير (أيام الدراسة، التقديرات، الأعمدة، الأوقات) والحلقات — تُحمَّل من الخادم */
const HQ = { list: [], cfg: null, hcfg: {}, loading: false };
const CFG0 = { days: [0, 1, 2, 3, 4], grades: [{ min: 100, label: 'ممتاز' }, { min: 80, label: 'جيد جداً' }, { min: 60, label: 'جيد' }, { min: 40, label: 'مقبول' }, { min: 0, label: 'ضعيف' }], cols: ['lesson', 'review', 'disc'], arrive: '', leave: '' };
const GCOL = ['#9ccf6b', '#8cc4ee', '#f5d547', '#f6b26b', '#f06a60', '#f06a60', '#f06a60', '#f06a60'];
const attCfg = g => { const h = g && g !== NOG ? HQ.list.find(x => x.name === g) : null; return (h && HQ.hcfg[h.id]) || HQ.cfg || CFG0; };
function hqLoad(force) {
  if ((HQ.cfg && !force) || HQ.loading || !staff()) return;
  HQ.loading = true;
  api('hq_list', null, isAdmin() && st.fs ? '&school_id=' + encodeURIComponent(st.fs) : '').then(r => { HQ.list = r.halaqat; HQ.cfg = r.cfg; HQ.hcfg = r.hcfg || {}; HQ.loading = false; render(); }).catch(() => { HQ.loading = false; HQ.cfg = CFG0; render(); });
}
const attGrade = (p, g) => { const gs = attCfg(g).grades.slice().sort((a, b) => b.min - a.min); let i = gs.findIndex(g => p >= g.min); if (i < 0) i = gs.length - 1; return [gs[i].label, GCOL[Math.min(i, GCOL.length - 1)]]; };
const ATT = { data: {}, loaded: {}, off: {} };       // data[date] = [{...}]
const attKey = (a, b) => a + '|' + b;

async function attLoad(from, to, force) {
  const k = attKey(from, to); if (ATT.loaded[k] && !force) return;
  const r = await api('att_get', null, `&from=${from}&to=${to}`);
  for (let d = parse(from); ymd(d) <= to; d = addDays(d, 1)) { ATT.data[ymd(d)] = []; ATT.off[ymd(d)] = []; }
  r.rows.forEach(x => (ATT.data[x.date] = ATT.data[x.date] || []).push(x));
  (r.offs || []).forEach(x => (ATT.off[x.date] = ATT.off[x.date] || []).push(x));
  ATT.loaded[k] = true;
}
// هل الطالب في إجازة في هذا اليوم؟ (للجميع / لحلقته / له وحده) — يرجع السبب أو null
function offOf(sid, date) {
  const s = db.students.find(x => x.id === sid); if (!s) return null;
  const h = HQ.list.find(x => x.name === s.group);
  const o = (ATT.off[date] || []).find(x => x.studentId === sid || (x.scope === 'all' && (!x.schoolId || +x.schoolId === +s.school_id)) || (x.scope === 'halaqa' && h && x.halaqaId === h.id));
  return o ? o.reason : null;
}
// تاريخ بدء احتساب الطالب: الأحدث بين التحاقه بالمدرسة والتحاقه بالحلقة
const joinDate = s => [s.joinSchool || '', s.joinHalaqa || ''].sort()[1];
const notJoined = (sid, date) => { const s = db.students.find(x => x.id === +sid); return !!s && date < joinDate(s); };
// حالة الطالب في يوم: اليوم الذي سمّع فيه (حفظ/مراجعة/قراءة) يُعدّ حضوراً ولو لم يُحضَّر
function attDay(sid, date, rows) {
  if (notJoined(sid, date)) return 'pre';
  const rs = (rows || ATT.data[date] || []).filter(x => x.studentId === sid && x.date === date);
  if (rs.some(x => x.status !== 'absent')) return rs.every(x => x.status === 'present') ? 'present' : 'late';
  if (db.records.some(r => r.studentId === sid && r.date === date)) return 'present';
  if (offOf(sid, date) !== null) return 'off';
  return rs.length ? 'absent' : '';
}
const attRows = (date, ses) => (ATT.data[date] || []).filter(x => x.session === (ses || ''));
const attSessions = () => [...new Set(Object.values(ATT.data).flat().map(x => x.session).filter(Boolean))];
const attGroups = () => [...new Set([...HQ.list.map(h => h.name), ...db.students.map(s => s.group)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
const NOG = '__none';           // الطلاب الأفراد: بلا حلقة
const attStudents = g => db.students.filter(s => !g || (g === NOG ? !s.group : s.group === g));
// اسم الحلقة في رأس الكشف: المجموعة المختارة، وإلا مدرسة الطلاب المعروضين (لا أول مدرسة في القائمة)
const orgName = g => {
  if (g && g !== NOG) return g;
  const sc = id => (db.schools.find(x => x.id === +id) || (db.school && db.school.id === +id ? db.school : null) || {}).name;
  if (st.fs && sc(st.fs)) return sc(st.fs);                       // المدرسة المختارة في التصفية (حتى لو لا طلاب فيها)
  const ids = [...new Set(attStudents('').map(s => s.school_id))];
  if (ids.length === 1 && sc(ids[0])) return sc(ids[0]);
  if (!ids.length) return (db.school && db.school.name) || (db.schools.length === 1 ? db.schools[0].name : 'الحلقة');
  return 'الحلقات';
};

/* ---------- شاشة التحضير ---------- */
function attBlank(s) { const c = attCfg(s.group || (st.att && st.att.g)); return { studentId: s.id, status: db.records.some(r => r.studentId === s.id && r.date === st.att.date) ? 'present' : '', arrive: c.arrive || '', leave: c.leave || '', lesson: 1, review: 1, disc: 1, score: '', note: '' }; }
function attInit() {
  const a = st.att = st.att || {}; a.date = a.date || today(); a.ses = a.ses ?? ''; if (a.g === undefined) { const v = lsGet('tahfidh_att_g', null); a.g = v !== null && (v === '' || v === NOG || attGroups().includes(v)) ? v : (HQ.list.length === 1 ? HQ.list[0].name : ''); }
  const ex = Object.fromEntries(attRows(a.date, a.ses).map(x => [x.studentId, x]));
  a.rows = Object.fromEntries(attStudents(a.g).map(s => [s.id, ex[s.id] ? { ...attBlank(s), ...ex[s.id], arrive: ex[s.id].arrive || attBlank(s).arrive, leave: ex[s.id].leave || attBlank(s).leave, score: ex[s.id].score ?? '' } : attBlank(s)]));
  a.saved = attRows(a.date, a.ses).length > 0; a.ready = true;
}
function viewAttendance() {
  hqLoad(); if (!HQ.cfg) return `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`; const a = st.att = st.att || {}; a.date = a.date || today();
  if (!a.ready || a.loadedFor !== a.date) {
    if (!a.loading) { a.loading = true; attLoad(ymd(addDays(parse(a.date), -30)), a.date).then(() => { a.loading = false; a.loadedFor = a.date; attInit(); if (st.view === 'attendance') render(); }).catch(e => { a.loading = false; toast(e.message); }); }
    return `<div class="card">${empty('⏳', 'جارٍ تحميل التحضير...')}</div>`;
  }
  const list = attStudents(a.g), here0 = list.filter(s => a.date >= joinDate(s)), rows = here0.filter(s => offOf(s.id, a.date) === null).map(s => a.rows[s.id]).filter(Boolean), offN = here0.length - rows.length, preN = list.length - here0.length, offWhy = [...new Set(here0.map(s => offOf(s.id, a.date)).filter(x => x !== null))];
  const cnt = k => rows.filter(r => r.status === k).length;
  const ses = attSessions();
  return `
  <div class="card att-top">
    <div class="row"><div><label class="f">التاريخ</label><input type="date" data-att="date" value="${a.date}" max="${today()}"></div>
      <div><label class="f">الحصة <span class="hint">(اختياري)</span></label><input data-att="ses" list="attses" maxlength="40" value="${esc(a.ses)}" placeholder="مثال: العصر"><datalist id="attses">${ses.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      </div>
    ${attGroups().length ? `<div class="gchips">${[['', 'الكل', db.students.length], ...attGroups().map(g => [g, g, attStudents(g).length]), ...(attStudents(NOG).length && attGroups().length ? [[NOG, 'الطلاب الأفراد', attStudents(NOG).length]] : [])].map(([k, l, n]) => `<button type="button" class="${a.g === k ? 'on' : ''}" data-act="att-g" data-id="${esc(k)}">${esc(l)} <small>${n}</small></button>`).join('')}</div>` : ''}
    <div class="att-sum"><span class="p">✅ حاضر <b>${cnt('present')}</b></span><span class="l">⏰ متأخر <b>${cnt('late')}</b></span><span class="a">❌ غائب <b>${cnt('absent')}</b></span>${cnt('') ? `<span class="a">❔ لم يُحدَّد <b>${cnt('')}</b></span>` : ''}
      <button class="btn light sm auto" data-act="att-all">الكل حاضر</button><button class="btn light sm auto" data-act="off-open">🌴 إجازة</button></div>
    ${offN ? `<p class="hint" style="margin:8px 0 0;color:#8a6200">🌴 إجازة (${offN} طالب): ${esc(offWhy.join('، '))} — لا يُحتسبون في حضور هذا اليوم.</p>` : ''}
    ${preN ? `<p class="hint" style="margin:8px 0 0">🆕 ${preN} طالب لم يكونوا قد التحقوا في هذا التاريخ — لا يُحتسبون.</p>` : ''}
    ${a.saved ? '<p class="hint" style="margin:6px 0 0">✔ يوجد تحضير محفوظ لهذا اليوم — يمكنك تعديله ثم حفظه.</p>' : ''}
  </div>
  ${list.length ? `<div class="att-list">${list.map(s => { const r = a.rows[s.id]; if (!r) return ''; if (a.date < joinDate(s)) return `<div class="att-row off"><div class="att-nm"><b>${esc(s.name)}</b></div><div class="hint" style="text-align:center">🆕 لم يلتحق بعد (التحاقه ${fmtDMY(parse(joinDate(s)))})</div></div>`; const ow = offOf(s.id, a.date); if (ow !== null) return `<div class="att-row off"><div class="att-nm"><b>${esc(s.name)}</b></div><div class="hint" style="text-align:center">🌴 ${esc(ow)}</div></div>`;
    const c = attCfg(s.group || a.g), cl = [['lesson', 'الدرس'], ['review', 'المراجعة'], ['disc', 'الانضباط']].filter(x => c.cols.includes(x[0])), here = r.status === 'present' || r.status === 'late';
    return `<div class="att-row ${r.status || 'none'}" data-sid="${s.id}">
      <div class="att-nm"><b>${esc(s.name)}</b></div>
      <div class="att-g" style="grid-template-columns:repeat(${here ? 1 + cl.length : 1},1fr)">
        <select class="att-sel ${r.status}" data-ast="1" data-sid="${s.id}">${r.status ? '' : '<option value="" selected disabled>— حدد الحالة —</option>'}<option value="present" ${r.status === 'present' ? 'selected' : ''}>✅ حاضر</option><option value="late" ${r.status === 'late' ? 'selected' : ''}>⏰ متأخر</option><option value="absent" ${r.status === 'absent' ? 'selected' : ''}>❌ غائب</option></select>
        ${here ? cl.map(([f, l]) => `<button type="button" class="ac ${r[f] ? 'on' : ''}" data-act="att-chk" data-id="${s.id}" data-f="${f}">${r[f] ? '✔' : '○'} ${l}</button>`).join('') : ''}</div>
      ${here ? `<div class="att-tm"><label>وصل <input type="time" data-ar="arrive" data-sid="${s.id}" value="${r.arrive || ''}"></label><label>انصرف <input type="time" data-ar="leave" data-sid="${s.id}" value="${r.leave || ''}"></label></div>` : ''}
      <input class="att-note" data-ar="note" data-sid="${s.id}" maxlength="200" value="${esc(r.note)}" placeholder="ملاحظة (اختياري)">
    </div>`; }).join('')}</div>
  <div class="att-bar noprint"><button class="btn gold" data-act="att-save" ${rows.length ? '' : 'disabled'}>💾 حفظ التحضير</button>${a.saved ? '<button class="btn light auto" data-act="att-del" title="حذف تحضير هذا اليوم">🗑</button>' : ''}<button class="btn ghost auto" data-act="nav" data-id="attreports">🗂 الكشوف</button></div>` : `<div class="card">${empty('👥', 'لا يوجد طلاب')}</div>`}`;
}

/* ---------- الكشوف ---------- */
const ATT_TABS = [['week', '✅ الحضور الأسبوعي'], ['day', '📋 الإنجاز اليومي'], ['rec', '📖 التسميع الأسبوعي']];
const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function atrRange(r) {
  if (r.tab === 'week' && r.per === 'm') { const n = new Date(); const a = new Date(n.getFullYear(), n.getMonth() + (r.mo || 0), 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 0); return { a, b, m: true }; }
  const ws = addDays(weekStart(new Date()), r.wo * 7); return { a: ws, b: addDays(ws, 6), m: false };
}
function viewAttReports() {
  hqLoad();
  const r = st.atr = st.atr || { tab: 'week', wo: 0, mo: 0, per: 'w', date: today(), ses: '', g: lsGet('tahfidh_atr_g', '') };
  const R = atrRange(r), ws = R.a, we = R.b;
  const from = r.tab === 'day' ? r.date : ymd(ws), to = r.tab === 'day' ? r.date : ymd(we);
  if (r.tab !== 'rec' && r.loadedKey !== from + to) {
    if (!r.loading) { r.loading = true; attLoad(from, to).then(() => { r.loading = false; r.loadedKey = from + to; if (st.view === 'attreports') render(); }).catch(e => { r.loading = false; toast(e.message); }); }
    return attReportBar(r, ws, we) + `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`;
  }
  const sheet = r.tab === 'week' ? attPerSheet(r, ws, we, R.m) : r.tab === 'day' ? attDaySheet(r) : recWeekSheet(r, addDays(weekStart(new Date()), r.wo * 7));
  const pt = r.tab === 'week';
  return attReportBar(r, ws, we) + `<div class="rptwrap" id="rptwrap"><div class="rpt att flow ${pt ? 'pt' : ''}" id="rpt" data-w="${pt ? 794 : 1123}" style="width:${pt ? 794 : 1123}px">${sheet}</div></div>`;
}
function attReportBar(r, ws, we) {
  const ses = attSessions(), mo = r.tab === 'week' && r.per === 'm';
  return `<div class="card noprint">
    <div class="seg" style="margin-bottom:10px">${ATT_TABS.map(([k, l]) => `<button class="${r.tab === k ? 'on' : ''}" data-act="atr-tab" data-id="${k}">${l}</button>`).join('')}</div>
    ${r.tab === 'week' ? `<div class="seg" style="margin-bottom:10px"><button class="${!mo ? 'on' : ''}" data-act="atr-per" data-id="w">أسبوعي</button><button class="${mo ? 'on' : ''}" data-act="atr-per" data-id="m">شهري</button></div>` : ''}
    ${r.tab === 'day' ? `<div class="row"><div><label class="f">اليوم</label><input type="date" data-atr="date" value="${r.date}" max="${today()}"></div>
      <div><label class="f">الحصة</label><input data-atr="ses" list="attses2" value="${esc(r.ses)}" placeholder="الكل"><datalist id="attses2">${ses.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div></div>`
      : mo ? `<div class="nav-period"><button data-act="atr-mo" data-id="-1">›</button><div>${MON[ws.getMonth()]} ${ws.getFullYear()}<small>${(r.mo || 0) === 0 ? 'هذا الشهر' : 'شهر سابق'}</small></div><button data-act="atr-mo" data-id="1" ${(r.mo || 0) >= 0 ? 'disabled' : ''}>‹</button></div>`
      : `<div class="nav-period"><button data-act="atr-wk" data-id="-1">›</button><div>${fmtS(ws)} – ${fmtS(we)}<small>${r.wo === 0 ? 'هذا الأسبوع' : r.wo === -1 ? 'الأسبوع الماضي' : 'أسبوع سابق'}</small></div><button data-act="atr-wk" data-id="1" ${r.wo >= 0 ? 'disabled' : ''}>‹</button></div>`}
    ${attGroups().length ? `<div style="margin-top:8px"><select data-atr="g"><option value="">كل الحلقات</option>${attGroups().map(g => `<option ${r.g === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}${attStudents(NOG).length && attGroups().length ? `<option value="${NOG}" ${r.g === NOG ? 'selected' : ''}>الطلاب الأفراد</option>` : ''}</select></div>` : ''}
    ${r.tab !== 'day' ? `<div style="margin-top:8px"><select data-atr="sort"><option value="name" ${!r.sort || r.sort === 'name' ? 'selected' : ''}>الترتيب: حسب الاسم</option><option value="top" ${r.sort === 'top' ? 'selected' : ''}>الأعلى نسبة أولاً</option><option value="low" ${r.sort === 'low' ? 'selected' : ''}>الأقل نسبة أولاً</option><option value="abs" ${r.sort === 'abs' ? 'selected' : ''}>الأكثر غياباً أولاً</option></select></div>` : ''}
    <div class="bgrid" style="margin-top:10px"><button class="btn gold" data-act="print">🖨 طباعة</button><button class="btn ghost" data-act="atr-csv">⬇ Excel</button><button class="btn ghost" data-act="nav" data-id="attendance">✅ التحضير</button><button class="btn light" data-act="nav" data-id="home">رجوع</button></div>
    <p class="hint" style="margin:8px 0 0">الورقة بحجم A4 ${r.tab === 'week' ? 'طولي' : 'أفقي'}، وتتسع لصفحة واحدة. اختر «حفظ بتنسيق PDF» من نافذة الطباعة.</p></div>`;
}
const repTeacher = g => { const n = [...new Set(attStudents(g).flatMap(s => teacherNames(s).split('، ')).filter(Boolean))]; return n.length && n.length <= 3 ? n.join('، ') : ''; };
const sheetHead = (name, title, g) => { const t = repTeacher(g); return `<div class="as-head"><i></i><b>${esc(name)}</b><i></i></div><div class="as-title">${title}</div>${t ? `<div class="as-tch">المعلم: ${esc(t)}</div>` : ''}`; };
const sheetFoot = name => `<div class="as-head foot"><i></i><b>إدارة ${esc(name)}</b><i></i></div>`;
const yn = (ok) => ok ? '<span class="y">✅</span>' : '<span class="n">❌</span>';

function weekDays(ws, hasData, g) {      // الأحد–الخميس افتراضياً + أي يوم فيه بيانات
  const out = [], on = attCfg(g).days; for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (on.includes(d.getDay()) || hasData(ymd(d))) out.push(d); } return out.length ? out : [ws];
}
function attPerSheet(r, a, b, mo) {
  const list = attStudents(r.g), B = ymd(b), dates = []; for (let d = a; ymd(d) <= B; d = addDays(d, 1)) dates.push(d);
  const studyOn = (s, d) => attCfg(s.group).days.includes(d.getDay()), V = (s, d) => attDay(s.id, ymd(d));
  const hasData = d => list.some(s => { const v = V(s, d); return v !== '' && v !== 'off' && v !== 'pre'; });
  const cols0 = dates.filter(d => list.some(s => studyOn(s, d)) || hasData(d)), cols = cols0.length ? cols0 : [a];
  const cell = v => v === 'present' ? yn(true) : v === 'late' ? '<span class="y">⏰</span>' : v === 'absent' ? yn(false) : v === 'off' ? '<span class="y">🌴</span>' : '<span class="d">—</span>';
  const rows0 = list.map(s => {
    const vs = cols.map(d => V(s, d)), pr = vs.filter(v => v === 'present' || v === 'late').length, study = dates.filter(d => ymd(d) <= today() && studyOn(s, d) && V(s, d) !== 'off' && V(s, d) !== 'pre').length;
    const pct = study ? Math.min(100, Math.round(pr * 100 / study)) : null;
    return { s, vs, pr, ab: Math.max(0, study - pr), pct: pct ?? -1, txt: pct === null ? '—' : '٪' + AD(pct), g: pct === null ? ['—', '#eee'] : attGrade(pct, s.group) };
  }), so = r.sort || 'name';
  const rows = so === 'name' ? rows0 : rows0.slice().sort((x, y) => so === 'top' ? y.pct - x.pct || x.ab - y.ab : so === 'low' ? x.pct - y.pct || y.ab - x.ab : y.ab - x.ab || x.pct - y.pct);
  // ملاحظات الإجازات في الفترة
  const lbl = {}, notes = [];
  dates.forEach(d => (ATT.off[ymd(d)] || []).forEach(o => {
    const s = db.students.find(x => x.id === o.studentId), h = HQ.list.find(x => x.id === o.halaqaId);
    const rel = o.scope === 'all' ? list.some(x => +x.school_id === +o.schoolId || !o.schoolId) : o.scope === 'halaqa' ? h && list.some(x => x.group === h.name) : list.some(x => x.id === o.studentId);
    if (!rel) return; const k = ymd(d) + '|' + o.grp + '|' + o.reason; (lbl[k] = lbl[k] || { d, reason: o.reason, sc: o.scope, h, names: [] }).names.push(s ? s.name : '');
  }));
  Object.values(lbl).forEach(x => notes.push(`🌴 ${DAYN[x.d.getDay()]} ${AD(x.d.getDate())}/${AD(x.d.getMonth() + 1)}: ${esc(x.reason)} <small>(${x.sc === 'all' ? 'للجميع' : x.sc === 'halaqa' && x.h ? esc(x.h.name) : x.names.length > 2 ? AD(x.names.length) + ' طلاب' : esc(x.names.join('، '))})</small>`));
  const dh = d => mo ? `${AD(d.getDate())}` : `${DAYN[d.getDay()]}<small>${AD(d.getDate())}/${AD(d.getMonth() + 1)}</small>`, f = d => `${DAYN[d.getDay()]} ${AD(d.getDate())}/${AD(d.getMonth() + 1)}`;
  return `<div class="as">${sheetHead(orgName(r.g), mo ? 'تقرير الحضور والغياب الشهري' : 'تقرير الحضور والغياب الأسبوعي', r.g)}
    <div class="as-per">${mo ? `شهر ${MON[a.getMonth()]} ${AD(a.getFullYear())}` : `الفترة: ${f(cols[0])} إلى ${f(cols[cols.length - 1])}`}</div>
    <div class="as-leg"><span>✅ حاضر</span><span>⏰ متأخر</span><span>❌ غائب</span><span class="lg offc">🌴 إجازة</span><span>— لا يوجد تسجيل أو قبل الالتحاق</span><span class="lg fut">أيام قادمة (غير محسوبة)</span></div>
    <table class="as-t ${rows.length > 14 ? 'dense' : ''} ${mo ? 'mo' : ''}"><thead><tr><th class="no">م</th><th class="nm">اسم الطالب</th>${cols.map(d => `<th>${dh(d)}</th>`).join('')}<th>الحضور</th><th>الغياب</th><th>النسبة</th><th>التقدير</th></tr></thead>
    <tbody>${rows.map((x, i) => `<tr><td class="no">${AD(i + 1)}</td><td class="nm">${esc(x.s.name)}</td>${x.vs.map((v, k) => ymd(cols[k]) > today() ? '<td class="fut"><span class="d">·</span></td>' : v === 'off' ? `<td class="offc">${cell(v)}</td>` : `<td>${cell(v)}</td>`).join('')}<td>${AD(x.pr)}</td><td>${AD(x.ab)}</td><td>${x.txt}</td><td class="gr" style="background:${x.g[1]}">${x.g[0]}</td></tr>`).join('')}</tbody></table>
    ${notes.length ? `<div class="as-notes">${notes.map(n => `<div>${n}</div>`).join('')}</div>` : ''}<div class="as-pd">تاريخ الطباعة: ${DAYN[new Date().getDay()]} ${AD(new Date().getDate())}/${AD(new Date().getMonth() + 1)}/${AD(new Date().getFullYear())} — ${AD(String(new Date().getHours()).padStart(2, '0') + ':' + String(new Date().getMinutes()).padStart(2, '0'))}</div>${sheetFoot(orgName(r.g))}</div>`;
}
function attDaySheet(r) {
  const list = attStudents(r.g), rs = (ATT.data[r.date] || []).filter(x => !r.ses || x.session === r.ses), by = Object.fromEntries(rs.map(x => [x.studentId, x]));
  const tm = t => { if (!t) return '—'; const [h, m] = String(t).split(':'); return AD((+h % 12 || 12) + ':' + m); },  hasScore = rs.some(x => x.score !== null), CL = [['lesson', 'الدرس'], ['review', 'المراجعة'], ['disc', 'الانضباط']].filter(c => attCfg(r.g).cols.includes(c[0])), NC = 5 - 3 + CL.length;
  const title = `قائمة الحضور والإنجاز اليومي${r.ses ? ' – ' + esc(r.ses) : ''}`;
  return `<div class="as">${sheetHead(orgName(r.g), title, r.g)}
    <div class="as-per">${DAYN[parse(r.date).getDay()]} ${AD(parse(r.date).getDate())}/${AD(parse(r.date).getMonth() + 1)}/${AD(parse(r.date).getFullYear())}</div>
    <table class="as-t day ${list.length > 14 ? 'dense' : ''}"><thead><tr><th class="no"></th><th class="nm">اسم الطالب</th><th>الحضور</th><th>وقت الحضور</th><th>وقت الانصراف</th>${CL.map(([k, l]) => `<th>${l}</th>`).join('')}${hasScore ? '<th>الدرجة</th>' : ''}</tr></thead>
    <tbody>${list.map((s, i) => { const x = by[s.id], dv = attDay(s.id, r.date, rs); if (dv === 'pre') return `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td>${'<td class="d">—</td>'.repeat(NC + 1 + (hasScore ? 1 : 0))}</tr>`; if (!x || (x.status === 'absent' && dv === 'present')) return dv === 'present' ? `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td><td>${yn(true)}</td>${'<td>—</td>'.repeat(NC + (hasScore ? 1 : 0))}</tr>` : `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td>${'<td class="d">—</td>'.repeat(NC + 1 + (hasScore ? 1 : 0))}</tr>`;
      const ab = x.status === 'absent', f = v => ab || v === null ? '<span class="d">—</span>' : yn(v);
      return `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td><td>${ab ? yn(false) : x.status === 'late' ? '<span class="y">⏰</span>' : yn(true)}</td><td>${ab ? '—' : tm(x.arrive)}</td><td>${ab ? '—' : tm(x.leave)}</td>${CL.map(([k]) => `<td>${f(x[k])}</td>`).join('')}${hasScore ? `<td>${x.score === null ? '—' : AD(x.score)}</td>` : ''}</tr>`; }).join('')}</tbody></table>${sheetFoot(orgName(r.g))}</div>`;
}
function recWeekSheet(r, ws) {
  const list = attStudents(r.g), a = ymd(ws), b = ymd(addDays(ws, 6));
  const recs = db.records.filter(x => x.date >= a && x.date <= b && list.some(s => s.id === x.studentId));
  const days = weekDays(ws, d => recs.some(x => x.date === d), r.g);
  const rows = list.map(s => {
    const mine = recs.filter(x => x.studentId === s.id), gr = mine.map(x => GP[x.grade]).filter(Boolean), avg = gr.length ? gr.reduce((x, y) => x + y, 0) / gr.length : 0;
    const gName = avg ? GRADES.reduce((p, g) => GP[g] && Math.abs(GP[g] - avg) < Math.abs(GP[p] - avg) ? g : p, GRADES[0]) : '';
    const col = { 'ممتاز': '#9ccf6b', 'جيد جداً': '#8cc4ee', 'جيد': '#f5d547', 'مقبول': '#f6b26b', 'إعادة': '#f06a60' }[gName] || '#eee';
    return { s, mine, ay: mine.reduce((x, y) => x + ayahs(y), 0), pg: mine.reduce((x, y) => x + (y.redo ? 0 : rPages(y)), 0), gName: gName || '—', col };
  });
  return `<div class="as">${sheetHead(orgName(r.g), 'تقرير التسميع الأسبوعي', r.g)}
    <div class="as-per">الفترة: ${DAYN[days[0].getDay()]} ${AD(days[0].getDate())}/${AD(days[0].getMonth() + 1)} إلى ${DAYN[days[days.length - 1].getDay()]} ${AD(days[days.length - 1].getDate())}/${AD(days[days.length - 1].getMonth() + 1)}</div>
    <div class="as-leg"><span>✅ سمّع (والرقم عدد الصفحات)</span><span>— لم يسمّع</span></div>
    <table class="as-t ${rows.length > 14 ? 'dense' : ''}"><thead><tr><th class="no">م</th><th class="nm">اسم الطالب</th>${days.map(d => `<th>${DAYN[d.getDay()]}<small>${AD(d.getDate())}/${AD(d.getMonth() + 1)}</small></th>`).join('')}<th>التسميعات</th><th>الآيات</th><th>الصفحات</th><th>التقدير</th></tr></thead>
    <tbody>${rows.map((x, i) => `<tr><td class="no">${AD(i + 1)}</td><td class="nm">${esc(x.s.name)}</td>${days.map(d => { const m = x.mine.filter(y => y.date === ymd(d)); return `<td>${m.length ? `<span class="y">✅</span><small class="pg">${AD(num(m.reduce((p, y) => p + rPages(y), 0)))}</small>` : '<span class="d">—</span>'}</td>`; }).join('')}<td>${AD(x.mine.length)}</td><td>${AD(x.ay)}</td><td>${AD(num(x.pg))}</td><td class="gr" style="background:${x.col}">${x.gName}</td></tr>`).join('')}</tbody></table>${sheetFoot(orgName(r.g))}</div>`;
}

/* ---------- الأحداث ---------- */
Object.assign(acts, {
  'sub-per': id => { SUB.per = id; render(); },
  'att-g': id => { st.att.g = id; lsSet('tahfidh_att_g', id); attInit(); render(); },
  'att-st': (id, el) => { const r = st.att.rows[+id]; r.status = el.dataset.v; if (r.status !== 'absent') { if (r.lesson == null) { r.lesson = 1; r.review = 1; r.disc = 1; } const sg = db.students.find(x => x.id == id), c = attCfg((sg && sg.group) || st.att.g); if (!r.arrive) r.arrive = c.arrive || ''; if (!r.leave) r.leave = c.leave || ''; } render(); },
  'att-chk': (id, el) => { const r = st.att.rows[+id], f = el.dataset.f; r[f] = r[f] ? 0 : 1; render(); },
  'att-all': () => { Object.values(st.att.rows).forEach(r => { r.status = 'present'; }); render(); },
  'off-open': () => offModal(),
  'att-save': async () => {
    const a = st.att, rows = Object.values(a.rows).filter(r => offOf(r.studentId, a.date) === null && !notJoined(r.studentId, a.date)).map(r => ({ ...r, score: r.score === '' ? null : r.score }));
    if (!rows.length) return toast('لا طلاب للتحضير في هذا اليوم');
    const miss = rows.filter(r => !r.status);
    if (miss.length) { toast(`لم تُحدَّد حالة ${miss.length} طالب — حدد حالة كل طالب قبل الحفظ`); const el = document.querySelector(`.att-row[data-sid="${miss[0].studentId}"]`); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    await api('att_save', { date: a.date, session: a.ses, rows });
    ATT.data[a.date] = (ATT.data[a.date] || []).filter(x => x.session !== a.ses).concat(rows.map(r => ({ ...r, date: a.date, session: a.ses, leave: r.leave })));
    ATT.stu = {}; a.saved = true; a.loadedFor = null; toast('تم حفظ التحضير ✔'); render();
  },
  'att-del': async () => { const a = st.att; if (!confirmDel('حذف تحضير هذا اليوم؟ يبقى محفوظاً في المحذوفات.')) return; await api('att_delete', { date: a.date, session: a.ses }); ATT.data[a.date] = (ATT.data[a.date] || []).filter(x => x.session !== a.ses); a.loadedFor = null; a.ready = false; toast('تم الحذف'); render(); },
  'atr-tab': id => { st.atr.tab = id; render(); },
  'atr-per': id => { st.atr.per = id; st.atr.loadedKey = null; render(); },
  'atr-mo': id => { const r = st.atr; r.mo = Math.min(0, (r.mo || 0) + +id); r.loadedKey = null; render(); },
  'atr-wk': id => { const r = st.atr; r.wo = Math.min(0, r.wo + +id); r.loadedKey = null; render(); },
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset || {};
  if (t.id === 'hqqf' || t.id === 'hqgf') { if (t.id === 'hqqf') HQ.qf = t.value; else HQ.gf = t.value; hqRefresh(); return; }
  if (t.id === 'cfginh') {
    const hid = HQ.csel;
    try {
      if (t.checked) { await api('att_cfg_save', { halaqa_id: hid, inherit: 1, days: [0], grades: [{ label: 'x', min: 0 }] }); delete HQ.hcfg[hid]; }
      else { const c = HQ.cfg; await api('att_cfg_save', { halaqa_id: hid, days: c.days, cols: c.cols, arrive: c.arrive, leave: c.leave, grades: c.grades }); HQ.hcfg[hid] = JSON.parse(JSON.stringify(c)); }
      toast(t.checked ? 'تتبع الحلقة الإعدادات العامة' : 'يمكنك الآن تخصيص إعدادات الحلقة'); render();
    } catch (er) { toast(er.message); t.checked = !t.checked; }
    return;
  }
  if (d.hqsel) {
    const s = db.students.find(x => x.id === +d.hqsel), orig = HQ.list.some(h => h.name === s.group) ? s.group : '', P = HQ.pending = HQ.pending || {};
    if (t.value === orig) delete P[s.id]; else P[s.id] = t.value;
    t.closest('tr').classList.toggle('chg', s.id in P); const n = Object.keys(P).length; $('#hqsave').hidden = !n; $('#hqn').textContent = n + ' تعديل غير محفوظ'; return;
  }
  if (d.att) { const a = st.att; a[d.att] = t.value; if (d.att === 'date') { a.loadedFor = null; a.ready = false; } else attInit(); render(); }
  if (d.atr) { const r = st.atr; r[d.atr] = t.value; if (d.atr === 'g') lsSet('tahfidh_atr_g', t.value); r.loadedKey = null; render(); }
  if (d.ast && st.att && st.att.rows[+d.sid]) { acts['att-st'](d.sid, { dataset: { v: t.value } }); return; }
  if (d.ar && st.att && st.att.rows[+d.sid]) st.att.rows[+d.sid][d.ar] = t.value;
});
document.addEventListener('input', e => { const d = e.target.dataset || {}; if (d.ar && st.att && st.att.rows && st.att.rows[+d.sid]) st.att.rows[+d.sid][d.ar] = e.target.value; });

/* ---------- تصدير Excel للكشف المعروض ---------- */
Object.assign(acts, {
  'atr-csv': () => {
    const t = document.querySelector('#rpt .as-t'); if (!t) return toast('لا يوجد كشف معروض');
    const cell = c => c.textContent.trim().replace('✅', 'حاضر').replace('❌', 'غائب').replace('⏰', 'متأخر').replace(/\s+/g, ' ');
    const rows = [...t.rows].map(r => [...r.cells].map(cell));
    const r = st.atr, name = ({ week: st.atr.per === 'm' ? 'الحضور-الشهري' : 'الحضور-الأسبوعي', day: 'الإنجاز-اليومي-' + r.date, rec: 'التسميع-الأسبوعي' })[r.tab];
    downloadCsv(name, rows);
  },
});

/* ---------- بطاقة الحضور في صفحة الطالب (للمعلم وولي الأمر والطالب) ---------- */
function attCard(s) {
  const from = ymd(addDays(new Date(), -29)), to = today(), k = 's' + s.id;
  ATT.stu = ATT.stu || {};
  if (!ATT.stu[k]) {
    if (!ATT.stu['l' + k]) { ATT.stu['l' + k] = 1; api('att_get', null, `&from=${from}&to=${to}`).then(r => { ATT.stu[k] = r.rows.filter(x => x.studentId === s.id); if (st.view === 'student' && st.sid === s.id) render(); }).catch(() => { ATT.stu[k] = []; }); }
    return '';
  }
  const rows = ATT.stu[k], all = new Set(rows.map(x => x.date)); db.records.filter(r => r.studentId === s.id && r.date >= from).forEach(r => all.add(r.date));
  if (!rows.length) return '';
  const ds0 = [...all].sort(), V = Object.fromEntries(ds0.map(d => [d, attDay(s.id, d, rows)])), ds = ds0.filter(d => V[d] !== 'off' && V[d] !== 'pre'), cnt = v => ds.filter(d => V[d] === v).length;
  const pr = cnt('present') + cnt('late'), lt = cnt('late'), ab = cnt('absent');
  const pct = ds.length ? Math.round(pr * 100 / ds.length) : 0, g = attGrade(pct, s.group);
  const dot = d => { const a = V[d] === 'absent', l = V[d] === 'late'; return `<i class="adot ${a ? 'a' : l ? 'l' : 'p'}" title="${d}">${a ? '✕' : l ? '⏰' : '✓'}</i>`; };
  return `<div class="card"><h3>📅 الحضور <span class="hint">آخر 30 يوماً</span></h3>
    <div class="shd-st" style="grid-template-columns:repeat(4,1fr)"><div><b>${pr}</b><span>حضر</span></div><div><b>${ab}</b><span>غاب</span></div><div><b>${lt}</b><span>تأخر</span></div><div><b style="font-size:16px;color:#111;background:${g[1]};border-radius:8px;display:block;margin:0 4px">${pct}٪ ${g[0]}</b><span>النسبة</span></div></div>
    <div class="adots">${ds.slice(-30).map(dot).join('')}</div></div>`;
}

/* ---------- إدارة الحلقات وإعدادات التحضير (الإعدادات) ---------- */
const hqCur = s => { const P = HQ.pending || {}; return s.id in P ? P[s.id] : (HQ.list.some(h => h.name === s.group) ? s.group : ''); };
const progAr = s => s.program === 'qiraat' ? 'قراءات' : 'حفظ';
function hqRows() {
  const P = HQ.pending = HQ.pending || {}, so = HQ.sort || 'name', q = (HQ.q || '').trim(), qf = HQ.qf || 'all', gf = HQ.gf || '';
  const val = { name: s => s.name, group: s => hqCur(s), teacher: s => teacherNames(s) || '', program: s => progAr(s) };
  let rows = db.students.filter(s => {
    const c = hqCur(s); if (gf === NOG ? c : gf && c !== gf) return false;
    return !q || (qf === 'all' ? Object.values(val).some(f => String(f(s)).includes(q)) : String(val[qf](s)).includes(q));
  });
  rows = rows.sort((a, b) => so === 'hq' ? (hqCur(a) === '' ? 1 : 0) - (hqCur(b) === '' ? 1 : 0) || hqCur(a).localeCompare(hqCur(b), 'ar') || a.name.localeCompare(b.name, 'ar') : a.name.localeCompare(b.name, 'ar'));
  const opts = v => `<option value="">— بلا حلقة —</option>${HQ.list.map(h => `<option ${v === h.name ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}`;
  return { n: rows.length, html: rows.map((s, i) => `<tr class="${s.id in P ? 'chg' : ''}"><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}<small class="hint" style="display:block;margin:0">${esc(teacherNames(s) || '')}${teacherNames(s) ? ' • ' : ''}${progAr(s)}</small></td><td><select data-hqsel="${s.id}" ${HQ.list.length ? '' : 'disabled'}>${opts(hqCur(s))}</select></td></tr>`).join('') || '<tr><td colspan="3" class="hint">لا نتائج</td></tr>' };
}
function halaqatSection() {
  hqLoad(); if (!HQ.cfg) return `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`;
  const n = h => db.students.filter(s => s.group === h.name).length, pend = HQ.pending = HQ.pending || {}, so = HQ.sort || 'name', nch = Object.keys(pend).length, R = hqRows();
  const qf = HQ.qf || 'all', gf = HQ.gf || '';
  return `<div class="card"><h3>🕌 الحلقات</h3>
    <form id="hqnew" class="hqadd"><input name="name" maxlength="80" placeholder="اسم حلقة جديدة" required><button class="btn gold sm">＋ إضافة</button></form>
    ${HQ.list.length ? `<div class="hqgrid">${HQ.list.map(h => `<div class="hqc"><div class="hqsq"><span>🕌</span><b>${esc(h.name)}</b><small>${n(h)} طالب</small></div>
      <div class="hqb"><button class="btn light sm" data-act="hq-stu" data-id="${h.id}" title="إعدادات الحلقة">⚙️</button><button class="btn red sm" data-act="hq-del" data-id="${h.id}" title="حذف الحلقة">🗑</button></div></div>`).join('')}</div>` : `<p class="hint" style="margin:10px 0 0">لا توجد حلقات بعد. أضف الحلقة الأولى أعلاه.</p>`}</div>
  <div class="card"><h3>👥 الطلاب <span class="hint" id="hqcount">${R.n} من ${db.students.length}</span></h3>
    <button class="btn gold block" style="margin-bottom:10px" data-act="add-student">➕ إضافة طالب</button>
    ${HQ.list.length ? '' : '<p class="hint" style="margin:0 0 8px">أنشئ حلقة أولاً لتنسب إليها الطلاب.</p>'}
    <div class="hqf"><input id="hqs" type="search" placeholder="🔍 بحث..." value="${esc(HQ.q || '')}">
      <select id="hqqf"><option value="all" ${qf === 'all' ? 'selected' : ''}>كل الحقول</option><option value="name" ${qf === 'name' ? 'selected' : ''}>الاسم</option><option value="group" ${qf === 'group' ? 'selected' : ''}>الحلقة</option><option value="teacher" ${qf === 'teacher' ? 'selected' : ''}>المعلم</option><option value="program" ${qf === 'program' ? 'selected' : ''}>البرنامج</option></select>
      <select id="hqgf"><option value="">كل الحلقات</option><option value="${NOG}" ${gf === NOG ? 'selected' : ''}>بلا حلقة</option>${HQ.list.map(h => `<option ${gf === h.name ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></div>
    <div class="tw"><table class="hqt"><thead><tr><th class="no">م</th><th><button class="th-s ${so === 'name' ? 'on' : ''}" data-act="hq-sort" data-id="name">الاسم ⇅</button></th><th><button class="th-s ${so === 'hq' ? 'on' : ''}" data-act="hq-sort" data-id="hq">الحلقة ⇅</button></th></tr></thead>
    <tbody id="hqbody">${R.html}</tbody></table></div>
    <div class="hqsave" id="hqsave" ${nch ? '' : 'hidden'}><span id="hqn">${nch} تعديل غير محفوظ</span><button class="btn light sm" data-act="hq-undo">تراجع</button><button class="btn gold sm" data-act="hq-save-all">💾 حفظ التعديلات</button></div></div>`;
}
function attCfgSection() {
  hqLoad(); if (!HQ.cfg) return `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`;
  const sel = HQ.list.some(h => h.id === HQ.csel) ? HQ.csel : 0, h = HQ.list.find(x => x.id === sel), own = h && HQ.hcfg[h.id];
  const c = h ? (own || HQ.cfg) : HQ.cfg, gs = c.grades.slice().sort((a, b) => b.min - a.min), dis = h && !own ? 'disabled' : '';
  return `<div class="card"><div class="gchips" style="margin-top:0"><button type="button" class="${sel ? '' : 'on'}" data-act="cfg-sel" data-id="0">⚙️ الإعدادات العامة</button>${HQ.list.map(x => `<button type="button" class="${sel === x.id ? 'on' : ''}" data-act="cfg-sel" data-id="${x.id}">${esc(x.name)}${HQ.hcfg[x.id] ? ' ✱' : ''}</button>`).join('')}</div>
    ${h ? `<label class="rwchip" style="display:flex;margin-top:10px"><input type="checkbox" id="cfginh" ${own ? '' : 'checked'} data-act-change="cfg-inh"><span style="flex:1">استخدام الإعدادات العامة لهذه الحلقة</span></label>` : '<p class="hint" style="margin:8px 0 0">هذه الإعدادات تسري على كل الحلقات، إلا حلقة خصّصتَ لها إعدادات (تُعلَّم بـ ✱).</p>'}</div>
  <form id="attcfg" class="card gap" data-hid="${sel}"><h3>${h ? '🕌 ' + esc(h.name) : '⚙️ إعدادات التحضير والكشوف'}</h3><fieldset ${dis} style="border:0;padding:0;margin:0;display:grid;gap:14px">
    <div><label class="f">أيام الدراسة</label><div class="rwrow">${[0, 1, 2, 3, 4, 5, 6].map(d => `<label class="rwchip"><input type="checkbox" name="day" value="${d}" ${c.days.includes(d) ? 'checked' : ''}><span>${DAYN[d]}</span></label>`).join('')}</div></div>
    <div><label class="f">أعمدة الإنجاز المعروضة</label><div class="rwrow">${[['lesson', 'الدرس'], ['review', 'المراجعة'], ['disc', 'الانضباط']].map(([k, l]) => `<label class="rwchip"><input type="checkbox" name="col" value="${k}" ${c.cols.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div><p class="hint" style="margin:4px 0 0">هذه الأعمدة للعرض والتوثيق ولا تدخل في حساب التقدير حالياً.</p></div>
    <div class="row"><div><label class="f">وقت الحضور التلقائي</label><input type="time" name="arrive" value="${c.arrive}"></div><div><label class="f">وقت الانصراف التلقائي</label><input type="time" name="leave" value="${c.leave}"></div></div>
    <p class="hint" style="margin:0">يُكتبان تلقائياً لمن يُحضَّر، ويمكن تعديلهما لكل طالب. اتركهما فارغين لعدم الكتابة.</p>
    <div><label class="f">التقدير حسب نسبة الحضور</label><p class="hint" style="margin:0 0 6px">مثال: مع خمسة أيام دراسة، ٥ أيام = ١٠٠٪ ممتاز، و٤ = ٨٠٪ جيد جداً، و٣ = ٦٠٪ جيد، ويومان = ٤٠٪ مقبول، وأقل من ذلك ضعيف.</p>
      <div id="gradesbox">${gs.map((g, i) => `<div class="row grow"><input name="gl" maxlength="20" value="${esc(g.label)}" style="flex:2"><label style="flex:1;display:flex;gap:6px;align-items:center">من <input name="gm" type="number" min="0" max="100" value="${g.min}" ${i === gs.length - 1 ? 'readonly' : ''} style="width:70px">٪</label>${i === gs.length - 1 ? '' : '<button type="button" class="btn light sm auto" data-act="cfg-grade-del">✕</button>'}</div>`).join('')}</div>
      <button type="button" class="btn light sm" data-act="cfg-grade-add" style="margin-top:6px">＋ تقدير</button></div></fieldset>
    ${dis ? '<p class="hint" style="margin:0">هذه الحلقة تتبع الإعدادات العامة. ألغِ الخيار أعلاه لتخصيصها.</p>' : '<button class="btn gold">💾 حفظ الإعدادات</button>'}</form>`;
}
Object.assign(acts, {
  'cfg-sel': id => { HQ.csel = +id; render(); },
  'hq-sort': id => { HQ.sort = id; render(); },
  'hq-undo': () => { HQ.pending = {}; render(); },
  'hq-save-all': async () => {
    const moves = Object.entries(HQ.pending || {}).map(([id, halaqa]) => ({ id: +id, halaqa })); if (!moves.length) return;
    if (!confirm(`حفظ نقل ${moves.length} طالب بين الحلقات؟`)) return;
    try { await api('hq_move', { moves }); HQ.pending = {}; await refresh(); toast('تم حفظ التعديلات ✔'); render(); } catch (e) { toast(e.message); }
  },
  'cfg-grade-add': () => { const b = $('#gradesbox'), last = b.lastElementChild; const d = document.createElement('div'); d.className = 'row grow'; d.innerHTML = '<input name="gl" maxlength="20" placeholder="التقدير" style="flex:2"><label style="flex:1;display:flex;gap:6px;align-items:center">من <input name="gm" type="number" min="0" max="100" value="50" style="width:70px">٪</label><button type="button" class="btn light sm auto" data-act="cfg-grade-del">✕</button>'; b.insertBefore(d, last); },
  'cfg-grade-del': (id, el) => { if ($('#gradesbox').children.length > 1) el.closest('.row').remove(); },
  'hq-del': async id => { const h = HQ.list.find(x => x.id === +id); if (!confirmDel(`حذف «${h.name}»؟ يبقى طلابها بلا حلقة ولا يُحذف أي طالب.`)) return; try { await api('hq_delete', { id: h.id }); await refresh(); HQ.cfg = null; hqLoad(); toast('تم الحذف'); } catch (e) { toast(e.message); } },
  'hq-stu': id => {
    const h = HQ.list.find(x => x.id === +id), list = db.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    modal(`<h2>⚙️ ${esc(h.name)}</h2><label class="f">اسم الحلقة</label><input id="hqname" maxlength="80" value="${esc(h.name)}" style="margin-bottom:10px"><label class="f">طلاب الحلقة</label><input id="hqq" placeholder="بحث..." style="margin-bottom:8px">
      <div id="hqlist" style="max-height:38vh;overflow:auto">${list.map(s => `<label class="rwchip" style="display:flex;margin:3px 0" data-n="${esc(s.name)}"><input type="checkbox" value="${s.id}" ${s.group === h.name ? 'checked' : ''}><span style="flex:1">${esc(s.name)}${s.group && s.group !== h.name ? ` <small class="hint">(${esc(s.group)})</small>` : ''}</span></label>`).join('') || '<p class="hint">لا يوجد طلاب بعد، أضفهم بالأسماء أدناه.</p>'}</div>
      <label class="f" style="margin-top:10px">إضافة طلاب جدد (اسم في كل سطر)</label><textarea id="hqnames" rows="4" placeholder="محمد أحمد&#10;خالد علي"></textarea>
      <button class="btn gold block" data-act="hq-stu-save" data-id="${h.id}" style="margin-top:8px">💾 حفظ</button><button class="btn light block" data-act="close" style="margin-top:6px">إلغاء</button>`);
    $('#hqq').oninput = e => { const q = e.target.value.trim(); document.querySelectorAll('#hqlist label').forEach(l => { l.style.display = !q || l.dataset.n.includes(q) ? '' : 'none'; }); };
  },
  'hq-stu-save': async id => {
    const ids = [...document.querySelectorAll('#hqlist input:checked')].map(i => +i.value), names = $('#hqnames').value.split('\n').map(x => x.trim()).filter(Boolean);
    const nn = $('#hqname').value.trim(), h = HQ.list.find(x => x.id === +id);
    try { if (nn && nn !== h.name) { await api('hq_save', { id: +id, name: nn }); await refresh(); HQ.cfg = null; hqLoad(true); } const r = await api('hq_assign', { id: +id, studentIds: ids, newNames: names }); closeModal(); await refresh(); toast(r.added ? `تم، وأُضيف ${r.added} طالب ✔` : 'تم الحفظ ✔'); render(); } catch (e) { toast(e.message); }
  },
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'hqnew') { e.preventDefault(); e.stopPropagation(); try { await api('hq_save', { name: f.name.value }); HQ.cfg = null; hqLoad(); toast('تمت إضافة الحلقة ✔'); } catch (er) { toast(er.message); } }
  if (f.id === 'attcfg') {
    e.preventDefault(); e.stopPropagation();
    const grades = [...f.querySelectorAll('#gradesbox .row')].map(r => ({ label: r.querySelector('[name=gl]').value, min: +r.querySelector('[name=gm]').value }));
    try { const r = await api('att_cfg_save', { halaqa_id: +f.dataset.hid || 0, days: [...f.querySelectorAll('[name=day]:checked')].map(i => +i.value), cols: [...f.querySelectorAll('[name=col]:checked')].map(i => i.value), arrive: f.arrive.value, leave: f.leave.value, grades }); const hid = +f.dataset.hid || 0; if (hid) HQ.hcfg[hid] = r.cfg; else HQ.cfg = r.cfg; ATT.stu = {}; toast('تم حفظ الإعدادات ✔'); render(); } catch (er) { toast(er.message); }
  }
});

function hqRefresh() { const R = hqRows(), b = $('#hqbody'); if (!b) return; b.innerHTML = R.html; $('#hqcount').textContent = `${R.n} من ${db.students.length}`; }
document.addEventListener('input', e => { if (e.target.id === 'hqs') { HQ.q = e.target.value; hqRefresh(); } });

/* ---------- أيام الإجازة ---------- */
function offModal() {
  const a = st.att, seen = new Set(), here = (ATT.off[a.date] || []).filter(o => { const k = o.grp; if (seen.has(k)) return false; seen.add(k); return true; });
  const lab = o => o.scope === 'all' ? 'للجميع' : o.scope === 'halaqa' ? ((HQ.list.find(h => h.id === o.halaqaId) || {}).name || 'حلقة') : ((db.students.find(x => x.id === o.studentId) || {}).name || 'طالب') + ((ATT.off[a.date] || []).filter(x => x.grp === o.grp).length > 1 ? ' وغيره' : '');
  modal(`<h2>🌴 يوم إجازة</h2>
    <div class="row"><div><label class="f">من</label><input type="date" id="of1" value="${a.date}"></div><div><label class="f">إلى <span class="hint">(اختياري)</span></label><input type="date" id="of2"></div></div>
    <label class="f" style="margin-top:8px">تطبيق على</label><select id="ofs"><option value="all">جميع الطلاب</option>${HQ.list.length ? '<option value="halaqa">حلقة معينة</option>' : ''}<option value="student">طالب واحد</option></select>
    <select id="oft" hidden style="margin-top:6px"></select>
    <label class="f" style="margin-top:8px">سبب الإجازة <span class="hint">(يظهر في الكشف)</span></label><input id="ofr" maxlength="200" placeholder="مثال: إجازة رسمية">
    <button class="btn gold block" data-act="off-save" style="margin-top:10px">💾 حفظ الإجازة</button>
    ${here.length ? `<h3 style="margin:14px 0 6px">إجازات هذا اليوم</h3>${here.map(o => `<div class="row" style="margin-bottom:6px"><div style="flex:1;font-size:13.5px">🌴 ${esc(o.reason)} <small class="hint">(${esc(lab(o))})</small></div><button class="btn red sm auto" data-act="off-del" data-grp="${o.grp}" data-date="${o.date}">🗑</button></div>`).join('')}` : ''}
    <button class="btn light block" data-act="close" style="margin-top:8px">إغلاق</button>`);
}
function offRefresh() { ATT.loaded = {}; ATT.off = {}; ATT.data = {}; ATT.stu = {}; const a = st.att || {}; a.ready = false; a.loadedFor = null; if (st.atr) st.atr.loadedKey = null; }
Object.assign(acts, {
  'off-save': async () => {
    const sc = $('#ofs').value, body = { date: $('#of1').value, date_to: $('#of2').value || '', scope: sc, reason: $('#ofr').value };
    if (sc === 'halaqa') body.halaqa_id = +$('#oft').value; if (sc === 'student') body.student_id = +$('#oft').value;
    try { const r = await api('att_off_save', body); closeModal(); offRefresh(); toast('تم حفظ الإجازة ✔'); render(); } catch (e) { toast(e.message); }
  },
  'off-del': async (id, el) => { if (!confirmDel('حذف هذه الإجازة؟')) return; try { await api('att_off_delete', { grp: el.dataset.grp, date: el.dataset.date }); closeModal(); offRefresh(); toast('تم الحذف'); render(); } catch (e) { toast(e.message); } },
});
document.addEventListener('change', e => {
  const t = e.target; if (t.id !== 'ofs') return; const sel = $('#oft'), v = t.value;
  sel.hidden = v === 'all'; sel.innerHTML = v === 'halaqa' ? HQ.list.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('') : v === 'student' ? db.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('') : '';
});
