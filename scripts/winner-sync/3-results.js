// Verified Winner 16 results (the official mark is the cell whose parent has class "yellow")
const leaves = [...document.querySelectorAll('main *')].filter((e) => e.children.length === 0 && e.textContent.trim());
let game = null, draw = null, row = null, td = [];
const results = [], prizes = [];
const flushPrizes = () => { for (let i = 0; i + 3 < td.length; i += 4) { const n = (x) => Number(String(x).replace(/,/g, '')); prizes.push({ drawNumber: draw, hits: n(td[i]), winners: n(td[i + 1]), amount: n(td[i + 2]), total: n(td[i + 3]) }); } td = []; };
for (const e of leaves) {
  const t = e.textContent.trim();
  const pc = e.parentElement?.className || '';
  if (/^(Winner 16|עולמי Winner|מחצית Winner|Winner 16 מחצית|מיליונר Winner|Winner Big)$/.test(t)) { if (game === 'Winner 16' && draw) flushPrizes(); game = t; draw = null; td = []; continue; }
  const dm = t.match(/מחזור\s+(\d{6})/);
  if (dm) { draw = Number(dm[1]); continue; }
  if (game !== 'Winner 16' || !draw) continue;
  if (pc.includes('toto-texts') && /^\d{1,2}$/.test(t)) { row = Number(t); continue; }
  if (row && /^(1|X|2)$/.test(t) && /\byellow\b/.test(pc)) { results.push({ drawNumber: draw, rowNumber: row, result: t }); row = null; continue; }
  if (e.tagName === 'TD') td.push(t);
}
if (game === 'Winner 16' && draw) flushPrizes();
const p = window.name.startsWith('BMW_SYNC:') ? JSON.parse(window.name.slice(9)) : {};
p.results = results;
p.prizes = prizes.filter((z) => z.hits >= 12 && z.hits <= 16);
window.name = 'BMW_SYNC:' + JSON.stringify(p);
['results', results.length, 'prizes', p.prizes.length];
