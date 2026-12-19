/* يولّد صفحات الموقع التسويقي (الجذر): node tools/build-site.js */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const V = 9, NAME = 'صاحب القرآن', URL = 'https://tahfidh.ipickhost.com';
const nav = [['/', 'الرئيسية'], ['/product.html', 'المنتج'], ['/pricing.html', 'الأسعار'], ['/#waqf', 'اكفل حلقة']];
const head = (title, desc, file) => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}"><meta name="theme-color" content="#0b5d45">
<link rel="canonical" href="${URL}/${file === 'index.html' ? '' : file}"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${URL}/${file === 'index.html' ? '' : file}"><meta property="og:locale" content="ar_AR">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site.css?v=${V}">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"${NAME}","applicationCategory":"EducationalApplication","operatingSystem":"Web, Android, iOS","inLanguage":"ar","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}</script>
<script>try{var m=location.search.match(/[?&]ref=([A-Za-z0-9]{3,20})/);if(m)localStorage.setItem("tahfidh_ref",m[1].toUpperCase())}catch(e){}</script></head><body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header class="hd"><div class="wrap hd-in"><a class="brand" href="/"><img src="/icon.svg" alt="" width="36" height="36"><b>${NAME}</b></a>
<nav aria-label="القائمة الرئيسية">${nav.map(n => `<a href="${n[0]}">${n[1]}</a>`).join('')}</nav>
<a class="btn sm" href="/app/">دخول التطبيق</a></div></header><main id="main">`;
const foot = `</main><footer class="ft"><div class="wrap"><div class="ft-g"><div><b>${NAME}</b><p>منصة لمتابعة حفظ القرآن الكريم ومراجعته، من الجوال والمتصفح.</p></div>
<div><b>المنصة</b><a href="/product.html">المنتج</a><a href="/pricing.html">الأسعار</a><a href="/app/">دخول التطبيق</a></div>
<div><b>القانونية</b><a href="/legal.html#privacy">سياسة الخصوصية</a><a href="/legal.html#terms">الشروط والأحكام</a><a href="/legal.html#refund">سياسة الاسترداد</a></div>
<div><b>تواصل</b><p>من داخل التطبيق: زر «💡 اقتراح» في الرئيسية.</p></div></div><p class="cp">© ${NAME} — لخدمة القرآن وأهله</p></div></footer></body></html>`;
const cta = `<section class="sec alt"><div class="wrap c"><h2>ابدأ مجاناً اليوم</h2><p>سجّل حلقتك في دقائق، وابدأ التسميع من جوالك.</p><a class="btn" href="/app/">ابدأ مجاناً</a></div></section>`;
const faq = items => `<div class="faq">${items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`;
const FAQ = [
  ['ماذا يحدث لبياناتي إن انتهى اشتراكي؟', 'لا نحذف شيئاً. تبقى بياناتك كاملة، وتعود إلى الباقة المجانية. وإن تجاوزتَ حدودها فلا يمكنك إضافة جديد حتى تُرقّي أو تقلّل، مع بقاء التسميع والحضور والتصدير متاحاً.'],
  ['هل أستطيع الإلغاء في أي وقت؟', 'نعم، يتم الإلغاء من Hotmart ويستمر اشتراكك حتى نهاية المدة المدفوعة.'],
  ['هل يوجد استرداد؟', 'نعم، وفق <a href="/legal.html#refund">سياسة الاسترداد</a>.'],
  ['هل أستطيع الترقية أو التخفيض؟', 'نعم، من صفحة «اشتراكي» داخل التطبيق.'],
  ['هل بياناتي آمنة؟', 'تُحفظ على خادم محمي، والدخول بكلمة مرور مشفّرة، وكل حذف يمر بسلة محذوفات برمز تأكيد.'],
  ['هل توجد خصومات للجمعيات؟', 'للحلقات الخيرية الصغيرة باقة مجانية بطلب يراجعه المشرف، وللمؤسسات الكبيرة باقة خاصة بالتواصل.'],
  ['كيف يعمل الدفع؟', 'عبر Hotmart بالدولار: بطاقة ائتمانية أو PayPal أو Apple Pay أو Google Pay. بطاقة «مدى» غير متاحة حالياً.']];
const price = () => `<div class="seg" role="group" aria-label="دورة الدفع"><button class="on" data-p="month">شهري</button><button data-p="year">سنوي — شهران مجاناً</button></div>
<div class="plans">
<article class="plan"><h3>مجانية</h3><div class="pr"><b>$0</b></div><ul><li>حلقة واحدة</li><li>حتى 10 طلاب</li><li>كل الميزات: تسميع وحضور وتقارير وشهادات</li></ul><a class="btn ghost" href="/app/">ابدأ مجاناً</a></article>
<article class="plan"><h3>معلم</h3><div class="pr"><b data-m="5" data-y="51">$5</b><small data-u>/ شهر</small></div><ul><li>3 حلقات</li><li>حتى 40 طالباً</li><li>كل الميزات: تسميع وحضور وتقارير وشهادات</li></ul><a class="btn buy" data-hm="https://pay.hotmart.com/E109041744T?off=1x74nv4u" data-hy="https://pay.hotmart.com/E109041744T?off=nxm8m9pn" href="https://pay.hotmart.com/E109041744T?off=1x74nv4u" rel="noopener">اشترك الآن</a></article>
<article class="plan hot"><span class="tag">الأكثر اختياراً</span><h3>مدرسة / جمعية</h3><div class="pr"><b data-m="26" data-y="264">$26</b><small data-u>/ شهر</small></div><ul><li>20 حلقة و10 معلمين</li><li>حتى 200 طالب</li><li>حسابات لأولياء الأمور والطلاب</li><li>كل الميزات</li></ul><a class="btn buy" data-hm="https://pay.hotmart.com/E109041744T?off=v9of8ex3" data-hy="https://pay.hotmart.com/E109041744T?off=1foiidlt" href="https://pay.hotmart.com/E109041744T?off=v9of8ex3" rel="noopener">اشترك الآن</a></article>
<article class="plan"><h3>مؤسسات</h3><div class="pr"><b>تواصل معنا</b></div><ul><li>غير محدود</li><li>تخصيص حسب الحاجة</li></ul><a class="btn ghost" href="mailto:support@tahfidh.ipickhost.com">راسلنا</a></article></div>
<p class="note">الأسعار بالدولار الأمريكي. لا تُحذف بياناتك أبداً عند انتهاء الاشتراك، واستخدم في الدفع نفس بريد حسابك في التطبيق ليتفعّل اشتراكك تلقائياً. تجربة 14 يوماً بكل ميزات باقة «مدرسة» عند التسجيل.</p>`;
const script = `<script>document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.seg button').forEach(x=>x.classList.toggle('on',x===b));const y=b.dataset.p==='year';document.querySelectorAll('[data-m]').forEach(e=>e.textContent='$'+(y?e.dataset.y:e.dataset.m));document.querySelectorAll('a.buy').forEach(a=>a.href=y?a.dataset.hy:a.dataset.hm);document.querySelectorAll('[data-u]').forEach(e=>e.textContent=y?'/ سنة':'/ شهر')});</script>`;
const feat = [['📖', 'تسميع يومي', 'سجّل الحفظ والمراجعة، ويتتبع النظام موضع كل طالب في المصحف.'], ['✅', 'تحضير سريع', 'حاضر ومتأخر وغائب بنقرة، مع الأوقات تلقائياً.'], ['🕌', 'حلقات مستقلة', 'لكل حلقة أيامها وأوقاتها وسلّم تقديرها.'], ['🖨', 'تقارير A4', 'كشوف أسبوعية وشهرية جاهزة للطباعة في صفحة واحدة.'], ['🏅', 'شهادات وإجازات', 'إصدار الشهادات والإجازات بقوالب جاهزة.'], ['👪', 'أدوار متعددة', 'مدير ومعلم وولي أمر وطالب، لكلٍّ صلاحياته.'], ['🗑', 'سلة محذوفات', 'كل حذف برمز تأكيد، ويمكن استرجاعه.'], ['📱', 'جوال ومتصفح', 'يعمل من أي جهاز ويُثبَّت كتطبيق.']];
const pages = {};
pages['index.html'] = head(`${NAME} — أدر حلقتك بسهولة`, 'منصة عربية لإدارة حلقات تحفيظ القرآن: تسميع وحضور وتقارير وشهادات. ابدأ مجاناً.', 'index.html') + `
<section class="hero"><div class="wrap hero-in"><div><h1>أدر حلقتك بسهولة… وخلّ همّك في التسميع</h1><p>تسميع يومي وتتبع لموضع كل طالب في المصحف، وتحضير سريع، وتقارير جاهزة للطباعة، من جوالك ودون دفاتر ورقية.</p>
<div class="acts"><a class="btn" href="/app/">ابدأ مجاناً</a><a class="btn ghost" href="/product.html">شاهد العرض</a></div></div>
<img class="shot hero-shot" src="shots/recite.jpg" width="410" height="842" alt="شاشة تسجيل التسميع في تطبيق صاحب القرآن"></div></section>
<section class="sec"><div class="wrap"><h2>المشكلة التي نحلّها</h2><div class="grid4"><div class="card"><h3>📒 دفاتر ورقية</h3><p>تتبعثر وتضيع مع الوقت.</p></div><div class="card"><h3>📍 ضياع موضع الطالب</h3><p>أين وقف؟ وماذا راجع؟</p></div><div class="card"><h3>✍ تقارير بخط اليد</h3><p>ساعات كل أسبوع.</p></div><div class="card"><h3>👪 ولي أمر لا يعرف المستوى</h3><p>دون متابعة واضحة لابنه.</p></div></div></div></section>
<section class="sec alt"><div class="wrap"><h2>المزايا</h2><div class="grid4">${feat.map(f => `<div class="card"><h3>${f[0]} ${f[1]}</h3><p>${f[2]}</p></div>`).join('')}</div></div></section>
<section class="sec"><div class="wrap"><h2>لقطات من التطبيق</h2><div class="grid3"><figure><img class="shot" src="shots/recite.jpg" width="410" height="842" loading="lazy" alt="تسجيل التسميع"><figcaption>تسجيل التسميع في ثوانٍ</figcaption></figure><figure><img class="shot" src="shots/attendance.jpg" width="410" height="842" loading="lazy" alt="التحضير"><figcaption>تحضير الطلاب بلمسة</figcaption></figure><figure><img class="shot" src="shots/report.jpg" width="410" height="842" loading="lazy" alt="الكشف الشهري"><figcaption>كشف شهري جاهز للطباعة</figcaption></figure></div></div></section>
<section class="sec alt"><div class="wrap"><h2>ابدأ في 3 خطوات</h2><ol class="steps"><li><b>سجّل</b> حسابك مجاناً.</li><li><b>أضف</b> حلقتك وطلابك.</li><li><b>ابدأ</b> التسميع والتحضير.</li></ol></div></section>
<section class="sec"><div class="wrap"><h2>الأسعار</h2>${price()}<p class="c"><a href="/pricing.html">تفاصيل الباقات والمقارنة ←</a></p></div></section>
<section class="sec alt" id="waqf"><div class="wrap narrow"><h2>لماذا مجاني في البداية؟</h2><p>«صاحب القرآن» منصة لخدمة القرآن وأهله، وأساس الخدمة مجاني دائماً: التسميع والحضور. وتتيح الاشتراكات تغطية تكاليف الخوادم والتطوير لتستمر المنصة.</p>
<p><b>اكفل حلقة:</b> يمكنك دفع اشتراك حلقة صغيرة أو مدرسة، وللحلقات الخيرية الصغيرة باقة مجانية بطلب يراجعه المشرف. تواصل معنا من زر «💡 اقتراح» داخل التطبيق.</p><a class="btn" href="/app/">ابدأ</a></div></section>
<section class="sec"><div class="wrap narrow"><h2>أسئلة شائعة</h2>${faq(FAQ)}</div></section>` + cta + script + foot;
pages['pricing.html'] = head(`الأسعار — ${NAME}`, 'باقات مجانية ومدفوعة لإدارة حلقات التحفيظ، شهرية أو سنوية.', 'pricing.html') + `
<section class="sec"><div class="wrap"><h1>الأسعار</h1><p class="c">ابدأ مجاناً وارتقِ حين تحتاج. التسميع والحضور مجانيان دائماً.</p>${price()}</div></section>
<section class="sec alt"><div class="wrap"><h2>مقارنة الباقات</h2><div class="tw"><table><thead><tr><th></th><th>مجانية</th><th>معلم</th><th>مدرسة / جمعية</th><th>مؤسسات</th></tr></thead><tbody>
<tr><th>الحلقات</th><td>1</td><td>3</td><td>20</td><td>غير محدود</td></tr><tr><th>الطلاب</th><td>10</td><td>40</td><td>200</td><td>غير محدود</td></tr><tr><th>المعلمون</th><td>—</td><td>—</td><td>10</td><td>غير محدود</td></tr>
<tr><th>كل الميزات (تسميع، حضور، تقارير، شهادات، تصدير)</th><td>✔</td><td>✔</td><td>✔</td><td>✔</td></tr><tr><th>حسابات أولياء الأمور والطلاب</th><td>—</td><td>—</td><td>✔</td><td>✔</td></tr></tbody></table></div></div></section>
<section class="sec"><div class="wrap narrow"><h2>اكفل حلقة</h2><p>تبرّع باشتراك حلقة أو مدرسة صغيرة، ويُعرض في الموقع عدد الحلقات المكفولة بشفافية. تواصل معنا من داخل التطبيق.</p></div></section>
<section class="sec alt"><div class="wrap narrow"><h2>أسئلة شائعة</h2>${faq(FAQ)}</div></section>` + cta + script + foot;
pages['product.html'] = head(`المنتج — ${NAME}`, 'جولة في «صاحب القرآن»: سيناريو يوم معلم، ومدرسة بعدة حلقات، وولي أمر يتابع ابنه.', 'product.html') + `
<section class="sec"><div class="wrap"><h1>جولة في المنصة</h1><div class="grid4">${feat.map(f => `<div class="card"><h3>${f[0]} ${f[1]}</h3><p>${f[2]}</p></div>`).join('')}</div></div></section>
<section class="sec alt"><div class="wrap narrow"><h2>يوم معلم</h2><p>يفتح المعلم التطبيق من جواله، فيختار الحلقة، ويحضّر الطلاب بنقرات، ثم يسمّع كل طالب ويسجّل الحفظ والمراجعة، ويعرف النظام أين يكمل غداً. وفي آخر الأسبوع يطبع الكشف بصفحة واحدة.</p>
<h2>مدرسة بعدة حلقات</h2><p>يُنشئ المدير حلقات بإعدادات مستقلة (أيام وأوقات وتقديرات)، وينسب إليها المعلمين والطلاب، ويتابع الإحصاءات والتقارير.</p>
<h2>ولي أمر يتابع ابنه</h2><p>يرى ولي الأمر حضور ابنه وتسميعه وتقدمه في المصحف، دون اتصال بالمعلم.</p></div></section>` + cta + foot;
pages['thanks.html'] = head('شكراً لك — '+NAME, 'تمت عملية الدفع بنجاح.', 'thanks.html').replace('<meta name="description"', '<meta name="robots" content="noindex"><meta name="description"') + '<section class="sec"><div class="wrap narrow c"><h1>جزاك الله خيراً 🌿</h1><p>تمت عملية الدفع، وسيُفعَّل اشتراكك على حسابك تلقائياً خلال دقائق.</p><p><b>مهم:</b> يُفعَّل الاشتراك على الحساب الذي بريده هو نفس بريد الدفع. فإن دفعتَ ببريد مختلف عن بريد حسابك في المنصة، فتواصل معنا من زر «💡 اقتراح» داخل التطبيق.</p><a class="btn" href="/app/">ادخل إلى التطبيق</a></div></section>' + foot;
pages['legal.html'] = head(`السياسات — ${NAME}`, 'سياسة الخصوصية والشروط والأحكام وسياسة الاسترداد.', 'legal.html') + `
<section class="sec"><div class="wrap narrow legal"><p class="note">نصوص مبدئية تُراجع قبل الإطلاق الرسمي.</p>
<h2 id="privacy">سياسة الخصوصية</h2><p>نجمع بيانات الحساب (الاسم والبريد) وبيانات الحلقات والطلاب التي تُدخلها أنت، لتشغيل الخدمة فقط. لا نبيع البيانات ولا نشاركها مع أطراف إعلانية. تُحفظ على خادم محمي، ويمكنك طلب تصديرها أو حذفها في أي وقت. يتم الدفع عبر Hotmart ولا نحتفظ ببيانات بطاقتك.</p>
<h2 id="terms">الشروط والأحكام</h2><p>الخدمة مخصصة لخدمة القرآن وأهله. أنت مسؤول عن صحة البيانات التي تُدخلها وعن حفظ بيانات الدخول. لا تُحذف بياناتك عند انتهاء الاشتراك، وتعود لباقة مجانية بحدودها. نحتفظ بحق تعديل الباقات والأسعار مع إعلان مسبق.</p>
<h2 id="refund">سياسة الاسترداد</h2><p>يمكنك طلب استرداد قيمة الاشتراك وفق سياسة الضمان في Hotmart خلال المدة المحددة فيها. يتوقف الاشتراك فور الاسترداد وتبقى بياناتك محفوظة.</p></div></section>` + foot;
pages['index.html'] = pages['index.html'].replace('</head>', '<script>if (!/[?&]site=1/.test(location.search) && (matchMedia("(display-mode: standalone)").matches || navigator.standalone)) location.replace("/app/");</script></head>');
/* ===== English pages (/en/) ===== */
const NAME_EN = 'Saheb Al-Quran';
const AR_LINK = f => `<a class="lang" href="/${f === 'index.html' ? '' : f}" hreflang="ar" lang="ar">العربية</a>`;
const EN_LINK = f => `<a class="lang" href="/en/${f === 'index.html' ? '' : f}" hreflang="en" lang="en">English</a>`;
const navEn = [['/en/', 'Home'], ['/en/product.html', 'Product'], ['/en/pricing.html', 'Pricing']];
const headEn = (title, desc, file) => `<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}"><meta name="theme-color" content="#0b5d45">
<link rel="canonical" href="${URL}/en/${file === 'index.html' ? '' : file}"><link rel="alternate" hreflang="ar" href="${URL}/${file === 'index.html' ? '' : file}"><link rel="alternate" hreflang="en" href="${URL}/en/${file === 'index.html' ? '' : file}"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${URL}/en/${file === 'index.html' ? '' : file}"><meta property="og:locale" content="en_US">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site.css?v=${V}">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"${NAME_EN}","applicationCategory":"EducationalApplication","operatingSystem":"Web, Android, iOS","inLanguage":"en","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}}</script>
<script>try{var m=location.search.match(/[?&]ref=([A-Za-z0-9]{3,20})/);if(m)localStorage.setItem("tahfidh_ref",m[1].toUpperCase());localStorage.setItem("tahfidh_lang","en")}catch(e){}</script></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="hd"><div class="wrap hd-in"><a class="brand" href="/en/"><img src="/icon.svg" alt="" width="36" height="36"><b>${NAME_EN}</b></a>
<nav aria-label="Main menu">${navEn.map(n => `<a href="${n[0]}">${n[1]}</a>`).join('')}</nav>
${AR_LINK(file)}<a class="btn sm" href="/app/">Open the app</a></div></header><main id="main">`;
const footEn = `</main><footer class="ft"><div class="wrap"><div class="ft-g"><div><b>${NAME_EN}</b><p>A platform for tracking and reviewing Quran memorization, from your phone or browser.</p></div>
<div><b>Platform</b><a href="/en/product.html">Product</a><a href="/en/pricing.html">Pricing</a><a href="/app/">Open the app</a></div>
<div><b>Legal</b><a href="/legal.html#privacy">Privacy policy (Arabic)</a><a href="/legal.html#terms">Terms (Arabic)</a><a href="/legal.html#refund">Refund policy (Arabic)</a></div>
<div><b>Contact</b><p><a href="mailto:support@tahfidh.ipickhost.com">support@tahfidh.ipickhost.com</a></p></div></div><p class="cp">© ${NAME_EN} — in service of the Quran and its people</p></div></footer></body></html>`;
const ctaEn = `<section class="sec alt"><div class="wrap c"><h2>Start free today</h2><p>Register your halaqa in minutes and start recording recitation from your phone.</p><a class="btn" href="/app/">Start free</a></div></section>`;
const FAQ_EN = [
  ['What happens to my data if my subscription ends?', 'We never delete anything. Your data stays complete and you return to the free plan. If you exceed its limits you cannot add new items until you upgrade or reduce, while recitation, attendance and export remain available.'],
  ['Can I cancel at any time?', 'Yes. Cancellation is done through Hotmart and your subscription continues until the end of the paid period.'],
  ['Is there a refund?', 'Yes, according to the refund policy (see the Legal links in the footer).'],
  ['Can I upgrade or downgrade?', 'Yes, from the “My subscription” page inside the app.'],
  ['Is my data safe?', 'It is kept on a protected server, passwords are hashed, and every deletion goes through a trash bin with a confirmation code.'],
  ['How does payment work?', 'Through Hotmart in US dollars: credit card, PayPal, Apple Pay or Google Pay.']];
const priceEn = () => `<div class="seg" role="group" aria-label="Billing period"><button class="on" data-p="month">Monthly</button><button data-p="year">Yearly — 2 months free</button></div>
<div class="plans">
<article class="plan"><h3>Free</h3><div class="pr"><b>$0</b></div><ul><li>1 halaqa</li><li>Up to 10 students</li><li>All features: recitation, attendance, reports, certificates</li></ul><a class="btn ghost" href="/app/">Start free</a></article>
<article class="plan"><h3>Teacher</h3><div class="pr"><b data-m="5" data-y="51">$5</b><small data-u>/ month</small></div><ul><li>3 halaqat</li><li>Up to 40 students</li><li>All features: recitation, attendance, reports, certificates</li></ul><a class="btn buy" data-hm="https://pay.hotmart.com/E109041744T?off=1x74nv4u" data-hy="https://pay.hotmart.com/E109041744T?off=nxm8m9pn" href="https://pay.hotmart.com/E109041744T?off=1x74nv4u" rel="noopener">Subscribe</a></article>
<article class="plan hot"><span class="tag">Most popular</span><h3>School / Association</h3><div class="pr"><b data-m="26" data-y="264">$26</b><small data-u>/ month</small></div><ul><li>20 halaqat and 10 teachers</li><li>Up to 200 students</li><li>Parent and student accounts</li><li>All features</li></ul><a class="btn buy" data-hm="https://pay.hotmart.com/E109041744T?off=v9of8ex3" data-hy="https://pay.hotmart.com/E109041744T?off=1foiidlt" href="https://pay.hotmart.com/E109041744T?off=v9of8ex3" rel="noopener">Subscribe</a></article>
<article class="plan"><h3>Institutions</h3><div class="pr"><b>Contact us</b></div><ul><li>Unlimited</li><li>Customized to your needs</li></ul><a class="btn ghost" href="mailto:support@tahfidh.ipickhost.com">Email us</a></article></div>
<p class="note">Prices are in US dollars. Your data is never deleted when a subscription ends. Use the same email as your app account when paying so your subscription activates automatically. 14-day trial with all School-plan features at sign-up.</p>`;
const scriptEn = script.replace("'/ سنة':'/ شهر'", "'/ year':'/ month'");
const featEn = [['📖', 'Daily recitation', 'Record memorization and review; the system tracks each student’s position in the Mushaf.'], ['✅', 'Quick attendance', 'Present, late or absent in one tap, with times filled in automatically.'], ['🕌', 'Independent halaqat', 'Each halaqa has its own days, times and grading scale.'], ['🖨', 'A4 reports', 'Weekly and monthly sheets ready to print on one page.'], ['🏅', 'Certificates and ijazas', 'Issue certificates and ijazas from ready templates.'], ['👪', 'Multiple roles', 'Manager, teacher, parent and student, each with their own permissions.'], ['🗑', 'Trash bin', 'Every deletion needs a confirmation code and can be restored.'], ['📱', 'Phone and browser', 'Works on any device and installs like an app.']];
const pagesEn = {};
pagesEn['index.html'] = headEn(`${NAME_EN} — Run your halaqa with ease`, 'An Arabic-first platform for Quran halaqa management: recitation, attendance, reports and certificates. Start free.', 'index.html') + `
<section class="hero"><div class="wrap hero-in"><div><h1>Run your halaqa with ease… and focus on recitation</h1><p>Daily recitation with each student’s exact place in the Mushaf, quick attendance, and print-ready reports — from your phone, with no paper notebooks.</p>
<div class="acts"><a class="btn" href="/app/">Start free</a><a class="btn ghost" href="/en/product.html">See how it works</a></div></div>
<img class="shot hero-shot" src="/shots/recite.jpg" width="410" height="842" alt="Recitation entry screen in the app"></div></section>
<section class="sec"><div class="wrap"><h2>The problem we solve</h2><div class="grid4"><div class="card"><h3>📒 Paper notebooks</h3><p>They get scattered and lost over time.</p></div><div class="card"><h3>📍 Losing the student’s place</h3><p>Where did they stop? What did they review?</p></div><div class="card"><h3>✍ Handwritten reports</h3><p>Hours every week.</p></div><div class="card"><h3>👪 Parents in the dark</h3><p>No clear follow-up on their child.</p></div></div></div></section>
<section class="sec alt"><div class="wrap"><h2>Features</h2><div class="grid4">${featEn.map(f => `<div class="card"><h3>${f[0]} ${f[1]}</h3><p>${f[2]}</p></div>`).join('')}</div></div></section>
<section class="sec"><div class="wrap"><h2>Screenshots</h2><div class="grid3"><figure><img class="shot" src="/shots/recite.jpg" width="410" height="842" loading="lazy" alt="Recitation entry"><figcaption>Record recitation in seconds</figcaption></figure><figure><img class="shot" src="/shots/attendance.jpg" width="410" height="842" loading="lazy" alt="Attendance"><figcaption>Take attendance in a tap</figcaption></figure><figure><img class="shot" src="/shots/report.jpg" width="410" height="842" loading="lazy" alt="Monthly report"><figcaption>A print-ready monthly report</figcaption></figure></div></div></section>
<section class="sec alt"><div class="wrap"><h2>Start in 3 steps</h2><ol class="steps"><li><b>Sign up</b> for free.</li><li><b>Add</b> your halaqa and students.</li><li><b>Start</b> recitation and attendance.</li></ol></div></section>
<section class="sec"><div class="wrap"><h2>Pricing</h2>${priceEn()}<p class="c"><a href="/en/pricing.html">Plan details and comparison →</a></p></div></section>
<section class="sec alt"><div class="wrap narrow"><h2>Frequently asked questions</h2>${faq(FAQ_EN)}</div></section>` + ctaEn + scriptEn + footEn;
pagesEn['pricing.html'] = headEn(`Pricing — ${NAME_EN}`, 'Free and paid plans for managing Quran halaqat, monthly or yearly.', 'pricing.html') + `
<section class="sec"><div class="wrap"><h1>Pricing</h1><p class="c">Start free and upgrade when you need to. Recitation and attendance are always free.</p>${priceEn()}</div></section>
<section class="sec alt"><div class="wrap"><h2>Plan comparison</h2><div class="tw"><table><thead><tr><th></th><th>Free</th><th>Teacher</th><th>School / Association</th><th>Institutions</th></tr></thead><tbody>
<tr><th>Halaqat</th><td>1</td><td>3</td><td>20</td><td>Unlimited</td></tr><tr><th>Students</th><td>10</td><td>40</td><td>200</td><td>Unlimited</td></tr><tr><th>Teachers</th><td>—</td><td>—</td><td>10</td><td>Unlimited</td></tr>
<tr><th>All features (recitation, attendance, reports, certificates, export)</th><td>✔</td><td>✔</td><td>✔</td><td>✔</td></tr><tr><th>Parent and student accounts</th><td>—</td><td>—</td><td>✔</td><td>✔</td></tr></tbody></table></div></div></section>
<section class="sec"><div class="wrap narrow"><h2>Frequently asked questions</h2>${faq(FAQ_EN)}</div></section>` + ctaEn + scriptEn + footEn;
pagesEn['product.html'] = headEn(`Product — ${NAME_EN}`, 'A tour of Saheb Al-Quran: a teacher’s day, a school with several halaqat, and a parent following their child.', 'product.html') + `
<section class="sec"><div class="wrap"><h1>Platform tour</h1><div class="grid4">${featEn.map(f => `<div class="card"><h3>${f[0]} ${f[1]}</h3><p>${f[2]}</p></div>`).join('')}</div></div></section>
<section class="sec alt"><div class="wrap narrow"><h2>A teacher’s day</h2><p>The teacher opens the app on their phone, picks the halaqa, takes attendance in a few taps, then records each student’s memorization and review. The system knows where to continue tomorrow. At the end of the week they print the sheet on one page.</p>
<h2>A school with several halaqat</h2><p>The manager creates halaqat with independent settings (days, times and grades), assigns teachers and students, and follows statistics and reports.</p>
<h2>A parent following their child</h2><p>Parents see their child’s attendance, recitation and progress in the Mushaf, without contacting the teacher.</p></div></section>` + ctaEn + footEn;
fs.mkdirSync(path.join(root, 'en'), { recursive: true });
for (const [f, h] of Object.entries(pagesEn)) fs.writeFileSync(path.join(root, 'en', f), h);
// رابط التبديل في الصفحات العربية
for (const f of ['index.html', 'pricing.html', 'product.html']) pages[f] = pages[f].replace('<a class="btn sm" href="/app/">دخول التطبيق</a>', EN_LINK(f) + '<a class="btn sm" href="/app/">دخول التطبيق</a>');
for (const [f, h] of Object.entries(pages)) fs.writeFileSync(path.join(root, f), h);
console.log('built', Object.keys(pages).join(' '));
