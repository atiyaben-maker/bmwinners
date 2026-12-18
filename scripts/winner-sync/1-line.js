// Winner Line → window.name (re-reads the line file the page itself just loaded)
const ent = performance.getEntriesByType('resource').filter((x) => /GetCMobileLine/.test(x.name)).pop();
const L = ['ליגת Winner', 'ליגה לאומית', 'פרמייר ליג', 'ספרדית ראשונה', 'איטלקית ראשונה', 'גרמנית ראשונה', 'צרפתית ראשונה'];
let line = [];
if (ent) {
  const j = await (await fetch(ent.name, { credentials: 'include' })).json();
  line = j.markets
    .filter((m) => m.sId === 240 && L.includes(m.league) && /1X2/.test(m.mp) && /תוצאת סיום/.test(m.mp) && m.outcomes?.length === 3 && !m.isLive)
    .map((m) => {
      const d = String(m.e_date), h = String(m.m_hour).padStart(4, '0');
      return { brid: m.brid, league: m.league, desc: m.desc, start: `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}T${h.slice(0, 2)}:${h.slice(2)}:00`, prices: m.outcomes.map((o) => o.price) };
    });
}
window.name = 'BMW_SYNC:' + JSON.stringify({ line });
['line markets', line.length];
