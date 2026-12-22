/* صفحة الإعدادات: بطاقات مجمّعة يفتح كلٌّ منها قسمه — وقسم «رواياتي» ورئيسية المتابعة */

const myUser = () => userById(db.me.id) || db.me;
// الروايات التي يُقرئ بها المستخدم (حفص أساس دائماً). null في القائمة مع تفعيل القراءات القديم = الكل
const userRiwayat = u => u.qiraatList ? ['hafs', ...u.qiraatList.filter(k => k !== 'hafs')] : (u.qiraat ? ALL20.slice() : ['hafs']);

function setTile(act, id, ico, title, sub, badge) {
  return `<button class="stile" data-act="${act}" data-id="${id}"><span class="ic">${ico}${badge ? `<em class="bdg">${badge}</em>` : ''}</span><b>${title}</b><small>${sub}</small></button>`;
}
const setGroup = (title, tiles) => tiles.filter(Boolean).length ? `<h3 class="sg-h">${title}</h3><div class="sgrid">${tiles.filter(Boolean).join('')}</div>` : '';

function settingsHub() {
  const r = role(), sec = (k, ico, t, sub, badge) => setTile('set-open', k, ico, t, sub, badge);
  const cnt = role => db.users.filter(u => u.role === role).length;
  const me = `<div class="card shd"><div class="shd-id"><div class="avatar">${initial(db.me.name)}</div><div class="t"><b>${esc(db.me.name)}</b><small>${ROLE_AR[r]}${db.me.solo ? ' • معلم مستقل' : ''} • <span dir="ltr">${esc(db.me.username)}</span></small></div></div></div>`;
  let groups = '';
  if (isAdmin()) {
    groups += setGroup('📊 المتابعة', [sec('overview', '📊', 'نظرة عامة', 'أرقام المنصة'), sec('requests', '📨', 'طلبات التسجيل', 'مراجعة وموافقة', db.requests.length), sec('inbox', '💬', 'الرسائل الواردة', 'اقتراحات وتواصل')]);
    groups += setGroup('🏫 المدارس والحسابات', [sec('schools', '🏫', 'المدارس', 'إضافة وتعديل'), sec('solo', '🧑‍🏫', 'المعلمون المستقلون', 'حلقاتهم'), sec('school_admin', '👔', 'مدراء المدارس', cnt('school_admin') + ' حساب'), sec('teacher', '👨‍🏫', 'المعلمون', cnt('teacher') + ' معلم'), sec('parent', '👪', 'أولياء الأمور', cnt('parent') + ' حساب'), sec('admin', '🛡', 'مدراء النظام', '')]);
    groups += setGroup('⚙️ المنصة', [sec('auth', '🔐', 'الدخول والرموز', 'البريد والبوابات'), sec('platform', '⚙️', 'إعدادات المنصة', 'الاسم والإعلانات'), sec('audit', '🧾', 'السجل والنسخ', 'والمحذوفات'), sec('aff', '🤝', 'الشركاء والإحالة', 'عمولات المسوّقين')]);
  } else if (r === 'school_admin') {
    groups += setGroup(db.me.solo ? '🕌 حلقتي' : '🏫 مدرستي', [
      sec('myschool', '🕌', db.me.solo ? 'بيانات الحلقة' : 'بيانات المدرسة', 'الاسم والشعار'),
      !db.me.solo && sec('teacher', '👨‍🏫', 'المعلمون', cnt('teacher') + ' معلم ورواياتهم'),
      sec('parent', '👪', 'أولياء الأمور', cnt('parent') + ' حساب'),
      sec('halaqat', '🕌', 'الطلاب والحلقات', 'إنشاء الحلقات ونسب الطلاب'), sec('attcfg', '⚙️', 'إعدادات التحضير', 'الأيام والتقديرات'), sec('mysub', '💳', 'اشتراكي', 'الباقة والاستخدام والترقية'),
      setTile('nav', 'attendance', '✅', 'التحضير', 'حضور وغياب الطلاب'), setTile('nav', 'attreports', '🗂', 'كشوف الحلقة', 'حضور وتسميع للطباعة'),
      !db.me.solo && sec('requests', '📨', 'طلبات التسجيل', 'مراجعة وموافقة', db.requests.length),
      setTile('chat-cfg', '', '💬', 'صلاحيات المراسلة', 'من يراسل من')]);
  }
  if (staff()) {
    const n = userRiwayat(myUser()).filter(k => ALL20.includes(k)).length, pend = IJ.list.filter(i => i.status === 'pending').length;
    groups += setGroup('📜 الإقراء والإجازات', [
      sec('riwayat', '📚', 'رواياتي', n + ' رواية أُقرئ بها'),
      setTile('ij-tpls', '', '🖋', 'نماذج الإجازة', 'النصوص والأسانيد والختم'),
      sec('ijlist', '📜', 'الإجازات الصادرة', pend ? pend + ' بانتظار الاعتماد' : IJ.list.length + ' إجازة', pend)]);
  }
  if (!isAdmin()) groups += setGroup('🤝 التسويق بالعمولة', [sec('myaff', '💰', 'التسويق بالعمولة', 'رابطك وعملاؤك وعمولاتك')]);
  groups += setGroup('👤 حسابي', [sec('profile', '🔑', 'الملف الشخصي', 'البريد وكلمة المرور'), setTile('feedback', '', '💬', 'تواصل واقتراحات', 'رأيك يهمنا'), setTile('logout', '', '🚪', 'تسجيل الخروج', '')]);
  return me + groups;
}

function profileSection() {
  const html = accountView(), box = document.createElement('div'); box.innerHTML = html;
  return [...box.children].filter(c => c.querySelector('#emform,#emcode,#pwform')).map(c => c.outerHTML).join('');
}

/* ---------- رواياتي ---------- */
function riwayatBox(u, editable) {
  const have = new Set(userRiwayat(u));
  return `<form id="rwform" class="gap" data-uid="${u.id}">
    <div class="qgrid">${QURRA.map(([, qn, rs]) => `<div class="qc"><b>${qn}</b><div>${rs.map(r => `<label class="rwchip"><input type="checkbox" name="rw" value="${r[0]}" ${have.has(r[0]) ? 'checked' : ''} ${r[0] === 'hafs' || !editable ? 'disabled' : ''}><span>${r[1]}</span></label>`).join('')}</div></div>`).join('')}</div>
    ${editable ? '<button class="btn gold">💾 حفظ الروايات</button>' : '<p class="hint" style="margin:0">تحديد رواياتك من صلاحية مدير المدرسة.</p>'}</form>`;
}
function riwayatSection() {
  const u = myUser(), can = isMgr();
  return `<div class="card"><h3>📚 الروايات التي أُقرئ بها</h3><p class="hint" style="margin:0 0 10px">حفص عن عاصم هو الأساس. اختر ما أُجزت فيه، ومنه تُسجَّل ختمات طلابك. إزالة رواية توقف التسجيل الجديد فقط، ولا تمس تسميعاً ولا إجازة سابقة، ولا تُزال رواية لطالب فيها ختمة جارية.</p>${riwayatBox(u, can)}</div>`;
}
function ijListSection() {
  const list = IJ.list.slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
  return `<div class="card"><h3>📜 الإجازات الصادرة (${list.length})</h3>${list.length ? `<div class="tiles">${list.map(i => `<div class="tile plat" data-act="ij-open" data-id="${i.id}"><span>📜</span><div><b>${esc(i.student)}</b><small>${esc(i.title)} • ${esc(i.date)}${i.status === 'pending' ? ' • ⏳ بانتظار الاعتماد' : ''}</small></div></div>`).join('')}</div>` : empty('📜', 'لا توجد إجازات صادرة. تُصدر من صفحة الطالب الحافظ.')}</div>`;
}

const SEC_TITLES = { subs: 'الاشتراكات والمدفوعات', aff: 'الشركاء والإحالة', mysub: 'اشتراكي', myaff: 'التسويق بالعمولة', riwayat: 'رواياتي', ijlist: 'الإجازات الصادرة', profile: 'الملف الشخصي', myschool: 'بيانات الحلقة', teacher: 'المعلمون', parent: 'أولياء الأمور', requests: 'طلبات التسجيل', overview: 'نظرة عامة', inbox: 'الرسائل الواردة', schools: 'المدارس', solo: 'المعلمون المستقلون', school_admin: 'مدراء المدارس', admin: 'مدراء النظام', auth: 'الدخول والرموز', platform: 'إعدادات المنصة', audit: 'السجل والنسخ', halaqat: 'الطلاب والحلقات', attcfg: 'إعدادات التحضير' };
const OWN_SECS = ['riwayat', 'ijlist', 'profile', 'myaff'];

function secBody(k) {
  return k === 'riwayat' ? riwayatSection() : k === 'ijlist' ? ijListSection() : k === 'profile' ? profileSection() : k === 'halaqat' ? halaqatSection() : k === 'attcfg' ? attCfgSection() : k === 'mysub' ? mySubSection() : k === 'myaff' ? myAffSection() : manageSection();
}
function viewSettingsHub() {
  if (staff()) ijLoad();
  st.shell = !isAdmin();
  if (matchMedia('(min-width:960px)').matches) return admShell();
  const k = st.sec;
  if (!k || (!OWN_SECS.includes(k) && !isMgr())) return settingsHub();
  return `<div class="sec-h"><button class="btn light sm auto" data-act="set-open" data-id="">→ الإعدادات</button><b>${SEC_TITLES[k] || ''}</b></div><div class="adm" style="--ph:${navHue(k)}">${secBody(k)}</div>`;
}

/* ---------- متابعة طلاب اليوم (الرئيسية) ---------- */
function todayCard() {
  if (!db.students.length) return '';
  const t0 = parse(today());
  if (!ATT.todayLoaded) { ATT.todayLoaded = 1; attLoad(today(), today()).then(() => { if (st.view === 'home') render(); }).catch(() => { }); }
  const att = Object.fromEntries((ATT.data[today()] || []).map(x => [x.studentId, x]));
  const dayV = s => attDay(s.id, today());
  const rows = db.students.map(s => {
    const last = db.records.filter(r => r.studentId === s.id).map(r => r.date).sort().pop() || '';
    return { s, last, days: last ? Math.round((t0 - parse(last)) / 864e5) : null };
  }).sort((a, b) => (a.days === 0) - (b.days === 0) || (b.days ?? 9999) - (a.days ?? 9999));
  const done = rows.filter(r => r.days === 0).length, absN = db.students.filter(s => dayV(s) === 'absent').length;
  return `<div class="card"><h3>🗓 طلاب اليوم <span class="hint">سمّع ${done} من ${rows.length}${absN ? ' • غائب ' + absN : ''}</span></h3><div class="tiles cmp">${rows.slice(0, 200).map(({ s, days }) => `<div class="tile ${(days === null || days > 7) && dayV(s) !== 'absent' ? 'late' : ''}" data-act="open-student" data-id="${s.id}">
    <span>${dayV(s) === 'absent' ? '🚫' : days === 0 ? '✅' : days === null || days > 7 ? '⚠️' : '⏳'}</span><div><b>${esc(s.name)}</b><small>${dayV(s) === 'absent' ? 'غائب اليوم • ' : dayV(s) === 'late' ? 'متأخر اليوم • ' : dayV(s) === 'present' ? 'حاضر • ' : ''}${days === 0 ? 'سمّع اليوم' : days === null ? 'لم يُسمَّع له بعد' : days > 7 ? 'منقطع منذ ' + days + ' يوماً' : 'آخر تسميع قبل ' + days + ' يوم'}</small></div>
    <button class="btn ${days === 0 ? 'light' : 'gold'} sm auto" data-act="quick" data-id="${s.id}" title="تسميع جديد">＋</button></div>`).join('')}</div></div>`;
}

Object.assign(acts, {
  'aff-join': async () => { try { await api('aff_join', {}); toast('وصل طلبك ✔'); AFF.d = null; affLoad(true); } catch (e) { toast(e.message); } },
  'aff-copy': async (id) => { try { await navigator.clipboard.writeText(id); toast('تم النسخ ✔'); } catch { prompt('انسخ:', id); } },
  'set-open': id => {
    st.sec = id || null;
    if (id && !OWN_SECS.includes(id)) st.mt = id;
    if (id === 'riwayat' || id === 'ijlist') ijLoad(true);
    render(); window.scrollTo(0, 0);
  },
  'rw-user': id => { const u = userById(+id); if (u) modal(`<h2>📚 روايات ${esc(u.name)}</h2>${riwayatBox(u, true)}<button type="button" class="btn light block" data-act="close" style="margin-top:8px">إغلاق</button>`); },
});

document.addEventListener('submit', async e => {
  const f = e.target; if (f.id !== 'rwform') return;
  e.preventDefault(); e.stopPropagation();
  try {
    const r = await api('set_riwayat', { userId: +f.dataset.uid, list: [...f.querySelectorAll('[name=rw]:checked')].map(i => i.value) });
    const u = userById(r.user.id); if (u) Object.assign(u, r.user);
    if (r.user.id === db.me.id) Object.assign(db.me, { qiraat: r.user.qiraat, qiraatList: r.user.qiraatList });
    closeModal(); render(); toast('تم حفظ الروايات ✔');
  } catch (err) { toast(err.message || 'تعذر الحفظ'); }
});

/* قرص متابعة اليوم في الرئيسية؛ الضغط عليه يفتح كروت الطلاب */
function todayDonut() {
  if (!db.students.length) return '';
  if (!ATT.todayLoaded) { ATT.todayLoaded = 1; attLoad(today(), today()).then(() => { if (st.view === 'home' || st.view === 'today') render(); }).catch(() => { }); }
  const rec = new Set(db.records.filter(r => r.date === today()).map(r => r.studentId));
  const n = db.students.length, done = db.students.filter(s => rec.has(s.id)).length, ab = db.students.filter(s => !rec.has(s.id) && attDay(s.id, today()) === 'absent').length, rest = n - done - ab;
  const seg = [[done, '#2e9b6a', 'سمّع'], [ab, '#e5594f', 'غائب'], [rest, '#d8ddd9', 'لم يسمّع']], R = 15.9155; let off = 25;
  const arcs = seg.filter(x => x[0]).map(([v, c]) => { const p = v * 100 / n, o = `<circle r="${R}" cx="21" cy="21" fill="none" stroke="${c}" stroke-width="6" stroke-dasharray="${p.toFixed(2)} ${(100 - p).toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>`; off -= p; return o; }).join('');
  return `<div class="card donutc" data-act="nav" data-id="today" style="cursor:pointer"><h3>🗓 طلاب اليوم <span class="more">عرض الكروت ›</span></h3>
    <div class="dn"><svg viewBox="0 0 42 42" width="96" height="96"><circle r="${R}" cx="21" cy="21" fill="none" stroke="#eef1ee" stroke-width="6"/>${arcs}<text x="21" y="22.6" text-anchor="middle" font-size="8" font-weight="800" fill="#1b5e3b">${AD(done)}/${AD(n)}</text></svg>
    <div class="dl">${seg.map(([v, c, l]) => `<span class="pill" style="background:${c}" title="${l}">${AD(v)}</span>`).join('')}</div></div></div>`;
}
function viewToday() {
  return `<div class="sec-h"><button class="btn light sm auto" data-act="nav" data-id="home">→ الرئيسية</button><b>طلاب اليوم</b></div>${todayCard()}`;
}

/* ---------- اشتراكي ---------- */
const SUB = { d: null, loading: false, per: 'month' };
function subLoad(force) {
  if ((SUB.d && !force) || SUB.loading) return; SUB.loading = true;
  api('sub_status').then(r => { SUB.d = r; SUB.loading = false; render(); }).catch(e => { SUB.loading = false; SUB.d = { error: e.message }; render(); });
}
/* ---- طلب كفالة الحلقة + تنبيه قرب الانتهاء ---- */
const SPN = { d: null, loading: false };
function spLoad(force) { if ((SPN.d && !force) || SPN.loading) return; SPN.loading = true; api('sponsor_my').then(r => { SPN.d = r; SPN.loading = false; render(); }).catch(() => { SPN.loading = false; SPN.d = { off: true }; }); }
const SPN_ST = { pending: '⏳ بانتظار اعتماد الإدارة', open: '✅ ظاهرة للكفلاء الآن', funded: '💝 تمت كفالتها', hidden: '🙈 غير ظاهرة حالياً' };
function sponsorCard(d) {
  if (d.plan !== 'free') return ''; spLoad(); const x = SPN.d; if (!x || x.off || !x.enabled) return '';
  const r = x.req, fd = n => AD(n);
  return `<div class="card"><h3>🤝 طلب كفالة الاشتراك</h3>
    <p class="hint" style="margin:0 0 8px">إن كانت حلقتكم تحتاج دعماً، سجّلوها هنا ليظهر طلبكم لمن يرغب بكفالة اشتراككم في المنصة. الكفالة تغطي <b>اشتراك المنصة فقط</b>، ولا تُحوَّل أي أموال إليكم، ولا يظهر للكافل بريدكم ولا جوالكم.</p>
    ${r ? `<div class="info" style="margin-bottom:8px">حالة طلبكم: <b>${SPN_ST[r.status] || r.status}</b></div>` : ''}
    <form id="sp_form" class="gap">
      <div><label class="f">الدولة</label><select name="country">${ccOptions(x.country || '')}</select></div>
      <div><label class="f">الباقة المطلوبة</label><select name="plan">${['teacher', 'school'].map(k => `<option value="${k}" ${r && r.plan === k ? 'selected' : ''}>${esc(d.plans[k].name)} — ${fd(d.plans[k].price_month)} ${d.currency || '$'} / شهر${k === 'teacher' ? '' : ''}</option>`).join('')}</select></div>
      <div><label class="f">نبذة تظهر للكافل <span class="hint">(اختياري — لا تكتب بريداً ولا جوالاً)</span></label><textarea name="about" maxlength="400" rows="3" placeholder="مثال: حلقة لتحفيظ الأطفال، عدد طلابها ...">${esc(r ? r.about : '')}</textarea></div>
      <button class="btn block gold">${r ? 'تحديث الطلب' : 'تسجيل طلب الكفالة'}</button>
      ${r ? '<button type="button" class="btn light block" data-act="sp-cancel">إلغاء الطلب</button>' : ''}
    </form></div>`;
}
document.addEventListener('submit', async e => { const f = e.target; if (f.id !== 'sp_form') return; e.preventDefault(); try { await api('sponsor_request', { country: f.elements.country.value, plan: f.elements.plan.value, about: f.elements.about.value }); toast('وصل طلبك، وسيظهر بعد اعتماد الإدارة ✔'); SPN.d = null; await refresh(); render(); } catch (er) { toast(er.message); } });
Object.assign(acts, { 'sp-cancel': async () => { if (!confirm('إلغاء طلب الكفالة؟')) return; try { await api('sponsor_request', { cancel: 1 }); SPN.d = null; render(); } catch (er) { toast(er.message); } } });
/* تنبيه في الرئيسية عند اقتراب انتهاء الاشتراك (٧ أيام فأقل) */
function subSoonBanner() {
  if (!db.me || db.me.role !== 'school_admin' || typeof subLoad !== 'function') return ''; subLoad(); const d = SUB.d, s = d && d.sub;
  if (!s || !s.ends_at || d.plan === 'free') return '';
  const left = Math.ceil((new Date(s.ends_at + 'T23:59:59') - new Date()) / 864e5); if (left > 7 || left < 0) return '';
  return `<div class="card" data-act="upgrade" style="cursor:pointer;border:1.5px solid #d9822b;background:#fff8ec"><b>⏳ ينتهي اشتراك «${esc(d.plan_name)}» ${left <= 0 ? 'اليوم' : 'خلال ' + AD(left) + (left === 1 ? ' يوم' : ' أيام')}</b><div class="hint">اضغط للتجديد من «اشتراكي». بياناتك محفوظة في كل الأحوال.</div></div>`;
}
function mySubSection() {
  subLoad(); const d = SUB.d; if (!d) return `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`; if (d.error) return `<div class="card"><div class="info err">${esc(d.error)}</div></div>`;
  const NA = { students: 'الطلاب', halaqat: 'الحلقات', teachers: 'المعلمون' }, fd = x => x ? AD(x) : '—';
  const bar = k => { const l = d.limits[k], u = d.usage[k]; if (l === null) return `<div class="hint">${NA[k]}: ${AD(u)} (غير محدود)</div>`; const p = l ? Math.min(100, Math.round(u * 100 / l)) : (u ? 100 : 0);
    return `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><span>${NA[k]}</span><b>${AD(u)} من ${AD(l)}</b></div><div style="height:8px;background:#e8efe9;border-radius:6px"><i style="display:block;height:8px;width:${p}%;border-radius:6px;background:${u > l ? '#d9822b' : '#2f7d4f'}"></i></div></div>`; };
  const s = d.sub, em = (db.me && db.me.email) || '', link = (pl, per) => { const u = d.pay_links[pl] && d.pay_links[pl][per]; return u ? u + (u.includes('?') ? '&' : '?') + 'email=' + encodeURIComponent(em) : ''; };
  const st0 = !s ? 'مجانية' : s.status === 'grace' ? `في مهلة السماح حتى ${fd(s.grace_until)}` : s.status === 'trial' ? 'تجربة' : 'فعّالة';
  return `
  <div class="card"><h3>💳 باقتي: ${esc(d.plan_name)}</h3>
    <p class="hint" style="margin:0 0 6px">الحالة: <b>${st0}</b>${s && s.ends_at ? ` — ${s.status === 'active' ? 'تجديدها/انتهاؤها' : 'تنتهي'} في ${fd(s.ends_at)}` : ''}</p>
    ${['students', 'halaqat', 'teachers'].map(bar).join('')}
    ${!d.enforced && d.plan !== 'enterprise' ? `<p class="hint" style="margin:8px 0 0">ℹ️ حدود الباقات تُطبَّق فعلياً بدءاً من ${fd(d.enforce_from)}؛ قبل ذلك لا يُمنع شيء، ولن تُحذف بياناتك في أي حال.</p>` : ''}
    ${d.over.length ? `<div class="info" style="margin-top:8px">استخدامك يتجاوز حدود باقتك الحالية. ${d.enforced ? 'لا يمكن الإضافة حتى تُرقّي الباقة' : 'سيبدأ تطبيق الحدود بعد ' + fd(d.enforce_from)}، وبياناتك كلها محفوظة.</div>` : ''}</div>
  ${sponsorCard(d)}
  <div class="card"><h3>⬆️ الترقية</h3>
    ${['teacher', 'school'].some(k => ['free', 'teacher', 'school', 'enterprise'].indexOf(k) > ['free', 'teacher', 'school', 'enterprise'].indexOf(d.plan)) ? `<div class="seg"><button class="${SUB.per === 'month' ? 'on' : ''}" data-act="sub-per" data-id="month">شهري</button><button class="${SUB.per === 'year' ? 'on' : ''}" data-act="sub-per" data-id="year">سنوي (شهران مجاناً)</button></div>` : ''}
    ${(() => { const ORD = ['free', 'teacher', 'school', 'enterprise'], cur0 = ORD.indexOf(d.plan); return ['teacher', 'school'].filter(k => ORD.indexOf(k) > cur0).length ? '' : '<div class="info" style="margin-top:10px">🎉 أنت على أعلى باقة متاحة، ولا توجد ترقية أعلى منها.' + (s && s.source !== 'hotmart' ? ' (الباقة ممنوحة من الإدارة)' : '') + '</div>'; })()}
    ${['teacher', 'school'].filter(k => ['free', 'teacher', 'school', 'enterprise'].indexOf(k) > ['free', 'teacher', 'school', 'enterprise'].indexOf(d.plan)).map(k => { const p = d.plans[k], pr = SUB.per === 'year' ? p.price_year : p.price_month, url = link(k, SUB.per), cur = d.plan === k;
      return `<div style="border:1px solid #dfe8e1;border-radius:12px;padding:10px;margin-top:10px"><b>${esc(p.name)}</b> — ${AD(pr)} ${d.currency || '$'} / ${SUB.per === 'year' ? 'سنة' : 'شهر'}
        <div class="hint">${AD(p.limits.halaqat)} حلقات • ${AD(p.limits.students)} طالباً${p.limits.teachers ? ' • ' + AD(p.limits.teachers) + ' معلمين' : ''}</div>
        ${cur ? '<div class="hint">باقتك الحالية ✔</div>' : url ? `<a class="btn block gold" style="margin-top:8px" href="${esc(url)}" target="_blank" rel="noopener">اشترك في «${esc(p.name)}»</a>` : '<div class="hint">الرابط غير متاح</div>'}</div>`; }).join('')}
    ${d.ref_set ? '<p class="hint">✔ تم ربط كود إحالة.</p>' : `<form id="sub_ref" class="gap" style="margin-top:10px"><label class="f">لديك كود إحالة؟</label><div class="row"><input name="code" maxlength="20" dir="ltr" placeholder="XXXXXX" style="text-transform:uppercase"><button class="btn auto">تطبيق</button></div></form>`}<p class="hint" style="margin:10px 0 0">الدفع عبر Hotmart (بطاقة، PayPal، Apple Pay، Google Pay). استخدم نفس بريد حسابك (${esc(em) || 'بريدك'}) عند الدفع ليُفعَّل الاشتراك تلقائياً. بياناتك لا تُحذف أبداً عند انتهاء الاشتراك.</p></div>`;
}

document.addEventListener('submit', async e => { const f = e.target; if (f.id !== 'sub_ref') return; e.preventDefault(); try { await api('ref_apply', { code: f.elements.code.value }); toast('تم ربط الكود ✔'); SUB.d = null; render(); } catch (er) { toast(er.message); } });

/* ---------- لوحة المدير على سطح المكتب: قائمة جانبية مصنّفة وملوّنة (بنمط Keepnova) ---------- */
const ADM_NAV = [
  ['العمل اليومي', '#1d4ed8', [['overview', '📊', 'نظرة عامة'], ['requests', '📨', 'طلبات التسجيل'], ['inbox', '💬', 'الرسائل والاقتراحات']]],
  ['العملاء', '#0f766e', [['schools', '🏫', 'المدارس'], ['solo', '🧑‍🏫', 'المعلمون المستقلون'], ['school_admin', '👔', 'مدراء المدارس'], ['teacher', '👨‍🏫', 'المعلمون'], ['parent', '👪', 'أولياء الأمور'], ['admin', '🛡', 'مدراء النظام']]],
  ['المبيعات', '#b45309', [['subs', '💳', 'الاشتراكات والمدفوعات'], ['aff', '🤝', 'الشركاء والعمولات']]],
  ['الإعدادات', '#475569', [['auth', '🔐', 'الدخول والرموز'], ['platform', '⚙️', 'المنصة والدفع'], ['audit', '🧾', 'السجل والنسخ']]]];
/* قائمة جانبية لكل دور: [عنوان المجموعة، لونها، [[id، أيقونة، عنوان، (فعل مباشر)]]] */
function navFor() {
  if (isAdmin()) return ADM_NAV;
  const r = role(), solo = db.me.solo, G = [];
  if (r === 'school_admin') {
    G.push([solo ? 'حلقتي' : 'مدرستي', '#0f766e', [['myschool', '🕌', solo ? 'بيانات الحلقة' : 'بيانات المدرسة'], !solo && ['teacher', '👨‍🏫', 'المعلمون'], ['parent', '👪', 'أولياء الأمور'], ['halaqat', '🕌', 'الطلاب والحلقات'], ['attcfg', '⚙️', 'إعدادات التحضير'], !solo && ['requests', '📨', 'طلبات التسجيل']].filter(Boolean)]);
  }
  if (staff()) G.push(['العمل اليومي', '#1d4ed8', [['attendance', '✅', 'التحضير', 'nav'], ['attreports', '🗂', 'كشوف الحلقة', 'nav']].concat(r === 'school_admin' ? [['', '💬', 'صلاحيات المراسلة', 'chat-cfg']] : [])]);
  if (staff()) G.push(['الإقراء والإجازات', '#7c3aed', [['riwayat', '📚', 'رواياتي'], ['ijlist', '📜', 'الإجازات الصادرة'], ['', '🖋', 'نماذج الإجازة', 'ij-tpls']]]);
  G.push(['المبيعات', '#b45309', [r === 'school_admin' && ['mysub', '💳', 'اشتراكي'], ['myaff', '💰', 'التسويق بالعمولة']].filter(Boolean)]);
  G.push(['حسابي', '#475569', [['profile', '🔑', 'الملف الشخصي'], ['', '💬', 'تواصل واقتراحات', 'feedback'], ['', '🚪', 'تسجيل الخروج', 'logout']]]);
  return G;
}
const navHue = k => { const g = navFor().find(x => x[2].some(i => i[0] === k)); return g ? g[1] : '#475569'; };
function admShell() {
  const nav = navFor(), first = nav.flatMap(g => g[2]).find(i => i[0] && !i[3]);
  if (isAdmin()) { if (!st.sec || OWN_SECS.includes(st.sec)) { st.sec = 'overview'; st.mt = 'overview'; } }
  else if (!st.sec || !nav.some(g => g[2].some(i => i[0] === st.sec && !i[3]))) { st.sec = first[0]; st.mt = first[0]; }
  const k = st.sec, hue = navHue(k);
  const side = nav.map(([t, col, items]) => `<div class="asg" style="--g:${col}"><div class="asg-h">${t}</div><div class="asg-i">${items.map(([id, ic, l, act]) => act ? `<button data-act="${act}" data-id="${id}">${ic} ${l}</button>` : `<button class="${k === id ? 'on' : ''}" data-act="set-open" data-id="${id}">${ic} ${l}</button>`).join('')}</div></div>`).join('');
  return `<div class="admshell"><aside>${side}</aside><section class="adm" style="--ph:${hue}">${isAdmin() ? manageSection() : secBody(k)}</section></div>`;
}

/* ---------- التسويق بالعمولة (لكل مستخدم) ---------- */
const AFF = { d: null, loading: false };
function affLoad(force) {
  if ((AFF.d && !force) || AFF.loading) return; AFF.loading = true;
  api('aff_me').then(r => { AFF.d = r; AFF.loading = false; render(); }).catch(e => { AFF.loading = false; AFF.d = { error: e.message }; render(); });
}
const usd = n => '$' + AD((+n || 0).toFixed(2).replace(/\.00$/, ''));
function myAffSection() {
  affLoad(); const d = AFF.d; if (!d) return `<div class="card">${empty('⏳', 'جارٍ التحميل...')}</div>`; if (d.error) return `<div class="card"><div class="info err">${esc(d.error)}</div></div>`;
  const t = d.terms, terms = `<div class="card"><h3>📋 شروط البرنامج</h3><ul class="ab-ul"><li>عمولتك <b>${AD(t.rate)}%</b> من قيمة أول اشتراك مدفوع للمدرسة التي تحيلها، بحدٍّ أقصى <b>${usd(t.cap_usd)}</b> للعملية.</li><li>العمولة على أول دفعة فقط لكل مدرسة، ولا تتكرر مع التجديد.</li><li>تصير العمولة مستحقة بعد <b>${AD(t.hold)}</b> يوماً من الدفع (مدة الاسترداد)، وتُلغى إن استُرد المبلغ.</li><li>لا تُحتسب العمولة إن اشترك صاحب الرابط بنفسه أو كان من مدرستك.</li><li>تُحوَّل المستحقات من الإدارة، وتتواصل معك عبر بياناتك المسجلة.</li></ul></div>`;
  if (d.state === 'none') return `<div class="card"><h3>💰 التسويق بالعمولة</h3><p style="margin:0 0 10px;line-height:1.9">انشر رابطك الخاص بين المدارس والمعلمين، واكسب عمولة عن كل مدرسة تشترك عن طريقك.</p><button class="btn gold block" data-act="aff-join">🚀 اطلب الانضمام للبرنامج</button></div>` + terms;
  if (d.state === 'pending') return `<div class="card"><h3>⏳ طلبك قيد المراجعة</h3><p style="margin:0;line-height:1.9">وصل طلب انضمامك، وستُفعَّل نافذتك بعد موافقة الإدارة، وسيظهر هنا رابطك الخاص.</p></div>` + terms;
  const link = location.origin + '/?ref=' + d.code, S = d.sum, stl = { pending: 'قيد الانتظار', payable: 'مستحقة', paid: 'مدفوعة', void: 'ملغاة' };
  return `<div class="card"><h3>🔗 رابطك الخاص</h3><div class="info" style="text-align:start"><b dir="ltr" style="word-break:break-all;user-select:all">${esc(link)}</b></div>
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn gold auto" data-act="aff-copy" data-id="${esc(link)}">📋 نسخ الرابط</button><button class="btn light auto" data-act="aff-copy" data-id="${esc(d.code)}">نسخ الرمز: <span dir="ltr">${esc(d.code)}</span></button></div>
    <p class="hint" style="margin:8px 0 0">من يفتح الرابط ويسجّل مدرسته يُربط بك تلقائياً، أو يدخل رمزك في «اشتراكي». عمولتك: ${AD(d.rate)}%.</p></div>
  <div class="kps" style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:12px">
    <div class="card kp"><i style="font-size:26px;font-style:normal">${AD(d.count)}</i><small>مدرسة سجّلت عن طريقك</small></div>
    <div class="card kp"><i style="font-size:26px;font-style:normal">${AD(d.subscribed)}</i><small>منها مشتركة بباقة مدفوعة</small></div>
    <div class="card kp"><i style="font-size:26px;font-style:normal">${usd(S.pending)}</i><small>عمولات قيد الانتظار</small></div>
    <div class="card kp"><i style="font-size:26px;font-style:normal">${usd(S.payable)}</i><small>مستحقة للصرف</small></div>
    <div class="card kp" style="grid-column:1/-1"><i style="font-size:26px;font-style:normal">${usd(S.paid)}</i><small>إجمالي ما صُرف لك</small></div></div>
  <div class="card"><h3>🏫 عملاؤك (${AD(d.count)})</h3>${d.schools.length ? d.schools.map(x => `<div class="item"><div class="avatar">🏫</div><div class="t"><b>${esc(x.name)}</b><small>منذ ${esc(x.since)} • ${esc(x.plan)}${x.commission !== null ? ' • عمولة ' + usd(x.commission) + ' (' + (stl[x.cstatus] || '') + ')' : x.paid_plan ? '' : ' • لم يشترك بعد'}</small></div></div>`).join('') : empty('🌱', 'لا عملاء بعد، ابدأ بمشاركة رابطك')}</div>
  ` + terms;
}
