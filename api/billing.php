<?php
/* نظام الاشتراكات: الجداول، الباقة الفعلية للحلقة، فحص الحدود. يُضمَّن من index.php بعد بدء الجلسة. */

function planCfg(): array { static $c = null; return $c ??= require __DIR__ . '/plans.config.php'; }

function ensureBilling(): void {
    static $done = false; if ($done) return; $done = true;
    q("CREATE TABLE IF NOT EXISTS subscriptions (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT UNSIGNED NOT NULL, plan VARCHAR(20) NOT NULL, period VARCHAR(10) NOT NULL DEFAULT 'month', status VARCHAR(12) NOT NULL DEFAULT 'active', starts_at DATE NOT NULL, ends_at DATE NULL, grace_until DATE NULL, source VARCHAR(20) NOT NULL DEFAULT 'manual', ext_ref VARCHAR(120) NULL, buyer_email VARCHAR(190) NULL, note VARCHAR(300) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, KEY s (school_id,status), UNIQUE KEY ref (source,ext_ref)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS payment_events (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, provider VARCHAR(20) NOT NULL, event_id VARCHAR(120) NOT NULL, event_type VARCHAR(60) NOT NULL DEFAULT '', payload MEDIUMTEXT NULL, result VARCHAR(200) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY ev (provider,event_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS referrals (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(20) NOT NULL, referrer_school INT UNSIGNED NOT NULL, referred_school INT UNSIGNED NULL, rewarded TINYINT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY c (code,referred_school)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS sponsorships (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT UNSIGNED NULL, sponsor_name VARCHAR(120) NOT NULL DEFAULT '', sponsor_email VARCHAR(190) NOT NULL DEFAULT '', plan VARCHAR(20) NOT NULL DEFAULT 'teacher', status VARCHAR(12) NOT NULL DEFAULT 'pending', kind VARCHAR(12) NOT NULL DEFAULT 'sponsor', note VARCHAR(500) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY k (kind,status)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS affiliates (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, contact VARCHAR(190) NOT NULL DEFAULT '', code VARCHAR(20) NOT NULL, user_id INT UNSIGNED NULL, rate DECIMAL(5,2) NULL, active TINYINT NOT NULL DEFAULT 1, note VARCHAR(300) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY c (code)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS school_aff (school_id INT UNSIGNED NOT NULL PRIMARY KEY, affiliate_id INT UNSIGNED NOT NULL, set_by VARCHAR(10) NOT NULL DEFAULT 'admin', set_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS commissions (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, affiliate_id INT UNSIGNED NOT NULL, school_id INT UNSIGNED NOT NULL, sale_usd DECIMAL(10,2) NOT NULL, rate DECIMAL(5,2) NOT NULL, amount_usd DECIMAL(10,2) NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'pending', tx_ref VARCHAR(120) NOT NULL, payable_at DATE NOT NULL, paid_at DATETIME NULL, note VARCHAR(300) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY t (tx_ref), KEY a (affiliate_id,status)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS sponsor_requests (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT UNSIGNED NOT NULL, plan VARCHAR(10) NOT NULL DEFAULT 'teacher', about VARCHAR(400) NOT NULL DEFAULT '', status VARCHAR(10) NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY u (school_id), KEY k (status)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS sponsor_pays (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, req_id INT UNSIGNED NOT NULL, school_id INT UNSIGNED NOT NULL, donor_name VARCHAR(120) NOT NULL DEFAULT '', donor_phone VARCHAR(40) NOT NULL DEFAULT '', donor_email VARCHAR(190) NOT NULL DEFAULT '', donor_note VARCHAR(500) NOT NULL DEFAULT '', plan VARCHAR(10) NOT NULL DEFAULT 'teacher', period VARCHAR(10) NOT NULL DEFAULT 'month', status VARCHAR(10) NOT NULL DEFAULT 'started', tx_ref VARCHAR(80) NOT NULL DEFAULT '', ip VARCHAR(45) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY k (status), KEY i (ip,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS pending_subs (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL, plan VARCHAR(20) NOT NULL, period VARCHAR(10) NOT NULL, ref VARCHAR(120) NOT NULL, tx VARCHAR(80) NOT NULL DEFAULT '', pk CHAR(32) NOT NULL, claimed_school INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY r (ref), UNIQUE KEY p (pk), KEY e (email)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS notifs (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, kind VARCHAR(20) NOT NULL, title VARCHAR(160) NOT NULL, body VARCHAR(400) NOT NULL DEFAULT '', link VARCHAR(30) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, read_at DATETIME NULL, KEY u (user_id,read_at,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS limit_notices (school_id INT UNSIGNED NOT NULL, kind VARCHAR(8) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (school_id,kind)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS sub_reminders (sub_id INT UNSIGNED NOT NULL, kind VARCHAR(8) NOT NULL, sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (sub_id,kind)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    try { q('ALTER TABLE schools ADD COLUMN country CHAR(2) NULL'); } catch (Throwable $e) { }
    try { q('ALTER TABLE signup_requests ADD COLUMN sp_plan VARCHAR(10) NULL, ADD COLUMN sp_about VARCHAR(400) NULL'); } catch (Throwable $e) { }
    try { q('ALTER TABLE affiliates ADD COLUMN user_id INT UNSIGNED NULL AFTER code'); } catch (Throwable $e) { }
}

/* الاشتراك الساري لحلقة: أحدث اشتراك فعّال/تجريبي/في مهلة السماح، وإلا null (= مجانية) */
function schoolSub(int $sid): ?array {
    ensureBilling();
    $r = q("SELECT * FROM subscriptions WHERE school_id=? AND status IN ('active','trial','grace') AND starts_at<=CURDATE() AND (ends_at IS NULL OR ends_at>=CURDATE() OR (status='grace' AND grace_until>=CURDATE())) ORDER BY FIELD(status,'active','grace','trial'), id DESC LIMIT 1", [$sid])->fetch();
    return $r ?: null;
}
function schoolPlanKey(int $sid): string {
    $s = schoolSub($sid); $k = $s['plan'] ?? 'free'; return isset(planCfg()['plans'][$k]) ? $k : 'free';
}
function planLimit(int $sid, string $kind): ?int {
    $v = planCfg()['plans'][schoolPlanKey($sid)]['limits'][$kind] ?? null; return $v === null ? null : (int)$v;
}
function schoolUsage(int $sid): array {
    return [
        'students' => (int)q('SELECT COUNT(*) FROM students WHERE school_id=?', [$sid])->fetchColumn(),
        'halaqat' => (int)q('SELECT COUNT(*) FROM halaqat WHERE school_id=? AND deleted_at IS NULL', [$sid])->fetchColumn(),
        'teachers' => (int)q("SELECT COUNT(*) FROM users WHERE school_id=? AND role='teacher'", [$sid])->fetchColumn(),
    ];
}
function billingEnforced(): bool { $c = planCfg(); return !empty($c['enforce']) && date('Y-m-d') >= ($c['enforce_from'] ?? '9999-12-31'); }

const BILL_KIND_AR = ['students' => 'الطلاب', 'halaqat' => 'الحلقات', 'teachers' => 'حسابات المعلمين'];
/* فحص إضافة $add عنصر من النوع $kind. يعيد رسالة ترقية لطيفة أو null إن كان مسموحاً */
function limitMsg(int $sid, string $kind, int $add = 1): ?string {
    if (!$sid || !billingEnforced()) return null;
    $lim = planLimit($sid, $kind); if ($lim === null) return null;
    $have = schoolUsage($sid)[$kind] ?? 0; if ($have + $add <= $lim) return null;
    $pl = planCfg()['plans'][schoolPlanKey($sid)]['name'];
    if ($lim === 0) return 'باقتك الحالية «' . $pl . '» لا تتضمن إضافة ' . BILL_KIND_AR[$kind] . '. يمكنك الترقية من صفحة «اشتراكي» — بياناتك الحالية محفوظة كاملة.';
    return 'وصلتَ إلى حد باقتك «' . $pl . '» (' . $lim . ' من ' . BILL_KIND_AR[$kind] . '). يمكنك الترقية من صفحة «اشتراكي» لمواصلة الإضافة — بياناتك الحالية محفوظة كاملة.';
}
function limitCheck(int $sid, string $kind, int $add = 1): void { $m = limitMsg($sid, $kind, $add); if ($m) fail($m, 402); }

/* حالة الاشتراك للعرض في صفحة «اشتراكي» */
function subStatus(int $sid): array {
    $c = planCfg(); $k = schoolPlanKey($sid); $sub = schoolSub($sid); $u = schoolUsage($sid); $p = $c['plans'][$k];
    $over = []; foreach (['students', 'halaqat', 'teachers'] as $kd) { $l = $p['limits'][$kd] ?? null; if ($l !== null && $u[$kd] > $l) $over[] = $kd; }
    return ['plan' => $k, 'plan_name' => $p['name'], 'sub' => $sub ? ['status' => $sub['status'], 'period' => $sub['period'], 'ends_at' => $sub['ends_at'], 'grace_until' => $sub['grace_until'], 'source' => $sub['source']] : null,
        'limits' => $p['limits'], 'usage' => $u, 'features' => $p['features'], 'over' => $over, 'enforced' => billingEnforced(), 'ref_set' => (bool)q('SELECT 1 FROM school_aff WHERE school_id=?', [$sid])->fetchColumn(), 'currency' => $c['currency'] ?? '$', 'enforce_from' => $c['enforce_from'],
        'plans' => array_map(fn($x) => ['name' => $x['name'], 'price_month' => $x['price_month'], 'price_year' => $x['price_year'], 'limits' => $x['limits']], $c['plans']),
        'pay_links' => $c['pay_links']];
}

/* ---------- الشركاء والعمولات ---------- */
function affCfg(): array { $sar = (float)setting('aff_cap_sar', '100'); return ['rate' => (float)setting('aff_rate', '25'), 'max_rate' => (float)setting('aff_max_rate', '25'), 'cap_sar' => $sar, 'cap_usd' => round($sar / 3.75), 'cap' => round($sar / 3.75), 'hold' => (int)setting('aff_hold_days', '30')]; }
/* ينشئ عمولة لأول عملية شراء لحلقة محالة. مرة واحدة لكل حلقة (أول دفعة فقط). */
function affCommission(int $sch, string $plan, string $per, string $tx, string $buyerEmail): string {
    $a = q('SELECT a.* FROM school_aff sa JOIN affiliates a ON a.id=sa.affiliate_id WHERE sa.school_id=? AND a.active=1', [$sch])->fetch(); if (!$a) return '';
    if (q('SELECT 1 FROM commissions WHERE school_id=?', [$sch])->fetchColumn()) return '';
    if ($buyerEmail !== '' && strcasecmp(trim($a['contact']), $buyerEmail) === 0) return 'aff-self';
    $c = affCfg(); $sale = (float)(planCfg()['plans'][$plan]['price_' . $per] ?? 0); if ($sale <= 0) return '';
    $rate = min($a['rate'] !== null ? (float)$a['rate'] : $c['rate'], $c['max_rate']); $amt = round(min($sale * $rate / 100, $c['cap']), 2);
    q('INSERT IGNORE INTO commissions (affiliate_id,school_id,sale_usd,rate,amount_usd,tx_ref,payable_at) VALUES (?,?,?,?,?,?,DATE_ADD(CURDATE(), INTERVAL ? DAY))', [$a['id'], $sch, $sale, $rate, $amt, $tx, $c['hold']]);
    return ' +commission:' . $amt;
}

/* ================= إشعارات المدير + بريد موحّد القالب ================= */
/** يرسل رسالة بالقالب الموحّد (mailLayout) — كل رسائل المنصة تمر من هنا أو من دوال mail.php التي تستخدم القالب نفسه */
function sendNotice(string $to, string $subject, string $title, string $innerHtml, string $plain, string $kind = 'notice', string $btnUrl = '', string $btnLabel = ''): array {
    $inner = $innerHtml . ($btnUrl !== '' ? mailBtn($btnUrl, $btnLabel) : '');
    return smtpSend($to, $subject, mailLayout($title, $inner, $title), $plain . mailPlainFoot(), $kind);
}
/** تحديد الباقة من اسم الخطة في Hotmart إن لم يطابق رمز العرض (مثلاً عند استخدام كوبون) */
function periodInterval(string $per): string { return $per === 'year3' ? '3 YEAR' : ($per === 'year' ? '1 YEAR' : '1 MONTH'); }
function periodName(string $per): string { return $per === 'year3' ? 'ثلاث سنوات' : ($per === 'year' ? 'سنوي' : 'شهري'); }
function planFromName(string $n): ?array {
    $n = mb_strtolower($n);
    $plan = (str_contains($n, 'مدرسة') || str_contains($n, 'school') || str_contains($n, 'جمعية')) ? 'school' : ((str_contains($n, 'معلم') || str_contains($n, 'teacher')) ? 'teacher' : '');
    if ($plan === '') return null;
    $per = (str_contains($n, '3 سنوات') || str_contains($n, 'ثلاث') || str_contains($n, '3 year') || str_contains($n, 'three')) ? 'year3'
        : ((str_contains($n, 'سنوي') || str_contains($n, 'سنة') || str_contains($n, 'year') || str_contains($n, 'annual')) ? 'year' : ((str_contains($n, 'شهري') || str_contains($n, 'month')) ? 'month' : ''));
    return $per === '' ? null : [$plan, $per];
}
/** دفعة بلا حساب: نحفظها بانتظار التسجيل، ونعيد رمز الرابط الخاص بالمشتري */
function pendingCreate(string $email, string $plan, string $per, string $ref, string $tx): string {
    $ex = q('SELECT pk FROM pending_subs WHERE ref=?', [$ref])->fetchColumn(); if ($ex) return (string)$ex;
    $pk = bin2hex(random_bytes(16));
    q('INSERT INTO pending_subs (email,plan,period,ref,tx,pk) VALUES (?,?,?,?,?,?)', [$email, $plan, $per, $ref, $tx, $pk]);
    return $pk;
}
/** يفعّل الاشتراك المدفوع المنتظر على المدرسة المنشأة حديثاً */
function pendingApply(array $p, int $sch): void {
    $int = periodInterval((string)$p['period']);
    q("INSERT IGNORE INTO subscriptions (school_id,plan,period,status,starts_at,ends_at,source,ext_ref,buyer_email) VALUES (?,?,?,'active',CURDATE(),DATE_ADD(CURDATE(), INTERVAL $int),'hotmart',?,?)", [$sch, $p['plan'], $p['period'], $p['ref'], $p['email']]);
    q('UPDATE pending_subs SET claimed_school=? WHERE id=?', [$sch, $p['id']]);
    if ($p['tx'] !== '') affCommission($sch, $p['plan'], $p['period'], $p['tx'], $p['email']);
}
function gatewayNote(): string { return '<p style="margin:14px 0 0;padding:10px 12px;background:#faf6e8;border-radius:8px;font-size:13px;color:#5b6b64;">ℹ️ <b>Hotmart</b> بوابة دفع فقط، وليست المنصة. ستصلك منها رسائل (إنشاء كلمة مرور ومنطقة أعضاء) <b>يمكنك تجاهلها تماماً</b>؛ كل شيء يتم هنا في «صاحب القرآن».</p>'; }
/** رسالة للمشتري من بريد المنصة: تأكيد التفعيل، أو رابط إكمال التسجيل وتفعيل الباقة تلقائياً */
function buyerMail(string $email, string $res, string $plan, string $per, string $pk = ''): void {
    if (!mailCfg()['enabled'] || !filter_var($email, FILTER_VALIDATE_EMAIL)) return;
    $pn = sponsorPlanName($plan) . ' — ' . periodName($per); $site = 'https://tahfidh.ipickhost.com/app/';
    if (str_starts_with($res, 'activated') || str_starts_with($res, 'renewed')) {
        sendNotice($email, 'تم تفعيل اشتراكك في صاحب القرآن', 'تم تفعيل اشتراكك ✅', '<p style="margin:0 0 10px;">وصلنا دفعك وفُعِّلت الباقة على حسابك تلقائياً.</p>' . mailBox(['الباقة' => $pn, 'الحساب' => $email]) . '<p style="margin:0;color:#6b7d75;font-size:13px;">ادخل بنفس بريدك وكلمة مرورك في المنصة.</p>' . gatewayNote(), "تم تفعيل اشتراكك ($pn). ادخل من: $site", 'buyer', $site, 'الدخول إلى المنصة');
    } elseif (str_starts_with($res, 'no-account') && $pk !== '') {
        $reg = 'https://tahfidh.ipickhost.com/app/?signup=1&pk=' . $pk;
        sendNotice($email, 'أكمل تسجيلك في صاحب القرآن — باقتك جاهزة', 'شكراً لك، دفعك وصلنا 🌿', '<p style="margin:0 0 10px;">باقتك المدفوعة جاهزة وتنتظرك. كل ما عليك إنشاء حسابك (اسم وكلمة مرور)، وتُفعَّل الباقة <b>تلقائياً</b> بمجرد التسجيل، بدون انتظار موافقة.</p>' . mailBox(['الباقة' => $pn, 'البريد' => $email]) . '<p style="margin:0;color:#6b7d75;font-size:13px;">الرابط خاص بك ويعمل مرة واحدة. ثم تدخل دائماً ببريدك وكلمة المرور التي تختارها.</p>' . gatewayNote(), "باقتك ($pn) جاهزة. أكمل تسجيلك بالرابط (خاص بك): $reg — Hotmart بوابة دفع فقط، تجاهل رسائلها.", 'buyer', $reg, 'إكمال التسجيل وتفعيل الباقة');
        notifyAdmins('subs', 'دفعة بانتظار تسجيل المشتري', 'دفعة بانتظار تسجيل المشتري', ['بريد الدفع' => $email, 'الباقة' => $pn], 'أُرسل للمشتري رابط تسجيل خاص، وتُفعَّل باقته تلقائياً عند تسجيله.');
    }
}
function mailHello(string $name): string { return '<p style="margin:0 0 8px;font-size:17px;font-weight:bold;color:#0b5d45;">مرحباً ' . h($name) . ' 🌿</p>'; }
function mailBox(array $rows): string {
    $o = '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0;width:100%;border:1px solid #e8e2d3;border-radius:10px;font-size:14px;">'; $i = 0;
    foreach ($rows as $k => $v) { if ($v === '' || $v === null) continue; $o .= '<tr><td style="padding:8px 12px;color:#6b7d75;width:34%;' . ($i ? 'border-top:1px solid #f0ece0;' : '') . '">' . h((string)$k) . '</td><td style="padding:8px 12px;' . ($i ? 'border-top:1px solid #f0ece0;' : '') . '">' . h((string)$v) . '</td></tr>'; $i++; }
    return $o . '</table>';
}
function notifyEmails(): array {
    $tos = array_values(array_filter(array_map('trim', explode(',', cfgv('contact_email')))));
    if (!$tos) { $a1 = (string)q("SELECT email FROM users WHERE role='admin' AND email IS NOT NULL AND email<>'' ORDER BY id LIMIT 1")->fetchColumn(); if ($a1 !== '') $tos = [$a1]; }
    return array_slice($tos, 0, 5);
}
/** إشعار لمدير المنصة: يظهر في «الرسائل والاقتراحات» بلوحة التحكم ويصل على بريدات الإشعار */
/** إشعار داخل التطبيق (الجرس) */
function pushNotif(int $uid, string $kind, string $title, string $body = '', string $link = ''): void {
    try { ensureBilling(); q('INSERT INTO notifs (user_id,kind,title,body,link) VALUES (?,?,?,?,?)', [$uid, mb_substr($kind, 0, 20), mb_substr($title, 0, 160), mb_substr($body, 0, 400), mb_substr($link, 0, 30)]);
        q('DELETE FROM notifs WHERE user_id=? AND id NOT IN (SELECT id FROM (SELECT id FROM notifs WHERE user_id=? ORDER BY id DESC LIMIT 100) t)', [$uid, $uid]); } catch (Throwable $e) { }
}
function notifRole(string $role, string $kind, string $title, string $body = '', string $link = ''): void {
    try { foreach (q('SELECT id FROM users WHERE role=? AND active=1', [$role])->fetchAll() as $u) pushNotif((int)$u['id'], $kind, $title, $body, $link); } catch (Throwable $e) { }
}
function notifSchool(int $sid, string $kind, string $title, string $body = '', string $link = ''): void {
    try { foreach (q("SELECT id FROM users WHERE school_id=? AND role='school_admin' AND active=1", [$sid])->fetchAll() as $u) pushNotif((int)$u['id'], $kind, $title, $body, $link); } catch (Throwable $e) { }
}
function notifyAdmins(string $kind, string $subject, string $title, array $rows, string $line = ''): void {
    $plain = $title . "\n" . ($line !== '' ? $line . "\n" : '');
    foreach ($rows as $k => $v) if ($v !== '' && $v !== null) $plain .= "$k: $v\n";
    $bn = ''; foreach ($rows as $k => $v) if ($v !== '' && $v !== null && mb_strlen($bn) < 200) $bn .= ($bn !== '' ? ' • ' : '') . $v;
    notifRole('admin', $kind === 'sponsor' ? 'sponsor' : ($kind === 'subs' ? 'sub' : 'contact'), $title, $bn, in_array($kind, ['sponsor', 'subs'], true) ? 'subs' : 'inbox');
    try { q('INSERT INTO feedback (kind,name,email,message,ip) VALUES (?,?,?,?,?)', [mb_substr($kind, 0, 12), 'إشعار المنصة', '', mb_substr(trim($plain), 0, 2000), ip()]); } catch (Throwable $e) { }
    if (!mailCfg()['enabled']) return;
    $inner = '<p style="margin:0 0 6px;font-size:17px;font-weight:bold;color:#0b5d45;">' . h($title) . '</p>' . ($line !== '' ? '<p style="margin:0;">' . h($line) . '</p>' : '') . mailBox($rows);
    foreach (notifyEmails() as $to) { try { sendNotice($to, '@@PN@@ — ' . $subject, $title, $inner, $plain, 'notify'); } catch (Throwable $e) { } }
}
function schoolAdminMails(int $sid): array {
    return q("SELECT name,email FROM users WHERE school_id=? AND role='school_admin' AND email IS NOT NULL AND email<>''", [$sid])->fetchAll();
}

/* ================= كفالة الحلقات ================= */
function sponsorPlanName(string $plan): string { return planCfg()['plans'][$plan]['name'] ?? $plan; }
/** عند وصول الدفع: تُعلَّم العملية مدفوعة والطلب «مكفول»، ويُشعَر المدير والحلقة */
function sponsorPaid(array $p, string $tx, string $buyer): void {
    q("UPDATE sponsor_pays SET status='paid', tx_ref=? WHERE id=?", [mb_substr($tx, 0, 80), $p['id']]);
    q("UPDATE sponsor_requests SET status='funded', updated_at=NOW() WHERE id=?", [$p['req_id']]);
    $sc = q('SELECT name FROM schools WHERE id=?', [$p['school_id']])->fetch(); $sn = (string)($sc['name'] ?? '');
    $who = $p['donor_name'] !== '' ? $p['donor_name'] : 'فاعل خير'; $per = periodName((string)$p['period']);
    notifyAdmins('sponsor', 'تمت كفالة حلقة', 'تمت كفالة حلقة 🎉', ['الحلقة' => $sn, 'الباقة' => sponsorPlanName($p['plan']) . " ($per)", 'الكافل' => $who, 'جواله' => $p['donor_phone'], 'بريده' => $p['donor_email'] ?: $buyer, 'ملاحظاته' => $p['donor_note'], 'رقم العملية' => $tx]);
    notifSchool((int)$p['school_id'], 'sponsor', 'تمت كفالة اشتراك حلقتكم 🤝', 'من ' . $who, 'sub');
    $dm = strtolower(trim((string)($p['donor_email'] ?: $buyer)));   // رسالة شكر للكافل (دون أي بيانات عن الحلقة سوى اسمها)
    if ($dm !== '' && filter_var($dm, FILTER_VALIDATE_EMAIL) && mailCfg()['enabled']) {
        try { sendNotice($dm, 'شكراً لكفالتك — @@PN@@', 'جزاك الله خيراً 🌿', '<p style="margin:0 0 10px;">وصلتنا كفالتك لاشتراك حلقة <b>' . h($sn) . '</b>، وتم تفعيل باقتها وإشعار أهلها. تقبّل الله منك.</p>' . mailBox(['الباقة' => sponsorPlanName($p['plan']), 'المدة' => $per]) . '<p style="margin:0;color:#6b7d75;font-size:13px;">الكفالة تغطي اشتراك المنصة فقط. وللتذكير فإن <b>Hotmart</b> بوابة دفع فقط، فيمكنك تجاهل رسائلها الأخرى (كلمة المرور ومنطقة الأعضاء) فلا حاجة لحساب لديها.</p>', 'شكراً لكفالتك لاشتراك حلقة ' . $sn . ' (' . sponsorPlanName($p['plan']) . ' — ' . $per . '). Hotmart بوابة دفع فقط، تجاهل رسائلها الأخرى.', 'sponsor'); } catch (Throwable $e) { }
    }
    foreach (schoolAdminMails((int)$p['school_id']) as $u) {
        $inner = mailHello($u['name']) . '<p style="margin:0;">تمت كفالة اشتراك حلقتكم <b>' . h($sn) . '</b> في منصة @@PN@@ من <b>' . h($who) . '</b>، وأصبحت حلقتكم على باقة <b>' . h(sponsorPlanName($p['plan'])) . '</b> (' . h($per) . ').</p>'
            . '<p style="margin:12px 0 0;">جزاه الله خيراً، وتقبّل منه ومنكم. الكفالة تغطي اشتراك المنصة فقط.</p>';
        try { sendNotice($u['email'], 'تمت كفالة اشتراك حلقتكم', 'تمت كفالة حلقتكم', $inner, "مرحباً {$u['name']}\nتمت كفالة اشتراك حلقتكم $sn من $who، وأصبحت على باقة " . sponsorPlanName($p['plan']) . '.', 'sponsor', mailCfg()['site_url'] . '/app/', 'فتح المنصة'); } catch (Throwable $e) { }
    }
}

/* تنبيه الحسابات التي تتجاوز حدود باقتها قبل بدء تطبيق الحدود (14 يوماً ثم يومان) */
function runLimitNotices(): int {
    ensureBilling(); $c = planCfg(); $n = 0;
    if (empty($c['enforce']) || empty($c['enforce_from'])) return 0;
    $days = (int)floor((strtotime($c['enforce_from']) - strtotime(date('Y-m-d'))) / 86400);
    if ($days < 0 || $days > 14) return 0;
    $kind = $days <= 2 ? 'd2' : 'd14'; $site = mailCfg()['site_url']; $names = ['students' => 'الطلاب', 'halaqat' => 'الحلقات', 'teachers' => 'المعلمون'];
    foreach (q('SELECT id,name FROM schools WHERE active=1')->fetchAll() as $s) {
        $sid = (int)$s['id']; if (q('SELECT 1 FROM limit_notices WHERE school_id=? AND kind=?', [$sid, $kind])->fetchColumn()) continue;
        $st = subStatus($sid); if (!$st['over'] || $st['plan'] === 'enterprise') continue;
        $rows = []; foreach ($st['over'] as $kd) $rows[$names[$kd]] = $st['usage'][$kd] . ' من أصل ' . $st['limits'][$kd];
        $date = $c['enforce_from']; $pn = $st['plan_name'];
        notifSchool($sid, 'sub', 'ستبدأ حدود الباقة في ' . $date, 'استخدامك يتجاوز حدود باقة ' . $pn . '. بياناتك محفوظة.', 'sub');
        $inner = '<p style="margin:0 0 10px;">تبدأ حدود الباقات بالتطبيق في <b>' . h($date) . '</b>. حلقتك <b>' . h($s['name']) . '</b> على باقة <b>' . h($pn) . '</b> ويتجاوز استخدامها حدودها:</p>' . mailBox($rows)
            . '<p style="margin:0;">لن تُحذف أي بيانات، ويبقى التسميع والحضور والتصدير متاحاً. بعد هذا التاريخ يتوقف إضافة جديد حتى تُرقّي باقتك أو تُقلّل الاستخدام.</p>';
        foreach (schoolAdminMails($sid) as $u) { try { sendNotice($u['email'], '@@PN@@ — ستبدأ حدود الباقة قريباً', 'ستبدأ حدود الباقة قريباً', mailHello($u['name']) . $inner, strip_tags(str_replace(['</p>', '<br>'], "\n", $inner)), 'limits', $site . '/app/', 'عرض باقتي'); $n++; } catch (Throwable $e) { } }
        q('INSERT IGNORE INTO limit_notices (school_id,kind) VALUES (?,?)', [$sid, $kind]);
    }
    return $n;
}

/* ================= تذكيرات انتهاء الاشتراك (تُستدعى من cron يومياً) ================= */
function runSubReminders(): array {
    ensureBilling(); $sent = 0; $c = planCfg(); $site = mailCfg()['site_url'];
    $rows = q("SELECT sb.*, DATEDIFF(sb.ends_at, CURDATE()) d, sc.name sname FROM subscriptions sb JOIN schools sc ON sc.id=sb.school_id WHERE sb.status IN ('active','trial','grace') AND sb.ends_at IS NOT NULL AND sb.ends_at BETWEEN DATE_SUB(CURDATE(), INTERVAL 3 DAY) AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)")->fetchAll();
    foreach ($rows as $s) {
        $d = (int)$s['d']; $kind = $d < 0 ? 'ended' : ($d <= 1 ? 'd1' : ($d <= 7 ? 'd7' : ''));
        if ($kind === '' || $d > 7) continue;
        if ($kind === 'd7' && $d > 7) continue;
        if (q('SELECT 1 FROM sub_reminders WHERE sub_id=? AND kind=?', [$s['id'], $kind])->fetchColumn()) continue;
        if ($kind === 'd1' && q("SELECT 1 FROM sub_reminders WHERE sub_id=? AND kind='ended'", [$s['id']])->fetchColumn()) continue;
        $pn = $c['plans'][$s['plan']]['name'] ?? $s['plan']; $end = $s['ends_at'];
        $title = $kind === 'ended' ? 'انتهى اشتراكك' : ($kind === 'd1' ? 'ينتهي اشتراكك غداً' : 'يقترب موعد انتهاء اشتراكك');
        $body = $kind === 'ended'
            ? '<p style="margin:0;">انتهت مدة اشتراك <b>' . h($s['sname']) . '</b> في باقة <b>' . h($pn) . '</b> بتاريخ <b>' . h($end) . '</b>، وعادت الحلقة إلى الباقة المجانية. <b>بياناتك كلها محفوظة ولم يُحذف منها شيء.</b></p><p style="margin:12px 0 0;">يمكنك التجديد في أي وقت من صفحة «اشتراكي».</p>'
            : '<p style="margin:0;">ينتهي اشتراك <b>' . h($s['sname']) . '</b> في باقة <b>' . h($pn) . '</b> بتاريخ <b>' . h($end) . '</b> (بعد ' . $d . ' ' . ($d == 1 ? 'يوم' : 'أيام') . ').</p><p style="margin:12px 0 0;">إن كان التجديد التلقائي مفعّلاً في بوابة الدفع فلا حاجة لأي إجراء، وإلا فجدّد من صفحة «اشتراكي» حتى لا تعود الحلقة إلى الباقة المجانية.</p>';
        $to = []; foreach (schoolAdminMails((int)$s['school_id']) as $u) $to[strtolower($u['email'])] = $u['name'];
        if (!empty($s['buyer_email']) && filter_var($s['buyer_email'], FILTER_VALIDATE_EMAIL) && $s['source'] !== 'sponsor' && !q("SELECT 1 FROM sponsor_pays WHERE school_id=? AND status='paid' AND ?<>''", [$s['school_id'], $s['buyer_email']])->fetchColumn()) $to[strtolower($s['buyer_email'])] = $to[strtolower($s['buyer_email'])] ?? '';
        foreach ($to as $em => $nm) { try { $r = sendNotice($em, '@@PN@@ — ' . $title, $title, mailHello($nm !== '' ? $nm : 'عزيزي المشترك') . $body, strip_tags(str_replace(['</p>', '<br>'], "\n", $body)), 'sub_reminder', $site . '/app/', 'فتح «اشتراكي»'); if (!empty($r['ok'])) $sent++; } catch (Throwable $e) { } }
        notifSchool((int)$s['school_id'], 'sub', $title, $s['sname'] . ' — ' . $pn . ' — ' . $end, 'sub');
        q('INSERT IGNORE INTO sub_reminders (sub_id,kind) VALUES (?,?)', [$s['id'], $kind]);
        if ($kind === 'ended') notifyAdmins('subs', 'انتهى اشتراك', 'انتهى اشتراك حلقة', ['الحلقة' => $s['sname'], 'الباقة' => $pn, 'انتهى في' => $end]);
    }
    /* الحلقات المكفولة التي انتهت كفالتها تعود لقائمة الكفالة */
    q("UPDATE sponsor_requests r SET r.status='open', r.updated_at=NOW() WHERE r.status='funded' AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.school_id=r.school_id AND s.status IN ('active','trial','grace') AND (s.ends_at IS NULL OR s.ends_at>=CURDATE()))");
    return ['reminders_sent' => $sent, 'limit_notices' => runLimitNotices()];
}
