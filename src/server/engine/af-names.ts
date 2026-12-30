// Winner / football-data team names → API-Football team ids (taken from the imported team list, 30.12.2026).

export const FD_TO_AF: Record<string, number> = {
  Arsenal: 42, 'Aston Villa': 66, Bournemouth: 35, Brentford: 55, Brighton: 51, Chelsea: 49, Coventry: 1346, 'Crystal Palace': 52,
  Everton: 45, Fulham: 36, Hull: 64, Ipswich: 57, Leeds: 63, Liverpool: 40, 'Man City': 50, 'Man United': 33, Newcastle: 34,
  "Nott'm Forest": 65, Sunderland: 746, Tottenham: 47, Burnley: 44, 'West Ham': 48, Wolves: 39,
  Alaves: 542, 'Ath Bilbao': 531, 'Ath Madrid': 530, Barcelona: 529, Betis: 543, Celta: 538, 'La Coruna': 544, Elche: 797,
  Espanol: 540, Getafe: 546, Levante: 539, Malaga: 535, Osasuna: 727, Santander: 4665, Vallecano: 728, 'Real Madrid': 541,
  Sociedad: 548, Sevilla: 536, Valencia: 532, Villarreal: 533, Girona: 547, Mallorca: 798, Oviedo: 718,
  Milan: 489, Roma: 497, Atalanta: 499, Bologna: 500, Cagliari: 490, Como: 895, Fiorentina: 502, Frosinone: 512, Genoa: 495,
  Inter: 505, Juventus: 496, Lazio: 487, Lecce: 867, Monza: 1579, Napoli: 492, Parma: 523, Sassuolo: 488, Torino: 503,
  Udinese: 494, Venezia: 517, Cremonese: 520, Pisa: 801, Verona: 504,
  'FC Koln': 192, Hoffenheim: 167, Leverkusen: 168, 'Bayern Munich': 157, Dortmund: 165, "M'gladbach": 163, 'Ein Frankfurt': 169,
  Augsburg: 170, 'Schalke 04': 174, Mainz: 164, Hamburg: 175, 'RB Leipzig': 173, Freiburg: 160, Paderborn: 185, Elversberg: 1660,
  'Union Berlin': 182, Stuttgart: 172, 'Werder Bremen': 162, Heidenheim: 180, 'St Pauli': 186, Wolfsburg: 161,
  Angers: 77, Auxerre: 108, Troyes: 110, 'Le Havre': 111, 'Le Mans': 1298, Lens: 116, Lille: 79, Lorient: 97, Lyon: 80,
  Marseille: 81, Monaco: 91, Nice: 84, 'Paris FC': 114, 'Paris SG': 85, Rennes: 94, Brest: 106, Strasbourg: 95, Toulouse: 96,
  Metz: 112, Nantes: 83,
};

export const IL_TO_AF: Record<string, number> = {
  'בית"ר ירושלים': 657, 'בני סכנין': 4481, 'הפועל באר שבע': 563, 'הפועל ב"ש': 563, 'הפועל חיפה': 2253, 'הפועל ירושלים': 4486,
  'הפועל פתח תקוה': 4488, 'הפועל רמת גן': 4489, 'הפועל תל אביב': 4501, 'הפועל ת"א': 4501, 'מכבי חיפה': 4195, 'מכבי נתניה': 4505,
  'מכבי פתח תקוה': 4495, 'מכבי תל אביב': 604, 'מכבי ת"א': 604, 'עירוני טבריה': 6181, 'עירוני קרית שמונה': 4510,
  'בני יהודה ת"א': 4508, 'בני יהודה': 4508, 'הפועל כפר סבא': 4497, 'הפועל כפר שלם': 6160, 'הפועל עכו': 4482, 'הפועל עפולה': 4483,
  'הפועל ראשון לציון': 4491, 'הפועל רעננה': 4509, 'מ.ס כפר קאסם': 4493, 'מ.ס. כפר קאסם': 4493, 'מ.ס. אשדוד': 4507,
  'מ.ס. קרית ים': 20105, 'מכבי אחי נצרת': 4494, 'מכבי בני ריינה': 6186, 'מכבי הרצליה': 4503, 'מכבי קביליו יפו': 6192,
  'עירוני מודיעין': 6179, 'עירוני קרית גת': 6194,
};

/** API-Football league ids of the Israeli leagues, by our league code. */
export const IL_AF_LEAGUE: Record<string, number> = { IL1: 383, IL2: 382 };
