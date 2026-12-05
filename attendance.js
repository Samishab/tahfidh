/* التحضير (حضور / غياب / تأخر) وكشوف الحلقة: الحضور الأسبوعي، الإنجاز اليومي، التسميع الأسبوعي */

const AD = n => String(n).replace('.', '٫').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const DAYN = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const attGrade = p => p >= 100 ? ['ممتاز', '#9ccf6b'] : p >= 80 ? ['جيد جداً', '#8cc4ee'] : p >= 60 ? ['جيد', '#f5d547'] : ['ضعيف', '#f06a60'];
const ATT = { data: {}, loaded: {} };       // data[date] = [{...}]
const attKey = (a, b) => a + '|' + b;

async function attLoad(from, to, force) {
  const k = attKey(from, to); if (ATT.loaded[k] && !force) return;
  const r = await api('att_get', null, `&from=${from}&to=${to}`);
  for (let d = parse(from); ymd(d) <= to; d = addDays(d, 1)) ATT.data[ymd(d)] = [];
  r.rows.forEach(x => (ATT.data[x.date] = ATT.data[x.date] || []).push(x));
  ATT.loaded[k] = true;
}
// حالة الطالب في يوم: اليوم الذي سمّع فيه (حفظ/مراجعة/قراءة) يُعدّ حضوراً ولو لم يُحضَّر
function attDay(sid, date, rows) {
  const rs = (rows || ATT.data[date] || []).filter(x => x.studentId === sid && x.date === date);
  if (rs.some(x => x.status !== 'absent')) return rs.every(x => x.status === 'present') ? 'present' : 'late';
  if (db.records.some(r => r.studentId === sid && r.date === date)) return 'present';
  return rs.length ? 'absent' : '';
}
const attRows = (date, ses) => (ATT.data[date] || []).filter(x => x.session === (ses || ''));
const attSessions = () => [...new Set(Object.values(ATT.data).flat().map(x => x.session).filter(Boolean))];
const attGroups = () => [...new Set(db.students.map(s => s.group).filter(Boolean))];
const attStudents = g => db.students.filter(s => !g || s.group === g);
// اسم الحلقة في رأس الكشف: المجموعة المختارة، وإلا مدرسة الطلاب المعروضين (لا أول مدرسة في القائمة)
const orgName = g => {
  if (g) return g;
  const sc = id => (db.schools.find(x => x.id === +id) || (db.school && db.school.id === +id ? db.school : null) || {}).name;
  if (st.fs && sc(st.fs)) return sc(st.fs);                       // المدرسة المختارة في التصفية (حتى لو لا طلاب فيها)
  const ids = [...new Set(attStudents('').map(s => s.school_id))];
  if (ids.length === 1 && sc(ids[0])) return sc(ids[0]);
  if (!ids.length) return (db.school && db.school.name) || (db.schools.length === 1 ? db.schools[0].name : 'الحلقة');
  return 'الحلقات';
};

/* ---------- شاشة التحضير ---------- */
function attBlank(s) { return { studentId: s.id, status: 'present', arrive: '', leave: '', lesson: 1, review: 1, disc: 1, score: '', note: '' }; }
function attInit() {
  const a = st.att = st.att || {}; a.date = a.date || today(); a.ses = a.ses ?? ''; a.g = a.g ?? '';
  const ex = Object.fromEntries(attRows(a.date, a.ses).map(x => [x.studentId, x]));
  a.rows = Object.fromEntries(attStudents(a.g).map(s => [s.id, ex[s.id] ? { ...attBlank(s), ...ex[s.id], score: ex[s.id].score ?? '' } : attBlank(s)]));
  a.saved = attRows(a.date, a.ses).length > 0; a.ready = true;
}
function viewAttendance() {
  const a = st.att = st.att || {}; a.date = a.date || today();
  if (!a.ready || a.loadedFor !== a.date) {
    if (!a.loading) { a.loading = true; attLoad(ymd(addDays(parse(a.date), -30)), a.date).then(() => { a.loading = false; a.loadedFor = a.date; attInit(); if (st.view === 'attendance') render(); }).catch(e => { a.loading = false; toast(e.message); }); }
    return `<div class="card">${empty('⏳', 'جارٍ تحميل التحضير...')}</div>`;
  }
  const list = attStudents(a.g), rows = list.map(s => a.rows[s.id]).filter(Boolean);
  const cnt = k => rows.filter(r => r.status === k).length;
  const ses = attSessions();
  return `
  <div class="card att-top">
    <div class="row"><div><label class="f">التاريخ</label><input type="date" data-att="date" value="${a.date}" max="${today()}"></div>
      <div><label class="f">الحصة <span class="hint">(اختياري)</span></label><input data-att="ses" list="attses" maxlength="40" value="${esc(a.ses)}" placeholder="مثال: العصر"><datalist id="attses">${ses.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      ${attGroups().length ? `<div><label class="f">الحلقة</label><select data-att="g"><option value="">الكل</option>${attGroups().map(g => `<option ${a.g === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>` : ''}</div>
    <div class="att-sum"><span class="p">✅ حاضر <b>${cnt('present')}</b></span><span class="l">⏰ متأخر <b>${cnt('late')}</b></span><span class="a">❌ غائب <b>${cnt('absent')}</b></span>
      <button class="btn light sm auto" data-act="att-all">الكل حاضر</button></div>
    ${a.saved ? '<p class="hint" style="margin:6px 0 0">✔ يوجد تحضير محفوظ لهذا اليوم — يمكنك تعديله ثم حفظه.</p>' : ''}
  </div>
  ${rows.length ? `<div class="att-list">${list.map(s => { const r = a.rows[s.id]; if (!r) return '';
    const on = k => r.status === k ? 'on ' + k : '', here = r.status !== 'absent', chk = (f, l) => `<button type="button" class="ac ${r[f] ? 'on' : ''}" data-act="att-chk" data-id="${s.id}" data-f="${f}">${r[f] ? '✔' : '○'} ${l}</button>`;
    return `<div class="att-row ${r.status}" data-sid="${s.id}">
      <div class="att-nm"><b>${esc(s.name)}</b><div class="att-st">
        <button type="button" class="${on('present')}" data-act="att-st" data-id="${s.id}" data-v="present">✅ حاضر</button><button type="button" class="${on('late')}" data-act="att-st" data-id="${s.id}" data-v="late">⏰ متأخر</button><button type="button" class="${on('absent')}" data-act="att-st" data-id="${s.id}" data-v="absent">❌ غائب</button></div></div>
      ${here ? `<div class="att-more"><label>وصل <input type="time" data-ar="arrive" data-sid="${s.id}" value="${r.arrive || ''}"></label><label>انصرف <input type="time" data-ar="leave" data-sid="${s.id}" value="${r.leave || ''}"></label>
        <label>الدرجة <input type="number" data-ar="score" data-sid="${s.id}" min="0" max="100" step="0.5" inputmode="decimal" value="${r.score}" placeholder="—"></label>
        <div class="att-chk">${chk('lesson', 'الدرس')}${chk('review', 'المراجعة')}${chk('disc', 'الانضباط')}</div></div>` : ''}
      <input class="att-note" data-ar="note" data-sid="${s.id}" maxlength="200" value="${esc(r.note)}" placeholder="ملاحظة (اختياري)"></div>`; }).join('')}</div>
  <div class="att-bar noprint"><button class="btn gold" data-act="att-save">💾 حفظ التحضير</button>${a.saved ? '<button class="btn light auto" data-act="att-del" title="حذف تحضير هذا اليوم">🗑</button>' : ''}<button class="btn ghost auto" data-act="nav" data-id="attreports">🗂 الكشوف</button></div>` : `<div class="card">${empty('👥', 'لا يوجد طلاب')}</div>`}`;
}

/* ---------- الكشوف ---------- */
const ATT_TABS = [['week', '✅ الحضور الأسبوعي'], ['day', '📋 الإنجاز اليومي'], ['rec', '📖 التسميع الأسبوعي']];
function viewAttReports() {
  const r = st.atr = st.atr || { tab: 'week', wo: 0, date: today(), ses: '', g: '' };
  const ws = addDays(weekStart(new Date()), r.wo * 7), we = addDays(ws, 6);
  const from = r.tab === 'day' ? r.date : ymd(ws), to = r.tab === 'day' ? r.date : ymd(we);
  if (r.tab !== 'rec' && r.loadedKey !== from + to) {
    if (!r.loading) { r.loading = true; attLoad(from, to).then(() => { r.loading = false; r.loadedKey = from + to; if (st.view === 'attreports') render(); }).catch(e => { r.loading = false; toast(e.message); }); }
    return attReportBar(r, ws, we) + `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`;
  }
  const sheet = r.tab === 'week' ? attWeekSheet(r, ws) : r.tab === 'day' ? attDaySheet(r) : recWeekSheet(r, ws);
  return attReportBar(r, ws, we) + `<div class="rptwrap" id="rptwrap"><div class="rpt att flow" id="rpt" data-w="1123">${sheet}</div></div>`;
}
function attReportBar(r, ws, we) {
  const ses = attSessions();
  return `<div class="card noprint">
    <div class="seg" style="margin-bottom:10px">${ATT_TABS.map(([k, l]) => `<button class="${r.tab === k ? 'on' : ''}" data-act="atr-tab" data-id="${k}">${l}</button>`).join('')}</div>
    ${r.tab === 'day' ? `<div class="row"><div><label class="f">اليوم</label><input type="date" data-atr="date" value="${r.date}" max="${today()}"></div>
      <div><label class="f">الحصة</label><input data-atr="ses" list="attses2" value="${esc(r.ses)}" placeholder="الكل"><datalist id="attses2">${ses.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div></div>`
      : `<div class="nav-period"><button data-act="atr-wk" data-id="-1">›</button><div>${fmtS(ws)} – ${fmtS(we)}<small>${r.wo === 0 ? 'هذا الأسبوع' : r.wo === -1 ? 'الأسبوع الماضي' : 'أسبوع سابق'}</small></div><button data-act="atr-wk" data-id="1" ${r.wo >= 0 ? 'disabled' : ''}>‹</button></div>`}
    ${attGroups().length ? `<div style="margin-top:8px"><select data-atr="g"><option value="">كل الحلقات</option>${attGroups().map(g => `<option ${r.g === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn gold" data-act="print">🖨 طباعة / PDF</button><button class="btn ghost auto" data-act="atr-csv">⬇ Excel</button><button class="btn ghost auto" data-act="nav" data-id="attendance">✅ التحضير</button><button class="btn light auto" data-act="nav" data-id="home">رجوع</button></div>
    <p class="hint" style="margin:8px 0 0">الورقة بحجم A4 أفقي. اختر «حفظ بتنسيق PDF» من نافذة الطباعة.</p></div>`;
}
const sheetHead = (name, title) => `<div class="as-head"><i></i><b>${esc(name)}</b><i></i></div><div class="as-title">${title}</div>`;
const sheetFoot = name => `<div class="as-head foot"><i></i><b>إدارة ${esc(name)}</b><i></i></div>`;
const yn = (ok) => ok ? '<span class="y">✅</span>' : '<span class="n">❌</span>';

function weekDays(ws, hasData) {      // الأحد–الخميس افتراضياً + أي يوم فيه بيانات
  const out = []; for (let i = 0; i < 7; i++) { const d = addDays(ws, i), dow = d.getDay(); if (dow !== 5 && dow !== 6 || hasData(ymd(d))) out.push(d); } return out;
}
function attWeekSheet(r, ws) {
  const list = attStudents(r.g), all = Object.keys(ATT.data).filter(d => d >= ymd(ws) && d <= ymd(addDays(ws, 6)));
  const any = d => list.some(s => attDay(s.id, d) !== '');
  const days = weekDays(ws, any), marked = days.filter(d => any(ymd(d)));
  const cell = (s, d) => { const v = attDay(s.id, ymd(d)); return v === 'present' ? yn(true) : v === 'late' ? '<span class="y">⏰</span>' : v === 'absent' ? yn(false) : '<span class="d">—</span>'; };
  const rows = list.map(s => { const vs = marked.map(d => attDay(s.id, ymd(d))), pr = vs.filter(v => v === 'present' || v === 'late').length, ab = vs.filter(v => v === 'absent').length, tot = pr + ab, pct = tot ? Math.round(pr * 100 / tot) : 0; return { s, pr, ab, pct, g: tot ? attGrade(pct) : ['—', '#eee'] }; });
  return `<div class="as">${sheetHead(orgName(r.g), 'تقرير الحضور والغياب الأسبوعي')}
    <div class="as-per">الفترة: ${DAYN[days[0].getDay()]} ${AD(days[0].getDate())}/${AD(days[0].getMonth() + 1)} إلى ${DAYN[days[days.length - 1].getDay()]} ${AD(days[days.length - 1].getDate())}/${AD(days[days.length - 1].getMonth() + 1)}</div>
    <div class="as-leg"><span>✅ حاضر</span><span>⏰ متأخر</span><span>❌ غائب</span></div>
    ${marked.length ? '' : '<p class="hint" style="text-align:center;margin:6px">لا يوجد تحضير مسجَّل لهذا الأسبوع.</p>'}
    <table class="as-t"><thead><tr><th class="nm">اسم الطالب</th>${days.map(d => `<th>${DAYN[d.getDay()]}<small>${AD(d.getDate())}/${AD(d.getMonth() + 1)}</small></th>`).join('')}<th>الحضور</th><th>الغياب</th><th>النسبة</th><th>التقدير</th></tr></thead>
    <tbody>${rows.map(x => `<tr><td class="nm">${esc(x.s.name)}</td>${days.map(d => `<td>${cell(x.s, d)}</td>`).join('')}<td>${AD(x.pr)}</td><td>${AD(x.ab)}</td><td>٪${AD(x.pct)}</td><td class="gr" style="background:${x.g[1]}">${x.g[0]}</td></tr>`).join('')}</tbody></table>${sheetFoot(orgName(r.g))}</div>`;
}
function attDaySheet(r) {
  const list = attStudents(r.g), rs = (ATT.data[r.date] || []).filter(x => !r.ses || x.session === r.ses), by = Object.fromEntries(rs.map(x => [x.studentId, x]));
  const tm = t => { if (!t) return '—'; const [h, m] = String(t).split(':'); return AD((+h % 12 || 12) + ':' + m); },  hasScore = rs.some(x => x.score !== null);
  const title = `قائمة الحضور والإنجاز اليومي${r.ses ? ' – ' + esc(r.ses) : ''}`;
  return `<div class="as">${sheetHead(orgName(r.g), title)}
    <div class="as-per">${DAYN[parse(r.date).getDay()]} ${AD(parse(r.date).getDate())}/${AD(parse(r.date).getMonth() + 1)}/${AD(parse(r.date).getFullYear())}</div>
    <table class="as-t day"><thead><tr><th class="no"></th><th class="nm">اسم الطالب</th><th>الحضور</th><th>وقت الحضور</th><th>وقت الانصراف</th><th>الدرس</th><th>المراجعة</th><th>الانضباط</th>${hasScore ? '<th>الدرجة</th>' : ''}</tr></thead>
    <tbody>${list.map((s, i) => { const x = by[s.id], dv = attDay(s.id, r.date, rs); if (!x || (x.status === 'absent' && dv === 'present')) return dv === 'present' ? `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td><td>${yn(true)}</td>${'<td>—</td>'.repeat(hasScore ? 6 : 5)}</tr>` : `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td>${'<td class="d">—</td>'.repeat(hasScore ? 7 : 6)}</tr>`;
      const ab = x.status === 'absent', f = v => ab || v === null ? '<span class="d">—</span>' : yn(v);
      return `<tr><td class="no">${i + 1}</td><td class="nm">${esc(s.name)}</td><td>${ab ? yn(false) : x.status === 'late' ? '<span class="y">⏰</span>' : yn(true)}</td><td>${ab ? '—' : tm(x.arrive)}</td><td>${ab ? '—' : tm(x.leave)}</td><td>${f(x.lesson)}</td><td>${f(x.review)}</td><td>${f(x.disc)}</td>${hasScore ? `<td>${x.score === null ? '—' : AD(x.score)}</td>` : ''}</tr>`; }).join('')}</tbody></table>${sheetFoot(orgName(r.g))}</div>`;
}
function recWeekSheet(r, ws) {
  const list = attStudents(r.g), a = ymd(ws), b = ymd(addDays(ws, 6));
  const recs = db.records.filter(x => x.date >= a && x.date <= b && list.some(s => s.id === x.studentId));
  const days = weekDays(ws, d => recs.some(x => x.date === d));
  const rows = list.map(s => {
    const mine = recs.filter(x => x.studentId === s.id), gr = mine.map(x => GP[x.grade]).filter(Boolean), avg = gr.length ? gr.reduce((x, y) => x + y, 0) / gr.length : 0;
    const gName = avg ? GRADES.reduce((p, g) => GP[g] && Math.abs(GP[g] - avg) < Math.abs(GP[p] - avg) ? g : p, GRADES[0]) : '';
    const col = { 'ممتاز': '#9ccf6b', 'جيد جداً': '#8cc4ee', 'جيد': '#f5d547', 'مقبول': '#f6b26b', 'إعادة': '#f06a60' }[gName] || '#eee';
    return { s, mine, ay: mine.reduce((x, y) => x + ayahs(y), 0), pg: mine.reduce((x, y) => x + (y.redo ? 0 : rPages(y)), 0), gName: gName || '—', col };
  });
  return `<div class="as">${sheetHead(orgName(r.g), 'تقرير التسميع الأسبوعي')}
    <div class="as-per">الفترة: ${DAYN[days[0].getDay()]} ${AD(days[0].getDate())}/${AD(days[0].getMonth() + 1)} إلى ${DAYN[days[days.length - 1].getDay()]} ${AD(days[days.length - 1].getDate())}/${AD(days[days.length - 1].getMonth() + 1)}</div>
    <div class="as-leg"><span>✅ سمّع (والرقم عدد الصفحات)</span><span>— لم يسمّع</span></div>
    <table class="as-t"><thead><tr><th class="nm">اسم الطالب</th>${days.map(d => `<th>${DAYN[d.getDay()]}<small>${AD(d.getDate())}/${AD(d.getMonth() + 1)}</small></th>`).join('')}<th>التسميعات</th><th>الآيات</th><th>الصفحات</th><th>التقدير</th></tr></thead>
    <tbody>${rows.map(x => `<tr><td class="nm">${esc(x.s.name)}</td>${days.map(d => { const m = x.mine.filter(y => y.date === ymd(d)); return `<td>${m.length ? `<span class="y">✅</span><small class="pg">${AD(num(m.reduce((p, y) => p + rPages(y), 0)))}</small>` : '<span class="d">—</span>'}</td>`; }).join('')}<td>${AD(x.mine.length)}</td><td>${AD(x.ay)}</td><td>${AD(num(x.pg))}</td><td class="gr" style="background:${x.col}">${x.gName}</td></tr>`).join('')}</tbody></table>${sheetFoot(orgName(r.g))}</div>`;
}

/* ---------- الأحداث ---------- */
Object.assign(acts, {
  'att-st': (id, el) => { const r = st.att.rows[+id]; r.status = el.dataset.v; if (r.status !== 'absent') { if (r.lesson == null) { r.lesson = 1; r.review = 1; r.disc = 1; } } render(); },
  'att-chk': (id, el) => { const r = st.att.rows[+id], f = el.dataset.f; r[f] = r[f] ? 0 : 1; render(); },
  'att-all': () => { Object.values(st.att.rows).forEach(r => { r.status = 'present'; }); render(); },
  'att-save': async () => {
    const a = st.att, rows = Object.values(a.rows).map(r => ({ ...r, score: r.score === '' ? null : r.score }));
    await api('att_save', { date: a.date, session: a.ses, rows });
    ATT.data[a.date] = (ATT.data[a.date] || []).filter(x => x.session !== a.ses).concat(rows.map(r => ({ ...r, date: a.date, session: a.ses, leave: r.leave })));
    ATT.stu = {}; a.saved = true; a.loadedFor = null; toast('تم حفظ التحضير ✔'); render();
  },
  'att-del': async () => { const a = st.att; if (!confirm('حذف تحضير هذا اليوم؟ يبقى محفوظاً في المحذوفات.')) return; await api('att_delete', { date: a.date, session: a.ses }); ATT.data[a.date] = (ATT.data[a.date] || []).filter(x => x.session !== a.ses); a.loadedFor = null; a.ready = false; toast('تم الحذف'); render(); },
  'atr-tab': id => { st.atr.tab = id; render(); },
  'atr-wk': id => { const r = st.atr; r.wo = Math.min(0, r.wo + +id); r.loadedKey = null; render(); },
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset || {};
  if (d.att) { const a = st.att; a[d.att] = t.value; if (d.att === 'date') { a.loadedFor = null; a.ready = false; } else attInit(); render(); }
  if (d.atr) { const r = st.atr; r[d.atr] = t.value; r.loadedKey = null; render(); }
  if (d.ar && st.att && st.att.rows[+d.sid]) st.att.rows[+d.sid][d.ar] = t.value;
});
document.addEventListener('input', e => { const d = e.target.dataset || {}; if (d.ar && st.att && st.att.rows && st.att.rows[+d.sid]) st.att.rows[+d.sid][d.ar] = e.target.value; });

/* ---------- تصدير Excel للكشف المعروض ---------- */
Object.assign(acts, {
  'atr-csv': () => {
    const t = document.querySelector('#rpt .as-t'); if (!t) return toast('لا يوجد كشف معروض');
    const cell = c => c.textContent.trim().replace('✅', 'حاضر').replace('❌', 'غائب').replace('⏰', 'متأخر').replace(/\s+/g, ' ');
    const rows = [...t.rows].map(r => [...r.cells].map(cell));
    const r = st.atr, name = ({ week: 'الحضور-الأسبوعي', day: 'الإنجاز-اليومي-' + r.date, rec: 'التسميع-الأسبوعي' })[r.tab];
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
  const ds = [...all].sort(), V = Object.fromEntries(ds.map(d => [d, attDay(s.id, d, rows)])), cnt = v => ds.filter(d => V[d] === v).length;
  const pr = cnt('present') + cnt('late'), lt = cnt('late'), ab = cnt('absent');
  const pct = ds.length ? Math.round(pr * 100 / ds.length) : 0, g = attGrade(pct);
  const dot = d => { const a = V[d] === 'absent', l = V[d] === 'late'; return `<i class="adot ${a ? 'a' : l ? 'l' : 'p'}" title="${d}">${a ? '✕' : l ? '⏰' : '✓'}</i>`; };
  return `<div class="card"><h3>📅 الحضور <span class="hint">آخر 30 يوماً</span></h3>
    <div class="shd-st" style="grid-template-columns:repeat(4,1fr)"><div><b>${pr}</b><span>حضر</span></div><div><b>${ab}</b><span>غاب</span></div><div><b>${lt}</b><span>تأخر</span></div><div><b style="font-size:16px;color:#111;background:${g[1]};border-radius:8px;display:block;margin:0 4px">${pct}٪ ${g[0]}</b><span>النسبة</span></div></div>
    <div class="adots">${ds.slice(-30).map(dot).join('')}</div></div>`;
}
