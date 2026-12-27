// 소스의 TR('…'), TR`…` 문구가 네 사전에 모두 있는지, 끼워 넣는 값 {0} 이 빠지지 않았는지 확인한다:  node tests/lang.js
const fs = require('fs'), path = require('path'), J = path.join(__dirname, '../js');
const FILES = ['ui', 'pltview', 'opview', 'op', 'op_cmd', 'op_ask', 'op_fight', 'op_ai', 'op_polunino', 'op_velikiye', 'paper', 'game', 'airview', 'armory', 'armor', 'data', 'sim', 'cqb', 'push', 'ride', 'air', 'ai', 'range', 'order', 'platoon', 'defend', 'obs', 'world', 'map'].filter(f => fs.existsSync(path.join(J, f + '.js')));
const K = /[가-힣]/, need = new Map(), miss = f => k => need.has(k) || need.set(k, f);
const text = (t, add) => { if (!K.test(t)) return; const k = /^([\s·]*)([^]*?)(\s*)$/.exec(t)[2]; if (/^\d+년 \d+월 \d+일$/.test(k)) return; const id = []; add(k.replace(/\{(\d+)\}/g, (_, n) => { let i = id.indexOf(n); if (i < 0) i = id.push(n) - 1; return `{${i}}`; })); };
const html = (s, add) => s.split(/(<(?!\/?b>|br>)[^>]*>)/).forEach((p, i) => { if (i % 2) p.replace(/(title|aria-label)="([^"{]+)"/g, (_, n, v) => text(v, add)); else text(p, add); });
// 템플릿 하나를 읽어 [끝 위치, 글 조각들, 안쪽 코드들] 을 낸다
const tpl = (s, i) => { const part = ['']; const code = []; for (i++; s[i] !== '`'; i++) { if (s[i] === '\\') part[part.length - 1] += s[++i]; else if (s[i] === '$' && s[i + 1] === '{') { const a = i += 2; for (let d = 1; ; i++) { if (s[i] === '`') i = tpl(s, i)[0]; else if (s[i] === "'") { while (s[++i] !== "'") if (s[i] === '\\') i++; } else if (s[i] === '{') d++; else if (s[i] === '}' && !--d) break; } code.push(s.slice(a, i)); part.push(''); } else part[part.length - 1] += s[i]; } return [i, part, code]; };
const D = {}; global.LANGS = D; for (const l of ['en', 'ru', 'zh', 'ja']) new Function('LANGS', fs.readFileSync(path.join(J, `l_${l}.js`), 'utf8'))(D);
for (const f of FILES) { const s = fs.readFileSync(path.join(J, f + '.js'), 'utf8'), add = miss(f); let m;
  const a = /\bTR\('((?:[^'\\]|\\.)*)'\)/g; while (m = a.exec(s)) html(m[1].replace(/\\(.)/g, '$1'), add);
  const b = /\bTR`/g; while (m = b.exec(s)) html(tpl(s, m.index + 2)[1].reduce((q, t, i) => q + `{${i - 1}}` + t), add); }
let bad = 0; for (const [k, f] of need) { const no = Object.keys(D).filter(l => D[l][k] === undefined); if (no.length) { bad++; console.log(`없음 ${no.join(' ')} | ${f} | ${k}`); } }
for (const l in D) for (const k in D[l]) for (const n of k.match(/\{\d+\}/g) || []) if (!D[l][k].includes(n)) { bad++; console.log(`값 빠짐 ${l} ${n} | ${k}`); }
console.log(bad ? `문제 ${bad}` : `OK   문구 ${need.size}개가 네 언어에 모두 있다`); process.exit(bad ? 1 : 0);
