// Run: node tests/equations.test.js — every equation and glossary symbol must parse in KaTeX (strict mode).
const path = require('path');
const katex = require(path.join(__dirname, '..', 'vendor', 'katex', 'katex.min.js'));
const { GLOSSARY, VIEWS } = require('../js/equations.js');
let n = 0, bad = 0;
const tryTex = (tex, where, display) => {
  n++;
  try { katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: 'error' }); }
  catch (e) { bad++; console.log('FAIL ' + where + ': ' + e.message.split('\n')[0]); }
};
for (const [k, [sym, , unit]] of Object.entries(GLOSSARY)) { tryTex(sym, 'glossary ' + k, false); if (unit) tryTex(unit, 'unit ' + k, false); }
for (const [v, def] of Object.entries(VIEWS)) {
  def.eqs.forEach(([name, tex], i) => tryTex(tex, `${v} #${i + 1} ${name}`, true));
  def.sym.forEach(k => { if (!GLOSSARY[k]) { bad++; console.log(`FAIL ${v}: unknown glossary key ${k}`); } });
}
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} TeX snippets parse`);
process.exit(bad ? 1 : 0);
