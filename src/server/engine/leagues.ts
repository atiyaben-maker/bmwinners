// The seven leagues that appear on Winner 16 forms, and the Hebrew (Winner) → English (football-data.co.uk)
// team-name map. A name that is not in the map stays unresolved: the market layer still works
// (it is keyed by the BetRadar id), only the Dixon–Coles layer is skipped for that match.

export interface League {
  code: string; // our leagues.code
  winnerLabels: string[]; // league label as written on winner.co.il
  fd?: string; // football-data.co.uk division code
}

export const LEAGUES: League[] = [
  { code: 'IL1', winnerLabels: ['ליגת Winner', 'ליגת העל'] },
  { code: 'IL2', winnerLabels: ['ליגה לאומית'] },
  { code: 'EPL', winnerLabels: ['פרמייר ליג', 'אנגלית ראשונה'], fd: 'E0' },
  { code: 'ESP', winnerLabels: ['ספרדית ראשונה'], fd: 'SP1' },
  { code: 'ITA', winnerLabels: ['איטלקית ראשונה'], fd: 'I1' },
  { code: 'GER', winnerLabels: ['גרמנית ראשונה'], fd: 'D1' },
  { code: 'FRA', winnerLabels: ['צרפתית ראשונה'], fd: 'F1' },
];

export function leagueByLabel(label: string): League | null {
  const l = label.trim();
  return LEAGUES.find((x) => x.winnerLabels.includes(l)) ?? null;
}

// Hebrew spellings as used by winner.co.il (checked against the Winner line on 18.12.2026 for the teams
// listed there), mapped to football-data.co.uk names. Several spellings may map to the same team.
const NAMES: Record<string, Record<string, string>> = {
  E0: {
    'ארסנל': 'Arsenal', 'אסטון וילה': 'Aston Villa', "בורנמות'": 'Bournemouth', 'בורנמות': 'Bournemouth',
    'ברנטפורד': 'Brentford', 'ברייטון': 'Brighton', "צ'לסי": 'Chelsea', 'קובנטרי': 'Coventry',
    'קריסטל פאלאס': 'Crystal Palace', 'אברטון': 'Everton', 'פולהאם': 'Fulham', 'האל': 'Hull', 'האל סיטי': 'Hull',
    "איפסוויץ'": 'Ipswich', 'איפסוויץ': 'Ipswich', 'לידס': 'Leeds', 'ליברפול': 'Liverpool',
    "מנצ'סטר סיטי": 'Man City', "מנצ'סטר יונייטד": 'Man United', 'ניוקאסל': 'Newcastle',
    'נוטינגהאם פורסט': "Nott'm Forest", 'סנדרלנד': 'Sunderland', 'טוטנהאם': 'Tottenham',
    'ברנלי': 'Burnley', 'ווסטהאם': 'West Ham', 'וסטהאם': 'West Ham', 'וולבס': 'Wolves', 'וולברהמפטון': 'Wolves',
  },
  SP1: {
    'אלאבס': 'Alaves', 'אתלטיק בילבאו': 'Ath Bilbao', 'אתלטיקו מדריד': 'Ath Madrid', 'ברצלונה': 'Barcelona',
    'ריאל בטיס': 'Betis', 'בטיס': 'Betis', 'סלטה ויגו': 'Celta', "אלצ'ה": 'Elche', 'אספניול': 'Espanol',
    'חטאפה': 'Getafe', 'דפורטיבו לה קורוניה': 'La Coruna', 'לבאנטה': 'Levante', 'מלאגה': 'Malaga',
    'אוסאסונה': 'Osasuna', 'ריאל מדריד': 'Real Madrid', 'ראסינג דה סנטנדר': 'Santander', 'ראסינג סנטנדר': 'Santander',
    'סביליה': 'Sevilla', 'ריאל סוסיאדד': 'Sociedad', 'ולנסיה': 'Valencia', 'ראיו וייקאנו': 'Vallecano',
    'ויאריאל': 'Villarreal', "ג'ירונה": 'Girona', 'מיורקה': 'Mallorca', 'ריאל אוביידו': 'Oviedo', 'אוביידו': 'Oviedo',
  },
  I1: {
    'אטאלנטה': 'Atalanta', 'בולוניה': 'Bologna', 'קליארי': 'Cagliari', 'קומו': 'Como', 'פיורנטינה': 'Fiorentina',
    'פרוסינונה': 'Frosinone', 'גנואה': 'Genoa', 'אינטר': 'Inter', 'יובנטוס': 'Juventus', 'לאציו': 'Lazio',
    "לצ'ה": 'Lecce', 'מילאן': 'Milan', 'מונזה': 'Monza', 'נאפולי': 'Napoli', 'פארמה': 'Parma', 'רומא': 'Roma',
    'ססואולו': 'Sassuolo', 'טורינו': 'Torino', 'אודינזה': 'Udinese', 'ונציה': 'Venezia', 'קרמונזה': 'Cremonese',
    'פיזה': 'Pisa', 'ורונה': 'Verona', 'הלאס ורונה': 'Verona',
  },
  D1: {
    'אוגסבורג': 'Augsburg', 'ביירן מינכן': 'Bayern Munich', 'בורוסיה דורטמונד': 'Dortmund',
    'איינטרכט פרנקפורט': 'Ein Frankfurt', 'אלברסברג': 'Elversberg', 'פ.צ. קלן': 'FC Koln', 'קלן': 'FC Koln',
    'פרייבורג': 'Freiburg', 'המבורג': 'Hamburg', 'הופנהיים': 'Hoffenheim', 'באייר לברקוזן': 'Leverkusen',
    'לברקוזן': 'Leverkusen', 'בורוסיה מינשנגלדבאך': "M'gladbach", 'מיינץ': 'Mainz', 'פאדרבורן': 'Paderborn',
    'לייפציג': 'RB Leipzig', 'שאלקה 04': 'Schalke 04', 'שאלקה': 'Schalke 04', 'שטוטגרט': 'Stuttgart',
    'אוניון ברלין': 'Union Berlin', 'ורדר ברמן': 'Werder Bremen', 'היידנהיים': 'Heidenheim',
    'סנט פאולי': 'St Pauli', 'וולפסבורג': 'Wolfsburg',
  },
  F1: {
    "אנז'ה": 'Angers', 'אוקסר': 'Auxerre', 'ברסט': 'Brest', 'לה האבר': 'Le Havre', 'לה מאן': 'Le Mans',
    'לאנס': 'Lens', 'ליל': 'Lille', 'לוריאן': 'Lorient', 'ליון': 'Lyon', 'מרסיי': 'Marseille', 'מונאקו': 'Monaco',
    'ניס': 'Nice', 'פריז FC': 'Paris FC', "פריז סן ז'רמן": 'Paris SG', 'פ.ס.ז': 'Paris SG', 'רן': 'Rennes',
    'שטרסבורג': 'Strasbourg', 'טולוז': 'Toulouse', 'טרואה': 'Troyes', 'מץ': 'Metz', 'נאנט': 'Nantes',
  },
};

const clean = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();

export function englishName(fd: string | undefined, hebrew: string): string | null {
  if (!fd) return null;
  return NAMES[fd]?.[clean(hebrew)] ?? null;
}

/** Hebrew spelling for a football-data name (first spelling in the dictionary), or the English name as is. */
export function hebrewName(fd: string, english: string): string {
  return Object.entries(NAMES[fd] ?? {}).find(([, en]) => en === english)?.[0] ?? english;
}

/** Splits a Winner event description "A - B" into home/away names. */
export function splitDesc(desc: string): [string, string] | null {
  const parts = clean(desc).split(' - ');
  return parts.length === 2 ? [parts[0].trim(), parts[1].trim()] : null;
}

export { clean as cleanText };
