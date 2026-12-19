/* اللغتان (عربي / English) — المرحلة الأولى: شاشات الدخول والتسجيل والتواصل ورسائلها.
   الآلية: قاموس {عربي: English} يُطبَّق على نصوص الشاشات قبل الدخول فقط، دون تغيير القوالب.
   بعد تسجيل الدخول يبقى التطبيق بالعربية إلى أن تُترجَم باقي الشاشات في المراحل التالية. */
const EN = {
  // الدخول
  '👋 تسجيل الدخول': '👋 Sign in', 'سجّل دخولك لمتابعة الحفظ والمراجعة': 'Sign in to follow memorization and review',
  '📧 البريد': '📧 Email', '📱 الجوال': '📱 Phone', '👤 اسم المستخدم': '👤 Username',
  '📧 بالبريد': '📧 By email', '💬 واتساب': '💬 WhatsApp', '📱 رسالة': '📱 SMS', '🔑 كلمة المرور': '🔑 Password',
  'البريد الإلكتروني': 'Email', 'رقم الجوال': 'Phone number', 'اسم المستخدم': 'Username', 'كلمة المرور': 'Password',
  'بريدك الإلكتروني': 'Your email', 'رقم جوالك': 'Your phone number', 'الدولة أو الرمز': 'Country or code', 'رمز الدولة': 'Country code',
  'تذكّر دخولي على هذا الجهاز': 'Remember me on this device', 'دخول': 'Sign in',
  'نسيت كلمة المرور؟ ادخل برمز يصل بريدك': 'Forgot your password? Sign in with a code sent to your email',
  'إرسال رمز الدخول': 'Send sign-in code',
  'سيصلك رمز من 6 أرقام على بريدك — دون كلمة مرور.': 'You will get a 6-digit code by email — no password needed.',
  'سيصلك رمز من 6 أرقام على واتساب — دون كلمة مرور.': 'You will get a 6-digit code on WhatsApp — no password needed.',
  'سيصلك رمز من 6 أرقام برسالة نصية — دون كلمة مرور.': 'You will get a 6-digit code by SMS — no password needed.',
  '✅ أرسلنا رمزاً إلى': '✅ We sent a code to', 'أدخل الرمز المكوّن من 6 أرقام (صالح لفترة قصيرة).': 'Enter the 6-digit code (valid for a short time).',
  'تأكيد ودخول': 'Verify and sign in', 'إعادة إرسال الرمز': 'Resend code', 'تغيير البريد': 'Change email', 'تغيير الرقم': 'Change number',
  '📝 طلب تسجيل جديد': '📝 Request a new account', 'التسجيل الجديد يُفعَّل بعد موافقة الإدارة.': 'New accounts are activated after admin approval.',
  '💬 تواصل معنا': '💬 Contact us', 'الدخول متوقف مؤقتاً، حاول لاحقاً.': 'Sign-in is temporarily unavailable, please try later.',
  '🌿 نسخة تجريبية': '🌿 Beta', 'منصة صاحب القرآن': 'Saheb Al-Quran platform', 'صاحب القرآن': 'Saheb Al-Quran',
  'المنصة لخدمة القرآن الكريم وأهله، وهي في مرحلة التجربة والتطوير. قد تُضاف ميزات جديدة وقد يتغير بعضها، وملاحظاتك تساعدنا على تحسينها.': 'This platform serves the Holy Quran and its people and is in its trial and development stage. Features may be added or changed, and your feedback helps us improve it.',
  // التسجيل
  'تسجيل جديد': 'New registration', 'سيُراجع طلبك ويُفعَّل بعد الموافقة': 'Your request will be reviewed and activated after approval',
  'نوع التسجيل': 'Account type', '🧑‍🏫 معلم مستقل (حلقتي الخاصة)': '🧑‍🏫 Independent teacher (my own halaqa)', '🏫 مدرسة / مقرأة (لها مدير ومعلمون)': '🏫 School / Quran center (with a manager and teachers)',
  'الاسم الكامل': 'Full name', '(اسم الدخول، وعليه يصلك رمز الدخول)': '(your username; sign-in codes are sent here)', '(اختياري)': '(optional)',
  'اسم الحلقة': 'Halaqa name', 'اسم المدرسة / المقرأة': 'School / Quran center name', 'مثال: حلقة الشيخ ...': 'e.g. Sheikh … halaqa',
  'كلمة المرور (٦ أحرف على الأقل)': 'Password (at least 6 characters)', 'تأكيد كلمة المرور': 'Confirm password',
  'إرسال الطلب': 'Submit request', 'رجوع': 'Back', 'تم إرسال طلبك': 'Your request was sent',
  'ستراجعه الإدارة، وبعد الموافقة تصلك رسالة على بريدك وتدخل ببريدك برمز يصلك.': 'The administration will review it. After approval you will receive an email and can sign in with a code sent to your email.',
  'العودة لتسجيل الدخول': 'Back to sign in', 'رجوع إلى تسجيل الدخول': 'Back to sign in',
  'المعلمون والطلاب وأولياء الأمور لا يسجّلون بأنفسهم: يضيفهم مدير المدرسة أو المعلم المستقل، ثم يدخلون ببريدهم برمز يصلهم.': 'Teachers, students and parents do not register themselves: the school manager or independent teacher adds them, then they sign in by email with a code.',
  // التواصل
  'تواصل معنا': 'Contact us', 'رأيك واقتراحك يساعدنا على تحسين المنصة': 'Your opinion and suggestions help us improve the platform',
  'نوع الرسالة': 'Message type', '💡 اقتراح للتحسين': '💡 Suggestion', '✉️ تواصل': '✉️ Contact', '🐞 مشكلة': '🐞 Problem', '🌟 رأي / شكر': '🌟 Feedback / thanks',
  'الاسم': 'Name', '(اختياري، إن أردت رداً)': '(optional, if you want a reply)', 'رسالتك': 'Your message', 'اكتب رأيك أو اقتراحك أو مشكلتك...': 'Write your opinion, suggestion or problem...',
  'إرسال': 'Send', 'وصلتنا رسالتك، جزاك الله خيراً': 'We received your message, thank you',
  // كلمة المرور المؤقتة
  'اختر كلمة مرور جديدة لحسابك قبل المتابعة': 'Choose a new password for your account before continuing',
  'كلمة المرور الحالية (المؤقتة)': 'Current (temporary) password', 'كلمة المرور الجديدة (٦ أحرف على الأقل)': 'New password (at least 6 characters)',
  'حفظ ومتابعة': 'Save and continue', 'لاحقاً — سأغيّرها من «حسابي»': 'Later — I will change it from “My account”', 'تسجيل الخروج': 'Sign out',
  // رسائل (toast وأخطاء الخادم)
  'أُعيد إرسال الرمز ✔': 'Code resent ✔', 'وصلتنا رسالتك، جزاك الله خيراً ✔': 'We received your message, thank you ✔',
  'اسم المستخدم أو كلمة المرور غير صحيحة': 'Incorrect username or password', 'محاولات كثيرة، حاول بعد 15 دقيقة': 'Too many attempts, try again in 15 minutes', 'محاولات كثيرة، حاول لاحقاً': 'Too many attempts, try again later',
  'الرمز غير صحيح أو منتهي': 'The code is incorrect or expired', 'الرمز غير صحيح': 'The code is incorrect', 'تجاوزت عدد الرموز المسموح به في الساعة': 'You exceeded the number of codes allowed per hour',
  'طلب تسجيلك قيد المراجعة من الإدارة، سيُفعَّل حسابك بعد الموافقة': 'Your registration request is under review; your account will be activated after approval',
  'التسجيل الجديد متوقف حالياً': 'New registration is currently closed', 'الدخول برمز البريد غير متاح حالياً': 'Email-code sign-in is currently unavailable', 'هذه الطريقة غير متاحة حالياً': 'This method is currently unavailable',
  'الدخول بكلمة المرور متوقف حالياً، استخدم الدخول برمز البريد': 'Password sign-in is currently off; use the email code instead',
  'اكتب بريداً إلكترونياً صحيحاً': 'Enter a valid email address', 'البريد الإلكتروني غير صحيح': 'The email address is invalid', 'اكتب رقم جوال صحيحاً': 'Enter a valid phone number',
  'الاسم مطلوب': 'Name is required', 'اكتب اسم المدرسة': 'Enter the school name', 'كلمة المرور 6 أحرف على الأقل': 'Password must be at least 6 characters',
  'هذا البريد مسجّل من قبل': 'This email is already registered', 'هذا البريد مستخدم لحساب آخر': 'This email is used by another account', 'البريد مسجّل لحساب آخر': 'This email belongs to another account',
  'يوجد طلب بهذا البريد قيد المراجعة': 'There is a request with this email under review', 'الطلبات ممتلئة حالياً، تواصل مع الإدارة': 'Requests are full right now, contact the administration',
  'إرسال البريد غير مفعّل حالياً': 'Email sending is currently disabled', 'اكتب رسالتك (١٠ أحرف على الأقل)': 'Write your message (at least 10 characters)',
  'تعذر الاتصال بالخادم، تحقق من الإنترنت': 'Cannot reach the server, check your internet connection', 'حدث خطأ': 'Something went wrong', 'خطأ غير متوقع': 'Unexpected error',
  'اختر رمز الدولة من القائمة ثم اكتب الرقم': 'Choose the country code from the list, then enter the number', 'رقم الجوال غير صحيح لهذه الدولة': 'The phone number is not valid for this country',
  'تم النسخ ✔': 'Copied ✔', 'المس أي مكان للإغلاق': 'Tap anywhere to close',
};
/* ---- محرك الترجمة ---- */
Object.assign(EN, typeof EN_MAP !== 'undefined' ? EN_MAP : {});
const SUR = typeof EN_SURAH !== 'undefined' ? EN_SURAH : {};
const REC = typeof EN_REC !== 'undefined' ? EN_REC : {};
const ESC = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NOAR = '(?<![\\u0600-\\u06FF])', NOAR2 = '(?![\\u0600-\\u06FF])';
const PAT = Object.keys(EN).filter(k => k.includes('{}')).sort((a, b) => b.replace(/\{\}/g, '').length - a.replace(/\{\}/g, '').length).map(k => ({
  re: new RegExp('^' + k.split('{}').map(ESC).join('(.*?)') + '$', 's'), en: EN[k], sep: / [•—] /.test(k)
}));
const SURRE = Object.keys(SUR).length ? new RegExp(NOAR + '(سورة )?(' + Object.keys(SUR).sort((a, b) => b.length - a.length).map(ESC).join('|') + ')(?= آية| \\d| \\(|$)' + NOAR2, 'g') : null;
let LANG = 'ar'; try { LANG = localStorage.getItem('tahfidh_lang') === 'en' ? 'en' : 'ar'; } catch { }
const ARB = /[\u0600-\u06FF]/;
const TOKRE = new RegExp(NOAR + '(' + ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت','القرآن'].join('|') + ')' + NOAR2, 'g');
function trCore(t) {
  if (EN[t]) return EN[t];
  const multi = / [•—] /.test(t);
  for (const p of PAT) { if (multi && !p.sep) continue; const m = t.match(p.re); if (m) { let n = 0; return p.en.replace(/\{\}/g, () => trCore2(m[++n])); } }
  return null;
}
function trCore2(x) { x = (x || '').trim(); const r = trCore(x); return r != null ? r : trSeg(x); }
function surTr(x) { return SURRE ? x.replace(SURRE, (_, p, n) => (p ? 'Surah ' : '') + SUR[n]) : x; }
function recTr(x) { return x.split(' وَ ').map(p => REC[p.trim()] || p).join(' & '); }
const SEG = [
  [/^(.*?)وصل: (.+) آية (\d+)$/s, m => m[1] + 'Reached: ' + surTr(m[2]) + ' ayah ' + m[3]],
  [/^حلقة (.+)$/s, m => 'Halaqa ' + m[1]], [/^الأستاذ (.+)$/s, m => 'Ustadh ' + m[1]], [/^المعلم: (.+)$/s, m => 'Teacher: ' + m[1]],
  [/^((?:📚 )?)قراءة (.+?) \((.+)\)$/s, m => m[1] + "Qira'a " + (REC[m[2]] || m[2]) + ' (' + recTr(m[3]) + ')'],
  [/^((?:📚 )?)قراءة (.+)$/s, m => m[1] + "Qira'a " + (REC[m[2]] || m[2])],
  [/^(.*?)سورة (.+)$/s, m => m[1] + 'Surah ' + (SUR[m[2]] || m[2])],
];
function trSeg(p) {
  const t = p.trim(); if (!t || !ARB.test(t)) return p;
  let r = trCore(t); if (r == null) for (const [re, f] of SEG) { const m = t.match(re); if (m) { r = f(m); break; } }
  if (r == null) { const x = surTr(t).replace(TOKRE, k => EN[k]); if (x !== t) r = x; }
  return r == null ? p : p.replace(t, () => r);
}
function trEn(s) {
  if (LANG !== 'en' || !s) return s;
  s = String(s); if (!ARB.test(s)) return s;
  const t = s.trim(); const r = trCore(t);
  if (r != null) return s.replace(t, () => r);
  const m = t.match(/^([^\u0600-\u06FF]*)(.*[\u0600-\u06FF].*?)([^\u0600-\u06FF]*)$/s);
  if (m) { const c = trCore(m[2].trim()); if (c != null) return s.replace(t, () => m[1] + c + m[3]); }
  const out = t.split(/( • | — )/).map(trSeg).join('');
  return out === t ? s : s.replace(t, () => out);
}
function i18nApply(root) {
  if (LANG !== 'en' || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => ARB.test(n.nodeValue) ? 1 : 3 });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach(n => {
    const tx = n.nodeValue.trim(), par = n.parentNode && n.parentNode.nodeName;
    const v = (par === 'OPTION' && SUR[tx]) ? n.nodeValue.replace(tx, () => SUR[tx]) : (REC[tx] ? n.nodeValue.replace(tx, () => REC[tx]) : trEn(n.nodeValue));
    if (v !== n.nodeValue) n.nodeValue = v;
  });
  (root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : []).forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => { if (e.hasAttribute(a)) { const v = trEn(e.getAttribute(a)); if (v !== e.getAttribute(a)) e.setAttribute(a, v); } }));
}
function i18nSync() {
  const en = LANG === 'en', h = document.documentElement;
  const d = en ? 'ltr' : 'rtl', l = en ? 'en' : 'ar';
  if (h.dir !== d) h.dir = d; if (h.lang !== l) h.lang = l;
  const authScreen = typeof db !== 'undefined' && !db.me;
  const a = document.querySelector('#app .auth');
  if (a && authScreen && !a.querySelector('.langtog')) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'langtog'; b.dataset.act = 'lang'; b.textContent = en ? 'العربية' : 'English'; b.setAttribute('aria-label', 'Language'); a.insertBefore(b, a.firstChild);
  }
}
let _i18nT = 0;
new MutationObserver(() => {
  cancelAnimationFrame(_i18nT);
  _i18nT = requestAnimationFrame(() => { i18nSync(); i18nApply(document.body); });
}).observe(document.documentElement, { childList: true, subtree: true });
['confirm', 'prompt', 'alert'].forEach(f => { const o = window[f].bind(window); window[f] = (m, ...r) => o(String(m).split('\n').map(trEn).join('\n'), ...r); });
document.addEventListener('DOMContentLoaded', () => {
  const _toast = window.toast; if (typeof _toast === 'function') window.toast = msg => _toast(trEn(msg));
  acts.lang = () => { LANG = LANG === 'en' ? 'ar' : 'en'; try { localStorage.setItem('tahfidh_lang', LANG); } catch { } location.reload(); };
  i18nSync(); i18nApply(document.body);
});
