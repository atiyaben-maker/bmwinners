// Open Winner 16 form (parsed from the page text) → appended to window.name
const T = (document.querySelector('main') || document.body).innerText;
const draw = Number((T.match(/מחזור\s+(\d{6})/) || [])[1]);
const cm = T.match(/מועד סגירה:\s*(\d{1,2}):(\d{2})\s+(\d{2})\.(\d{2})\.(\d{4})/);
const close = cm ? `${cm[5]}-${cm[4]}-${cm[3]}T${cm[1].padStart(2, '0')}:${cm[2]}:00` : null;
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const re = /(?:^|\n)(\d{1,2})\n+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת), (\d{1,2}):?(\d{2})\n+([^\n]+)\n+([^\n]+?)\s*-\s*\n+([^\n]+)/g;
const rows = [];
let m;
const cd = close ? new Date(close.slice(0, 10) + 'T00:00:00Z') : null;
while ((m = re.exec(T))) {
  let date = null;
  if (cd) {
    const d = new Date(cd);
    while (d.getUTCDay() !== DAYS.indexOf(m[2])) d.setUTCDate(d.getUTCDate() + 1);
    date = d.toISOString().slice(0, 10);
  }
  rows.push({ rowNumber: Number(m[1]), eventStartTime: date ? `${date}T${m[3].padStart(2, '0')}:${m[4]}:00` : '', league: m[5].trim(), teamA: m[6].trim(), teamB: m[7].trim() });
}
const p = window.name.startsWith('BMW_SYNC:') ? JSON.parse(window.name.slice(9)) : {};
if (draw && close && rows.length === 16) p.draws = [{ gameType: 96, drawNumber: draw, closeDateTime: close, rows }];
window.name = 'BMW_SYNC:' + JSON.stringify(p);
['form', draw, close, rows.length];
