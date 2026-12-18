# Winner sync (runs in a real browser)

winner.co.il blocks server requests (Imperva). The data is read in a signed-in Chrome on the owner's
computer and posted to `POST /api/ingest/winner` on bmwinners.com (same-origin, session-authenticated).
All steps run in ONE tab; the payload travels between pages in `window.name`.

1. Open `https://www.winner.co.il/משחקים/ווינר-ליין`, wait ~9 s, run `1-line.js` (Winner Line 1X2 prices
   for the seven form leagues, football only).
2. In the same tab open `https://www.winner.co.il/משחקים/ווינר-16`, wait ~6 s, run `2-form.js`
   (the open Winner 16 form, parsed from the page).
3. In the same tab open `https://www.winner.co.il/תוצאות/טוטו`, wait ~6 s, run `3-results.js`
   (verified Winner 16 results).
4. In the same tab open `https://bmwinners.com/learning`, run `4-post.js`; it returns the server summary.
