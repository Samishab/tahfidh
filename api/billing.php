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
