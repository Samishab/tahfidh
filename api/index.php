<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Riyadh');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$cfg = require dirname(__DIR__, 2) . '/tahfidh_config.php';
$AYAHS = require __DIR__ . '/quran.php';
const GRADES = ['ممتاز', 'جيد جداً', 'جيد', 'مقبول', 'إعادة'];
const RIWAYAT = ['hafs', 'hafs_qasr', 'shuba', 'qalun', 'warsh', 'bazzi', 'qunbul', 'duri_a', 'susi', 'hisham', 'zakwan', 'khalaf_h', 'khallad', 'abulharith', 'duri_k', 'wardan', 'jammaz', 'ruways', 'rawh', 'ishaq', 'idris'];

/* ---------- سلة المحذوفات (حذف ناعم) ----------
   كل حذف يحفظ نسخة كاملة من الصفوف في deleted_items مع من حذف ومتى ومن أين، ثم يُحذف من الجداول فيختفي من النظام.
   يستطيع مدير النظام (admin) استرجاعها. specs: [جدول => [شرط, معاملات]] */
function archive(string $kind, int $refId, string $label, int $schoolId, array $specs): void {
    q("CREATE TABLE IF NOT EXISTS deleted_items (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(30) NOT NULL, ref_id INT UNSIGNED NOT NULL, label VARCHAR(250) NOT NULL DEFAULT '', school_id INT UNSIGNED NULL, payload LONGTEXT NOT NULL, deleted_by INT UNSIGNED NULL, deleted_by_name VARCHAR(120) NOT NULL DEFAULT '', deleted_by_role VARCHAR(30) NOT NULL DEFAULT '', ip VARCHAR(64) NOT NULL DEFAULT '', deleted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, restored_at DATETIME NULL, KEY k (kind, ref_id), KEY d (deleted_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $data = [];
    foreach ($specs as $t => [$w, $a]) { $rows = q("SELECT * FROM $t WHERE $w", $a)->fetchAll(PDO::FETCH_ASSOC); if ($rows) $data[$t] = $rows; }
    $uid = $_SESSION['uid'] ?? null; $me = $uid ? q('SELECT name,username,role FROM users WHERE id=?', [$uid])->fetch() : null;
    q('INSERT INTO deleted_items (kind,ref_id,label,school_id,payload,deleted_by,deleted_by_name,deleted_by_role,ip) VALUES (?,?,?,?,?,?,?,?,?)',
        [$kind, $refId, mb_substr($label, 0, 250), $schoolId ?: null, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), $uid, ($me['name'] ?? '') . ' (' . ($me['username'] ?? '') . ')', $me['role'] ?? '', ip()]);
}
const RESTORE_ORDER = ['schools', 'users', 'students', 'enrollments', 'student_teacher', 'parent_student', 'attendance', 'records', 'certificates', 'messages', 'message_reads', 'ijaza_tpl', 'ijazat'];
/* ---------- أدوات ---------- */
function out($d, int $c = 200): never { http_response_code($c); echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function fail(string $m, int $c = 400): never { out(['error' => $m], $c); }
function body(): array {
    static $b = null;
    if ($b === null) { $b = json_decode(file_get_contents('php://input') ?: '[]', true); if (!is_array($b)) $b = []; }
    return $b;
}
function db(): PDO {
    static $p = null; global $cfg;
    if (!$p) $p = new PDO("mysql:host={$cfg['db_host']};dbname={$cfg['db_name']};charset=utf8mb4", $cfg['db_user'], $cfg['db_pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    return $p;
}
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function str(string $k, int $max = 255): string { $v = body()[$k] ?? ''; return mb_substr(trim(is_string($v) ? $v : ''), 0, $max); }
function genPass(): string {
    $a = 'abcdefghjkmnpqrstuvwxyz23456789'; $p = '';
    for ($i = 0; $i < 8; $i++) $p .= $a[random_int(0, strlen($a) - 1)];
    return $p;
}
function ip(): string { return substr($_SERVER['REMOTE_ADDR'] ?? '0', 0, 45); }

/* ---------- الجلسة ---------- */
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$sp = dirname(__DIR__, 2) . '/tahfidh_sessions';
if (is_dir($sp)) session_save_path($sp);
ini_set('session.gc_maxlifetime', '2592000');
ini_set('session.use_strict_mode', '1');
session_name('tahfidh_sid');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
session_start();
require __DIR__ . '/billing.php';

// حماية CSRF: الطلبات المعدِّلة تتطلب ترويسة مخصصة لا يمكن لموقع آخر إرسالها
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_GET['r'] ?? '') !== 'hotmart_webhook' && ($_SERVER['HTTP_X_TAHFIDH'] ?? '') !== '1') fail('طلب غير مصرح', 403);

function schoolBlocked(?int $sid): ?string {
    if (!$sid) return null;
    static $c = [];
    if (!array_key_exists($sid, $c)) $c[$sid] = q('SELECT active,expires_at FROM schools WHERE id=?', [$sid])->fetch() ?: null;
    $r = $c[$sid]; if (!$r) return null;
    if (!(int)$r['active']) return 'هذه الحلقة موقوفة حالياً، تواصل مع الإدارة';
    if ($r['expires_at'] && $r['expires_at'] < date('Y-m-d')) return 'انتهت مدة اشتراك هذه الحلقة، تواصل مع الإدارة';
    return null;
}
function user(): ?array {
    static $u = false;
    if ($u === false) {
        $u = null;
        if (!empty($_SESSION['uid'])) $u = q('SELECT * FROM users WHERE id=? AND active=1', [$_SESSION['uid']])->fetch() ?: null;
        if ($u && $u['role'] !== 'admin' && schoolBlocked($u['school_id'] ? (int)$u['school_id'] : null)) $u = null;
    }
    return $u;
}
function need(string ...$roles): array {
    $u = user();
    if (!$u) fail('يلزم تسجيل الدخول', 401);
    if ($roles && !in_array($u['role'], $roles, true)) fail('غير مصرح', 403);
    return $u;
}
/** شرط SQL يحدد الطلاب المسموح للمستخدم برؤيتهم */
function scope(array $u, string $col = 'id'): array {
    return match ($u['role']) {
        'admin' => ['1=1', []],
        'school_admin' => ["$col IN (SELECT id FROM students WHERE school_id=?)", [$u['school_id']]],
        'teacher' => ["$col IN (SELECT st.student_id FROM student_teacher st JOIN students sx ON sx.id=st.student_id WHERE st.teacher_id=? AND sx.school_id=?)", [$u['id'], $u['school_id']]],
        'parent' => ["$col IN (SELECT student_id FROM parent_student WHERE parent_id=?)", [$u['id']]],
        default => ["$col IN (SELECT id FROM students WHERE user_id=?)", [$u['id']]],
    };
}
function canSee(array $u, int $sid): bool {
    [$w, $p] = scope($u);
    return (bool)q("SELECT 1 FROM students WHERE id=? AND $w", [$sid, ...$p])->fetchColumn();
}
/** هل يحق لهذا المستخدم استعمال رواية غير حفص؟ (المعلم يفعّلها بنفسه من حسابه) */
function qiraatAllowed(array $u, ?int $teacherId): bool {
    if (!empty($u['qiraat'])) return true;
    if (in_array($u['role'], ['admin', 'school_admin'], true) && $teacherId) return (bool)q('SELECT qiraat FROM users WHERE id=?', [$teacherId])->fetchColumn();
    return false;
}
/** مدير النظام يملك كل شيء، ومدير المدرسة يملك مدرسته فقط */
function mgrOwns(array $me, $schoolId): bool { return $me['role'] === 'admin' || (int)$schoolId === (int)$me['school_id']; }
/** هل يحق للمستخدم استعمال القراءات لهذا الطالب؟ (هو أو أحد معلمي الطالب فعّلها) */
function qiraatAllowedFor(array $u, int $sid): bool {
    if (!empty($u['qiraat'])) return true;
    if (in_array($u['role'], ['admin', 'school_admin'], true))
        return (bool)q('SELECT 1 FROM student_teacher st JOIN users t ON t.id=st.teacher_id WHERE st.student_id=? AND t.qiraat=1 LIMIT 1', [$sid])->fetchColumn();
    return false;
}
function qiraatAllowedAny(array $u, array $teacherIds): bool {
    if (!empty($u['qiraat'])) return true;
    if (!in_array($u['role'], ['admin', 'school_admin'], true) || !$teacherIds) return false;
    return (bool)q('SELECT 1 FROM users WHERE qiraat=1 AND id IN (' . implode(',', array_map('intval', $teacherIds)) . ') LIMIT 1')->fetchColumn();
}
/* الحافظ: معلَّم «أتمّ الحفظ» أو اكتمل محفوظه (تسميع الحفظ + المحفوظ قبل التسجيل) */
function isHafiz(array $s): bool {
    global $AYAHS;
    if (!empty($s['hafiz'])) return true;
    $before = [0]; foreach ($AYAHS as $i => $n) $before[$i + 1] = $before[$i] + $n;
    $abs = fn(int $su, int $a) => $before[$su - 1] + $a;
    $m = [];
    $mark = function (int $a, int $b) use (&$m) { for ($i = $a; $i <= $b; $i++) $m[$i] = 1; };
    foreach (q("SELECT surah,surah_to,ayah_from,ayah_to FROM records WHERE student_id=? AND type='hifz' AND enrollment_id IS NULL", [(int)$s['id']])->fetchAll() as $r)
        $mark($abs((int)$r['surah'], (int)$r['ayah_from']), $abs((int)($r['surah_to'] ?: $r['surah']), (int)$r['ayah_to']));
    $p = json_decode($s['prior_mem'] ?? '', true) ?: [];
    $su = (int)($p['surah'] ?? 0);
    if ($su) {
        $a = (int)($p['ayah'] ?? 0) ?: $AYAHS[$su - 1];
        if ($p['dir'] === 'nas') { if ($su < 114) $mark($abs($su + 1, 1), $before[114]); $mark($abs($su, 1), $abs($su, $a)); }
        if ($p['dir'] === 'fatiha') $mark(1, $abs($su, $a));
    }
    $juz = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
    foreach ($p['juz'] ?? [] as $j) { $from = $abs($juz[$j - 1][0], $juz[$j - 1][1]); $mark($from, $j < 30 ? $abs($juz[$j][0], $juz[$j][1]) - 1 : $before[114]); }
    return count($m) >= $before[114];
}
function ensureAtt(): void {
    q("CREATE TABLE IF NOT EXISTS attendance (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, student_id INT UNSIGNED NOT NULL, school_id INT UNSIGNED NULL, att_date DATE NOT NULL, session VARCHAR(40) NOT NULL DEFAULT '', status ENUM('present','absent','late') NOT NULL DEFAULT 'present', arrive CHAR(5) NULL, leave_t CHAR(5) NULL, lesson TINYINT(1) NULL, review TINYINT(1) NULL, disc TINYINT(1) NULL, score DECIMAL(4,1) NULL, note VARCHAR(200) NOT NULL DEFAULT '', created_by INT UNSIGNED NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY uq_att (student_id, att_date, session), KEY d (att_date)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
/* تاريخ التحاق الطالب بالمدرسة والحلقة: ما قبله لا يُحتسب حضوراً ولا غياباً. الفارغ = تاريخ إضافته للمنصة */
function ensureJoin(): void {
    static $done = false; if ($done) return; $done = true; if (setting('mig_join') === '1') return;
    try { q('ALTER TABLE students ADD COLUMN join_school DATE NULL, ADD COLUMN join_halaqa DATE NULL'); } catch (Throwable $e) { if (!str_contains($e->getMessage(), 'Duplicate column')) throw $e; }
    setSetting('mig_join', '1');
}
function ensureHq(): void {
    q("CREATE TABLE IF NOT EXISTS halaqat (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT UNSIGNED NOT NULL, name VARCHAR(80) NOT NULL, created_by INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME NULL, deleted_by INT UNSIGNED NULL, KEY s (school_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS att_cfg (school_id INT UNSIGNED NOT NULL PRIMARY KEY, cfg TEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    q("CREATE TABLE IF NOT EXISTS att_cfg_h (halaqa_id INT UNSIGNED NOT NULL PRIMARY KEY, cfg TEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function attCfg(int $school): array {
    $d = ['days' => [0, 1, 2, 3, 4], 'grades' => [['min' => 100, 'label' => 'ممتاز'], ['min' => 80, 'label' => 'جيد جداً'], ['min' => 60, 'label' => 'جيد'], ['min' => 40, 'label' => 'مقبول'], ['min' => 0, 'label' => 'ضعيف']], 'cols' => ['lesson', 'review', 'disc'], 'arrive' => '', 'leave' => ''];
    $j = $school ? q('SELECT cfg FROM att_cfg WHERE school_id=?', [$school])->fetchColumn() : null;
    $c = $j ? json_decode($j, true) : null; return is_array($c) ? array_merge($d, $c) : $d;
}
function hqCfgMap(array $hs): array|object {
    $ids = array_map(fn($h) => (int)$h['id'], $hs); if (!$ids) return (object)[];
    $m = []; foreach (q('SELECT halaqa_id,cfg FROM att_cfg_h WHERE halaqa_id IN (' . implode(',', $ids) . ')')->fetchAll() as $r) { $c = json_decode($r['cfg'], true); if (is_array($c)) $m[(int)$r['halaqa_id']] = $c; }
    return $m ?: (object)[];
}
function ensureOff(): void {
    q("CREATE TABLE IF NOT EXISTS att_off (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT UNSIGNED NOT NULL, att_date DATE NOT NULL, scope VARCHAR(8) NOT NULL, halaqa_id INT UNSIGNED NULL, student_id INT UNSIGNED NULL, reason VARCHAR(200) NOT NULL DEFAULT '', grp VARCHAR(24) NOT NULL DEFAULT '', created_by INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME NULL, deleted_by INT UNSIGNED NULL, KEY k (school_id, att_date), KEY g (grp)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function offOut(array $r): array {
    return ['id' => (int)$r['id'], 'date' => $r['att_date'], 'scope' => $r['scope'], 'halaqaId' => $r['halaqa_id'] ? (int)$r['halaqa_id'] : null, 'studentId' => $r['student_id'] ? (int)$r['student_id'] : null, 'reason' => $r['reason'], 'grp' => $r['grp'], 'schoolId' => (int)$r['school_id']];
}
function attOut(array $r): array {
    return ['studentId' => (int)$r['student_id'], 'date' => $r['att_date'], 'session' => $r['session'], 'status' => $r['status'], 'arrive' => $r['arrive'] ?? '', 'leave' => $r['leave_t'] ?? '',
        'lesson' => $r['lesson'] === null ? null : (int)$r['lesson'], 'review' => $r['review'] === null ? null : (int)$r['review'], 'disc' => $r['disc'] === null ? null : (int)$r['disc'],
        'score' => $r['score'] === null ? null : (float)$r['score'], 'note' => $r['note']];
}
function ensureExt(): void {
    q("CREATE TABLE IF NOT EXISTS ext_ijazat (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, student_id INT UNSIGNED NOT NULL, title VARCHAR(200) NOT NULL, riwayat VARCHAR(400) NOT NULL DEFAULT '', from_who VARCHAR(200) NOT NULL, place VARCHAR(160) NOT NULL DEFAULT '', issued_at DATE NULL, file_name VARCHAR(160) NULL, file_mime VARCHAR(60) NULL, file_data MEDIUMBLOB NULL, created_by INT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, deleted_at DATETIME NULL, deleted_by INT UNSIGNED NULL, KEY k (student_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
const EXT_COLS = 'id,student_id,title,riwayat,from_who,place,issued_at,file_name';
function extOut(array $x): array {
    return ['id' => (int)$x['id'], 'studentId' => (int)$x['student_id'], 'title' => $x['title'], 'riwayat' => $x['riwayat'] === '' ? [] : explode(',', $x['riwayat']), 'fromWho' => $x['from_who'], 'place' => $x['place'], 'date' => $x['issued_at'] ?? '', 'hasFile' => !empty($x['file_name']), 'fileName' => $x['file_name'] ?? ''];
}
function ijazaOut(array $i): array {
    return ['id' => (int)$i['id'], 'serial' => $i['serial'], 'studentId' => (int)$i['student_id'], 'tplId' => $i['tpl_id'] ? (int)$i['tpl_id'] : null, 'kind' => $i['kind'],
        'student' => $i['student_name'], 'title' => $i['title'], 'date' => $i['issued_at'], 'status' => $i['status'] ?? 'approved', 'data' => json_decode($i['data'], true)];
}
function certOut(array $c): array {
    return ['id' => (int)$c['id'], 'serial' => $c['serial'], 'studentId' => (int)$c['student_id'], 'student' => $c['student_name'], 'school' => $c['school_name'],
        'kind' => $c['kind'], 'title' => $c['title'], 'riwaya' => $c['riwaya'], 'from' => $c['period_from'], 'to' => $c['period_to'],
        'grade' => $c['grade'], 'note' => $c['note'] ?? '', 'date' => $c['issued_at'], 'issuer' => $c['issuer_name'],
        'label' => $c['riwaya_label'] ?? '', 'enrollmentId' => !empty($c['enrollment_id']) ? (int)$c['enrollment_id'] : null];
}
/** هل أتمّ الطالب حفظ المصحف كاملاً في هذه الرواية؟ */
function memorizedAll(int $sid, ?int $enr = null): bool {
    global $AYAHS;
    $off = [0]; foreach ($AYAHS as $i => $n) $off[] = $off[$i] + $n;
    $m = array_fill(0, 6236, false);
    $rows = $enr ? q("SELECT surah,surah_to,ayah_from,ayah_to FROM records WHERE student_id=? AND type='qiraa' AND enrollment_id=?", [$sid, $enr])->fetchAll()
        : q("SELECT surah,surah_to,ayah_from,ayah_to FROM records WHERE student_id=? AND type='hifz' AND enrollment_id IS NULL", [$sid])->fetchAll();
    foreach ($rows as $r)
        for ($i = $off[$r['surah'] - 1] + $r['ayah_from']; $i <= $off[($r['surah_to'] ?: $r['surah']) - 1] + $r['ayah_to']; $i++) $m[$i - 1] = true;
    return !in_array(false, $m, true);
}
function enrOut(array $e): array {
    return ['id' => (int)$e['id'], 'studentId' => (int)$e['student_id'], 'kind' => $e['kind'], 'riwayat' => array_values(array_filter(explode(',', $e['riwayat']))),
        'label' => $e['label'], 'status' => $e['status'], 'prior' => (bool)$e['prior'], 'startedAt' => $e['started_at'], 'completedAt' => $e['completed_at'],
        'shaykh' => $e['shaykh'] ?? '', 'note' => $e['note'] ?? ''];
}
/** إتمام الختمة تلقائياً عند تغطية كل آيات المصحف */
function syncEnrollment(int $enr): ?array {
    $e = q('SELECT * FROM enrollments WHERE id=?', [$enr])->fetch();
    if (!$e) return null;
    if (!$e['prior'] && $e['status'] === 'active' && memorizedAll((int)$e['student_id'], $enr))
        q("UPDATE enrollments SET status='completed', completed_at=? WHERE id=?", [date('Y-m-d'), $enr]);
    return q('SELECT * FROM enrollments WHERE id=?', [$enr])->fetch();
}
function validDate(?string $d): ?string { return $d && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int)substr($d, 5, 2), (int)substr($d, 8, 2), (int)substr($d, 0, 4)) ? $d : null; }
function iso(string $d): string { return date('c', strtotime($d)); }

/* ---------- تحويل الصفوف ---------- */
function recOut(array $r): array {
    return ['id' => (int)$r['id'], 'studentId' => (int)$r['student_id'], 'date' => $r['rec_date'], 'type' => $r['type'],
        'surah' => (int)$r['surah'], 'from' => (int)$r['ayah_from'], 'surahTo' => !empty($r['surah_to']) ? (int)$r['surah_to'] : (int)$r['surah'], 'to' => (int)$r['ayah_to'], 'grade' => $r['grade'],
        'note' => $r['note'] ?? '', 'redo' => !empty($r['redo']), 'by' => $r['by_name'] ?? '', 'riwaya' => $r['riwaya'] ?? 'hafs', 'enrollmentId' => !empty($r['enrollment_id']) ? (int)$r['enrollment_id'] : null];
}
function msgOut(array $m): array {
    return ['id' => (int)$m['id'], 'studentId' => (int)$m['student_id'], 'senderId' => (int)$m['sender_id'],
        'senderName' => $m['sname'] ?? 'محذوف', 'senderRole' => $m['srole'] ?? '', 'body' => $m['body'], 'aud' => $m['aud'] ?? 'both', 'at' => iso($m['created_at'])];
}
function userOut(array $u): array {
    return ['id' => (int)$u['id'], 'username' => $u['username'], 'name' => $u['name'], 'role' => $u['role'],
        'school_id' => $u['school_id'] ? (int)$u['school_id'] : null, 'phone' => $u['phone'] ?? '', 'email' => $u['email'] ?? '', 'active' => (bool)$u['active'], 'qiraat' => (bool)($u['qiraat'] ?? 0), 'qiraatList' => isset($u['qiraat_list']) ? array_values(array_filter(explode(',', $u['qiraat_list']))) : null, 'solo' => (bool)($u['solo'] ?? 0),
        'last_login' => $u['last_login'] ?? null];
}
const MSG_SQL = 'SELECT m.*, u.name sname, u.role srole FROM messages m LEFT JOIN users u ON u.id=m.sender_id';
/** من يرى أي رسالة: ولي الأمر والطالب لا يريان إلا ما وُجّه إليهما أو كتباه؛ الطاقم (معلم، مدير مدرسة، مدير نظام) يرى كل رسائل طلابه */
function msgVis(array $u): string {
    $id = (int)$u['id'];
    if ($u['role'] === 'parent') return " AND (m.aud IN ('parents','both') OR m.sender_id=$id)";
    if ($u['role'] === 'student') return " AND (m.aud IN ('student','both') OR m.sender_id=$id)";
    if ($u['role'] === 'teacher') return " AND (m.aud<>'school' OR m.sender_id=$id)";     // «للإدارة فقط» لا يراها المعلمون الآخرون
    return '';
}
function msgAud(array $u, $v): string {
    if ($u['role'] === 'admin') return 'staff';                                       // مدير النظام: ملاحظات داخلية
    if (in_array($u['role'], ['parent', 'student'], true)) return in_array($v, ['teachers', 'school', 'staff'], true) ? $v : 'staff';   // ولي الأمر/الطالب: للمعلم أو الإدارة أو الاثنين
    return in_array($v, ['parents', 'student', 'both', 'staff', 'teachers', 'school'], true) ? $v : 'both';
}

/* ===== الرسائل المباشرة (محادثة بين شخصين) ===== */
function dmOut(array $m): array {
    $from = (int)$m['sender_id'];
    return ['id' => (int)$m['id'], 'from' => $from, 'to' => $from === (int)$m['a'] ? (int)$m['b'] : (int)$m['a'], 'body' => $m['body'], 'at' => iso($m['created_at'])];
}
/** من يحق لهذا المستخدم مراسلته (قوائم بحسب مستواه). الرسائل القديمة تبقى ظاهرة دائماً لكن الإرسال الجديد لا يكون إلا لهؤلاء */
function dmContacts(array $u): array {
    $me = (int)$u['id']; $role = $u['role']; $sch = (int)($u['school_id'] ?? 0); $solo = !empty($u['solo']);
    $G = [];
    $add = function (string $key, string $label, array $ids) use (&$G, $me) {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids), fn($x) => $x && $x !== $me)));
        if (!$ids) return;
        if (isset($G[$key])) $G[$key]['ids'] = array_values(array_unique(array_merge($G[$key]['ids'], $ids)));
        else $G[$key] = ['key' => $key, 'label' => $label, 'ids' => $ids];
    };
    $ids = fn(string $sql, array $p = []) => array_map('intval', array_column(q($sql, $p)->fetchAll(), 'id'));
    $flag = fn(int $s, string $c) => $s > 0 && (int)q("SELECT $c FROM schools WHERE id=?", [$s])->fetchColumn() === 1;
    $mgrs = fn(int $s) => $s ? $ids("SELECT id FROM users WHERE role='school_admin' AND solo=0 AND school_id=?", [$s]) : [];
    $teachersOf = fn(int $s) => $s ? $ids("SELECT id FROM users WHERE school_id=? AND (role='teacher' OR (role='school_admin' AND solo=1))", [$s]) : [];
    $platform = fn() => $ids("SELECT id FROM users WHERE role='admin'");
    if ($role === 'admin') {
        $add('parents', 'أولياء الأمور', $ids("SELECT id FROM users WHERE role='parent'"));
        $add('students', 'الطلاب', $ids("SELECT id FROM users WHERE role='student'"));
        $add('teachers', 'المعلمون', $ids("SELECT id FROM users WHERE role='teacher'"));
        $add('managers', 'مدراء المدارس والمعلمون المستقلون', $ids("SELECT id FROM users WHERE role='school_admin'"));
    } elseif ($role === 'school_admin') {
        $add('parents', 'أولياء الأمور', $ids("SELECT id FROM users WHERE role='parent' AND school_id=?", [$sch]));
        $add('students', 'الطلاب', $ids("SELECT id FROM users WHERE role='student' AND school_id=?", [$sch]));
        if (!$solo) $add('teachers', 'المعلمون', $ids("SELECT id FROM users WHERE role='teacher' AND school_id=?", [$sch]));
        $add('platform', 'إدارة المنصة', $platform());
    } elseif ($role === 'teacher') {
        $add('school', 'إدارة المدرسة', $mgrs($sch));
        $add('teachers', 'المعلمون', $ids("SELECT id FROM users WHERE role='teacher' AND school_id=?", [$sch]));
        $add('parents', 'أولياء أمور طلابي', $ids("SELECT DISTINCT ps.parent_id id FROM parent_student ps JOIN student_teacher stt ON stt.student_id=ps.student_id WHERE stt.teacher_id=?", [$me]));
        $add('students', 'طلابي', $ids("SELECT DISTINCT s.user_id id FROM students s JOIN student_teacher stt ON stt.student_id=s.id WHERE stt.teacher_id=? AND s.user_id IS NOT NULL", [$me]));
    } elseif ($role === 'student') {
        $s = q('SELECT id,school_id FROM students WHERE user_id=?', [$me])->fetch();
        if ($s) {
            $ss = (int)$s['school_id']; $tids = $ids('SELECT teacher_id id FROM student_teacher WHERE student_id=?', [(int)$s['id']]);
            if ($flag($ss, 'chat_st_teachers')) $tids = array_merge($tids, $teachersOf($ss));
            $add('teachers', 'المعلمون', $tids);
            $add('school', 'إدارة المدرسة', $mgrs($ss));
            $add('parents', 'ولي أمري', $ids('SELECT parent_id id FROM parent_student WHERE student_id=?', [(int)$s['id']]));
            if ($flag($ss, 'chat_st_students')) $add('students', 'الطلاب', $ids('SELECT user_id id FROM students WHERE school_id=? AND user_id IS NOT NULL', [$ss]));
        }
    } elseif ($role === 'parent') {
        $kids = q('SELECT s.id,s.user_id,s.school_id FROM students s JOIN parent_student ps ON ps.student_id=s.id WHERE ps.parent_id=?', [$me])->fetchAll();
        $sids = array_map(fn($k) => (int)$k['id'], $kids); $tids = []; $mg = [];
        if ($sids) $tids = $ids('SELECT teacher_id id FROM student_teacher WHERE student_id IN (' . implode(',', $sids) . ')');
        foreach (array_unique(array_map(fn($k) => (int)$k['school_id'], $kids)) as $ss) {
            if ($flag($ss, 'chat_pa_teachers')) $tids = array_merge($tids, $teachersOf($ss));
            $mg = array_merge($mg, $mgrs($ss));
        }
        $add('students', 'أبنائي', array_filter(array_map(fn($k) => (int)$k['user_id'], $kids)));
        $add('teachers', 'المعلمون', $tids);
        $add('school', 'إدارة المدرسة', $mg);
    }
    $all = [];
    foreach ($G as $g) $all = array_merge($all, $g['ids']);
    $live = $all ? array_flip($ids('SELECT id FROM users WHERE active=1 AND id IN (' . implode(',', array_unique($all)) . ')')) : [];
    $want = $role === 'admin' ? ['parents' => 'أولياء الأمور', 'students' => 'الطلاب', 'teachers' => 'المعلمون', 'managers' => 'مدراء المدارس والمعلمون المستقلون']
        : ($role === 'school_admin' ? ($solo ? ['parents' => 'أولياء الأمور', 'students' => 'الطلاب', 'platform' => 'إدارة المنصة'] : ['parents' => 'أولياء الأمور', 'students' => 'الطلاب', 'teachers' => 'المعلمون', 'platform' => 'إدارة المنصة']) : []);
    foreach ($want as $k => $label) if (!isset($G[$k])) $G[$k] = ['key' => $k, 'label' => $label, 'ids' => []];
    $out = [];
    foreach ($want ? array_merge(array_flip(array_keys($want)), $G) : $G as $g) {
        if (!is_array($g)) continue;
        $g['ids'] = array_values(array_filter($g['ids'], fn($x) => isset($live[$x])));
        if ($g['ids'] || isset($want[$g['key']])) $out[] = $g;
    }
    return $out;
}
function dmInfo(array $ids, array $viewer): array {
    $ids = array_values(array_unique(array_filter(array_map('intval', $ids)))); if (!$ids) return [];
    $in = implode(',', $ids); $info = [];
    $kids = []; foreach (q("SELECT ps.parent_id pid, s.name FROM parent_student ps JOIN students s ON s.id=ps.student_id WHERE ps.parent_id IN ($in) ORDER BY s.name")->fetchAll() as $r) $kids[(int)$r['pid']][] = $r['name'];
    $grp = []; foreach (q("SELECT user_id uid, grp FROM students WHERE user_id IN ($in)")->fetchAll() as $r) $grp[(int)$r['uid']] = $r['grp'] ?? '';
    $sn = []; if ($viewer['role'] === 'admin') foreach (q('SELECT id,name FROM schools')->fetchAll() as $r) $sn[(int)$r['id']] = $r['name'];
    foreach (q("SELECT id,name,role,solo,school_id FROM users WHERE id IN ($in)")->fetchAll() as $r) {
        $i = (int)$r['id']; $sub = [];
        if ($r['role'] === 'parent' && !empty($kids[$i])) $sub[] = 'ولي أمر ' . implode('، ', array_slice($kids[$i], 0, 3));
        if ($r['role'] === 'student' && !empty($grp[$i])) $sub[] = $grp[$i];
        if ($sn && $r['school_id'] && isset($sn[(int)$r['school_id']])) $sub[] = $sn[(int)$r['school_id']];
        $info[$i] = ['n' => $r['name'], 'r' => $r['role'], 's' => (int)$r['solo'], 'sub' => implode(' • ', $sub)];
    }
    return $info;
}

function bootstrap(array $u): array {
    [$w, $p] = scope($u);
    $fs = $u['role'] === 'admin' ? (int)($_GET['school'] ?? 0) : 0;              // فلتر مدرسة للمدير: يُطبَّق في الخادم
    if ($fs) { $w = 'school_id=?'; $p = [$fs]; }
    ensureJoin();
    $students = q("SELECT join_school,join_halaqa,created_at,id,name,grp,riwaya,program,hafiz,hafiz_where,hafiz_note,prior_mem,allow_hr,school_id,teacher_id,user_id FROM students WHERE $w ORDER BY name", $p)->fetchAll();
    $ids = array_map(fn($s) => (int)$s['id'], $students);
    $in = $ids ? implode(',', $ids) : '0';
    $par = [];
    foreach (q("SELECT student_id,parent_id FROM parent_student WHERE student_id IN ($in)")->fetchAll() as $r) $par[(int)$r['student_id']][] = (int)$r['parent_id'];
    $tch = [];
    foreach (q("SELECT student_id,teacher_id FROM student_teacher WHERE student_id IN ($in) ORDER BY teacher_id")->fetchAll() as $r) $tch[(int)$r['student_id']][] = (int)$r['teacher_id'];
    $pn = [];
    if (in_array($u['role'], ['admin', 'school_admin', 'teacher'], true))
        foreach (q("SELECT ps.student_id,x.name FROM parent_student ps JOIN users x ON x.id=ps.parent_id WHERE ps.student_id IN ($in) ORDER BY x.name")->fetchAll() as $r) $pn[(int)$r['student_id']][] = $r['name'];
    $stOut = array_map(fn($s) => ['id' => (int)$s['id'], 'joinSchool' => $s['join_school'] ?: substr((string)$s['created_at'], 0, 10), 'joinHalaqa' => (string)($s['join_halaqa'] ?? ''), 'name' => $s['name'], 'group' => $s['grp'] ?? '', 'riwaya' => $s['riwaya'] ?? 'hafs', 'program' => $s['program'] ?? 'hifz', 'allowHr' => !empty($s['allow_hr']), 'hafiz' => (bool)($s['hafiz'] ?? 0),
        'priorMem' => json_decode($s['prior_mem'] ?? '', true) ?: null, 'hafizWhere' => $s['hafiz_where'] ?? '', 'hafizNote' => $s['hafiz_note'] ?? '', 'school_id' => $s['school_id'] ? (int)$s['school_id'] : null,
        'teacher_id' => $s['teacher_id'] ? (int)$s['teacher_id'] : null, 'user_id' => $s['user_id'] ? (int)$s['user_id'] : null,
        'parents' => $par[(int)$s['id']] ?? [], 'parent_names' => $pn[(int)$s['id']] ?? [], 'teachers' => $tch[(int)$s['id']] ?? []], $students);
    $recs = array_map('recOut', q("SELECT r.*, u.name by_name FROM records r LEFT JOIN users u ON u.id=r.teacher_id WHERE r.student_id IN ($in) ORDER BY r.rec_date DESC, r.id DESC")->fetchAll());
    $msgs = array_reverse(array_map('msgOut', q(MSG_SQL . " WHERE m.student_id IN ($in)" . msgVis($u) . " ORDER BY m.id DESC LIMIT 600")->fetchAll()));
    if (in_array($u['role'], ['teacher', 'school_admin'], true) && $u['school_id']) {                      // قناة طاقم المدرسة (بلا طالب)
        $ch = array_reverse(array_map('msgOut', q(MSG_SQL . " WHERE m.student_id=0 AND m.school_id=?" . msgVis($u) . " ORDER BY m.id DESC LIMIT 300", [$u['school_id']])->fetchAll()));
        $msgs = array_merge($msgs, $ch); usort($msgs, fn($a, $b) => $a['id'] <=> $b['id']);
    }
    $reads = [];
    foreach (q('SELECT student_id,last_id FROM message_reads WHERE user_id=?', [$u['id']])->fetchAll() as $r) $reads[(int)$r['student_id']] = (int)$r['last_id'];

    $sid = $u['school_id'] ?: ($students[0]['school_id'] ?? null);
    if ($u['role'] === 'admin') $schools = q("SELECT s.id,s.name,s.logo,s.plan,s.expires_at,s.max_students,s.active,s.notes,(SELECT COUNT(*) FROM users z WHERE z.school_id=s.id AND z.solo=1) AS is_solo,(SELECT m.id FROM users m WHERE m.school_id=s.id AND m.role='school_admin' LIMIT 1) AS mgr_id,(SELECT m2.name FROM users m2 WHERE m2.school_id=s.id AND m2.role='school_admin' LIMIT 1) AS mgr_name,(SELECT COUNT(*) FROM students x WHERE x.school_id=s.id) AS ns,(SELECT COUNT(*) FROM users y WHERE y.school_id=s.id AND y.role='teacher') AS nt FROM schools s ORDER BY s.name")->fetchAll();
    else {
        $sids = array_values(array_unique(array_filter(array_merge(array_column($students, 'school_id'), [$u['school_id']]))));
        $schools = $sids ? q('SELECT id,name,logo,(SELECT COUNT(*) FROM users z WHERE z.school_id=schools.id AND z.solo=1) AS is_solo FROM schools WHERE id IN (' . implode(',', array_map('intval', $sids)) . ')')->fetchAll() : [];
    }
    $cf = []; foreach (q('SELECT id,chat_st_teachers a,chat_st_students b,chat_pa_teachers c FROM schools')->fetchAll() as $r) $cf[(int)$r['id']] = ['st_teachers' => (bool)$r['a'], 'st_students' => (bool)$r['b'], 'pa_teachers' => (bool)$r['c']];
    $cc = []; try { foreach (q('SELECT id,country FROM schools')->fetchAll() as $r) $cc[(int)$r['id']] = (string)($r['country'] ?? ''); } catch (Throwable $e) { }
    $schools = array_map(fn($s) => ['country' => $cc[(int)$s['id']] ?? '', 'chat' => $cf[(int)$s['id']] ?? null, 'id' => (int)$s['id'], 'name' => $s['name'], 'logo' => $s['logo'] ?? '', 'ns' => isset($s['ns']) ? (int)$s['ns'] : null, 'nt' => isset($s['nt']) ? (int)$s['nt'] : null,
        'plan' => $s['plan'] ?? null, 'expires_at' => $s['expires_at'] ?? null, 'max_students' => isset($s['max_students']) ? (int)$s['max_students'] : null,
        'active' => isset($s['active']) ? (bool)$s['active'] : true, 'notes' => $s['notes'] ?? '',
        'is_solo' => !empty($s['is_solo']), 'mgr_id' => !empty($s['mgr_id']) ? (int)$s['mgr_id'] : null, 'mgr_name' => $s['mgr_name'] ?? null], $schools);
    $school = null;
    foreach ($schools as $s) if ($s['id'] === (int)$sid) $school = $s;
    if ($u['role'] === 'admin') $school = null;                                  // مدير النظام يرى هوية المنصة

    $res = ['me' => userOut($u) + ['must_change' => (bool)$u['must_change']], 'school' => $school, 'schools' => $schools,
        'students' => $stOut, 'records' => $recs, 'messages' => $msgs, 'reads' => (object)$reads, 'users' => [],
        'certs' => array_map('certOut', q("SELECT * FROM certificates WHERE student_id IN ($in) ORDER BY id DESC")->fetchAll()),
        'extIjazat' => (function () use ($in) { ensureExt(); return array_map('extOut', q('SELECT ' . EXT_COLS . " FROM ext_ijazat WHERE deleted_at IS NULL AND student_id IN ($in) ORDER BY id")->fetchAll()); })(),
        'enrollments' => array_map('enrOut', q("SELECT * FROM enrollments WHERE student_id IN ($in) ORDER BY id")->fetchAll())];
    $ct = dmContacts($u);
    $dm = array_reverse(array_map('dmOut', q('SELECT * FROM dm WHERE a=? OR b=? ORDER BY id DESC LIMIT 1500', [$u['id'], $u['id']])->fetchAll()));
    $dmr = []; foreach (q('SELECT peer_id,last_id FROM dm_reads WHERE user_id=?', [$u['id']])->fetchAll() as $r) $dmr[(int)$r['peer_id']] = (int)$r['last_id'];
    $pids = array_map(fn($m) => $m['from'] === (int)$u['id'] ? $m['to'] : $m['from'], $dm);
    foreach ($ct as $g) $pids = array_merge($pids, $g['ids']);
    $res['contacts'] = ['groups' => $ct, 'users' => (object)dmInfo($pids, $u)]; $res['dm'] = $dm; $res['dm_reads'] = (object)$dmr;
    $reqOut = fn($r) => ['id' => (int)$r['id'], 'role' => $r['role'], 'name' => $r['name'], 'username' => $r['username'],
        'school_id' => $r['school_id'] ? (int)$r['school_id'] : null, 'school_name' => $r['school_name'] ?? '', 'children' => $r['children'] ?? '', 'sp_plan' => $r['sp_plan'] ?? '', 'sp_about' => $r['sp_about'] ?? '', 'at' => iso($r['created_at'])];
    if ($u['role'] === 'admin') {
        $res['users'] = array_map('userOut', $fs ? q("SELECT * FROM users WHERE school_id=? OR role='admin' ORDER BY role, name", [$fs])->fetchAll() : q('SELECT * FROM users ORDER BY role, name')->fetchAll());
        $res['requests'] = array_map($reqOut, q('SELECT * FROM signup_requests ORDER BY id')->fetchAll());
    } elseif ($u['role'] === 'school_admin') {
        $res['users'] = array_map('userOut', q("SELECT * FROM users WHERE school_id=? AND (role IN ('teacher','parent','student') OR id=?) ORDER BY role, name", [$u['school_id'], $u['id']])->fetchAll());
        $res['requests'] = array_map($reqOut, q("SELECT * FROM signup_requests WHERE school_id=? AND role IN ('parent','teacher') ORDER BY id", [$u['school_id']])->fetchAll());
    } elseif ($u['role'] === 'parent' || $u['role'] === 'student') {
        // أسماء المعلمين لعرضها فقط
        $res['users'] = array_map(fn($t) => ['id' => (int)$t['id'], 'name' => $t['name'], 'role' => 'teacher'],
            q("SELECT id,name FROM users WHERE role IN ('teacher','school_admin') AND id IN (SELECT teacher_id FROM student_teacher WHERE student_id IN ($in))")->fetchAll());
    }
    $ann = null;
    if (cfgv('announce_on') === '1' && trim(cfgv('announce_text')) !== '') {
        $aud = cfgv('announce_audience'); $isStaff = in_array($u['role'], ['admin', 'school_admin', 'teacher'], true);
        if ($aud === 'all' || ($aud === 'staff' && $isStaff) || ($aud === 'parents' && $u['role'] === 'parent')) $ann = ['title' => cfgv('announce_title'), 'text' => cfgv('announce_text')];
    }
    $res['app'] = ['week_start' => max(0, min(6, (int)cfgv('week_start'))), 'announce' => $ann, 'brand' => ['name' => cfgv('platform_name'), 'tagline' => cfgv('platform_tagline'), 'logo' => cfgv('platform_logo'), 'waqf' => cfgv('platform_waqf'), 'about' => cfgv('about_text')]];
    return $res;
}

/* ---------- التحقق ---------- */
function validRecord(): array {
    global $AYAHS;
    $b = body();
    $d = (string)($b['date'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) || !checkdate((int)substr($d, 5, 2), (int)substr($d, 8, 2), (int)substr($d, 0, 4))) fail('تاريخ غير صحيح');
    if ($d > date('Y-m-d', strtotime('+1 day'))) fail('لا يمكن تسجيل تاريخ مستقبلي');
    $type = $b['type'] ?? '';
    if (!in_array($type, ['hifz', 'review', 'qiraa'], true)) fail('نوع التسميع غير صحيح');
    $s = (int)($b['surah'] ?? 0); $f = (int)($b['from'] ?? 0); $t = (int)($b['to'] ?? 0);
    if ($s < 1 || $s > 114) fail('سورة غير صحيحة');
    $s2 = (int)($b['surahTo'] ?? $s) ?: $s;
    if ($s2 < $s || $s2 > 114) fail('سورة النهاية غير صحيحة');
    if ($f < 1 || $f > $AYAHS[$s - 1]) fail('آية البداية غير صحيحة (عدد آيات السورة ' . $AYAHS[$s - 1] . ')');
    if ($t < 1 || $t > $AYAHS[$s2 - 1] || ($s2 === $s && $t < $f)) fail('آية النهاية غير صحيحة (عدد آيات السورة ' . $AYAHS[$s2 - 1] . ')');
    $g = (string)($b['grade'] ?? '');
    if ($g !== '' && !in_array($g, GRADES, true)) fail('تقدير غير صحيح');
    return [$d, $type, $s, $f, $t, $g, str('note', 500), (int)($b['enrollmentId'] ?? 0), $s2];
}
function uniqueUsername(string $name, int $exceptId = 0): void {
    if (!preg_match('/^[\p{L}\p{N}_.@+-]{3,190}$/u', $name)) fail('اسم المستخدم من 3 أحرف فأكثر (حروف وأرقام فقط)');
    if (q('SELECT 1 FROM users WHERE username=? AND id<>?', [$name, $exceptId])->fetchColumn()) fail('اسم المستخدم مستخدم من قبل');
}
/** هل رقم الجوال (آخر 9 أرقام) مسجّل لحساب آخر؟ */
function phoneTaken(string $phone, int $exceptId = 0): bool {
    $t = substr(preg_replace('/\D/', '', $phone), -9); if (strlen($t) < 8) return false;
    foreach (q("SELECT id,phone FROM users WHERE phone IS NOT NULL AND phone<>'' AND id<>?", [$exceptId])->fetchAll() as $x) if (substr(preg_replace('/\D/', '', $x['phone']), -9) === $t) return true;
    return false;
}
/** hCaptcha: يُفرض إن فعّله المدير وأُدخل المفتاحان؛ لا يُطلب من المستخدم المسجّل دخوله */
function captchaActive(): bool { return cfgv('captcha_on') === '1' && cfgv('captcha_site') !== '' && setting('captcha_secret') !== ''; }
function captchaCheck(array $b): void {
    if (!captchaActive() || user()) return;
    $resp = (string)($b['hc'] ?? ''); if (strlen($resp) < 20) fail('أكمل خانة «أنا لست روبوتاً» ثم أعد الإرسال', 400);
    $post = http_build_query(['secret' => decSecret(setting('captcha_secret')), 'response' => $resp, 'sitekey' => cfgv('captcha_site'), 'remoteip' => ip()]); $r = false;
    if (function_exists('curl_init')) { $c = curl_init('https://api.hcaptcha.com/siteverify'); curl_setopt_array($c, [CURLOPT_POST => 1, CURLOPT_POSTFIELDS => $post, CURLOPT_RETURNTRANSFER => 1, CURLOPT_TIMEOUT => 8]); $r = curl_exec($c); }
    else $r = @file_get_contents('https://api.hcaptcha.com/siteverify', false, stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\n", 'content' => $post, 'timeout' => 8]]));
    $j = $r ? json_decode((string)$r, true) : null;
    if (!is_array($j) || empty($j['success'])) fail('تعذّر التحقق من أنك لست روبوتاً، أعد المحاولة', 400);
}
function normUser(string $s): string { return mb_strtolower(trim($s)); }
require __DIR__ . '/mail.php';

/* ---------- الراوتر ---------- */
$r = $_GET['r'] ?? '';
try {
    switch ($r) {
    case 'bootstrap':
        $u = user();
        out($u ? bootstrap($u) : ['me' => null]);

    case 'login': {
        $name = normUser(str('username', 190)); $pw = (string)(body()['password'] ?? '');
        q('DELETE FROM login_attempts WHERE at < NOW() - INTERVAL 1 DAY');
        $n = (int)q("SELECT COUNT(*) FROM login_attempts WHERE at > NOW() - INTERVAL 15 MINUTE AND (ip=? OR username=?) AND username NOT IN ('otp','verify')", [ip(), $name])->fetchColumn();
        if ($n >= 8) fail('محاولات كثيرة، حاول بعد 15 دقيقة', 429);
        $cands = q('SELECT * FROM users WHERE username=? OR email=?', [$name, $name])->fetchAll();
        $tail = substr(preg_replace('/\D/', '', $name), -9);
        if (preg_match('/^\+?[\d\s\-]{8,}$/', $name) && strlen($tail) >= 8)                       // الدخول برقم الجوال المسجّل في الحساب
            foreach (q("SELECT * FROM users WHERE phone IS NOT NULL AND phone<>''")->fetchAll() as $x)
                if (substr(preg_replace('/\D/', '', $x['phone']), -9) === $tail && !in_array($x['id'], array_column($cands, 'id'))) $cands[] = $x;
        $u = $cands[0] ?? null; $ok = false;
        foreach ($cands as $x) if ($x['active'] && password_verify($pw, $x['pass_hash'])) { $u = $x; $ok = true; break; }
        if (!$cands) password_verify($pw, '$2y$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234');
        if (!$u) {
            $rq = q('SELECT pass_hash FROM signup_requests WHERE username=?', [$name])->fetch();
            if ($rq && password_verify($pw, $rq['pass_hash'])) fail('طلب تسجيلك قيد المراجعة من الإدارة، سيُفعَّل حسابك بعد الموافقة', 403);
        }
        if (!$u || !$ok || !$u['active']) { q('INSERT INTO login_attempts (ip,username) VALUES (?,?)', [ip(), $name]); fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401); }
        if ($u['role'] !== 'admin' && cfgv('login_password') !== '1') fail('الدخول بكلمة المرور متوقف حالياً، استخدم الدخول برمز البريد', 403);
        if ($u['role'] !== 'admin' && ($why = schoolBlocked($u['school_id'] ? (int)$u['school_id'] : null))) fail($why, 403);
        session_regenerate_id(true);
        $_SESSION['uid'] = (int)$u['id'];
        if (!empty(body()['remember']))
            setcookie(session_name(), session_id(), ['expires' => time() + 2592000, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
        q('UPDATE users SET last_login=NOW() WHERE id=?', [$u['id']]);
        if (in_array($u['role'], ['admin', 'school_admin'], true)) audit('login', $u['username'], 'user:' . $u['id']);
        out(['ok' => true]);
    }

    case 'logout':
        $_SESSION = []; session_destroy();
        setcookie(session_name(), '', ['expires' => 1, 'path' => '/']);
        out(['ok' => true]);

    case 'change_password': {
        $u = need();
        $old = (string)(body()['old'] ?? ''); $new = (string)(body()['new'] ?? '');
        if (!password_verify($old, $u['pass_hash'])) fail('كلمة المرور الحالية غير صحيحة');
        if (mb_strlen($new) < 6) fail('كلمة المرور الجديدة 6 أحرف على الأقل');
        q('UPDATE users SET pass_hash=?, must_change=0 WHERE id=?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        out(['ok' => true]);
    }

    /* ----- التسميع ----- */
    case 'record_save': {
        $u = need('admin', 'school_admin', 'teacher');
        [$d, $type, $s, $f, $t, $g, $note, $enr, $s2] = validRecord();
        if ($type === 'qiraa') $g = '';                                        // القراءات بلا تقدير (الملاحظة اختيارية)
        $sid = (int)(body()['studentId'] ?? 0); $id = (int)(body()['id'] ?? 0);
        $redo = !empty(body()['redo']) ? 1 : 0;                                // «إعادة» / تأكيد التكرار
        $stu = q('SELECT * FROM students WHERE id=?', [$sid])->fetch();
        if (!$stu || !canSee($u, $sid)) fail('الطالب غير موجود', 404);
        if ($type === 'qiraa') {
            $e = $enr ? q('SELECT * FROM enrollments WHERE id=? AND student_id=?', [$enr, $sid])->fetch() : null;
            if (!$e) fail('اختر برنامج القراءة');
            if (!qiraatAllowedFor($u, $sid)) fail('القراءات غير مفعّلة في حسابك');
            if ($e['prior']) fail('قراءة سابقة منجزة لا يُسجَّل لها تسميع');
            if ($e['status'] !== 'active' && !$id) fail('هذه الختمة مكتملة');
        } else {
            $enr = 0;
            if ($stu['program'] === 'qiraat' && empty($stu['allow_hr'])) fail('الحفظ والمراجعة مغلقان لطالب القراءات — فعّلهما من ملف الطالب (تعديل ← السماح بالحفظ والمراجعة)');
        }
        $oldEnr = 0;
        $same = false;
        if ($id) { $ob = q('SELECT rec_date,type,surah,surah_to,ayah_from,ayah_to FROM records WHERE id=?', [$id])->fetch();
            $same = $ob && $ob['rec_date'] === $d && $ob['type'] === $type && (int)$ob['surah'] === $s && (int)($ob['surah_to'] ?: $ob['surah']) === $s2 && (int)$ob['ayah_from'] === $f && (int)$ob['ayah_to'] === $t; }
        if (!$redo && !$same) {                                                // حماية: آيات سُمِّعت من قبل (للمراجعة: في اليوم نفسه فقط)
            global $AYAHS;
            $abs = function (int $sx, int $ax) use ($AYAHS) { $n = 0; for ($i = 0; $i < $sx - 1; $i++) $n += $AYAHS[$i]; return $n + $ax; };
            $A = $abs($s, $f); $B = $abs($s2, $t); $hit = [];
            $pr = [$sid, $type, $enr ?: 0]; $sql = 'SELECT id,rec_date,surah,surah_to,ayah_from,ayah_to FROM records WHERE student_id=? AND type=? AND COALESCE(enrollment_id,0)=?';
            if ($type === 'review') { $sql .= ' AND rec_date=?'; $pr[] = $d; }
            foreach (q($sql, $pr)->fetchAll() as $x) {
                if ((int)$x['id'] === $id) continue;
                if ($abs((int)$x['surah'], (int)$x['ayah_from']) <= $B && $abs((int)($x['surah_to'] ?: $x['surah']), (int)$x['ayah_to']) >= $A) $hit[] = $x['rec_date'];
            }
            if ($hit) fail('هذه الآيات سُمِّعت من قبل (' . implode('، ', array_slice(array_unique($hit), 0, 3)) . '). أكّد أنها إعادة ثم احفظ', 409);
        }
        if ($id) {
            $old = q('SELECT student_id, enrollment_id FROM records WHERE id=?', [$id])->fetch();
            if (!$old || !canSee($u, (int)$old['student_id'])) fail('غير مصرح', 403);
            $oldEnr = (int)$old['enrollment_id'];
            q('UPDATE records SET student_id=?, rec_date=?, type=?, surah=?, surah_to=?, ayah_from=?, ayah_to=?, grade=?, note=?, enrollment_id=?, redo=? WHERE id=?', [$sid, $d, $type, $s, $s2 === $s ? null : $s2, $f, $t, $g, $note, $enr ?: null, $redo, $id]);
        } else {
            q('INSERT INTO records (student_id,teacher_id,rec_date,type,surah,surah_to,ayah_from,ayah_to,grade,note,enrollment_id,redo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [$sid, $u['id'], $d, $type, $s, $s2 === $s ? null : $s2, $f, $t, $g, $note, $enr ?: null, $redo]);
            $id = (int)db()->lastInsertId();
        }
        $en = $enr ? syncEnrollment($enr) : null;
        out(['record' => recOut(q('SELECT r.*, u.name by_name FROM records r LEFT JOIN users u ON u.id=r.teacher_id WHERE r.id=?', [$id])->fetch()), 'enrollment' => $en ? enrOut($en) : null]);
    }
    case 'record_delete': {
        $u = need('admin', 'school_admin', 'teacher'); $id = (int)(body()['id'] ?? 0);
        $old = q('SELECT student_id FROM records WHERE id=?', [$id])->fetch();
        if (!$old || !canSee($u, (int)$old['student_id'])) fail('غير مصرح', 403);
        archive('record', $id, 'تسميع للطالب ' . $old['student_id'], 0, ['records' => ['id=?', [$id]]]); audit('record_delete', 'student:' . $old['student_id'], 'record:' . $id);
        q('DELETE FROM records WHERE id=?', [$id]);
        out(['ok' => true]);
    }

    /* ----- الرسائل ----- */
    case 'message_send': {
        $u = need(); $sid = (int)(body()['studentId'] ?? 0); $text = str('body', 1000);
        if ($text === '') fail('اكتب الرسالة');
        if (!canSee($u, $sid)) fail('غير مصرح', 403);
        q('INSERT INTO messages (student_id,sender_id,body,aud) VALUES (?,?,?,?)', [$sid, $u['id'], $text, msgAud($u, body()['aud'] ?? '')]);
        $id = (int)db()->lastInsertId();
        out(['message' => msgOut(q(MSG_SQL . ' WHERE m.id=?', [$id])->fetch())]);
    }
    case 'chat_send': {
        $u = need(); $to = (int)(body()['to'] ?? 0); $text = str('body', 1000);
        if ($text === '') fail('اكتب الرسالة');
        $ok = false; foreach (dmContacts($u) as $g) if (in_array($to, $g['ids'], true)) { $ok = true; break; }
        if (!$ok) fail('لا يمكنك إرسال رسائل جديدة إلى هذه الجهة', 403);
        q('INSERT INTO dm (a,b,sender_id,body) VALUES (?,?,?,?)', [min($to, (int)$u['id']), max($to, (int)$u['id']), $u['id'], $text]);
        out(['message' => dmOut(q('SELECT * FROM dm WHERE id=?', [(int)db()->lastInsertId()])->fetch())]);
    }
    case 'chat_read': {
        $u = need(); $peer = (int)(body()['peer'] ?? 0); $last = (int)(body()['last'] ?? 0);
        if ($peer > 0) q('INSERT INTO dm_reads (user_id,peer_id,last_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE last_id=GREATEST(last_id,VALUES(last_id))', [$u['id'], $peer, $last]);
        out(['ok' => true]);
    }
    case 'chat_settings': {                                                   // صلاحيات التواصل: يضبطها مدير المدرسة أو المعلم المستقل لمدرسته فقط
        $me = need('school_admin'); $b = body();
        $sid = (int)$me['school_id'];
        if (!$sid || !q('SELECT 1 FROM schools WHERE id=?', [$sid])->fetchColumn()) fail('مدرسة غير صحيحة');
        $f = fn($k) => !empty($b[$k]) ? 1 : 0;
        q('UPDATE schools SET chat_st_teachers=?, chat_st_students=?, chat_pa_teachers=? WHERE id=?', [$f('st_teachers'), $f('st_students'), $f('pa_teachers'), $sid]);
        out(['ok' => true, 'school_id' => $sid, 'chat' => ['st_teachers' => (bool)$f('st_teachers'), 'st_students' => (bool)$f('st_students'), 'pa_teachers' => (bool)$f('pa_teachers')]]);
    }
    case 'message_staff': {                                                   // رسالة بين طاقم المدرسة (معلمون / إدارة) بلا طالب
        $u = need('teacher', 'school_admin'); $text = str('body', 1000); $school = (int)$u['school_id'];
        if ($text === '') fail('اكتب الرسالة'); if (!$school) fail('غير مصرح', 403);
        $aud = in_array(body()['aud'] ?? '', ['staff', 'teachers', 'school'], true) ? body()['aud'] : 'staff';
        if ($u['role'] === 'school_admin' && $aud === 'school') $aud = 'staff';
        q('INSERT INTO messages (student_id,sender_id,body,aud,school_id) VALUES (0,?,?,?,?)', [$u['id'], $text, $aud, $school]);
        out(['message' => msgOut(q(MSG_SQL . ' WHERE m.id=?', [(int)db()->lastInsertId()])->fetch())]);
    }
    case 'message_multi': {                                                   // رسالة لعدة طلاب/أولياء دفعة واحدة (مجموعة أو الجميع)
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $text = str('body', 1000);
        $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', is_array($b['studentIds'] ?? null) ? $b['studentIds'] : [])))), 0, 300);
        if ($text === '') fail('اكتب الرسالة');
        if (!$ids) fail('اختر طالباً واحداً على الأقل');
        $aud = msgAud($u, $b['aud'] ?? ''); [$w, $p] = scope($u);
        $in = implode(',', $ids);
        $rows = q("SELECT id,user_id FROM students WHERE id IN ($in) AND $w", $p)->fetchAll();
        if (count($rows) !== count($ids)) fail('طالب غير صحيح');
        $hasPar = array_flip(array_column(q("SELECT DISTINCT student_id FROM parent_student WHERE student_id IN ($in)")->fetchAll(), 'student_id'));
        $new = []; $unreached = 0;
        foreach ($rows as $r) {
            $sidn = (int)$r['id']; $par = isset($hasPar[$sidn]); $stu = !empty($r['user_id']);
            if (($aud === 'parents' && !$par) || ($aud === 'student' && !$stu) || ($aud === 'both' && !$par && !$stu)) $unreached++;
            q('INSERT INTO messages (student_id,sender_id,body,aud) VALUES (?,?,?,?)', [$sidn, $u['id'], $text, $aud]);
            $new[] = (int)db()->lastInsertId();
        }
        out(['messages' => array_map('msgOut', q(MSG_SQL . ' WHERE m.id IN (' . implode(',', $new) . ') ORDER BY m.id')->fetchAll()), 'unreached' => $unreached]);
    }
    case 'message_edit': {                                                    // تغيير من يرى الرسالة أو حذفها: لصاحبها أو لإدارة المدرسة
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $id = (int)($b['id'] ?? 0);
        $m = q('SELECT * FROM messages WHERE id=?', [$id])->fetch();
        if (!$m) fail('الرسالة غير موجودة', 404);
        if ((int)$m['sender_id'] !== (int)$u['id'] && !in_array($u['role'], ['admin', 'school_admin'], true)) fail('غير مصرح', 403);
        if ((int)$m['student_id'] === 0 ? ($u['role'] !== 'admin' && (int)$m['school_id'] !== (int)$u['school_id']) : !canSee($u, (int)$m['student_id'])) fail('غير مصرح', 403);
        if (($b['action'] ?? '') === 'delete') q('DELETE FROM messages WHERE id=?', [$id]);
        else q('UPDATE messages SET aud=? WHERE id=?', [msgAud($u, $b['aud'] ?? ''), $id]);
        out(['ok' => true]);
    }
    case 'messages_read': {
        $u = need(); $sid = (int)(body()['studentId'] ?? 0); $last = (int)(body()['lastId'] ?? 0);
        if ($sid === 0 ? (in_array($u['role'], ['teacher', 'school_admin'], true) && $u['school_id']) : canSee($u, $sid))
            q('INSERT INTO message_reads (user_id,student_id,last_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE last_id=GREATEST(last_id,VALUES(last_id))', [$u['id'], $sid, $last]);
        out(['ok' => true]);
    }
    case 'poll': {
        $u = need(); [$w, $p] = scope($u, 'm.student_id'); $since = (int)($_GET['since'] ?? 0);
        if ($u['role'] === 'admin') $w = 'm.student_id>0';
        elseif (in_array($u['role'], ['teacher', 'school_admin'], true) && $u['school_id']) { $w = "($w OR (m.student_id=0 AND m.school_id=?))"; $p[] = (int)$u['school_id']; }
        $dmSince = (int)($_GET['dm_since'] ?? 0);
        out(['dm' => array_map('dmOut', q('SELECT * FROM dm WHERE id>? AND (a=? OR b=?) ORDER BY id LIMIT 200', [$dmSince, $u['id'], $u['id']])->fetchAll()), 'role' => $u['role'], 'solo' => (bool)($u['solo'] ?? 0), 'messages' => array_map('msgOut', q(MSG_SQL . " WHERE m.id>? AND $w" . msgVis($u) . " ORDER BY m.id LIMIT 200", [$since, ...$p])->fetchAll()),
            'nfc' => (function () use ($u) { try { ensureBilling(); return (int)q('SELECT COUNT(*) FROM notifs WHERE user_id=? AND read_at IS NULL', [$u['id']])->fetchColumn(); } catch (Throwable $e) { return 0; } })(),
            'pending' => $u['role'] === 'admin' ? (int)q('SELECT COUNT(*) FROM signup_requests')->fetchColumn()
                : ($u['role'] === 'school_admin' ? (int)q("SELECT COUNT(*) FROM signup_requests WHERE school_id=? AND role IN ('parent','teacher')", [$u['school_id']])->fetchColumn() : 0)]);
    }

    /* ----- الإدارة: مدير النظام ومدير المدرسة ----- */
    case 'school_save': {
        $me = need('admin', 'school_admin'); $b = body(); $id = (int)($b['id'] ?? 0); $name = str('name', 120); $logo = (string)($b['logo'] ?? '');
        if ($me['role'] === 'school_admin') $id = (int)$me['school_id'];      // مدير المدرسة يعدّل مدرسته فقط
        if ($name === '') fail('اسم المدرسة مطلوب');
        if ($logo !== '' && (!str_starts_with($logo, 'data:image/') || strlen($logo) > 400000)) fail('الشعار غير صالح');
        if ($me['role'] === 'admin') {                                          // الباقة والتفعيل: لمدير النظام وحده
            $plan = in_array($b['plan'] ?? '', ['free', 'trial', 'paid'], true) ? $b['plan'] : 'free'; $exp = validDate($b['expires_at'] ?? null);
            $maxs = (int)($b['max_students'] ?? 0) ?: null; $act = !isset($b['active']) || $b['active'] ? 1 : 0; $notes = str('notes', 300);
            if ($id) q('UPDATE schools SET name=?, logo=?, plan=?, expires_at=?, max_students=?, active=?, notes=? WHERE id=?', [$name, $logo, $plan, $exp, $maxs, $act, $notes, $id]);
            else q('INSERT INTO schools (name,logo,plan,expires_at,max_students,active,notes) VALUES (?,?,?,?,?,?,?)', [$name, $logo, $plan, $exp, $maxs, $act, $notes]);
        } else q('UPDATE schools SET name=?, logo=? WHERE id=?', [$name, $logo, $id]);
        if (array_key_exists('country', $b)) { ensureBilling(); $co = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$b['country'])); if ($id ?: ($id = (int)db()->lastInsertId())) q('UPDATE schools SET country=? WHERE id=?', [strlen($co) === 2 ? $co : null, $id]); }
        audit('school_save', $name, 'school:' . $id);
        out(['ok' => true]);
    }
    case 'ext_save': {
        $u = need('admin', 'school_admin', 'teacher'); ensureExt(); $b = body(); $id = (int)($b['id'] ?? 0); $sid = (int)($b['studentId'] ?? 0);
        if ($id) $sid = (int)q('SELECT student_id FROM ext_ijazat WHERE id=? AND deleted_at IS NULL', [$id])->fetchColumn();
        if (!$sid || !canSee($u, $sid)) fail('الطالب غير موجود', 404);
        $title = str('title', 200); $who = str('fromWho', 200); if ($title === '' || $who === '') fail('اكتب نوع الإجازة واسم الشيخ المجيز');
        $rw = implode(',', array_values(array_intersect(RIWAYAT, is_array($b['riwayat'] ?? null) ? array_map('strval', $b['riwayat']) : [])));
        $vals = [$title, $rw, $who, str('place', 160), validDate($b['date'] ?? null) ?: null];
        $file = null;
        if (!empty($b['file']['data'])) {
            $raw = base64_decode(preg_replace('/^data:[^,]*,/', '', (string)$b['file']['data']), true);
            if ($raw === false || strlen($raw) > 4 * 1024 * 1024) fail('الملف غير صالح أو أكبر من 4 ميجا');
            $mime = str_starts_with($raw, '%PDF') ? 'application/pdf' : (str_starts_with($raw, "\xFF\xD8\xFF") ? 'image/jpeg' : (str_starts_with($raw, "\x89PNG") ? 'image/png' : ''));
            if (!$mime) fail('المسموح: PDF أو صورة JPG / PNG');
            $file = [mb_substr(basename((string)($b['file']['name'] ?? 'ijaza')), 0, 160), $mime, $raw];
        }
        if ($id) q('UPDATE ext_ijazat SET title=?, riwayat=?, from_who=?, place=?, issued_at=? WHERE id=?', [...$vals, $id]);
        else { q('INSERT INTO ext_ijazat (title,riwayat,from_who,place,issued_at,student_id,created_by) VALUES (?,?,?,?,?,?,?)', [...$vals, $sid, $u['id']]); $id = (int)db()->lastInsertId(); }
        if ($file) q('UPDATE ext_ijazat SET file_name=?, file_mime=?, file_data=? WHERE id=?', [...$file, $id]);
        audit('ext_ijaza_save', $title, 'student:' . $sid);
        out(['item' => extOut(q('SELECT ' . EXT_COLS . ' FROM ext_ijazat WHERE id=?', [$id])->fetch())]);
    }
    case 'ext_file': {
        $u = need('admin', 'school_admin', 'teacher', 'parent', 'student'); ensureExt();
        $x = q('SELECT student_id,file_name,file_mime,file_data FROM ext_ijazat WHERE id=? AND deleted_at IS NULL', [(int)($_GET['id'] ?? 0)])->fetch();
        if (!$x || !$x['file_data'] || !canSee($u, (int)$x['student_id'])) fail('غير موجود', 404);
        header_remove('Content-Type'); header('Content-Type: ' . $x['file_mime']); header('X-Content-Type-Options: nosniff');
        header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode($x['file_name'])); header('Cache-Control: private, no-store');
        echo $x['file_data']; exit;
    }
    case 'ext_delete': {
        $u = need('admin', 'school_admin', 'teacher'); ensureExt(); $id = (int)(body()['id'] ?? 0);
        $sid = (int)q('SELECT student_id FROM ext_ijazat WHERE id=?', [$id])->fetchColumn();
        if (!$sid || !canSee($u, $sid)) fail('غير مصرح', 403);
        q('UPDATE ext_ijazat SET deleted_at=NOW(), deleted_by=? WHERE id=?', [$u['id'], $id]);
        audit('ext_ijaza_delete', 'student:' . $sid, 'ext:' . $id);
        out(['ok' => true]);
    }
    case 'hotmart_webhook': {   // إشعارات Hotmart (تُستدعى من /hotmart/webhook.php)
        ensureBilling(); $raw = file_get_contents('php://input') ?: ''; $d = json_decode($raw, true); if (!is_array($d)) out(['ok' => false], 400);
        $tok = decSecret(setting('hotmart_hottok')); $got = (string)($_SERVER['HTTP_X_HOTMART_HOTTOK'] ?? ($d['hottok'] ?? ''));
        if ($tok === '' || !hash_equals($tok, $got)) out(['error' => 'unauthorized'], 401);
        $ev = (string)($d['event'] ?? ''); $x = $d['data'] ?? []; $pur = $x['purchase'] ?? []; $buyer = $x['buyer'] ?? [];
        $tx = (string)($pur['transaction'] ?? ''); $evid = (string)($d['id'] ?? ($tx . ':' . $ev));
        $email = strtolower(trim((string)($buyer['email'] ?? ($x['subscriber']['email'] ?? ''))));
        $subCode = (string)($x['subscription']['subscriber']['code'] ?? ($x['subscriber']['code'] ?? ''));
        $ref = $subCode !== '' ? $subCode : $tx;
        $ins = db()->prepare('INSERT IGNORE INTO payment_events (provider,event_id,event_type,payload) VALUES (?,?,?,?)');
        $ins->execute(['hotmart', mb_substr($evid, 0, 120), $ev, mb_substr($raw, 0, 60000)]);
        if ($ins->rowCount() === 0) out(['ok' => true, 'duplicate' => true]);               // نفس الحدث وصل مرتين
        $res = 'ignored'; $offer = (string)($pur['offer']['code'] ?? ''); $map = planCfg()['offers'][$offer] ?? planFromName((string)(($x['subscription']['plan']['name'] ?? '') . ' ' . ($pur['offer']['name'] ?? '')));
        $sch = $email !== '' ? (int)q("SELECT school_id FROM users WHERE email=? AND school_id IS NOT NULL AND role IN ('school_admin','teacher') ORDER BY (role='school_admin') DESC LIMIT 1", [$email])->fetchColumn() : 0;
        $sck = (string)($pur['origin']['sck'] ?? ''); $spRow = null;
        if (preg_match('/^SPN(\d+)$/', $sck, $mm)) { $spRow = q('SELECT * FROM sponsor_pays WHERE id=?', [(int)$mm[1]])->fetch() ?: null; if ($spRow) $sch = (int)$spRow['school_id']; }
        if ($ev === 'PURCHASE_APPROVED' && $map) {
            [$plan, $per] = $map; $int = periodInterval($per);
            $old = $ref !== '' ? q("SELECT * FROM subscriptions WHERE source='hotmart' AND ext_ref=?", [$ref])->fetch() : null;
            if ($old) { q("UPDATE subscriptions SET plan=?, period=?, status='active', grace_until=NULL, ends_at=DATE_ADD(GREATEST(COALESCE(ends_at,CURDATE()),CURDATE()), INTERVAL $int) WHERE id=?", [$plan, $per, $old['id']]); $res = 'renewed'; }
            elseif ($sch) { $cur = (string)q("SELECT MAX(ends_at) FROM subscriptions WHERE school_id=? AND status IN ('active','grace') AND ends_at>=CURDATE()", [$sch])->fetchColumn(); $stx = preg_match('/^\d{4}-\d{2}-\d{2}$/', $cur) ? "DATE_ADD('$cur', INTERVAL 1 DAY)" : 'CURDATE()';   // اشتراك قائم: يبدأ الجديد بعد انتهائه
                q("INSERT INTO subscriptions (school_id,plan,period,status,starts_at,ends_at,source,ext_ref,buyer_email) VALUES (?,?,?,'active',$stx,DATE_ADD($stx, INTERVAL $int),'hotmart',?,?)", [$sch, $plan, $per, $ref ?: $evid, $email]); $res = 'activated' . affCommission($sch, $plan, $per, $tx !== '' ? $tx : $evid, $email); }
            else $res = 'no-account:' . $email;
        } elseif ($ev === 'PURCHASE_DELAYED') {
            q("UPDATE subscriptions SET status='grace', grace_until=DATE_ADD(CURDATE(), INTERVAL " . (int)planCfg()['grace_days_failed_payment'] . " DAY) WHERE source='hotmart' AND ext_ref=? AND status='active'", [$ref]); $res = 'grace';
        } elseif (in_array($ev, ['PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK'], true)) {
            q("UPDATE subscriptions SET status='refunded', ends_at=CURDATE() WHERE source='hotmart' AND ext_ref=?", [$ref]); $res = 'refunded'; if ($tx !== '') q("UPDATE commissions SET status='void', note='استرداد' WHERE tx_ref=? AND status<>'paid'", [$tx]);
        } elseif ($ev === 'SUBSCRIPTION_CANCELLATION') {
            q("UPDATE subscriptions SET note='ألغى المشترك التجديد — يستمر حتى نهاية المدة' WHERE source='hotmart' AND ext_ref=?", [$ref]); $res = 'canceled';
        }
        if ($ev === 'PURCHASE_APPROVED' && $spRow && $spRow['status'] === 'started' && !str_starts_with($res, 'no-account') && $res !== 'ignored') { try { sponsorPaid($spRow, $tx, $email); $res .= '+sponsor'; } catch (Throwable $e) { $res .= '+sponsor-err'; } }
        if ($ev === 'PURCHASE_APPROVED' && $sch && (str_starts_with($res, 'activated') || str_starts_with($res, 'renewed'))) notifSchool((int)$sch, 'sub', 'تم تفعيل اشتراكك ✅', $map ? sponsorPlanName($map[0]) . ' — ' . periodName($map[1]) : '', 'sub');
        if ($ev === 'PURCHASE_APPROVED' && $email !== '' && $map) { try { $pk = str_starts_with($res, 'no-account') ? pendingCreate($email, $map[0], $map[1], $ref ?: $evid, $tx) : ''; buyerMail($email, $res, $map[0], $map[1], $pk); } catch (Throwable $e) { } }
        q('UPDATE payment_events SET result=? WHERE provider=? AND event_id=?', [mb_substr($res, 0, 200), 'hotmart', mb_substr($evid, 0, 120)]);
        audit('hotmart_' . strtolower($ev), $res, 'school:' . $sch);
        out(['ok' => true]);
    }
    /* ----- كفالة الحلقات ----- */
    case 'sponsor_list': {   // عام: الحلقات التي تطلب كفالة اشتراكها (دون أي بيانات اتصال)
        ensureBilling(); if (cfgv('sponsor_enabled') !== '1') out(['enabled' => false, 'items' => []]);
        $showC = cfgv('sponsor_show_country') === '1'; $pl = planCfg()['plans'];
        $rows = q("SELECT r.id,r.plan,r.about,r.created_at,s.id sid,s.name,s.country,(SELECT COUNT(*) FROM students t WHERE t.school_id=s.id) ns,(SELECT COUNT(*) FROM halaqat h WHERE h.school_id=s.id AND h.deleted_at IS NULL) nh FROM sponsor_requests r JOIN schools s ON s.id=r.school_id WHERE r.status='open' AND s.active=1 ORDER BY r.id DESC LIMIT 100")->fetchAll();
        out(['enabled' => true, 'items' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name'], 'country' => $showC ? (string)($r['country'] ?? '') : '', 'about' => $r['about'], 'students' => (int)$r['ns'], 'halaqat' => (int)$r['nh'],
            'cur_plan' => (function ($sid) use ($pl) { $s = schoolSub((int)$sid); return $s ? ['name' => $pl[$s['plan']]['name'] ?? $s['plan'], 'ends' => (string)($s['ends_at'] ?? '')] : null; })($r['sid']), 'plan' => $r['plan'], 'plan_name' => $pl[$r['plan']]['name'] ?? $r['plan'], 'price_month' => $pl[$r['plan']]['price_month'] ?? 0, 'price_year' => $pl[$r['plan']]['price_year'] ?? 0, 'since' => substr((string)$r['created_at'], 0, 10)], $rows), 'currency' => planCfg()['currency'] ?? '$']);
    }
    case 'sponsor_start': {   // عام: بيانات الكافل (اختيارية) ثم رابط الدفع
        ensureBilling(); $b = body(); if (!empty($b['website'])) out(['ok' => true]);
        if (cfgv('sponsor_enabled') !== '1') fail('الكفالة متوقفة حالياً');
        $tk = (int)($b['tk'] ?? 0); if ($tk <= 0 || time() - $tk < 2 || time() - $tk > 172800) fail('أعد المحاولة');
        captchaCheck($b);
        if ((int)q('SELECT COUNT(*) FROM sponsor_pays WHERE ip=? AND created_at > NOW() - INTERVAL 1 HOUR', [ip()])->fetchColumn() >= 15) fail('محاولات كثيرة، حاول لاحقاً', 429);
        $r = q("SELECT r.*, s.name sname FROM sponsor_requests r JOIN schools s ON s.id=r.school_id WHERE r.id=? AND r.status='open' AND s.active=1", [(int)($b['req_id'] ?? 0)])->fetch();
        if (!$r) fail('هذه الحلقة لم تعد متاحة للكفالة', 404);
        $per = in_array($b['period'] ?? '', ['year', 'year3'], true) ? $b['period'] : 'month'; $link = planCfg()['pay_links'][$r['plan']][$per] ?? ''; if ($link === '') fail('رابط الدفع غير متاح');
        $name = str('name', 120); $ph = str('phone', 40); $em = strtolower(str('email', 190)); $note = str('note', 500);
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) fail('البريد الإلكتروني غير صحيح');
        q('INSERT INTO sponsor_pays (req_id,school_id,donor_name,donor_phone,donor_email,donor_note,plan,period,ip) VALUES (?,?,?,?,?,?,?,?,?)', [$r['id'], $r['school_id'], $name, $ph, $em, $note, $r['plan'], $per, ip()]);
        $pid = (int)db()->lastInsertId();
        out(['ok' => true, 'url' => $link . (str_contains($link, '?') ? '&' : '?') . 'sck=SPN' . $pid . ($em !== '' ? '&email=' . rawurlencode($em) : '')]);
    }
    case 'sponsor_my': {
        $u = need('school_admin'); ensureBilling(); $sid = (int)$u['school_id'];
        $r = q('SELECT plan,about,status FROM sponsor_requests WHERE school_id=?', [$sid])->fetch();
        out(['req' => $r ?: null, 'country' => (string)q('SELECT country FROM schools WHERE id=?', [$sid])->fetchColumn(), 'enabled' => cfgv('sponsor_enabled') === '1', 'free' => schoolPlanKey($sid) === 'free']);
    }
    case 'sponsor_request': {
        $u = need('school_admin'); ensureBilling(); $b = body(); $sid = (int)$u['school_id'];
        if (!empty($b['cancel'])) { q('DELETE FROM sponsor_requests WHERE school_id=?', [$sid]); out(['ok' => true]); }
        if (cfgv('sponsor_enabled') !== '1') fail('الكفالة متوقفة حالياً');
        if (schoolPlanKey($sid) !== 'free') fail('حلقتك على باقة مدفوعة، لا حاجة لطلب كفالة');
        $plan = ($b['plan'] ?? '') === 'school' ? 'school' : 'teacher'; $about = str('about', 400); $co = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)($b['country'] ?? ''))); if ($co !== '' && strlen($co) !== 2) fail('اختر الدولة من القائمة');
        q('UPDATE schools SET country=? WHERE id=?', [$co ?: null, $sid]);
        $ex = q('SELECT id,status FROM sponsor_requests WHERE school_id=?', [$sid])->fetch();
        if ($ex) q("UPDATE sponsor_requests SET plan=?, about=?, status=IF(status='funded','funded','pending'), updated_at=NOW() WHERE id=?", [$plan, $about, $ex['id']]);
        else q('INSERT INTO sponsor_requests (school_id,plan,about) VALUES (?,?,?)', [$sid, $plan, $about]);
        $sn = (string)q('SELECT name FROM schools WHERE id=?', [$sid])->fetchColumn();
        notifyAdmins('sponsor', 'طلب كفالة جديد', 'طلب كفالة جديد 🤝', ['الحلقة' => $sn, 'الباقة المطلوبة' => sponsorPlanName($plan), 'الدولة' => $co, 'نبذة' => $about], 'بانتظار اعتمادك من لوحة التحكم ← الاشتراكات والمدفوعات.');
        audit('sponsor_request', $plan, 'school:' . $sid); out(['ok' => true]);
    }
    case 'sponsor_admin': {
        need('admin'); ensureBilling();
        $rq = q("SELECT r.id,r.status,r.plan,r.about,r.created_at,s.id school_id,s.name,s.country,s.plan splan FROM sponsor_requests r JOIN schools s ON s.id=r.school_id ORDER BY FIELD(r.status,'pending','open','funded','hidden'), r.id DESC LIMIT 100")->fetchAll();
        $py = q("SELECT p.id,p.donor_name,p.donor_phone,p.donor_email,p.donor_note,p.plan,p.period,p.status,p.created_at,s.name school FROM sponsor_pays p LEFT JOIN schools s ON s.id=p.school_id ORDER BY p.id DESC LIMIT 60")->fetchAll();
        out(['requests' => $rq, 'pays' => $py]);
    }
    case 'sponsor_set': {
        need('admin'); ensureBilling(); $b = body(); $st0 = (string)($b['status'] ?? '');
        if (!in_array($st0, ['open', 'hidden', 'pending', 'delete'], true)) fail('حالة غير صحيحة');
        if ($st0 === 'delete') q('DELETE FROM sponsor_requests WHERE id=?', [(int)($b['id'] ?? 0)]); else q('UPDATE sponsor_requests SET status=?, updated_at=NOW() WHERE id=?', [$st0, (int)($b['id'] ?? 0)]);
        audit('sponsor_set', $st0, 'req:' . (int)($b['id'] ?? 0)); out(['ok' => true]);
    }
    case 'cron_run': {   // يُستدعى يومياً من cron بمفتاح سري: تذكيرات انتهاء الاشتراك
        $k = (string)($_GET['k'] ?? ''); $key = setting('cron_key'); if ($key === '' || !hash_equals($key, $k)) fail('غير مصرح', 403);
        out(['ok' => true] + runSubReminders());
    }
    case 'subs_list': {
        need('admin'); ensureBilling();
        $subs = q("SELECT sb.id,sb.school_id,sc.name school,sb.plan,sb.period,sb.status,sb.starts_at,sb.ends_at,sb.grace_until,sb.source,sb.buyer_email,sb.note FROM subscriptions sb LEFT JOIN schools sc ON sc.id=sb.school_id ORDER BY sb.id DESC LIMIT 200")->fetchAll();
        $ev = q("SELECT id,created_at,event_type,result FROM payment_events ORDER BY id DESC LIMIT 60")->fetchAll();
        $sch = q('SELECT id,name FROM schools ORDER BY name')->fetchAll();
        $pl = []; foreach (planCfg()['plans'] as $k => $p) $pl[] = ['key' => $k, 'name' => $p['name']];
        out(['subs' => $subs, 'events' => $ev, 'schools' => $sch, 'plans' => $pl]);
    }
    case 'sub_grant': {   // منح باقة يدوياً (حلقات خيرية، هدية، تعويض)
        need('admin'); ensureBilling(); $b = body(); $sch = (int)($b['school_id'] ?? 0); $plan = (string)($b['plan'] ?? ''); $end = validDate($b['ends_at'] ?? null);
        if (!$sch || !q('SELECT 1 FROM schools WHERE id=?', [$sch])->fetchColumn()) fail('اختر الحلقة');
        if (!isset(planCfg()['plans'][$plan]) || $plan === 'free') fail('اختر باقة مدفوعة');
        if (!$end || $end < date('Y-m-d')) fail('تاريخ الانتهاء مطلوب ويجب أن يكون في المستقبل');
        q("INSERT INTO subscriptions (school_id,plan,period,status,starts_at,ends_at,source,ext_ref,note) VALUES (?,?,'month','active',CURDATE(),?,'manual',?,?)", [$sch, $plan, $end, 'manual-' . bin2hex(random_bytes(6)), str('note', 300)]);
        audit('sub_grant', $plan . ' → ' . $end, 'school:' . $sch); out(['ok' => true]);
    }
    case 'sub_stop': {
        need('admin'); ensureBilling(); $id = (int)(body()['id'] ?? 0);
        if (!q('SELECT 1 FROM subscriptions WHERE id=?', [$id])->fetchColumn()) fail('غير موجود', 404);
        q("UPDATE subscriptions SET status='canceled', ends_at=CURDATE() WHERE id=?", [$id]); audit('sub_stop', '', 'sub:' . $id); out(['ok' => true]);
    }
    case 'aff_list': {
        need('admin'); ensureBilling(); q("UPDATE commissions SET status='payable' WHERE status='pending' AND payable_at<=CURDATE()");
        $af = q("SELECT a.*, u.name u_name, u.role u_role, u.email u_email, u.phone u_phone, (SELECT sc.name FROM schools sc WHERE sc.id=u.school_id) u_school, (SELECT COUNT(*) FROM school_aff s WHERE s.affiliate_id=a.id) schools, COALESCE((SELECT SUM(amount_usd) FROM commissions c WHERE c.affiliate_id=a.id AND c.status='pending'),0) pending, COALESCE((SELECT SUM(amount_usd) FROM commissions c WHERE c.affiliate_id=a.id AND c.status='payable'),0) payable, COALESCE((SELECT SUM(amount_usd) FROM commissions c WHERE c.affiliate_id=a.id AND c.status='paid'),0) paid FROM affiliates a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC")->fetchAll();
        $cm = q("SELECT c.*, a.name aff_name, s.name school_name FROM commissions c JOIN affiliates a ON a.id=c.affiliate_id LEFT JOIN schools s ON s.id=c.school_id ORDER BY c.id DESC LIMIT 200")->fetchAll();
        $sc = q("SELECT s.id,s.name FROM schools s ORDER BY s.name")->fetchAll(); $lk = q('SELECT school_id,affiliate_id FROM school_aff')->fetchAll();
        out(['affiliates' => $af, 'commissions' => $cm, 'schools' => $sc, 'links' => $lk, 'cfg' => affCfg()]);
    }
    case 'aff_users': {   // بحث في المستخدمين لاستيرادهم كمسوّقين
        need('admin'); $s = trim((string)($_GET['q'] ?? '')); if (mb_strlen($s) < 2) out(['users' => []]); $lk = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $s) . '%';
        out(['users' => q("SELECT u.id,u.name,u.role,u.email,u.phone,u.username,sc.name school FROM users u LEFT JOIN schools sc ON sc.id=u.school_id WHERE u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR u.username LIKE ? ORDER BY u.name LIMIT 15", [$lk, $lk, $lk, $lk])->fetchAll()]);
    }
    case 'aff_save': {
        need('admin'); ensureBilling(); $b = body(); $id = (int)($b['id'] ?? 0);
        $uid = (int)($b['user_id'] ?? 0) ?: null; if ($uid && !q('SELECT 1 FROM users WHERE id=?', [$uid])->fetchColumn()) fail('مستخدم غير موجود');
        $name = str('name', 120); $contact = str('contact', 190); $note = str('note', 300); $act = !isset($b['active']) || $b['active'] ? 1 : 0;
        $rate = ($b['rate'] ?? '') === '' || $b['rate'] === null ? null : max(0, min(100, (float)$b['rate']));
        if ($name === '') fail('اسم المسوّق مطلوب');
        if ($id) q('UPDATE affiliates SET name=?, contact=?, user_id=?, rate=?, active=?, note=? WHERE id=?', [$name, $contact, $uid, $rate, $act, $note, $id]);
        else { do { $code = strtoupper(substr(str_shuffle('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'), 0, 6)); } while (q('SELECT 1 FROM affiliates WHERE code=?', [$code])->fetchColumn());
            q('INSERT INTO affiliates (name,contact,code,user_id,rate,active,note) VALUES (?,?,?,?,?,?,?)', [$name, $contact, $code, $uid, $rate, $act, $note]); $id = (int)db()->lastInsertId(); }
        audit('aff_save', $name, 'aff:' . $id); out(['ok' => true, 'id' => $id]);
    }
    case 'aff_cfg_save': {
        need('admin'); $b = body();
        setSetting('aff_rate', (string)max(0, min(100, (float)($b['rate'] ?? 25)))); setSetting('aff_cap_sar', (string)max(0, (float)($b['cap'] ?? 100))); setSetting('aff_max_rate', (string)max(0, min(100, (float)($b['max_rate'] ?? 25)))); setSetting('aff_hold_days', (string)max(0, min(365, (int)($b['hold'] ?? 30))));
        audit('aff_cfg_save', ''); out(['ok' => true]);
    }
    case 'aff_link': {   // ربط حلقة بمسوّق (مدير النظام)، بلا مسوّق = فك الربط
        need('admin'); ensureBilling(); $b = body(); $sch = (int)($b['school_id'] ?? 0); $aid = (int)($b['affiliate_id'] ?? 0);
        if (!$sch || !q('SELECT 1 FROM schools WHERE id=?', [$sch])->fetchColumn()) fail('اختر الحلقة');
        if ($aid) { if (!q('SELECT 1 FROM affiliates WHERE id=?', [$aid])->fetchColumn()) fail('مسوّق غير صحيح'); q("INSERT INTO school_aff (school_id,affiliate_id,set_by) VALUES (?,?, 'admin') ON DUPLICATE KEY UPDATE affiliate_id=VALUES(affiliate_id), set_by='admin'", [$sch, $aid]); }
        else q('DELETE FROM school_aff WHERE school_id=?', [$sch]);
        audit('aff_link', 'school:' . $sch . ' aff:' . $aid); out(['ok' => true]);
    }
    case 'aff_pay': {    // تغيير حالة عمولة: paid | void | payable
        need('admin'); ensureBilling(); $b = body(); $id = (int)($b['id'] ?? 0); $to = (string)($b['status'] ?? '');
        if (!in_array($to, ['paid', 'void', 'payable'], true)) fail('حالة غير صحيحة');
        $c = q('SELECT * FROM commissions WHERE id=?', [$id])->fetch(); if (!$c) fail('غير موجودة', 404);
        if ($to === 'paid' && $c['status'] === 'pending' && $c['payable_at'] > date('Y-m-d')) fail('لم تنتهِ مهلة الاستحقاق بعد (' . $c['payable_at'] . ')');
        q('UPDATE commissions SET status=?, paid_at=' . ($to === 'paid' ? 'NOW()' : 'NULL') . ', note=? WHERE id=?', [$to, str('note', 300), $id]);
        audit('aff_pay', $to, 'comm:' . $id); out(['ok' => true]);
    }
    case 'ref_apply': {  // مدير الحلقة يدخل كود المسوّق في «اشتراكي»
        $u = need('school_admin'); ensureBilling(); $sch = (int)$u['school_id']; $code = strtoupper(str('code', 20));
        if (q('SELECT 1 FROM school_aff WHERE school_id=?', [$sch])->fetchColumn()) fail('ربطتَ كود إحالة من قبل');
        if (q('SELECT 1 FROM commissions WHERE school_id=?', [$sch])->fetchColumn()) fail('لا يمكن إضافة كود بعد الشراء');
        $a = q('SELECT id,user_id FROM affiliates WHERE code=? AND active=1', [$code])->fetch(); if (!$a) fail('الكود غير صحيح');
        if ($a['user_id'] && (int)q('SELECT school_id FROM users WHERE id=?', [$a['user_id']])->fetchColumn() === $sch) fail('لا يمكنك استخدام كود مسوّق من مدرستك');
        q("INSERT INTO school_aff (school_id,affiliate_id,set_by) VALUES (?,?, 'school')", [$sch, $a['id']]); out(['ok' => true]);
    }
    case 'aff_me': {   // نافذة التسويق بالعمولة لأي مستخدم: رابطه وعملاؤه وعمولاته
        $u = need(); ensureBilling(); q("UPDATE commissions SET status='payable' WHERE status='pending' AND payable_at<=CURDATE()");
        $c = affCfg(); $terms = ['rate' => min($c['rate'], $c['max_rate']), 'cap_usd' => $c['cap'], 'hold' => $c['hold']];
        $a = q('SELECT * FROM affiliates WHERE user_id=? OR (user_id IS NULL AND contact<>\'\' AND LOWER(contact)=LOWER(?)) ORDER BY (user_id IS NULL), id LIMIT 1', [$u['id'], (string)($u['email'] ?? '')])->fetch();
        if (!$a) out(['state' => 'none', 'terms' => $terms]);
        if (!$a['active']) out(['state' => 'pending', 'terms' => $terms]);
        $sch = q('SELECT s.id, s.name, sa.set_at FROM school_aff sa JOIN schools s ON s.id=sa.school_id WHERE sa.affiliate_id=? ORDER BY sa.set_at DESC', [$a['id']])->fetchAll();
        $cm = q('SELECT school_id, sale_usd, rate, amount_usd, status, payable_at, paid_at, created_at FROM commissions WHERE affiliate_id=? ORDER BY id DESC', [$a['id']])->fetchAll();
        $by = []; foreach ($cm as $x) $by[(int)$x['school_id']] = $x;
        $plans = planCfg()['plans'];
        $rows = array_map(function ($s) use ($by, $plans) { $k = schoolPlanKey((int)$s['id']); $cmx = $by[(int)$s['id']] ?? null;
            return ['name' => $s['name'], 'since' => substr((string)$s['set_at'], 0, 10), 'plan' => $plans[$k]['name'] ?? $k, 'paid_plan' => $k !== 'free', 'commission' => $cmx ? (float)$cmx['amount_usd'] : null, 'cstatus' => $cmx['status'] ?? null]; }, $sch);
        $sum = ['pending' => 0.0, 'payable' => 0.0, 'paid' => 0.0]; foreach ($cm as $x) if (isset($sum[$x['status']])) $sum[$x['status']] += (float)$x['amount_usd'];
        $rt = $a['rate'] !== null ? min((float)$a['rate'], $c['max_rate']) : $terms['rate'];
        out(['state' => 'active', 'code' => $a['code'], 'rate' => $rt, 'terms' => $terms, 'schools' => $rows, 'commissions' => $cm, 'sum' => $sum, 'count' => count($rows), 'subscribed' => count(array_filter($rows, fn($r) => $r['paid_plan']))]);
    }
    case 'aff_join': {   // طلب الانضمام لبرنامج التسويق: يُراجَع من الإدارة
        $u = need(); ensureBilling();
        if (q('SELECT 1 FROM affiliates WHERE user_id=?', [$u['id']])->fetchColumn()) fail('لديك طلب أو حساب تسويق من قبل');
        do { $code = strtoupper(substr(str_shuffle('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'), 0, 6)); } while (q('SELECT 1 FROM affiliates WHERE code=?', [$code])->fetchColumn());
        q('INSERT INTO affiliates (name,contact,code,user_id,rate,active,note) VALUES (?,?,?,?,NULL,0,?)', [$u['name'], ($u['email'] ?? '') ?: ($u['phone'] ?? ''), $code, $u['id'], 'طلب انضمام من المستخدم']);
        audit('aff_join', $u['name'], 'user:' . $u['id']); out(['ok' => true]);
    }
    case 'sub_status': {   // صفحة «اشتراكي»: الباقة والاستخدام والحدود
        $u = need('admin', 'school_admin');
        $sid = $u['role'] === 'admin' ? (int)($_GET['school_id'] ?? 0) : (int)$u['school_id'];
        if (!$sid) fail('اختر المدرسة');
        out(subStatus($sid));
    }
    case 'hq_list': {      // الحلقات وإعدادات التحضير لمدرسة الحساب
        $u = need('admin', 'school_admin', 'teacher'); ensureHq();
        $sid = $u['role'] === 'admin' ? (int)($_GET['school_id'] ?? 0) : (int)$u['school_id'];
        $rows = $u['role'] === 'admin' && !$sid ? q('SELECT id,school_id,name FROM halaqat WHERE deleted_at IS NULL ORDER BY name')->fetchAll() : q('SELECT id,school_id,name FROM halaqat WHERE deleted_at IS NULL AND school_id=? ORDER BY name', [$sid])->fetchAll();
        out(['halaqat' => array_map(fn($r) => ['id' => (int)$r['id'], 'schoolId' => (int)$r['school_id'], 'name' => $r['name']], $rows), 'cfg' => attCfg($sid), 'hcfg' => hqCfgMap($rows)]);
    }
    case 'hq_save': {      // إنشاء حلقة أو إعادة تسميتها (والطلاب يتبعونها)
        $u = need('admin', 'school_admin'); ensureHq(); $b = body();
        $sid = $u['role'] === 'admin' ? (int)($b['school_id'] ?? 0) : (int)$u['school_id']; $id = (int)($b['id'] ?? 0);
        $name = mb_substr(trim((string)($b['name'] ?? '')), 0, 80);
        if ($name === '') fail('اسم الحلقة مطلوب');
        if (!$sid || !q('SELECT 1 FROM schools WHERE id=?', [$sid])->fetchColumn()) fail('اختر المدرسة');
        if (q('SELECT 1 FROM halaqat WHERE school_id=? AND name=? AND deleted_at IS NULL AND id<>?', [$sid, $name, $id])->fetchColumn()) fail('توجد حلقة بهذا الاسم');
        if ($id) {
            $old = q('SELECT * FROM halaqat WHERE id=? AND deleted_at IS NULL', [$id])->fetch();
            if (!$old || !mgrOwns($u, $old['school_id'])) fail('غير مصرح', 403);
            q('UPDATE halaqat SET name=? WHERE id=?', [$name, $id]);
            q('UPDATE students SET grp=? WHERE school_id=? AND grp=?', [$name, $old['school_id'], $old['name']]);
        } else { limitCheck($sid, 'halaqat'); q('INSERT INTO halaqat (school_id,name,created_by) VALUES (?,?,?)', [$sid, $name, $u['id']]); $id = (int)db()->lastInsertId(); }
        audit('halaqa_save', $name, 'halaqa:' . $id);
        out(['ok' => true, 'id' => $id]);
    }
    case 'hq_assign': {    // تحديد طلاب الحلقة (من في القائمة ينتسبون، ومن خرج منها يُفرَّغ) + إضافة طلاب جدد بالأسماء
        $u = need('admin', 'school_admin'); ensureHq(); $b = body(); $id = (int)($b['id'] ?? 0);
        $h = q('SELECT * FROM halaqat WHERE id=? AND deleted_at IS NULL', [$id])->fetch();
        if (!$h || !mgrOwns($u, $h['school_id'])) fail('غير مصرح', 403);
        $sc = (int)$h['school_id']; $ids = array_values(array_unique(array_map('intval', is_array($b['studentIds'] ?? null) ? $b['studentIds'] : [])));
        db()->beginTransaction();
        try {
            q('UPDATE students SET grp=? WHERE school_id=? AND grp=?' . ($ids ? ' AND id NOT IN (' . implode(',', $ids) . ')' : ''), ['', $sc, $h['name']]);
            if ($ids) q('UPDATE students SET grp=? WHERE school_id=? AND id IN (' . implode(',', $ids) . ')', [$h['name'], $sc]);
            $names = array_slice(array_values(array_filter(array_map(fn($x) => mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$x)), 0, 120), is_array($b['newNames'] ?? null) ? $b['newNames'] : []))), 0, 100);
            $tid = (int)($b['teacher_id'] ?? 0);
            if (!$tid) $tid = (int)q("SELECT id FROM users WHERE school_id=? AND solo=1 AND role='school_admin' LIMIT 1", [$sc])->fetchColumn();
            if ($tid && !q("SELECT 1 FROM users WHERE id=? AND school_id=? AND (role='teacher' OR role='school_admin')", [$tid, $sc])->fetchColumn()) fail('المعلم غير صحيح');
            $mx = (int)q('SELECT max_students FROM schools WHERE id=?', [$sc])->fetchColumn(); $have = (int)q('SELECT COUNT(*) FROM students WHERE school_id=?', [$sc])->fetchColumn();
            if ($names && $mx && $have + count($names) > $mx) fail('تجاوز الحد الأقصى المسموح من الطلاب (' . $mx . ')');
            if ($names) limitCheck($sc, 'students', count($names));
            foreach ($names as $n) {
                q("INSERT INTO students (name,school_id,teacher_id,grp,program) VALUES (?,?,?,?,'hifz')", [$n, $sc, $tid ?: null, $h['name']]);
                if ($tid) q('INSERT INTO student_teacher (student_id,teacher_id) VALUES (?,?)', [(int)db()->lastInsertId(), $tid]);
            }
            db()->commit();
        } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
        audit('halaqa_assign', $h['name'] . ' / ' . count($ids) . ' + ' . count($names), 'halaqa:' . $id);
        out(['ok' => true, 'added' => count($names)]);
    }
    case 'hq_move': {      // نقل طلاب بين الحلقات دفعة واحدة (بعد مراجعة المدير)
        $u = need('admin', 'school_admin'); ensureHq(); $mv = is_array(body()['moves'] ?? null) ? array_slice(body()['moves'], 0, 500) : [];
        if (!$mv) fail('لا توجد تعديلات');
        db()->beginTransaction();
        try {
            foreach ($mv as $m) {
                $sid = (int)($m['id'] ?? 0); $hn = mb_substr(trim((string)($m['halaqa'] ?? '')), 0, 80);
                $st = q('SELECT school_id FROM students WHERE id=?', [$sid])->fetch();
                if (!$st || !mgrOwns($u, $st['school_id'])) fail('غير مصرح', 403);
                if ($hn !== '' && !q('SELECT 1 FROM halaqat WHERE school_id=? AND name=? AND deleted_at IS NULL', [$st['school_id'], $hn])->fetchColumn()) fail('حلقة غير موجودة');
                q('UPDATE students SET grp=? WHERE id=?', [$hn, $sid]);
            }
            db()->commit();
        } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
        audit('halaqa_move', (string)count($mv), 'halaqa');
        out(['ok' => true, 'n' => count($mv)]);
    }
    case 'hq_delete': {    // حذف حلقة: يبقى الطلاب بلا حلقة، والحلقة تبقى في قاعدة البيانات معلَّمة محذوفة
        $u = need('admin', 'school_admin'); ensureHq(); $id = (int)(body()['id'] ?? 0);
        $h = q('SELECT * FROM halaqat WHERE id=? AND deleted_at IS NULL', [$id])->fetch();
        if (!$h || !mgrOwns($u, $h['school_id'])) fail('غير مصرح', 403);
        q('UPDATE halaqat SET deleted_at=NOW(), deleted_by=? WHERE id=?', [$u['id'], $id]);
        q('UPDATE students SET grp=? WHERE school_id=? AND grp=?', ['', $h['school_id'], $h['name']]);
        audit('halaqa_delete', $h['name'], 'halaqa:' . $id);
        out(['ok' => true]);
    }
    case 'att_cfg_save': { // أيام الدراسة وجدول التقديرات والأعمدة وأوقات الحضور الافتراضية
        $u = need('admin', 'school_admin'); ensureHq(); $b = body();
        $sid = $u['role'] === 'admin' ? (int)($b['school_id'] ?? 0) : (int)$u['school_id'];
        if (!$sid || !q('SELECT 1 FROM schools WHERE id=?', [$sid])->fetchColumn()) fail('اختر المدرسة');
        $days = array_values(array_unique(array_filter(array_map('intval', is_array($b['days'] ?? null) ? $b['days'] : []), fn($d) => $d >= 0 && $d <= 6))); sort($days);
        if (!$days) fail('اختر يوماً دراسياً واحداً على الأقل');
        $g = []; foreach (is_array($b['grades'] ?? null) ? array_slice($b['grades'], 0, 8) : [] as $x) {
            $l = mb_substr(trim((string)($x['label'] ?? '')), 0, 20); if ($l === '') continue; $g[] = ['min' => max(0, min(100, (int)($x['min'] ?? 0))), 'label' => $l];
        }
        usort($g, fn($a, $c) => $c['min'] <=> $a['min']); if (!$g) fail('أضف تقديراً واحداً على الأقل'); $g[count($g) - 1]['min'] = 0;
        $cols = array_values(array_intersect(['lesson', 'review', 'disc'], is_array($b['cols'] ?? null) ? $b['cols'] : []));
        $tm = fn($v) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string)$v) ? (string)$v : '';
        $cfg = ['days' => $days, 'grades' => $g, 'cols' => $cols, 'arrive' => $tm($b['arrive'] ?? ''), 'leave' => $tm($b['leave'] ?? '')];
        $hid = (int)($b['halaqa_id'] ?? 0);
        if ($hid) {
            if (!q('SELECT 1 FROM halaqat WHERE id=? AND school_id=? AND deleted_at IS NULL', [$hid, $sid])->fetchColumn()) fail('حلقة غير صحيحة', 403);
            if (!empty($b['inherit'])) { q('DELETE FROM att_cfg_h WHERE halaqa_id=?', [$hid]); audit('att_cfg_save', 'halaqa:' . $hid . ' inherit', 'att_cfg'); out(['ok' => true, 'inherit' => true]); }
            q('INSERT INTO att_cfg_h (halaqa_id,cfg) VALUES (?,?) ON DUPLICATE KEY UPDATE cfg=VALUES(cfg)', [$hid, json_encode($cfg, JSON_UNESCAPED_UNICODE)]);
            audit('att_cfg_save', 'halaqa:' . $hid, 'att_cfg'); out(['ok' => true, 'cfg' => $cfg]);
        }
        q('INSERT INTO att_cfg (school_id,cfg) VALUES (?,?) ON DUPLICATE KEY UPDATE cfg=VALUES(cfg)', [$sid, json_encode($cfg, JSON_UNESCAPED_UNICODE)]);
        audit('att_cfg_save', 'school:' . $sid, 'att_cfg');
        out(['ok' => true, 'cfg' => $cfg]);
    }
    case 'att_off_save': {  // يوم/أيام إجازة: للجميع أو لحلقة أو لطالب، مع سبب يظهر في الكشف
        $u = need('admin', 'school_admin', 'teacher'); ensureAtt(); ensureOff(); ensureHq(); $b = body();
        $d1 = validDate($b['date'] ?? null); $d2 = validDate($b['date_to'] ?? null) ?: $d1; if (!$d1 || $d2 < $d1 || (strtotime($d2) - strtotime($d1)) > 59 * 86400) fail('التاريخ غير صحيح (حتى ٦٠ يوماً)');
        $scope = in_array($b['scope'] ?? '', ['all', 'halaqa', 'student'], true) ? $b['scope'] : 'all'; $reason = mb_substr(trim((string)($b['reason'] ?? '')), 0, 200); if ($reason === '') $reason = 'إجازة';
        $sc = $u['role'] === 'admin' ? (int)($b['school_id'] ?? 0) : (int)$u['school_id']; $hid = null; $sid = null; $targets = [];
        if ($scope === 'student') { $sid = (int)($b['student_id'] ?? 0); $s = q('SELECT school_id FROM students WHERE id=?', [$sid])->fetch(); if (!$s || !canSee($u, $sid)) fail('طالب غير صحيح', 403); $sc = (int)$s['school_id']; $targets = [$sid]; }
        if (!$sc || !q('SELECT 1 FROM schools WHERE id=?', [$sc])->fetchColumn()) fail('اختر المدرسة');
        if ($scope === 'halaqa') { $hid = (int)($b['halaqa_id'] ?? 0); $h = q('SELECT * FROM halaqat WHERE id=? AND school_id=? AND deleted_at IS NULL', [$hid, $sc])->fetch(); if (!$h) fail('حلقة غير صحيحة', 403);
            if ($u['role'] === 'teacher') { [$w, $p] = scope($u, 'id'); $targets = array_map('intval', q("SELECT id FROM students WHERE school_id=? AND grp=? AND $w", [$sc, $h['name'], ...$p])->fetchAll(PDO::FETCH_COLUMN)); if (!$targets) fail('لا طلاب لك في هذه الحلقة'); } }
        if ($scope === 'all' && $u['role'] === 'teacher') { [$w, $p] = scope($u, 'id'); $targets = array_map('intval', q("SELECT id FROM students WHERE school_id=? AND $w", [$sc, ...$p])->fetchAll(PDO::FETCH_COLUMN)); if (!$targets) fail('لا طلاب لديك'); }
        $grp = bin2hex(random_bytes(6)); $n = 0;
        db()->beginTransaction();
        try {
            for ($t = strtotime($d1); $t <= strtotime($d2); $t += 86400) {
                $dt = date('Y-m-d', $t);
                if ($targets && $scope !== 'student') { foreach ($targets as $x) { q("INSERT INTO att_off (school_id,att_date,scope,student_id,reason,grp,created_by) VALUES (?,?,'student',?,?,?,?)", [$sc, $dt, $x, $reason, $grp, $u['id']]); $n++; } }
                else { q('INSERT INTO att_off (school_id,att_date,scope,halaqa_id,student_id,reason,grp,created_by) VALUES (?,?,?,?,?,?,?,?)', [$sc, $dt, $scope, $hid, $sid, $reason, $grp, $u['id']]); $n++; }
            }
            db()->commit();
        } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
        audit('att_off_save', $scope . ' ' . $d1 . ($d2 !== $d1 ? '..' . $d2 : '') . ' ' . $reason, 'att_off');
        out(['ok' => true, 'n' => $n]);
    }
    case 'att_off_delete': { // حذف إجازة (كل ما أُنشئ معها بنفس الحفظ في ذلك اليوم)
        $u = need('admin', 'school_admin', 'teacher'); ensureOff(); $b = body(); $grp = (string)($b['grp'] ?? ''); $date = validDate($b['date'] ?? null);
        if ($grp === '' || !$date) fail('بيانات غير صحيحة');
        $rows = q('SELECT * FROM att_off WHERE grp=? AND att_date=? AND deleted_at IS NULL', [$grp, $date])->fetchAll();
        if (!$rows) fail('غير موجود', 404);
        foreach ($rows as $r) if (!mgrOwns($u, $r['school_id']) || ($u['role'] === 'teacher' && (int)$r['created_by'] !== (int)$u['id'])) fail('غير مصرح', 403);
        q('UPDATE att_off SET deleted_at=NOW(), deleted_by=? WHERE grp=? AND att_date=? AND deleted_at IS NULL', [$u['id'], $grp, $date]);
        audit('att_off_delete', $date, 'att_off');
        out(['ok' => true]);
    }
    case 'att_get': {      // سجلات التحضير لنطاق تاريخ (حتى 100 يوم) لطلاب الحساب
        $u = need('admin', 'school_admin', 'teacher', 'parent', 'student'); ensureAtt();
        $f = validDate($_GET['from'] ?? null); $t = validDate($_GET['to'] ?? null);
        if (!$f || !$t || $t < $f || (strtotime($t) - strtotime($f)) > 100 * 86400) fail('نطاق التاريخ غير صحيح');
        [$w, $p2] = scope($u, 'student_id');
        ensureOff(); [$w3, $p3] = scope($u, 'id');
        $offs = q("SELECT * FROM att_off WHERE deleted_at IS NULL AND att_date BETWEEN ? AND ? AND school_id IN (SELECT DISTINCT school_id FROM students WHERE $w3) AND (scope<>'student' OR student_id IN (SELECT id FROM students WHERE $w3)) ORDER BY att_date, id", [$f, $t, ...$p3, ...$p3])->fetchAll();
        out(['rows' => array_map('attOut', q("SELECT * FROM attendance WHERE att_date BETWEEN ? AND ? AND $w ORDER BY att_date, session, student_id", [$f, $t, ...$p2])->fetchAll()), 'offs' => array_map('offOut', $offs)]);
    }
    case 'att_save': {     // حفظ تحضير يوم/حصة لعدة طلاب
        $u = need('admin', 'school_admin', 'teacher'); ensureAtt(); $b = body();
        $date = validDate($b['date'] ?? null); if (!$date || $date > date('Y-m-d')) fail('التاريخ غير صحيح');
        $ses = mb_substr(trim((string)($b['session'] ?? '')), 0, 40);
        ensureJoin();
        $rows = is_array($b['rows'] ?? null) ? $b['rows'] : []; if (!$rows || count($rows) > 500) fail('لا توجد بيانات');
        $tm = fn($v) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string)$v) ? (string)$v : null;
        $fl = fn($v) => $v === null || $v === '' ? null : (!empty($v) ? 1 : 0);
        db()->beginTransaction();
        try {
            foreach ($rows as $r) {
                $sid = (int)($r['studentId'] ?? 0); $s = q('SELECT school_id,join_school,join_halaqa,created_at FROM students WHERE id=?', [$sid])->fetch();
                if (!$s || !canSee($u, $sid)) fail('طالب غير صحيح', 403);
                if ($date < max($s['join_school'] ?: substr((string)$s['created_at'], 0, 10), (string)($s['join_halaqa'] ?? ''))) continue;   // قبل التحاقه
                $st = in_array($r['status'] ?? '', ['present', 'absent', 'late'], true) ? $r['status'] : 'present';
                $away = $st === 'absent'; $sc = isset($r['score']) && $r['score'] !== '' ? max(0, min(100, round((float)$r['score'], 1))) : null;
                q('INSERT INTO attendance (student_id,school_id,att_date,session,status,arrive,leave_t,lesson,review,disc,score,note,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                   ON DUPLICATE KEY UPDATE status=VALUES(status), arrive=VALUES(arrive), leave_t=VALUES(leave_t), lesson=VALUES(lesson), review=VALUES(review), disc=VALUES(disc), score=VALUES(score), note=VALUES(note), created_by=VALUES(created_by)',
                    [$sid, $s['school_id'], $date, $ses, $st, $away ? null : $tm($r['arrive'] ?? ''), $away ? null : $tm($r['leave'] ?? ''), $away ? null : $fl($r['lesson'] ?? null), $away ? null : $fl($r['review'] ?? null), $away ? null : $fl($r['disc'] ?? null), $sc, mb_substr(trim((string)($r['note'] ?? '')), 0, 200), $u['id']]);
            }
            db()->commit();
        } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
        audit('att_save', $date . ($ses !== '' ? ' ' . $ses : '') . ' / ' . count($rows), 'attendance');
        out(['ok' => true, 'n' => count($rows)]);
    }
    case 'att_delete': {   // حذف تحضير يوم/حصة (يُحفظ في المحذوفات)
        $u = need('admin', 'school_admin', 'teacher'); ensureAtt(); $b = body();
        $date = validDate($b['date'] ?? null); $ses = mb_substr(trim((string)($b['session'] ?? '')), 0, 40); if (!$date) fail('التاريخ غير صحيح');
        [$w, $p2] = scope($u, 'student_id');
        archive('attendance', 0, 'تحضير ' . $date . ($ses !== '' ? ' - ' . $ses : ''), (int)$u['school_id'], ['attendance' => ["att_date=? AND session=? AND $w", [$date, $ses, ...$p2]]]);
        q("DELETE FROM attendance WHERE att_date=? AND session=? AND $w", [$date, $ses, ...$p2]);
        out(['ok' => true]);
    }
    case 'trash_list': {
        need('admin');
        $rows = q('SELECT id,kind,ref_id,label,school_id,deleted_by_name,deleted_by_role,ip,deleted_at,restored_at,payload FROM deleted_items ORDER BY id DESC LIMIT 200')->fetchAll();
        foreach ($rows as &$r) { $r['n'] = array_sum(array_map('count', json_decode($r['payload'], true) ?: [])); unset($r['payload']); }
        out(['items' => $rows]);
    }
    case 'trash_restore': {
        need('admin'); $id = (int)(body()['id'] ?? 0);
        $it = q('SELECT * FROM deleted_items WHERE id=? AND restored_at IS NULL', [$id])->fetch();
        if (!$it) fail('غير موجود أو مُسترجَع من قبل', 404);
        $data = json_decode($it['payload'], true) ?: []; $n = 0;
        db()->beginTransaction();
        try {
            foreach (RESTORE_ORDER as $t) foreach ($data[$t] ?? [] as $row) {
                $cols = array_keys($row);
                $n += q('INSERT IGNORE INTO ' . $t . ' (' . implode(',', array_map(fn($c) => "`$c`", $cols)) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($row))->rowCount();
            }
            q('UPDATE deleted_items SET restored_at=NOW() WHERE id=?', [$id]);
            db()->commit();
        } catch (Throwable $e) { db()->rollBack(); fail('تعذّر الاسترجاع: ' . $e->getMessage(), 500); }
        audit('trash_restore', $it['kind'] . ':' . $it['ref_id'], 'trash:' . $id);
        out(['ok' => true, 'rows' => $n]);
    }
    case 'school_delete': {
        need('admin'); $id = (int)(body()['id'] ?? 0);
        if (q('SELECT 1 FROM students WHERE school_id=? UNION SELECT 1 FROM users WHERE school_id=?', [$id, $id])->fetchColumn()) fail('لا يمكن حذف مدرسة فيها معلمون أو طلاب');
        archive('school', $id, 'مدرسة: ' . (string)q('SELECT name FROM schools WHERE id=?', [$id])->fetchColumn(), $id, ['schools' => ['id=?', [$id]], 'ijaza_tpl' => ['school_id=?', [$id]]]); audit('school_delete', '', 'school:' . $id);
        q('DELETE FROM schools WHERE id=?', [$id]);
        out(['ok' => true]);
    }

    case 'user_save': {
        $me = need('admin', 'school_admin'); $b = body(); $id = (int)($b['id'] ?? 0); $sa = $me['role'] === 'school_admin';
        $name = str('name', 120); $un = normUser(str('username', 190)); $phone = preg_replace('/[^\d+]/', '', str('phone', 30)); $email = strtolower(str('email', 190));
        $role = $b['role'] ?? ''; $school = (int)($b['school_id'] ?? 0) ?: null; $active = !isset($b['active']) || $b['active'] ? 1 : 0;
        $qi = array_key_exists('qiraat', $b) ? (!empty($b['qiraat']) ? 1 : 0) : null; $keepQ = 0; $isSolo = false; $newSolo = false;
        $sids = array_values(array_unique(array_map('intval', is_array($b['student_ids'] ?? null) ? $b['student_ids'] : [])));
        if ($name === '') fail('الاسم مطلوب');
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('البريد الإلكتروني غير صحيح');
        $allowed = $sa ? ['teacher', 'parent'] : ['admin', 'school_admin', 'solo', 'teacher', 'parent'];
        $old = null;
        if ($id) {
            $old = q('SELECT * FROM users WHERE id=?', [$id])->fetch();
            if (!$old || $old['role'] === 'student') fail('مستخدم غير موجود', 404);
            if ($sa && (!in_array($old['role'], $allowed, true) || !mgrOwns($me, $old['school_id']))) fail('غير مصرح', 403);
            if ($id === (int)$me['id'] && !$active) fail('لا يمكنك تعطيل حسابك');
            $role = $old['role']; $keepQ = (int)$old['qiraat']; $isSolo = !empty($old['solo']);
            if ($un === '') $un = $old['username'];
        } elseif (!in_array($role, $allowed, true)) fail('نوع الحساب غير صحيح');
        if ($role === 'solo') { $newSolo = true; $role = 'school_admin'; }       // معلم مستقل جديد: تُنشأ له حلقته (مدرسة قائمة بذاتها)
        if ($role === 'parent') {
            if (!$id && $email === '' && $phone === '') fail('اكتب بريد ولي الأمر أو رقم جواله');
            if (!$id) $un = $email !== '' ? $email : normUser($phone);           // اسم دخوله بريده، وإلا رقم جواله
        } elseif ($un === '' && $email !== '') $un = $email;
        if ($un === '') fail('اسم المستخدم مطلوب');
        uniqueUsername($un, $id);
        if ($email !== '' && q('SELECT 1 FROM users WHERE email=? AND id<>?', [$email, $id])->fetchColumn()) fail('البريد مستخدم لحساب آخر');
        if ($phone !== '' && (!$old || preg_replace('/\D/', '', (string)$old['phone']) !== preg_replace('/\D/', '', $phone)) && phoneTaken($phone, $id)) fail('رقم الجوال مستخدم لحساب آخر');
        if ($role === 'parent' && (!$id || $sids)) {                              // لا ولي أمر بلا طالب
            if (!$sids) fail('يجب ربط ولي الأمر بطالب واحد على الأقل');
            [$w, $pp] = scope($me, 'id');
            if ((int)q('SELECT COUNT(*) FROM students WHERE id IN (' . implode(',', $sids) . ") AND $w", $pp)->fetchColumn() !== count($sids)) fail('طالب غير صحيح');
            $school = (int)q('SELECT school_id FROM students WHERE id=?', [$sids[0]])->fetchColumn();
        }
        if ($sa) $school = (int)$me['school_id'];
        if ($role === 'admin' || $newSolo) { if ($role === 'admin') $school = null; }
        elseif (!$school) fail('اختر المدرسة');
        if ($school && !q('SELECT 1 FROM schools WHERE id=?', [$school])->fetchColumn()) fail('مدرسة غير صحيحة');
        if ($role === 'school_admin' && !$newSolo && q("SELECT 1 FROM users WHERE role='school_admin' AND school_id=? AND id<>?", [$school, $id])->fetchColumn())
            fail('لهذه المدرسة مدير بالفعل (مدير واحد لكل مدرسة)');
        $qv = $qi !== null && ($role === 'teacher' || $isSolo || $newSolo) ? $qi : $keepQ;
        $pw = null; $mail = null;
        if ($id) {
            q('UPDATE users SET name=?, username=?, email=?, phone=?, school_id=?, active=?, qiraat=? WHERE id=?', [$name, $un, $email ?: null, $phone, $school, $active, $qv, $id]);
            if ($school !== null && (int)$old['school_id'] !== (int)$school) {          // نُقل لمدرسة أخرى: تنقطع صلته بطلاب المدرسة السابقة
                q('DELETE FROM student_teacher WHERE teacher_id=? AND student_id IN (SELECT id FROM students WHERE school_id<>?)', [$id, $school]);
                q('UPDATE students s SET s.teacher_id=(SELECT MIN(st.teacher_id) FROM student_teacher st WHERE st.student_id=s.id) WHERE s.teacher_id=?', [$id]);
            }
        } else {
            if ($role === 'teacher' && $school) limitCheck((int)$school, 'teachers');
            if (in_array($role, ['parent', 'student'], true) && $school && billingEnforced() && empty(planCfg()['plans'][schoolPlanKey((int)$school)]['features']['parent_student_roles'])) fail('حسابات أولياء الأمور والطلاب ضمن باقة «مدرسة / جمعية». يمكنك الترقية من صفحة «اشتراكي» — بياناتك الحالية محفوظة كاملة.', 402);
            if ($newSolo) { q('INSERT INTO schools (name) VALUES (?)', [str('school_name', 120) ?: ('حلقة ' . $name)]); $school = (int)db()->lastInsertId(); }
            $pw = genPass(); $isParent = $role === 'parent'; $byMail = $isParent && $email !== '';
            q('INSERT INTO users (username,name,role,school_id,email,phone,pass_hash,qiraat,solo,must_change) VALUES (?,?,?,?,?,?,?,?,?,?)',
                [$un, $name, $role, $school, $email ?: null, $phone, password_hash($pw, PASSWORD_DEFAULT), $qv, $newSolo ? 1 : 0, $byMail ? 0 : 1]);
            $id = (int)db()->lastInsertId();
            if ($byMail) $pw = null;                                             // ولي الأمر بالبريد يدخل بالرمز؛ بالجوال فقط يُعطى كلمة مؤقتة
        }
        if ($role === 'parent' && $sids) {
            [$w, $pp] = scope($me, 'id');
            q("DELETE FROM parent_student WHERE parent_id=? AND student_id IN (SELECT id FROM students WHERE $w)", [$id, ...$pp]);
            foreach ($sids as $sd) q('INSERT IGNORE INTO parent_student (parent_id,student_id) VALUES (?,?)', [$id, $sd]);
        }
        if (!$old && $email !== '') {                                            // دعوة بالبريد عند الإنشاء
            $sn = $role === 'parent' ? array_column(q('SELECT name FROM students WHERE id IN (' . implode(',', $sids) . ')')->fetchAll(), 'name') : [];
            $scn = $school ? (string)q('SELECT name FROM schools WHERE id=?', [$school])->fetchColumn() : '';
            $mail = sendInviteMail($email, $name, $newSolo ? 'solo' : $role, $scn, $sn);
        }
        out(['id' => $id, 'username' => $un, 'password' => $pw, 'mail' => $mail]);
    }
    case 'reset_password': {
        $me = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $u = q('SELECT username,role,school_id FROM users WHERE id=?', [$id])->fetch();
        if (!$u) fail('مستخدم غير موجود', 404);
        if ($me['role'] === 'school_admin' && (!in_array($u['role'], ['teacher', 'parent', 'student'], true) || !mgrOwns($me, $u['school_id']))) fail('غير مصرح', 403);
        $rb = body(); $pwIn = (string)($rb['password'] ?? '');                      // كلمة مرور يحددها المدير يدوياً، أو تُولَّد تلقائياً
        if ($pwIn !== '' && mb_strlen($pwIn) < 6) fail('كلمة المرور ٦ أحرف على الأقل');
        $pw = $pwIn !== '' ? $pwIn : genPass(); $must = (!array_key_exists('must_change', $rb) || !empty($rb['must_change']) || $pwIn === '') ? 1 : 0;
        q('UPDATE users SET pass_hash=?, must_change=? WHERE id=?', [password_hash($pw, PASSWORD_DEFAULT), $must, $id]);
        audit('reset_password', $u['username'], 'user:' . $id);
        out(['username' => $u['username'], 'password' => $pw]);
    }
    case 'user_delete': {
        $me = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $u = q('SELECT role,school_id FROM users WHERE id=?', [$id])->fetch();
        if (!$u || $u['role'] === 'student') fail('مستخدم غير موجود', 404);
        if ($me['role'] === 'school_admin' && (!in_array($u['role'], ['teacher', 'parent'], true) || !mgrOwns($me, $u['school_id']))) fail('غير مصرح', 403);
        if ($id === (int)$me['id']) fail('لا يمكنك حذف حسابك');
        archive('user', $id, $u['role'] . ' #' . $id, (int)$u['school_id'], ['users' => ['id=?', [$id]], 'student_teacher' => ['teacher_id=?', [$id]], 'parent_student' => ['parent_id=?', [$id]]]);
        q('DELETE FROM student_teacher WHERE teacher_id=?', [$id]);
        q('UPDATE students s SET s.teacher_id=(SELECT MIN(st.teacher_id) FROM student_teacher st WHERE st.student_id=s.id) WHERE s.teacher_id=?', [$id]);
        q('DELETE FROM parent_student WHERE parent_id=?', [$id]);
        q('DELETE FROM message_reads WHERE user_id=?', [$id]);
        q('DELETE FROM users WHERE id=?', [$id]);
        audit('user_delete', '', 'user:' . $id);
        out(['ok' => true]);
    }

    case 'student_save': {
        $me = need('admin', 'school_admin'); $sa = $me['role'] === 'school_admin'; $b = body(); $id = (int)($b['id'] ?? 0);
        $name = str('name', 120); $grp = str('group', 80); $school = (int)($b['school_id'] ?? 0) ?: null;
        $tids = array_values(array_unique(array_filter(array_map('intval', is_array($b['teacher_ids'] ?? null) ? $b['teacher_ids'] : (!empty($b['teacher_id']) ? [(int)$b['teacher_id']] : [])))));
        if ($sa) $school = (int)$me['school_id'];
        if ($sa && !$tids && !empty($me['solo'])) $tids = [(int)$me['id']];
        $parents = array_values(array_unique(array_map('intval', is_array($b['parent_ids'] ?? null) ? $b['parent_ids'] : [])));
        $login = normUser(str('login_username', 60));
        $hasContact = array_key_exists('student_email', $b) || array_key_exists('student_phone', $b);
        $sEmail = strtolower(str('student_email', 190)); $sPhone = preg_replace('/[^\d+]/', '', str('student_phone', 30));
        if ($sEmail !== '' && !filter_var($sEmail, FILTER_VALIDATE_EMAIL)) fail('بريد الطالب غير صحيح');
        $ouid = $id ? (int)q('SELECT user_id FROM students WHERE id=?', [$id])->fetchColumn() : 0;
        if ($sEmail !== '' && q('SELECT 1 FROM users WHERE email=? AND id<>?', [$sEmail, $ouid])->fetchColumn()) fail('بريد الطالب مستخدم لحساب آخر');
        if ($login === '' && ($sEmail !== '' || $sPhone !== '')) $login = $sEmail !== '' ? $sEmail : normUser($sPhone);      // بريد/جوال الطالب يكفيان اسماً للدخول
        $program = ($b['program'] ?? 'hifz') === 'qiraat' ? 'qiraat' : 'hifz'; $hafiz = !empty($b['hafiz']) ? 1 : 0; $allowHr = $program === 'qiraat' && !empty($b['allow_hr']) ? 1 : 0;
        $hw = str('hafiz_where', 160); $hn = str('hafiz_note', 300);
        $priors = is_array($b['prior_list'] ?? null) ? array_slice($b['prior_list'], 0, 30) : [];
        $newPar = [];                                                      // أولياء أمور جدد: اسم + بريد (والجوال اختياري)
        foreach (array_slice(is_array($b['new_parents'] ?? null) ? $b['new_parents'] : [], 0, 5) as $np) {
            $pn = mb_substr(trim((string)($np['name'] ?? '')), 0, 120); $pe = strtolower(trim((string)($np['email'] ?? '')));
            $pph = preg_replace('/[^\d+]/', '', (string)($np['phone'] ?? ''));
            if ($pn === '' && $pe === '' && $pph === '') continue;
            if ($pn === '' || ($pe === '' && $pph === '') || ($pe !== '' && !filter_var($pe, FILTER_VALIDATE_EMAIL))) fail('أدخل اسم ولي الأمر مع بريده الإلكتروني أو رقم جواله');
            $newPar[] = [$pn, $pe, $pph];
        }
        if ($program === 'qiraat') {
            if (!qiraatAllowedAny($me, $tids)) fail('فعّل القراءات في حساب المعلم أو حسابك أولاً');
            if (!$hafiz && !($id && memorizedAll($id))) fail('برنامج القراءات للحافظين فقط: علّم «أتمّ حفظ المصحف»');
        }
        if ($name === '') fail('اسم الطالب مطلوب');
        if (!$school || !q('SELECT 1 FROM schools WHERE id=?', [$school])->fetchColumn()) fail('اختر المدرسة');
        foreach ($tids as $tid) {
            $t = q("SELECT school_id FROM users WHERE id=? AND (role='teacher' OR (role='school_admin' AND solo=1))", [$tid])->fetch();
            if (!$t) fail('المعلم غير صحيح');
            if ((int)$t['school_id'] !== (int)$school) fail('المعلم من مدرسة أخرى');
        }
        $teacher = $tids[0] ?? null;                                          // المعلم الأساسي (للتوافق)
        foreach ($parents as $pid) {
            $pr = q("SELECT school_id FROM users WHERE id=? AND role='parent'", [$pid])->fetch();
            if (!$pr) fail('ولي أمر غير صحيح');
            if ($sa && (int)$pr['school_id'] !== (int)$school) fail('ولي أمر من مدرسة أخرى');
        }
        $old = $id ? q('SELECT * FROM students WHERE id=?', [$id])->fetch() : null;
        if ($id && !$old) fail('الطالب غير موجود', 404);
        if ($old && !mgrOwns($me, $old['school_id'])) fail('غير مصرح', 403);
        if (!$old) {                                                          // حدّ الطلاب في باقة الحلقة
            limitCheck((int)$school, 'students');
            $mx = (int)q('SELECT max_students FROM schools WHERE id=?', [$school])->fetchColumn();
            if ($mx && (int)q('SELECT COUNT(*) FROM students WHERE school_id=?', [$school])->fetchColumn() >= $mx) fail('بلغت الحلقة الحد الأقصى المسموح من الطلاب (' . $mx . ')');
        }
        if ($id) q('UPDATE students SET name=?, school_id=?, teacher_id=?, grp=?, program=?, hafiz=?, hafiz_where=?, hafiz_note=?, allow_hr=? WHERE id=?', [$name, $school, $teacher, $grp, $program, $hafiz, $hw, $hn, $allowHr, $id]);
        else { q('INSERT INTO students (name,school_id,teacher_id,grp,program,hafiz,hafiz_where,hafiz_note,allow_hr) VALUES (?,?,?,?,?,?,?,?,?)', [$name, $school, $teacher, $grp, $program, $hafiz, $hw, $hn, $allowHr]); $id = (int)db()->lastInsertId(); }
        ensureJoin();
        if (array_key_exists('join_school', $b)) q('UPDATE students SET join_school=?, join_halaqa=? WHERE id=?', [validDate((string)$b['join_school']), validDate((string)($b['join_halaqa'] ?? '')), $id]);
        q('DELETE FROM student_teacher WHERE student_id=?', [$id]);
        if (array_key_exists('prior_mem', $b)) {
            $pm = is_array($b['prior_mem']) ? $b['prior_mem'] : [];
            $dir = in_array($pm['dir'] ?? '', ['nas', 'fatiha'], true) ? $pm['dir'] : ''; $ps = (int)($pm['surah'] ?? 0); $pa = (int)($pm['ayah'] ?? 0);
            if ($ps < 1 || $ps > 114 || !$dir) { $dir = ''; $ps = 0; $pa = 0; }
            if ($pa < 0 || ($ps && $pa > $AYAHS[$ps - 1])) $pa = 0;
            $juz = array_values(array_unique(array_filter(array_map('intval', is_array($pm['juz'] ?? null) ? $pm['juz'] : []), fn($j) => $j >= 1 && $j <= 30)));
            q('UPDATE students SET prior_mem=? WHERE id=?', [$dir || $juz ? json_encode(['dir' => $dir, 'surah' => $ps, 'ayah' => $pa, 'juz' => $juz]) : null, $id]);
        }
        foreach ($tids as $tid) q('INSERT INTO student_teacher (student_id,teacher_id) VALUES (?,?)', [$id, $tid]);
        q('DELETE FROM parent_student WHERE student_id=?', [$id]);
        foreach ($parents as $pid) q('INSERT INTO parent_student (parent_id,student_id) VALUES (?,?)', [$pid, $id]);
        if (!$old) foreach ($priors as $pl) {            // قراءات / روايات أتمّها قبل الالتحاق
            $k = array_values(array_filter(array_map('strval', is_array($pl['riwayat'] ?? null) ? $pl['riwayat'] : []), fn($x) => in_array($x, RIWAYAT, true)));
            $kd = $pl['kind'] ?? ''; $lb = mb_substr(trim((string)($pl['label'] ?? '')), 0, 200);
            if (!$k || $lb === '' || !in_array($kd, ['riwaya', 'qiraa', 'jam'], true)) continue;
            q("INSERT INTO enrollments (student_id,kind,riwayat,label,status,prior,shaykh,created_by) VALUES (?,?,?,?,'completed',1,?,?)", [$id, $kd, implode(',', $k), $lb, str('prior_where', 160), $me['id']]);
        }
        $schoolNm = (string)q('SELECT name FROM schools WHERE id=?', [$school])->fetchColumn(); $invites = []; $pcreds = [];
        foreach ($newPar as [$pn, $pe, $pph]) {
            $pun = $pe !== '' ? $pe : normUser($pph);
            $ex = $pe !== '' ? q('SELECT id,role,school_id FROM users WHERE email=? OR username=?', [$pe, $pe])->fetch() : q('SELECT id,role,school_id FROM users WHERE username=?', [$pun])->fetch();
            if ($ex) { if ($ex['role'] !== 'parent' || (int)$ex['school_id'] !== (int)$school) fail(($pe !== '' ? 'البريد ' : 'الجوال ') . $pun . ' مستخدم لحساب آخر'); $pidn = (int)$ex['id']; }
            else {
                $ppw = genPass();
                q("INSERT INTO users (username,name,role,school_id,email,phone,pass_hash,must_change) VALUES (?,?,'parent',?,?,?,?,?)", [$pun, $pn, $school, $pe ?: null, $pph, password_hash($ppw, PASSWORD_DEFAULT), $pe !== '' ? 0 : 1]);
                $pidn = (int)db()->lastInsertId();
                if ($pe !== '') $invites[] = [$pe, $pn]; else $pcreds[] = ['name' => $pn, 'username' => $pun, 'password' => $ppw, 'phone' => $pph];
            }
            q('INSERT IGNORE INTO parent_student (parent_id,student_id) VALUES (?,?)', [$pidn, $id]);
        }
        foreach ($invites as [$pe, $pn]) sendInviteMail($pe, $pn, 'parent', $schoolNm, [$name]);
        // حساب الطالب (اختياري)
        $uid = $old ? (int)$old['user_id'] : 0; $cred = null;
        if ($login !== '') {
            uniqueUsername($login, $uid);
            if ($uid) {
                q('UPDATE users SET username=?, name=?, school_id=? WHERE id=?', [$login, $name, $school, $uid]);
                if ($hasContact) q('UPDATE users SET email=?, phone=? WHERE id=?', [$sEmail ?: null, $sPhone, $uid]);
            }
            else {
                $pw = genPass();
                q("INSERT INTO users (username,name,role,school_id,email,phone,pass_hash,must_change) VALUES (?,?,'student',?,?,?,?,1)", [$login, $name, $school, $sEmail ?: null, $sPhone, password_hash($pw, PASSWORD_DEFAULT)]);
                $uid = (int)db()->lastInsertId();
                $cred = ['username' => $login, 'password' => $pw];
            }
            q('UPDATE students SET user_id=? WHERE id=?', [$uid, $id]);
        } elseif ($uid) {
            q('DELETE FROM users WHERE id=?', [$uid]); q('UPDATE students SET user_id=NULL WHERE id=?', [$id]);
        }
        out(['id' => $id, 'login' => $cred, 'parent_creds' => $pcreds]);
    }
    case 'student_delete': {
        $me = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $s = q('SELECT user_id,school_id FROM students WHERE id=?', [$id])->fetch();
        if (!$s) fail('الطالب غير موجود', 404);
        if (!mgrOwns($me, $s['school_id'])) fail('غير مصرح', 403);
        ensureAtt(); $sp = ['students' => ['id=?', [$id]]]; foreach (['enrollments', 'student_teacher', 'parent_student', 'attendance', 'records', 'certificates', 'messages', 'message_reads'] as $t) $sp[$t] = ['student_id=?', [$id]];
        if ($s['user_id']) $sp = ['users' => ['id=?', [(int)$s['user_id']]]] + $sp;
        archive('student', $id, 'طالب: ' . (string)q('SELECT name FROM students WHERE id=?', [$id])->fetchColumn(), (int)$s['school_id'], $sp);
        foreach (['attendance', 'records', 'messages', 'message_reads', 'parent_student', 'certificates', 'enrollments', 'student_teacher'] as $t) q("DELETE FROM $t WHERE student_id=?", [$id]);
        if ($s['user_id']) q('DELETE FROM users WHERE id=?', [$s['user_id']]);
        q('DELETE FROM students WHERE id=?', [$id]);
        audit('student_delete', '', 'student:' . $id);
        out(['ok' => true]);
    }

    /* ----- الشهادات ----- */
    case 'cert_issue': {
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $sid = (int)($b['studentId'] ?? 0);
        $s = q('SELECT s.*, sc.name AS school FROM students s LEFT JOIN schools sc ON sc.id=s.school_id WHERE s.id=?', [$sid])->fetch();
        if (!$s || !canSee($u, $sid)) fail('الطالب غير موجود', 404);
        $kind = $b['kind'] ?? ''; if (!in_array($kind, ['khatm', 'period', 'custom', 'qiraat', 'hifz', 'review'], true)) fail('نوع الشهادة غير صحيح');
        $title = str('title', 160); $enrId = null; $label = '';
        if ($kind === 'khatm') {
            if (!memorizedAll($sid)) fail('لم يُتمّ الطالب حفظ المصحف كاملاً بعد');
            if ($title === '') $title = 'شهادة ختم حفظ القرآن الكريم';
        } elseif ($kind === 'qiraat') {
            $e = q('SELECT * FROM enrollments WHERE id=? AND student_id=?', [(int)($b['enrollmentId'] ?? 0), $sid])->fetch();
            if (!$e) fail('اختر الختمة');
            if ($e['status'] !== 'completed') fail('لم تكتمل هذه الختمة بعد');
            $enrId = (int)$e['id']; $label = $e['label'];
            if ($title === '') $title = 'شهادة إتمام قراءة ختمة كاملة';
        } elseif (in_array($kind, ['hifz', 'review'], true)) {
            $label = str('label', 300);
            if ($title === '') $title = $kind === 'hifz' ? 'شهادة إتمام حفظ' : 'شهادة إتمام مراجعة';
        } elseif ($title === '') $title = $kind === 'period' ? 'شهادة تفوق وإنجاز' : 'شهادة تقدير';
        $pf = validDate($b['period_from'] ?? null); $pt = validDate($b['period_to'] ?? null);
        if (in_array($kind, ['period', 'hifz', 'review'], true) && (!$pf || !$pt || $pf > $pt)) fail('حدد فترة صحيحة (من / إلى)');
        $grade = (string)($b['grade'] ?? ''); if ($grade !== '' && !in_array($grade, GRADES, true)) fail('تقدير غير صحيح');
        $date = validDate($b['date'] ?? null) ?: date('Y-m-d');
        $al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do { $serial = 'TH-' . date('Y') . '-'; for ($i = 0; $i < 6; $i++) $serial .= $al[random_int(0, strlen($al) - 1)]; }
        while (q('SELECT 1 FROM certificates WHERE serial=?', [$serial])->fetchColumn());
        q('INSERT INTO certificates (serial,student_id,student_name,school_name,kind,title,enrollment_id,riwaya_label,period_from,period_to,grade,note,issued_by,issuer_name,issued_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$serial, $sid, $s['name'], $s['school'] ?? '', $kind, $title, $enrId, $label, in_array($kind, ['period', 'hifz', 'review'], true) ? $pf : null, in_array($kind, ['period', 'hifz', 'review'], true) ? $pt : null, $grade, str('note', 300), $u['id'], $u['name'], $date]);
        out(['cert' => certOut(q('SELECT * FROM certificates WHERE id=?', [(int)db()->lastInsertId()])->fetch())]);
    }
    case 'cert_delete': {
        $u = need('admin', 'school_admin'); $cid = (int)(body()['id'] ?? 0);
        $sid = (int)q('SELECT student_id FROM certificates WHERE id=?', [$cid])->fetchColumn();
        if (!$sid || !canSee($u, $sid)) fail('غير مصرح', 403);
        archive('certificate', (int)$cid, 'شهادة #' . $cid, 0, ['certificates' => ['id=?', [(int)$cid]]]);
        q('DELETE FROM certificates WHERE id=?', [$cid]);
        out(['ok' => true]);
    }
    case 'cert_verify': {   // عام: يتطلب رقم الشهادة فقط
        if ((int)q("SELECT COUNT(*) FROM login_attempts WHERE ip=? AND username='verify' AND at > NOW() - INTERVAL 15 MINUTE", [ip()])->fetchColumn() >= 40) fail('محاولات كثيرة، حاول لاحقاً', 429);
        q("INSERT INTO login_attempts (ip,username) VALUES (?, 'verify')", [ip()]);
        $c = q('SELECT * FROM certificates WHERE serial=?', [strtoupper(trim((string)($_GET['code'] ?? '')))])->fetch();
        out($c ? ['valid' => true, 'cert' => certOut($c)] : ['valid' => false]);
    }

    case 'ijaza_get': {
        $u = need('admin', 'school_admin', 'teacher', 'parent', 'student'); $sch = (int)($u['school_id'] ?? 0);
        $staff = in_array($u['role'], ['admin', 'school_admin', 'teacher'], true);
        $tpls = $staff ? array_map(fn($t) => ['id' => (int)$t['id'], 'name' => $t['name'], 'data' => json_decode($t['data'], true), 'at' => $t['updated_at']],
            q('SELECT * FROM ijaza_tpl WHERE school_id=? ORDER BY id', [$sch])->fetchAll()) : [];
        [$w, $p2] = scope($u, 'student_id');
        if (!$staff) $w = "($w) AND status='approved'";
        $list = array_map('ijazaOut', q("SELECT * FROM ijazat WHERE $w ORDER BY id DESC", $p2)->fetchAll());
        out(['tpls' => $tpls, 'list' => $list]);
    }
    case 'ijaza_tpl_save': {
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $sch = (int)$u['school_id']; $id = (int)($b['id'] ?? 0);
        $name = str('name', 120); if ($name === '') fail('اكتب اسم النموذج');
        $data = $b['data'] ?? null; if (!is_array($data)) fail('بيانات النموذج غير صحيحة');
        $js = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); if (strlen($js) > 3000000) fail('حجم النموذج كبير (الصور؟)');
        if ($id) {
            if (!q('SELECT 1 FROM ijaza_tpl WHERE id=? AND school_id=?', [$id, $sch])->fetchColumn()) fail('النموذج غير موجود', 404);
            q('UPDATE ijaza_tpl SET name=?, data=?, updated_by=? WHERE id=?', [$name, $js, $u['id'], $id]);
        } else { q('INSERT INTO ijaza_tpl (school_id,name,data,updated_by) VALUES (?,?,?,?)', [$sch, $name, $js, $u['id']]); $id = (int)db()->lastInsertId(); }
        $t = q('SELECT * FROM ijaza_tpl WHERE id=?', [$id])->fetch();
        out(['tpl' => ['id' => (int)$t['id'], 'name' => $t['name'], 'data' => json_decode($t['data'], true), 'at' => $t['updated_at']]]);
    }
    case 'ijaza_tpl_delete': {
        $u = need('admin', 'school_admin', 'teacher'); archive('ijaza_tpl', (int)(body()['id'] ?? 0), 'نموذج إجازة', (int)$u['school_id'], ['ijaza_tpl' => ['id=? AND school_id=?', [(int)(body()['id'] ?? 0), (int)$u['school_id']]]]); q('DELETE FROM ijaza_tpl WHERE id=? AND school_id=?', [(int)(body()['id'] ?? 0), (int)$u['school_id']]);
        out(['ok' => true]);
    }
    case 'ijaza_save': {   // إصدار جديد (id=0) أو تعديل إجازة صادرة
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $id = (int)($b['id'] ?? 0); $sch = (int)$u['school_id']; $adm = $u['role'] === 'admin';
        $data = $b['data'] ?? null; if (!is_array($data)) fail('بيانات الإجازة غير صحيحة');
        $js = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); if (strlen($js) > 3000000) fail('حجم الإجازة كبير (الصور؟)');
        $kind = ($b['kind'] ?? 'full') === 'short' ? 'short' : 'full'; $title = str('title', 200);
        $date = validDate($b['date'] ?? null) ?: date('Y-m-d');
        if ($id) {
            $row = $adm ? q('SELECT * FROM ijazat WHERE id=?', [$id])->fetch() : q('SELECT * FROM ijazat WHERE id=? AND school_id=?', [$id, $sch])->fetch(); if (!$row) fail('غير موجود', 404);
            q('UPDATE ijazat SET data=?, title=?, kind=?, issued_at=?, tpl_id=? WHERE id=?', [$js, $title, $kind, $date, ($b['tplId'] ?? null) ?: null, $id]);
            if ($u['role'] === 'teacher') q("UPDATE ijazat SET status='pending', approved_by=NULL WHERE id=?", [$id]);
        } else {
            $sid = (int)($b['studentId'] ?? 0); $s = q('SELECT * FROM students WHERE id=?', [$sid])->fetch();
            if (!$s || !canSee($u, $sid)) fail('الطالب غير موجود', 404);
            $sch = (int)$s['school_id'];
            if (!isHafiz($s)) fail('لا تصدر الإجازة إلا لحافظ القرآن كاملاً. تستطيع إصدار شهادة بدلاً منها.');
            if (!q("SELECT 1 FROM enrollments WHERE student_id=? AND status='completed' AND prior=0", [$sid])->fetchColumn() && empty($b['exception']))
                fail('لم يُتمّ الطالب ختمة مسجّلة في المنصة. إن كان قرأ عليك خارجها فأكّد الاستثناء.');
            $al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            do { $serial = 'IJ-' . date('Y') . '-'; for ($i = 0; $i < 6; $i++) $serial .= $al[random_int(0, strlen($al) - 1)]; }
            while (q('SELECT 1 FROM ijazat WHERE serial=?', [$serial])->fetchColumn());
            q('INSERT INTO ijazat (serial,school_id,student_id,tpl_id,kind,student_name,title,data,issued_at,issued_by) VALUES (?,?,?,?,?,?,?,?,?,?)',
                [$serial, $sch, $sid, ($b['tplId'] ?? null) ?: null, $kind, str('student', 160) ?: $s['name'], $title, $js, $date, $u['id']]); $id = (int)db()->lastInsertId();
            if ($u['role'] === 'teacher') q("UPDATE ijazat SET status='pending' WHERE id=?", [$id]);
            audit('ijaza_issue', $s['name'] . (empty($b['exception']) ? '' : ' (استثناء: قراءة خارج المنصة)'), 'ijaza:' . $id);
        }
        out(['ijaza' => ijazaOut(q('SELECT * FROM ijazat WHERE id=?', [$id])->fetch())]);
    }
    case 'ijaza_approve': {
        $u = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $row = $u['role'] === 'admin' ? q('SELECT * FROM ijazat WHERE id=?', [$id])->fetch() : q('SELECT * FROM ijazat WHERE id=? AND school_id=?', [$id, (int)$u['school_id']])->fetch();
        if (!$row) fail('غير موجود', 404);
        q("UPDATE ijazat SET status='approved', approved_by=? WHERE id=?", [$u['id'], $id]);
        audit('ijaza_approve', $row['student_name'], 'ijaza:' . $id);
        out(['ijaza' => ijazaOut(q('SELECT * FROM ijazat WHERE id=?', [$id])->fetch())]);
    }
    case 'ijaza_delete': {
        $u = need('admin', 'school_admin', 'teacher'); archive('ijaza', (int)(body()['id'] ?? 0), 'إجازة', (int)$u['school_id'], ['ijazat' => [$u['role'] === 'admin' ? 'id=?' : 'id=? AND school_id=' . (int)$u['school_id'], [(int)(body()['id'] ?? 0)]]]); if ($u['role'] === 'admin') q('DELETE FROM ijazat WHERE id=?', [(int)(body()['id'] ?? 0)]); else q('DELETE FROM ijazat WHERE id=? AND school_id=?', [(int)(body()['id'] ?? 0), (int)$u['school_id']]);
        out(['ok' => true]);
    }

    case 'set_riwayat': {   // الروايات التي يُقرئ بها: لنفسه (مدير/معلم مستقل) أو لمعلمي مدرسته
        $u = need('admin', 'school_admin'); $b = body(); $uid = (int)($b['userId'] ?? 0) ?: (int)$u['id'];
        $t = q('SELECT * FROM users WHERE id=?', [$uid])->fetch();
        if (!$t || !in_array($t['role'], ['teacher', 'school_admin', 'admin'], true)) fail('مستخدم غير موجود', 404);
        if ($u['role'] !== 'admin' && $uid !== (int)$u['id'] && !($t['role'] === 'teacher' && (int)$t['school_id'] === (int)$u['school_id'])) fail('غير مصرح', 403);
        $new = array_values(array_unique(array_merge(['hafs'], array_intersect(RIWAYAT, is_array($b['list'] ?? null) ? array_map('strval', $b['list']) : []))));
        $old = isset($t['qiraat_list']) ? array_filter(explode(',', $t['qiraat_list'])) : ($t['qiraat'] ? RIWAYAT : []);
        $removed = array_diff($old, $new);
        if ($removed) {
            $busy = [];
            foreach (q("SELECT s.id,s.name,e.riwayat,e.label FROM enrollments e JOIN students s ON s.id=e.student_id JOIN student_teacher st ON st.student_id=s.id WHERE st.teacher_id=? AND e.status='active' AND e.prior=0", [$uid])->fetchAll() as $e)
                if (array_intersect(explode(',', $e['riwayat']), $removed)) $busy[] = $e['name'] . ' (' . $e['label'] . ')';
            if ($busy) fail('لا تُزال رواية فيها ختمة جارية: ' . implode('، ', $busy));
        }
        q('UPDATE users SET qiraat_list=?, qiraat=? WHERE id=?', [implode(',', $new), count($new) > 1 ? 1 : 0, $uid]);
        audit('set_riwayat', (string)count($new), 'user:' . $uid);
        out(['user' => userOut(q('SELECT * FROM users WHERE id=?', [$uid])->fetch())]);
    }
    case 'set_qiraat': {
        $u = need('admin', 'school_admin', 'teacher');
        q('UPDATE users SET qiraat=? WHERE id=?', [!empty(body()['on']) ? 1 : 0, $u['id']]);
        out(['ok' => true]);
    }
    case 'student_hafiz': {          // تعليم الطالب «أتمّ حفظ المصحف» وأين أتمّه
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $sid = (int)($b['id'] ?? 0);
        $stu = q('SELECT * FROM students WHERE id=?', [$sid])->fetch();
        if (!$stu || !canSee($u, $sid)) fail('غير مصرح', 403);
        $h = !empty($b['hafiz']) ? 1 : 0;
        if (!$h && $stu['program'] === 'qiraat') fail('طالب برنامج القراءات يجب أن يبقى حافظاً');
        q('UPDATE students SET hafiz=?, hafiz_where=?, hafiz_note=? WHERE id=?', [$h, str('where', 160), str('note', 300), $sid]);
        out(['ok' => true]);
    }
    case 'enrollment_save': {
        $u = need('admin', 'school_admin', 'teacher'); $b = body(); $id = (int)($b['id'] ?? 0); $sid = (int)($b['studentId'] ?? 0);
        $s = q('SELECT * FROM students WHERE id=?', [$sid])->fetch();
        if (!$s || !canSee($u, $sid)) fail('الطالب غير موجود', 404);
        if (!qiraatAllowedFor($u, $sid)) fail('فعّل القراءات من «إعدادات القراءات» أولاً');
        $sd = validDate($b['started_at'] ?? null); $cd = validDate($b['completed_at'] ?? null); $shaykh = str('shaykh', 160); $note = str('note', 300);
        if (!$id && empty($b['prior'])) {
            $allowed = []; $open = false;
            foreach (q('SELECT * FROM users WHERE id=? OR id IN (SELECT teacher_id FROM student_teacher WHERE student_id=?)', [$u['id'], $sid])->fetchAll() as $tu) {
                if (isset($tu['qiraat_list'])) $allowed = array_merge($allowed, explode(',', $tu['qiraat_list'])); elseif ($tu['qiraat']) $open = true;
            }
            $miss = $open ? [] : array_diff(array_intersect(RIWAYAT, array_map('strval', is_array($b['riwayat'] ?? null) ? $b['riwayat'] : [])), $allowed);
            if ($miss) fail('هذه الرواية ليست ضمن «رواياتي» للشيخ. أضفها من الإعدادات أولاً.');
        }
        if ($id) {                                    // تعديل بيانات برنامج قائم
            $e = q('SELECT * FROM enrollments WHERE id=? AND student_id=?', [$id, $sid])->fetch();
            if (!$e) fail('البرنامج غير موجود', 404);
            $status = in_array($b['status'] ?? '', ['active', 'completed'], true) ? $b['status'] : $e['status'];
            $done = $status === 'completed' ? ($cd ?: $e['completed_at'] ?: date('Y-m-d')) : null;
            q('UPDATE enrollments SET status=?, started_at=?, completed_at=?, shaykh=?, note=? WHERE id=?', [$status, $sd, $done, $shaykh, $note, $id]);
        } else {
            $prior = !empty($b['prior']) ? 1 : 0;
            $kind = $b['kind'] ?? ''; if (!in_array($kind, ['riwaya', 'qiraa', 'jam'], true)) fail('نوع البرنامج غير صحيح');
            $keys = array_values(array_unique(array_map('strval', is_array($b['riwayat'] ?? null) ? $b['riwayat'] : [])));
            foreach ($keys as $k) if (!in_array($k, RIWAYAT, true)) fail('رواية غير صحيحة');
            if ($kind === 'riwaya' && count($keys) !== 1) fail('اختر رواية واحدة');
            if ($kind === 'qiraa' && (count($keys) < 1 || count($keys) > 2)) fail('اختر قراءة صحيحة');
            if ($kind === 'jam' && count($keys) < 2) fail('اختر روايتين على الأقل للجمع');
            $label = str('label', 200); if ($label === '') fail('اسم البرنامج مطلوب');
            if (!$prior && !$s['hafiz'] && !memorizedAll($sid)) fail('لا يُسجَّل في برنامج القراءات إلا من أتمّ حفظ المصحف — علّم الطالب «أتمّ حفظ المصحف» أولاً');
            q('INSERT INTO enrollments (student_id,kind,riwayat,label,status,prior,started_at,completed_at,shaykh,note,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                [$sid, $kind, implode(',', $keys), $label, $prior ? 'completed' : 'active', $prior, $sd, $prior ? $cd : null, $shaykh, $note, $u['id']]);
            $id = (int)db()->lastInsertId();
        }
        out(['enrollment' => enrOut(q('SELECT * FROM enrollments WHERE id=?', [$id])->fetch())]);
    }
    case 'enrollment_delete': {
        $u = need('admin', 'school_admin', 'teacher'); $id = (int)(body()['id'] ?? 0);
        $e = q('SELECT * FROM enrollments WHERE id=?', [$id])->fetch();
        if (!$e || !canSee($u, (int)$e['student_id'])) fail('غير مصرح', 403);
        $n = (int)q("SELECT COUNT(*) FROM records WHERE enrollment_id=?", [$id])->fetchColumn();
        if ($n && $u['role'] === 'teacher') fail('لا يحذف البرنامج الذي له تسميع إلا مدير المدرسة');
        archive('enrollment', $id, $e['label'] . ' (' . $n . ' تسميع)', 0, ['enrollments' => ['id=?', [$id]], 'records' => ['enrollment_id=?', [$id]]]); audit('enrollment_delete', $e['label'] . ' / ' . $n . ' records / student:' . $e['student_id'], 'enrollment:' . $id);
        q('DELETE FROM records WHERE enrollment_id=?', [$id]);
        q('DELETE FROM enrollments WHERE id=?', [$id]);
        out(['ok' => true]);
    }

    /* ----- طلبات التسجيل ----- */
    case 'signup_token':
        if (cfgv('reg_open') !== '1') fail('التسجيل الجديد متوقف حالياً', 403);
        out(['tk' => time()]);

    case 'notif_list': {
        $u = need(); ensureBilling();
        $rows = q('SELECT id,kind,title,body,link,created_at,read_at FROM notifs WHERE user_id=? ORDER BY id DESC LIMIT 60', [$u['id']])->fetchAll();
        out(['items' => array_map(fn($r) => ['id' => (int)$r['id'], 'kind' => $r['kind'], 'title' => $r['title'], 'body' => $r['body'], 'link' => $r['link'], 'at' => $r['created_at'], 'read' => $r['read_at'] !== null], $rows),
            'unread' => (int)q('SELECT COUNT(*) FROM notifs WHERE user_id=? AND read_at IS NULL', [$u['id']])->fetchColumn()]);
    }
    case 'notif_read': {
        $u = need(); ensureBilling(); $id = (int)(body()['id'] ?? 0);
        if ($id) q('UPDATE notifs SET read_at=NOW() WHERE id=? AND user_id=? AND read_at IS NULL', [$id, $u['id']]); else q('UPDATE notifs SET read_at=NOW() WHERE user_id=? AND read_at IS NULL', [$u['id']]);
        out(['ok' => true]);
    }
    case 'notif_del': {
        $u = need(); ensureBilling(); $b = body(); $id = (int)($b['id'] ?? 0);
        if ($id) q('DELETE FROM notifs WHERE id=? AND user_id=?', [$id, $u['id']]); elseif (!empty($b['all'])) q('DELETE FROM notifs WHERE user_id=?', [$u['id']]);
        out(['ok' => true]);
    }
    case 'pending_info': {   // عام: بيانات الرابط الخاص بمشترٍ دفع قبل التسجيل
        ensureBilling(); $pk = preg_replace('/[^a-f0-9]/', '', (string)($_GET['pk'] ?? ''));
        $p = strlen($pk) === 32 ? q('SELECT email,plan,period FROM pending_subs WHERE pk=? AND claimed_school IS NULL', [$pk])->fetch() : null;
        if (!$p) out(['ok' => false]);
        out(['ok' => true, 'email' => $p['email'], 'role' => $p['plan'] === 'school' ? 'school' : 'solo', 'plan_name' => sponsorPlanName($p['plan']), 'period' => $p['period']]);
    }
    case 'signup_request': {
        $b = body();
        $hpPk = strlen(preg_replace('/[^a-f0-9]/', '', (string)($b['pk'] ?? ''))) === 32;
        if (!empty($b['website']) && !$hpPk) out(['ok' => true]);              // فخ للروبوتات (حقل مخفي) — لا يُطبَّق على رابط مشترٍ مدفوع
        if (cfgv('reg_open') !== '1' && !$hpPk) fail('التسجيل الجديد متوقف حالياً', 403);
        $tk = (int)($b['tk'] ?? 0);
        if ($tk <= 0 || time() - $tk < 3 || time() - $tk > 172800) fail('أعد المحاولة');
        if (!$hpPk) captchaCheck($b);
        if ((int)q('SELECT COUNT(*) FROM signup_requests WHERE ip=? AND created_at > NOW() - INTERVAL 1 HOUR', [ip()])->fetchColumn() >= 3)
            fail('وصلتنا طلباتك، انتظر الموافقة', 429);
        if ((int)q('SELECT COUNT(*) FROM signup_requests')->fetchColumn() >= 300) fail('الطلبات ممتلئة حالياً، تواصل مع الإدارة', 429);
        $role = $b['role'] ?? ''; if (!in_array($role, ['solo', 'school'], true)) fail('نوع التسجيل غير صحيح');
        $name = str('name', 120); $email = strtolower(str('email', 190)); $un = $email; $phone = preg_replace('/[^\d+]/', '', str('phone', 30));
        $pw = (string)($b['password'] ?? ''); $sname = str('school_name', 120); $school = null; $children = '';
        if ($name === '') fail('الاسم مطلوب');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('اكتب بريداً إلكترونياً صحيحاً');
        if (mb_strlen($pw) < 6) fail('كلمة المرور 6 أحرف على الأقل');
        uniqueUsername($un);
        if (q('SELECT 1 FROM users WHERE email=?', [$email])->fetchColumn()) fail('هذا البريد مسجّل من قبل');
        if ($phone !== '' && phoneTaken($phone)) fail('رقم الجوال مسجّل لحساب آخر');
        if (q('SELECT 1 FROM signup_requests WHERE username=? OR email=?', [$un, $email])->fetchColumn()) fail('يوجد طلب بهذا البريد قيد المراجعة');
        if ($role === 'school' && $sname === '') fail('اكتب اسم المدرسة');
        $pkv = preg_replace('/[^a-f0-9]/', '', (string)($b['pk'] ?? ''));
        if (strlen($pkv) === 32) {   // مشترٍ مدفوع: نفتح الحساب فوراً وتُفعَّل باقته
            ensureBilling(); $pp = q('SELECT * FROM pending_subs WHERE pk=? AND claimed_school IS NULL', [$pkv])->fetch();
            if ($pp && $pp['email'] === $email) {
                $role2 = $pp['plan'] === 'school' ? 'school' : 'solo';
                q('INSERT INTO schools (name) VALUES (?)', [$sname ?: ('حلقة ' . $name)]); $sch = (int)db()->lastInsertId();
                q('INSERT INTO users (username,name,role,school_id,email,phone,pass_hash,solo,must_change) VALUES (?,?,?,?,?,?,?,?,0)', [$un, $name, 'school_admin', $sch, $email, $phone ?: null, password_hash($pw, PASSWORD_DEFAULT), $role2 === 'solo' ? 1 : 0]);
                pendingApply($pp, $sch); audit('signup_paid', $un, 'school:' . $sch);
                try { sendApprovedMail($email, $name, $role2 === 'solo' ? 'معلم مستقل' : 'مدرسة'); } catch (Throwable $e) { }
                out(['ok' => true, 'auto' => true]);
            }
        }
        ensureBilling(); $spp = !empty($b['sp_want']) && cfgv('sponsor_enabled') === '1' ? (($b['sp_plan'] ?? '') === 'school' ? 'school' : 'teacher') : null; $spa = $spp ? str('sp_about', 400) : null;
        q('INSERT INTO signup_requests (role,name,username,email,phone,pass_hash,school_id,school_name,children,ip,sp_plan,sp_about) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [$role, $name, $un, $email, $phone, password_hash($pw, PASSWORD_DEFAULT), $school, $sname, $children, ip(), $spp, $spa]);
        notifRole('admin', 'signup', 'طلب تسجيل جديد' . ($spp ? ' 🤝 يطلب كفالة' : ''), $name . ' — ' . ($role === 'school' ? 'مدرسة' : 'معلم مستقل'), 'requests');
        out(['ok' => true]);
    }
    case 'request_approve': {
        $me = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $rq = q('SELECT * FROM signup_requests WHERE id=?', [$id])->fetch();
        if (!$rq) fail('الطلب غير موجود', 404);
        if ($me['role'] === 'school_admin' && (in_array($rq['role'], ['school', 'solo'], true) || !mgrOwns($me, $rq['school_id']))) fail('غير مصرح', 403);
        uniqueUsername($rq['username']);
        if (!empty($rq['email']) && q('SELECT 1 FROM users WHERE email=?', [$rq['email']])->fetchColumn()) fail('البريد مسجّل لحساب آخر');
        if ($rq['role'] === 'parent' && !array_filter(array_map('intval', is_array(body()['student_ids'] ?? null) ? body()['student_ids'] : []))) fail('اربط ولي الأمر بطالب واحد على الأقل قبل الموافقة');
        $role = $rq['role']; $school = $rq['school_id'];
        $solo = 0;
        if ($role === 'school' || $role === 'solo') {   // مدرسة جديدة أو معلم مستقل (حلقته مدرسة قائمة بذاتها) — يوافق عليها مدير النظام فقط
            q('INSERT INTO schools (name) VALUES (?)', [$rq['school_name'] ?: ('حلقة ' . $rq['name'])]);
            $school = (int)db()->lastInsertId(); $solo = $role === 'solo' ? 1 : 0; $role = 'school_admin';
        }
        q('INSERT INTO users (username,name,role,school_id,email,phone,pass_hash,solo,must_change) VALUES (?,?,?,?,?,?,?,?,0)', [$rq['username'], $rq['name'], $role, $school, $rq['email'] ?: null, $rq['phone'] ?: null, $rq['pass_hash'], $solo]);
        $uid = (int)db()->lastInsertId();
        if ($role === 'parent') {
            $sids = array_map('intval', is_array(body()['student_ids'] ?? null) ? body()['student_ids'] : []);
            foreach ($sids as $sid) if (q('SELECT 1 FROM students WHERE id=? AND school_id=?', [$sid, $school])->fetchColumn()) q('INSERT IGNORE INTO parent_student (parent_id,student_id) VALUES (?,?)', [$uid, $sid]);
        }
        if (($role === 'school_admin') && !empty($rq['email'])) { ensureBilling(); foreach (q('SELECT * FROM pending_subs WHERE email=? AND claimed_school IS NULL', [$rq['email']])->fetchAll() as $pp) { pendingApply($pp, (int)$school); break; } }
        if (!empty($rq['sp_plan']) && ($rq['role'] === 'school' || $rq['role'] === 'solo') && $school) { ensureBilling(); q("INSERT INTO sponsor_requests (school_id,plan,about,status) VALUES (?,?,?,'open') ON DUPLICATE KEY UPDATE plan=VALUES(plan), about=VALUES(about), status='open'", [(int)$school, $rq['sp_plan'], (string)$rq['sp_about']]); }
        q('DELETE FROM signup_requests WHERE id=?', [$id]);
        audit('request_approve', $rq['username'], 'request:' . $id);
        if (!empty($rq['email'])) sendApprovedMail($rq['email'], $rq['name'], $rq['role'] === 'solo' ? 'معلم مستقل' : ($rq['role'] === 'school' ? 'مدرسة' : 'حساب جديد'));
        out(['id' => $uid]);
    }
    case 'request_reject': {
        $me = need('admin', 'school_admin'); $id = (int)(body()['id'] ?? 0);
        $rq = q('SELECT role,school_id FROM signup_requests WHERE id=?', [$id])->fetch();
        if ($rq && $me['role'] === 'school_admin' && (in_array($rq['role'], ['school', 'solo'], true) || !mgrOwns($me, $rq['school_id']))) fail('غير مصرح', 403);
        q('DELETE FROM signup_requests WHERE id=?', [$id]);
        audit('request_reject', '', 'request:' . $id);
        out(['ok' => true]);
    }

    /* ----- الدخول برمز على البريد (OTP) ----- */
    case 'otp_send': {
        $b = body(); $ch = (string)($b['channel'] ?? 'email'); $email = strtolower(str('email', 190)); $phone = preg_replace('/\D/', '', str('phone', 30));
        $ttl = max(3, min(30, (int)cfgv('otp_ttl'))); $cool = max(20, min(600, (int)cfgv('otp_cooldown'))); $hl = max(2, min(30, (int)cfgv('otp_hour_limit')));
        if ($ch === 'email') {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('اكتب بريداً إلكترونياً صحيحاً');
            if (cfgv('login_otp_email') !== '1' || !mailCfg()['enabled']) fail('الدخول برمز البريد غير متاح حالياً', 503);
            $ident = $email;
        } elseif ($ch === 'wa' || $ch === 'sms') {
            if (strlen($phone) < 8) fail('اكتب رقم جوال صحيحاً');
            if (cfgv("login_otp_$ch") !== '1' || cfgv("gw_{$ch}_on") !== '1') fail('هذه الطريقة غير متاحة حالياً', 503);
            $ident = 'tel:' . substr($phone, -9);
        } else fail('طريقة غير صحيحة');
        q('DELETE FROM otp_codes WHERE created_at < NOW() - INTERVAL 1 DAY');
        if ((int)q('SELECT COUNT(*) FROM otp_codes WHERE ip=? AND created_at > NOW() - INTERVAL 1 HOUR', [ip()])->fetchColumn() >= 15) fail('محاولات كثيرة، حاول لاحقاً', 429);
        $last = q('SELECT created_at FROM otp_codes WHERE email=? ORDER BY id DESC LIMIT 1', [$ident])->fetch();
        if ($last && time() - strtotime($last['created_at']) < $cool) out(['ok' => true, 'wait' => $cool - (time() - strtotime($last['created_at']))]);
        if ((int)q('SELECT COUNT(*) FROM otp_codes WHERE email=? AND created_at > NOW() - INTERVAL 1 HOUR', [$ident])->fetchColumn() >= $hl) fail('تجاوزت عدد الرموز المسموح به في الساعة', 429);
        $u = $ch === 'email' ? (q('SELECT * FROM users WHERE email=? AND active=1', [$email])->fetch() ?: null) : userByPhone($phone);
        $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        // نسجّل المحاولة حتى لو الحساب غير موجود (تحديد المعدل) ولا نكشف وجوده من عدمه
        q('INSERT INTO otp_codes (email,code_hash,expires_at,ip) VALUES (?,?, NOW() + INTERVAL ' . $ttl . ' MINUTE, ?)', [$ident, otpHash($code), ip()]);
        if ($u) { if ($ch === 'email') sendOtpMail($email, $u['name'], $code, $ttl); else gatewaySend($ch, $u['phone'], otpText($code, $ttl)); }
        else usleep(random_int(500000, 1100000));
        out(['ok' => true, 'wait' => $cool]);
    }
    case 'email_code': {
        $u = need(); $email = strtolower(str('email', 190));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('اكتب بريداً إلكترونياً صحيحاً');
        if (!mailCfg()['enabled']) fail('إرسال البريد غير مفعّل حالياً', 503);
        if (q('SELECT 1 FROM users WHERE email=? AND id<>?', [$email, $u['id']])->fetchColumn()) fail('هذا البريد مستخدم لحساب آخر');
        $ttl = max(3, min(30, (int)cfgv('otp_ttl'))); $cool = max(20, min(600, (int)cfgv('otp_cooldown'))); $ident = 'ev:' . $u['id'] . ':' . md5($email);
        $last = q('SELECT created_at FROM otp_codes WHERE email=? ORDER BY id DESC LIMIT 1', [$ident])->fetch();
        if ($last && time() - strtotime($last['created_at']) < $cool) out(['ok' => true, 'wait' => $cool - (time() - strtotime($last['created_at']))]);
        if ((int)q('SELECT COUNT(*) FROM otp_codes WHERE email LIKE ? AND created_at > NOW() - INTERVAL 1 HOUR', ['ev:' . $u['id'] . ':%'])->fetchColumn() >= 6) fail('تجاوزت عدد الرموز المسموح به في الساعة', 429);
        $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        q('INSERT INTO otp_codes (email,code_hash,expires_at,ip) VALUES (?,?, NOW() + INTERVAL ' . $ttl . ' MINUTE, ?)', [$ident, otpHash($code), ip()]);
        $r = sendOtpMail($email, $u['name'], $code, $ttl);
        if (empty($r['ok'])) fail('تعذر إرسال الرمز، تأكد من البريد وحاول لاحقاً');
        out(['ok' => true, 'wait' => $cool]);
    }
    case 'email_confirm': {
        $u = need(); $email = strtolower(str('email', 190)); $code = preg_replace('/\D/', '', (string)(body()['code'] ?? '')); $maxA = max(3, min(10, (int)cfgv('otp_max_attempts')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($code) !== 6) fail('الرمز غير صحيح');
        $ident = 'ev:' . $u['id'] . ':' . md5($email);
        $row = q('SELECT * FROM otp_codes WHERE email=? AND used=0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [$ident])->fetch();
        if (!$row || (int)$row['attempts'] >= $maxA || !hash_equals($row['code_hash'], otpHash($code))) {
            if ($row) q('UPDATE otp_codes SET attempts=attempts+1 WHERE id=?', [$row['id']]);
            fail('الرمز غير صحيح أو منتهي', 401);
        }
        if (q('SELECT 1 FROM users WHERE email=? AND id<>?', [$email, $u['id']])->fetchColumn()) fail('هذا البريد مستخدم لحساب آخر');
        q('UPDATE otp_codes SET used=1 WHERE id=?', [$row['id']]);
        q('UPDATE users SET email=? WHERE id=?', [$email, $u['id']]);
        out(['ok' => true, 'email' => $email]);
    }
    case 'otp_verify': {
        $b = body(); $ch = (string)($b['channel'] ?? 'email'); $email = strtolower(str('email', 190)); $phone = preg_replace('/\D/', '', str('phone', 30));
        $code = preg_replace('/\D/', '', (string)($b['code'] ?? '')); $maxA = max(3, min(10, (int)cfgv('otp_max_attempts')));
        if (strlen($code) !== 6) fail('الرمز غير صحيح');
        if ($ch === 'email') { if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('الرمز غير صحيح'); $ident = $email; }
        elseif ($ch === 'wa' || $ch === 'sms') { if (strlen($phone) < 8) fail('الرمز غير صحيح'); $ident = 'tel:' . substr($phone, -9); }
        else fail('طريقة غير صحيحة');
        if ((int)q("SELECT COUNT(*) FROM login_attempts WHERE ip=? AND username='otp' AND at > NOW() - INTERVAL 15 MINUTE", [ip()])->fetchColumn() >= 30) fail('محاولات كثيرة، حاول بعد 15 دقيقة', 429);
        $row = q('SELECT * FROM otp_codes WHERE email=? AND used=0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [$ident])->fetch();
        $bad = function () use ($row) {
            q("INSERT INTO login_attempts (ip,username) VALUES (?, 'otp')", [ip()]);
            if ($row) q('UPDATE otp_codes SET attempts=attempts+1 WHERE id=?', [$row['id']]);
            fail('الرمز غير صحيح أو منتهي', 401);
        };
        if (!$row || (int)$row['attempts'] >= $maxA || !hash_equals($row['code_hash'], otpHash($code))) $bad();
        $u = $ch === 'email' ? (q('SELECT * FROM users WHERE email=? AND active=1', [$email])->fetch() ?: null) : userByPhone($phone);
        if (!$u) $bad();
        if ($u['role'] !== 'admin' && ($why = schoolBlocked($u['school_id'] ? (int)$u['school_id'] : null))) fail($why, 403);
        q('UPDATE otp_codes SET used=1 WHERE id=?', [$row['id']]);
        session_regenerate_id(true);
        $_SESSION['uid'] = (int)$u['id'];
        if (!empty($b['remember']))
            setcookie(session_name(), session_id(), ['expires' => time() + 2592000, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
        q('UPDATE users SET last_login=NOW() WHERE id=?', [$u['id']]);
        if (in_array($u['role'], ['admin', 'school_admin'], true)) audit('login_otp', $u['username'], 'user:' . $u['id']);
        out(['ok' => true]);
    }

    /* ----- إعدادات البريد (مدير النظام فقط) ----- */
    case 'mail_get': {
        need('admin'); $c = mailCfg();
        out(['cfg' => ['enabled' => $c['enabled'], 'host' => $c['host'], 'port' => $c['port'], 'secure' => $c['secure'], 'user' => $c['user'], 'has_pass' => $c['pass'] !== '',
                'from_email' => $c['from_email'], 'from_name' => $c['from_name'], 'site_url' => $c['site_url']],
            'log' => array_map(fn($r) => ['id' => (int)$r['id'], 'to' => $r['to_email'], 'subject' => $r['subject'], 'kind' => $r['kind'], 'status' => $r['status'], 'error' => $r['error'] ?? '', 'at' => iso($r['created_at'])],
                q('SELECT * FROM mail_log ORDER BY id DESC LIMIT 25')->fetchAll())]);
    }
    case 'mail_save': {
        need('admin'); $b = body();
        $host = str('host', 190); $port = (int)($b['port'] ?? 465); $sec = in_array($b['secure'] ?? '', ['ssl', 'tls', 'none'], true) ? $b['secure'] : 'ssl';
        $user = str('user', 190); $from = strtolower(str('from_email', 190)); $fname = str('from_name', 80) ?: 'متابعة التحفيظ'; $site = rtrim(str('site_url', 190), '/');
        if ($host === '' || $port < 1 || $port > 65535) fail('عنوان الخادم أو المنفذ غير صحيح');
        if ($user === '') fail('اسم مستخدم SMTP مطلوب');
        if (!filter_var($from, FILTER_VALIDATE_EMAIL)) fail('بريد المرسِل غير صحيح');
        if ($site !== '' && !preg_match('#^https?://[^\s]+$#i', $site)) fail('رابط الموقع غير صحيح');
        foreach (['smtp_enabled' => !empty($b['enabled']) ? '1' : '0', 'smtp_host' => $host, 'smtp_port' => (string)$port, 'smtp_secure' => $sec, 'smtp_user' => $user,
                  'mail_from_email' => $from, 'mail_from_name' => $fname, 'site_url' => $site ?: 'https://tahfidh.ipickhost.com'] as $k => $v) setSetting($k, $v);
        $pass = (string)($b['pass'] ?? ''); if ($pass !== '') setSetting('smtp_pass', encSecret($pass));
        audit('mail_save', $host . ':' . $port . ' ' . $user . ($pass !== '' ? ' (password changed)' : ''));
        out(['ok' => true]);
    }
    case 'mail_test': {
        need('admin'); $to = strtolower(str('to', 190));
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('اكتب بريداً صحيحاً للتجربة');
        out(sendTestMail($to));
    }

    /* ----- معلومات عامة قبل الدخول (الشارة، طرق الدخول، التسجيل) ----- */
    case 'site_info':
        out(['brand' => ['name' => cfgv('platform_name'), 'tagline' => cfgv('platform_tagline'), 'logo' => cfgv('platform_logo'), 'waqf' => cfgv('platform_waqf'), 'about' => cfgv('about_text')], 'beta' => ['badge' => cfgv('beta_badge'), 'note' => cfgv('beta_note')], 'reg_open' => cfgv('reg_open') === '1',
            'captcha' => captchaActive() ? ['site' => cfgv('captcha_site')] : null, 'methods' => ['password' => cfgv('login_password') === '1', 'email' => cfgv('login_otp_email') === '1' && mailCfg()['enabled'],
                'wa' => cfgv('login_otp_wa') === '1' && cfgv('gw_wa_on') === '1', 'sms' => cfgv('login_otp_sms') === '1' && cfgv('gw_sms_on') === '1']]);

    /* ----- تواصل واقتراحات (عام) ----- */
    case 'feedback_token': out(['tk' => time()]);
    case 'feedback_send': {
        $b = body();
        if (!empty($b['website'])) out(['ok' => true]);                       // فخ للروبوتات (حقل مخفي)
        $tk = (int)($b['tk'] ?? 0);
        if ($tk <= 0 || time() - $tk < 3 || time() - $tk > 172800) fail('أعد المحاولة');
        captchaCheck($b);
        if ((int)q('SELECT COUNT(*) FROM feedback WHERE ip=? AND created_at > NOW() - INTERVAL 1 HOUR', [ip()])->fetchColumn() >= 5) fail('وصلتنا رسائلك، شكراً لك. حاول لاحقاً', 429);
        if ((int)q('SELECT COUNT(*) FROM feedback')->fetchColumn() >= 3000) fail('صندوق الرسائل ممتلئ حالياً', 429);
        $kind = in_array($b['kind'] ?? '', ['contact', 'suggestion', 'issue', 'praise', 'enterprise'], true) ? $b['kind'] : 'contact';
        $name = str('name', 120); $email = strtolower(str('email', 190)); $msg = str('message', 2000);
        if (mb_strlen($msg) < 10) fail('اكتب رسالتك (١٠ أحرف على الأقل)');
        $org = str('org', 150); $ph = str('phone', 40); if ($org !== '' || $ph !== '') $msg = mb_substr(($org !== '' ? "الجهة: $org\n" : '') . ($ph !== '' ? "الجوال: $ph\n" : '') . "\n" . $msg, 0, 2000);
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('البريد الإلكتروني غير صحيح');
        $u = user(); if ($u) { $name = $name ?: $u['name']; $email = $email ?: strtolower((string)($u['email'] ?? '')); }
        q('INSERT INTO feedback (kind,name,email,message,user_id,ip) VALUES (?,?,?,?,?,?)', [$kind, $name, $email, $msg, $u ? (int)$u['id'] : null, ip()]);
        notifRole('admin', 'contact', 'رسالة جديدة' . ($name !== '' ? ' من ' . $name : ''), mb_substr($msg, 0, 120), 'inbox');
        try {
            $tos = array_values(array_filter(array_map('trim', explode(',', cfgv('contact_email')))));
            if (!$tos) { $a1 = (string)q("SELECT email FROM users WHERE role='admin' AND email IS NOT NULL AND email<>'' ORDER BY id LIMIT 1")->fetchColumn(); if ($a1 !== '') $tos = [$a1]; }
            if ($tos && mailCfg()['enabled']) {
                $kl = ['contact' => 'رسالة تواصل', 'suggestion' => 'اقتراح', 'issue' => 'مشكلة', 'praise' => 'رأي / شكر', 'enterprise' => 'طلب باقة مؤسسات'][$kind];
                $inner = '<p style="margin:0 0 10px"><b>' . h($kl) . '</b></p><p style="margin:0 0 6px">من: ' . h($name ?: 'بدون اسم') . ($email ? ' (' . h($email) . ')' : '') . '</p><div style="background:#f4f8f5;border-radius:10px;padding:12px;white-space:pre-wrap">' . h($msg) . '</div>';
                foreach (array_slice($tos, 0, 5) as $to) { try { smtpSend($to, '@@PN@@ — ' . $kl . ' جديدة', mailLayout('رسالة جديدة', $inner), $kl . "\nمن: " . $name . ' ' . $email . "\n\n" . $msg . mailPlainFoot(), 'mail'); } catch (Throwable $e2) { } }
            }
        } catch (Throwable $e) { }
        out(['ok' => true]);
    }
    case 'feedback_list': {
        need('admin');
        out(['items' => array_map(fn($r) => ['id' => (int)$r['id'], 'kind' => $r['kind'], 'name' => $r['name'], 'email' => $r['email'], 'message' => $r['message'], 'status' => $r['status'], 'at' => $r['created_at']],
            q('SELECT * FROM feedback ORDER BY id DESC LIMIT 200')->fetchAll()), 'unread' => (int)q("SELECT COUNT(*) FROM feedback WHERE status='new'")->fetchColumn()]);
    }
    case 'feedback_update': {
        need('admin'); $b = body(); $id = (int)($b['id'] ?? 0);
        if (($b['action'] ?? '') === 'delete') q('DELETE FROM feedback WHERE id=?', [$id]);
        else q("UPDATE feedback SET status=? WHERE id=?", [($b['action'] ?? '') === 'unread' ? 'new' : 'read', $id]);
        out(['ok' => true]);
    }

    /* ----- لوحة تحكم مدير النظام ----- */
    case 'admin_overview': {
        need('admin'); $n = fn($sql, $p = []) => (int)q($sql, $p)->fetchColumn();
        out(['counts' => [
            'schools' => $n("SELECT COUNT(*) FROM schools s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.school_id=s.id AND u.solo=1)"),
            'solo' => $n('SELECT COUNT(*) FROM users WHERE solo=1'), 'teachers' => $n("SELECT COUNT(*) FROM users WHERE role='teacher'"),
            'parents' => $n("SELECT COUNT(*) FROM users WHERE role='parent'"), 'students' => $n('SELECT COUNT(*) FROM students'),
            'hafiz' => $n('SELECT COUNT(*) FROM students WHERE hafiz=1'), 'qiraat' => $n("SELECT COUNT(*) FROM enrollments WHERE status='active' AND prior=0"),
            'rec_today' => $n('SELECT COUNT(*) FROM records WHERE rec_date=CURDATE()'), 'rec_week' => $n('SELECT COUNT(*) FROM records WHERE rec_date >= CURDATE() - INTERVAL 6 DAY'),
            'rec_month' => $n('SELECT COUNT(*) FROM records WHERE rec_date >= CURDATE() - INTERVAL 29 DAY'),
            'active7' => $n('SELECT COUNT(*) FROM users WHERE last_login >= NOW() - INTERVAL 7 DAY'), 'pending' => $n('SELECT COUNT(*) FROM signup_requests'),
            'certs' => $n('SELECT COUNT(*) FROM certificates'), 'msgs7' => $n('SELECT COUNT(*) FROM dm WHERE created_at >= NOW() - INTERVAL 7 DAY'),
        ], 'mail24' => ['sent' => $n("SELECT COUNT(*) FROM mail_log WHERE status='sent' AND created_at >= NOW() - INTERVAL 1 DAY"), 'failed' => $n("SELECT COUNT(*) FROM mail_log WHERE status='failed' AND created_at >= NOW() - INTERVAL 1 DAY")],
        'top' => q("SELECT s.id,s.name,COUNT(r.id) n FROM schools s JOIN students st ON st.school_id=s.id JOIN records r ON r.student_id=st.id AND r.rec_date >= CURDATE() - INTERVAL 29 DAY GROUP BY s.id,s.name ORDER BY n DESC LIMIT 5")->fetchAll(),
        'expiring' => q("SELECT id,name,expires_at FROM schools WHERE expires_at IS NOT NULL AND expires_at <= CURDATE() + INTERVAL 14 DAY ORDER BY expires_at LIMIT 10")->fetchAll(),
        'suspended' => $n('SELECT COUNT(*) FROM schools WHERE active=0')]);
    }
    case 'settings_get': {
        need('admin'); $g = fn(array $ks) => array_combine($ks, array_map('cfgv', $ks));
        $gw = fn($c) => ['on' => cfgv("gw_{$c}_on") === '1', 'url' => cfgv("gw_{$c}_url"), 'method' => cfgv("gw_{$c}_method"), 'body' => cfgv("gw_{$c}_body"), 'has_headers' => decSecret(cfgv("gw_{$c}_headers")) !== ''];
        out(['billing' => ['hottok_set' => setting('hotmart_hottok') !== '', 'hint' => setting('hotmart_hint')], 'auth' => $g(['reg_open', 'login_password', 'login_otp_email', 'login_otp_wa', 'login_otp_sms', 'otp_ttl', 'otp_max_attempts', 'otp_cooldown', 'otp_hour_limit', 'otp_message', 'phone_cc']),
            'sponsor' => $g(['sponsor_enabled', 'sponsor_show_country']), 'captcha' => $g(['captcha_on', 'captcha_site']) + ['secret_set' => setting('captcha_secret') !== ''], 'platform' => $g(['platform_name', 'platform_tagline', 'platform_waqf', 'about_text', 'contact_email', 'platform_logo', 'beta_badge', 'beta_note', 'week_start', 'announce_on', 'announce_title', 'announce_text', 'announce_audience']), 'wa' => $gw('wa'), 'sms' => $gw('sms')]);
    }
    case 'settings_save': {
        need('admin'); $b = body(); $grp = (string)($b['group'] ?? ''); $v = is_array($b['values'] ?? null) ? $b['values'] : [];
        $bool = fn($k) => !empty($v[$k]) ? '1' : '0'; $int = fn($k, $lo, $hi, $d) => (string)max($lo, min($hi, (int)($v[$k] ?? $d)));
        $txt = fn($k, $n) => mb_substr(trim((string)($v[$k] ?? '')), 0, $n);
        if ($grp === 'auth') {
            $set = ['reg_open' => $bool('reg_open'), 'login_password' => $bool('login_password'), 'login_otp_email' => $bool('login_otp_email'), 'login_otp_wa' => $bool('login_otp_wa'), 'login_otp_sms' => $bool('login_otp_sms'),
                'otp_ttl' => $int('otp_ttl', 3, 30, 10), 'otp_max_attempts' => $int('otp_max_attempts', 3, 10, 5), 'otp_cooldown' => $int('otp_cooldown', 20, 600, 60), 'otp_hour_limit' => $int('otp_hour_limit', 2, 30, 6),
                'otp_message' => $txt('otp_message', 300) ?: SETTING_DEFAULTS['otp_message'], 'phone_cc' => preg_replace('/\D/', '', $txt('phone_cc', 5)) ?: '966'];
            if (strpos($set['otp_message'], '{code}') === false) fail('نص الرسالة يجب أن يحتوي {code}');
        } elseif ($grp === 'platform') {
            $aud = in_array($v['announce_audience'] ?? '', ['all', 'staff', 'parents'], true) ? $v['announce_audience'] : 'all';
            $logo = (string)($v['platform_logo'] ?? 'keep');
            if ($logo !== 'keep' && $logo !== '' && (!str_starts_with($logo, 'data:image/') || strlen($logo) > 400000)) fail('الشعار غير صالح');
            $set = ['platform_name' => $txt('platform_name', 40) ?: 'صاحب القرآن', 'platform_tagline' => $txt('platform_tagline', 90), 'platform_waqf' => $txt('platform_waqf', 200), 'about_text' => $txt('about_text', 4000)];
            $ces = array_values(array_unique(array_filter(array_map('trim', preg_split('/[\s,;،]+/u', strtolower((string)($v['contact_email'] ?? ''))))))); if (count($ces) > 5) fail('الحد الأقصى ٥ بريدات للإشعار');
            foreach ($ces as $ce1) if (!filter_var($ce1, FILTER_VALIDATE_EMAIL)) fail('بريد غير صحيح: ' . mb_substr($ce1, 0, 60));
            $set['contact_email'] = implode(',', $ces);
            if ($logo !== 'keep') $set['platform_logo'] = $logo;
            $set += ['beta_badge' => $txt('beta_badge', 80), 'beta_note' => $txt('beta_note', 400), 'week_start' => $int('week_start', 0, 6, 6),
                'announce_on' => $bool('announce_on'), 'announce_title' => $txt('announce_title', 100), 'announce_text' => $txt('announce_text', 600), 'announce_audience' => $aud];
        } elseif ($grp === 'sponsor') {
            $set = ['sponsor_enabled' => $bool('sponsor_enabled'), 'sponsor_show_country' => $bool('sponsor_show_country')];
        } elseif ($grp === 'wa' || $grp === 'sms') {
            $m = strtoupper($v['method'] ?? 'POST') === 'GET' ? 'GET' : 'POST'; $url = $txt('url', 500);
            if ($url !== '' && !preg_match('#^https?://[^\s]+$#i', $url)) fail('رابط البوابة غير صحيح');
            $set = ["gw_{$grp}_on" => $bool('on'), "gw_{$grp}_url" => $url, "gw_{$grp}_method" => $m, "gw_{$grp}_body" => mb_substr((string)($v['body'] ?? ''), 0, 2000)];
            $hd = (string)($v['headers'] ?? ''); if (!empty($v['clear_headers'])) $set["gw_{$grp}_headers"] = ''; elseif (trim($hd) !== '') $set["gw_{$grp}_headers"] = encSecret(mb_substr($hd, 0, 2000));
        } elseif ($grp === 'captcha') {
            $site = trim((string)($v['captcha_site'] ?? '')); if ($site !== '' && !preg_match('/^[A-Za-z0-9-]{8,80}$/', $site)) fail('المفتاح العام غير صحيح');
            $set = ['captcha_on' => $bool('captcha_on'), 'captcha_site' => $site]; $sec = trim((string)($v['captcha_secret'] ?? ''));
            if (!empty($v['clear_secret'])) $set['captcha_secret'] = ''; elseif ($sec !== '') $set['captcha_secret'] = encSecret(mb_substr($sec, 0, 200));
        } elseif ($grp === 'billing') {
            $ht = trim((string)($v['hottok'] ?? '')); if ($ht === '') fail('الصق رمز hottok');
            $set = ['hotmart_hottok' => encSecret(mb_substr($ht, 0, 200)), 'hotmart_hint' => '…' . mb_substr($ht, -3)];
        } else fail('مجموعة غير معروفة');
        foreach ($set as $k => $val) setSetting($k, (string)$val);
        audit('settings_save', $grp);
        out(['ok' => true]);
    }
    case 'gateway_test': {
        need('admin'); $ch = (string)(body()['channel'] ?? ''); $to = str('to', 30);
        if (strlen(preg_replace('/\D/', '', $to)) < 8) fail('اكتب رقم جوال صحيحاً للتجربة');
        out(gatewaySend($ch, $to, 'رسالة تجربة من ' . cfgv('platform_name') . ' ✅'));
    }
    case 'audit_list': {
        need('admin');
        out(['log' => array_map(fn($r) => ['id' => (int)$r['id'], 'user' => $r['username'], 'role' => $r['role'], 'action' => $r['action'], 'target' => $r['target'], 'detail' => $r['detail'], 'ip' => $r['ip'], 'at' => iso($r['created_at'])],
            q('SELECT * FROM audit_log ORDER BY id DESC LIMIT 100')->fetchAll())]);
    }
    case 'backup_export': {
        need('admin'); audit('backup_export');
        $t = fn($sql) => q($sql)->fetchAll(); $strip = fn($rows, $drop) => array_map(function ($r) use ($drop) { foreach ($drop as $d) unset($r[$d]); return $r; }, $rows);
        out(['app' => 'tahfidh', 'exported_at' => date('c'), 'tables' => [
            'schools' => $t('SELECT * FROM schools'), 'users' => $strip($t('SELECT * FROM users'), ['pass_hash']), 'students' => $t('SELECT * FROM students'),
            'student_teacher' => $t('SELECT * FROM student_teacher'), 'parent_student' => $t('SELECT * FROM parent_student'), 'enrollments' => $t('SELECT * FROM enrollments'),
            'records' => $t('SELECT * FROM records'), 'certificates' => $t('SELECT * FROM certificates'), 'messages' => $t('SELECT * FROM dm')]]);
    }

    default: fail('مسار غير معروف', 404);
    }
} catch (PDOException $e) {
    error_log('tahfidh db: ' . $e->getMessage());
    fail('خطأ في الخادم', 500);
}
