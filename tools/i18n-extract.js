/* يستخرج النصوص العربية من ملفات الواجهة: node tools/i18n-extract.js app.js attendance.js ... > out.json */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const AR = /[\u0600-\u06FF]/;
function stripExpr(s, out) {   // يستبدل ${...} بـ \u0001 ويعالج داخله تكرارياً
  let r = '', i = 0;
  while (i < s.length) {
    if (s[i] === '$' && s[i + 1] === '{') {
      let d = 1, j = i + 2; while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
      collect(s.slice(i + 2, j - 1), out); r += '\u0001'; i = j;
    } else r += s[i++];
  }
  return r;
}
function collect(s, out) {
  const t = stripExpr(s, out);
  t.split(/[<>`'"\n\\]|&nbsp;/).forEach(p => {
    const x = p.replace(/\u0001/g, '{}').replace(/\s+/g, ' ').trim();
    if (x && AR.test(x)) out.add(x);
  });
}
const out = new Set();
for (const f of process.argv.slice(2)) collect(fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1'), out);
console.log(JSON.stringify([...out], null, 0));
