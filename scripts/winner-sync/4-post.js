// On bmwinners.com (signed in): post the collected payload, clear it, return the server summary
const s = window.name;
if (!s.startsWith('BMW_SYNC:')) 'no payload in this tab';
else {
  window.name = '';
  const r = await fetch('/api/ingest/winner', { method: 'POST', headers: { 'content-type': 'application/json' }, body: s.slice(9) });
  [r.status, (await r.text()).slice(0, 1500)];
}
