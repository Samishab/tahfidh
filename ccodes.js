/* رموز الدول للجوال: قائمة قابلة للبحث (بالاسم العربي أو الرمز) تُضاف تلقائياً بجانب حقول الجوال */
const CC_TABLE = 'AF93 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AU61 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 BZ501 BJ229 BM1441 BT975 BO591 BA387 BW267 BR55 VG1284 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 KY1345 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 CY357 CZ420 DK45 DJ253 DM1767 DO1809 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 GE995 DE49 GH233 GI350 GR30 GL299 GD1473 GP590 GU1671 GT502 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IT39 JM1876 JP81 JO962 KZ7 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 MN976 ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 NU683 KP850 MK389 MP1670 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1787 QA974 RE262 RO40 RU7 RW250 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1868 TN216 TR90 TM993 TC1649 TV688 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VA379 VE58 VN84 WF681 YE967 ZM260 ZW263'.split(' ').map(s => { const m = s.match(/^([A-Z]{2})(\d+)$/); return [m[1], m[2]]; });
const CC_NAMES = { ES: 'الأندلس' };   // تسميات مخصصة
const CC_ALIAS = [['ES', 'إسبانيا']];   // اسم ثانٍ بالرمز نفسه
let CC_EN = null; try { CC_EN = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { }
const CC_EN_X = { ES: 'Spain Andalus Andalusia', AE: 'UAE Emirates', GB: 'UK England Britain', US: 'USA America', PS: 'Palestine', KR: 'Korea', CI: 'Ivory Coast' };
const CC_LIST = (() => {
  let dn = null; try { dn = new Intl.DisplayNames(['ar'], { type: 'region' }); } catch { }
  const code = Object.fromEntries(CC_TABLE);
  const en = iso => (CC_EN && CC_EN.of(iso)) || iso;
  return CC_TABLE.map(([iso, code]) => ({ iso, code, name: CC_NAMES[iso] || (dn && dn.of(iso)) || iso, en: iso === 'ES' ? 'Spain (Andalusia)' : en(iso) })).concat(CC_ALIAS.map(([iso, name]) => ({ iso, code: code[iso], name, en: 'Spain' })))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
})();
const ccNorm = s => s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');   // ليجد البحثُ «اسبانيا» و«إسبانيا»
const ccLabel = c => `${(typeof LANG !== 'undefined' && LANG === 'en') ? c.en : c.name} +${c.code}`;
/* قائمة دول للاختيار (للحلقة أو الكفالة) بالاسم حسب لغة الواجهة */
function ccOptions(sel) {
  const en = typeof LANG !== 'undefined' && LANG === 'en', seen = new Set(), L = CC_LIST.filter(c => !seen.has(c.iso) && seen.add(c.iso));
  L.sort((a, b) => en ? a.en.localeCompare(b.en) : a.name.localeCompare(b.name, 'ar'));
  return '<option value="">—</option>' + L.map(c => `<option value="${c.iso}" ${c.iso === sel ? 'selected' : ''}>${esc(en ? c.en : c.name)}</option>`).join('');
}
const ccName = iso => { const c = CC_LIST.find(x => x.iso === iso); return c ? ((typeof LANG !== 'undefined' && LANG === 'en') ? c.en : c.name) : ''; };
function ccDatalist() {
  if (document.getElementById('cclist')) return;
  const d = document.createElement('datalist'); d.id = 'cclist';
  d.innerHTML = CC_LIST.map(c => { const nn = ccNorm(c.name), en = ((CC_EN && CC_EN.of(c.iso)) || '') + ' ' + (CC_EN_X[c.iso] || ''), lb = ((nn !== c.name ? nn + ' ' : '') + en).trim(); return `<option value="${ccLabel(c)}"${lb ? ' label="' + lb + '"' : ''}></option>`; }).join('');
  document.body.appendChild(d);
}
function ccDigits(v) { const m = String(v || '').match(/\+\s*(\d{1,4})/); return m ? m[1] : (String(v || '').replace(/\D/g, '')); }
function ccEnhance() {
  const sel = 'input[name=phone],input[name=sphone],input[name=np_phone],input[data-ph]';
  document.querySelectorAll(sel).forEach(n => {
    if (n.dataset.cc) return; n.dataset.cc = '1'; n.dataset.orig = n.value; ccDatalist();
    // فصل الرمز من رقم محفوظ بصيغة دولية +XXXXXXXX
    let cc = '', num = n.value, pre = '';
    const m = String(n.value).match(/^\+(\d+)$/);
    if (m) { const hit = CC_LIST.slice().sort((a, b) => b.code.length - a.code.length).find(c => m[1].startsWith(c.code)); if (hit) { pre = ccLabel(hit); num = m[1].slice(hit.code.length); } }
    const wrap = document.createElement('div'); wrap.className = 'phf';
    const c = document.createElement('input'); c.className = 'phf-cc'; c.setAttribute('list', 'cclist'); c.placeholder = 'الدولة أو الرمز'; c.autocomplete = 'off'; c.dir = 'rtl'; c.value = pre; c.setAttribute('aria-label', 'رمز الدولة');
    n.parentNode.insertBefore(wrap, n); wrap.appendChild(c); wrap.appendChild(n); n.value = num; n.placeholder = 'رقم الجوال'; n.dir = 'ltr';
    const upd = () => { const k = ccBy(c.value); n.placeholder = k ? ccFmt(k.iso)[2] + (typeof LANG !== 'undefined' && LANG === 'en' ? ' (no leading 0)' : ' (بدون 0 في البداية)') : (typeof LANG !== 'undefined' && LANG === 'en' ? 'Phone number' : 'رقم الجوال'); n.value = n.value.replace(/^0+/, ''); };
    c.addEventListener('input', upd); c.addEventListener('change', upd); n.addEventListener('blur', () => { if (c.value) n.value = n.value.replace(/^0+/, ''); }); upd();
  });
}
/* صيغة الرقم الوطني (بلا صفر البداية) لكل دولة: [أقل طول، أكبر طول، مثال] */
const CC_FMT = { SA: [9, 9, '5xxxxxxxx'], AE: [9, 9, '5xxxxxxxx'], KW: [8, 8, '5xxxxxxx'], QA: [8, 8, '3xxxxxxx'], BH: [8, 8, '3xxxxxxx'], OM: [8, 8, '9xxxxxxx'], EG: [10, 10, '10xxxxxxxx'], JO: [9, 9, '7xxxxxxxx'], PS: [9, 9, '5xxxxxxxx'], LB: [7, 8, '3xxxxxx'], SY: [9, 9, '9xxxxxxxx'], IQ: [10, 10, '7xxxxxxxxx'], YE: [9, 9, '7xxxxxxxx'], SD: [9, 9, '9xxxxxxxx'], LY: [9, 9, '9xxxxxxxx'], TN: [8, 8, '2xxxxxxx'], DZ: [9, 9, '5xxxxxxxx'], MA: [9, 9, '6xxxxxxxx'], MR: [8, 8, '2xxxxxxx'], TR: [10, 10, '5xxxxxxxxx'], PK: [10, 10, '3xxxxxxxxx'], IN: [10, 10, '9xxxxxxxxx'], BD: [10, 10, '1xxxxxxxxx'], ID: [9, 12, '8xxxxxxxxx'], MY: [9, 10, '1xxxxxxxx'], US: [10, 10, '2xxxxxxxxx'], CA: [10, 10, '2xxxxxxxxx'], GB: [10, 10, '7xxxxxxxxx'], DE: [10, 11, '15xxxxxxxxx'], FR: [9, 9, '6xxxxxxxx'], ES: [9, 9, '6xxxxxxxx'], NG: [10, 10, '8xxxxxxxxx'], SO: [8, 9, '6xxxxxxx'], ET: [9, 9, '9xxxxxxxx'] };
const ccFmt = iso => CC_FMT[iso] || [6, 14, 'xxxxxxxx'];
const ccBy = v => { const d = ccDigits(v); const L = CC_LIST.filter(c => c.code === d); const lab = String(v).replace(/\s*\+.*/, '').trim(); return L.find(c => c.name === lab || c.en === lab) || L[0] || null; };
/* قبل إرسال النموذج: يُدمج الرمز المختار في الرقم بصيغة دولية +الرمز الرقم */
document.addEventListener('submit', e => {
  e.target.querySelectorAll('.phf').forEach(w => {
    const c = w.querySelector('.phf-cc'), n = w.querySelector('input[name]'); if (!c || !n) return;
    const code = ccDigits(c.value), v = n.value.trim(); if (!v || v.startsWith('+') || (n.dataset.orig && v === n.dataset.orig && !code)) return;   // رقم قديم محفوظ لم يتغير
    const stop = m => { e.preventDefault(); e.stopImmediatePropagation(); if (typeof toast === 'function') toast(m); (code ? n : c).focus(); };
    if (!code) return stop('اختر رمز الدولة من القائمة ثم اكتب الرقم');
    const k = ccBy(c.value), f = k ? ccFmt(k.iso) : [6, 14, ''], num = v.replace(/\D/g, '').replace(/^0+/, '');
    if (num.length < f[0] || num.length > f[1]) return stop('رقم الجوال غير صحيح لهذه الدولة' + (f[2] ? ' — الصيغة: ' + f[2] : ''));
    n.value = '+' + code + num;
  });
}, true);
new MutationObserver(() => ccEnhance()).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', ccEnhance);
