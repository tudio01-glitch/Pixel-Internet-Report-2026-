/**
 * Findings data — דוח האינטרנט 2026.
 *
 * PLACEHOLDER CONTENT, carried over from source B. The product team edits this
 * file; keep the shape.
 *
 *   color   'sky' | 'blue' | 'pink' — one accent per view (css/tokens.css)
 *   icons   basenames in /assets/icons. TWO OR THREE per point, most important
 *           first: mobile shows the first two, desktop all three (brief §5).
 *           They are drawn into the pixel field and pixelate with it.
 *   swoosh  basename in /assets/swoosh — one stroke from the supplied library,
 *           varied per point so no two neighbouring beats repeat a silhouette.
 */
export const FINDINGS = [
  {
    id: 'speed',
    word: 'מהירות',
    title: 'מהירות הגלישה הממוצעת בישראל',
    stat: '892',
    unit: 'Mbps',
    desc: 'מהירות ההורדה הממוצעת בבתים בישראל יותר מהכפילה את עצמה בתוך שלוש שנים, עם קפיצה חדה במעבר לחבילות סיבים.',
    icons: ['search', 'wifi', 'settings'],
    swoosh: 'brush-03',
    color: 'sky',
    category: 'תשתית',
  },
  {
    id: 'fiber',
    word: 'סיבים',
    title: 'כיסוי סיבים אופטיים ארצי',
    stat: '87',
    unit: '%',
    desc: 'פריסת הסיבים של בזק מגיעה כמעט לכל בית בישראל — 87% ממשקי הבית יכולים להתחבר לסיב אופטי כבר היום.',
    icons: ['settings', 'wifi', 'home'],
    swoosh: 'brush-11',
    color: 'blue',
    category: 'תשתית',
  },
  {
    id: 'streaming',
    word: 'סטרימינג',
    title: 'שעות צפייה בסטרימינג ביום',
    stat: '4.2',
    unit: 'שעות',
    desc: 'משק בית ישראלי ממוצע צורך 4.2 שעות של וידאו בסטרימינג מדי יום — עלייה של 18% לעומת השנה שעברה.',
    icons: ['hearts', 'chat', 'wifi'],
    swoosh: 'curl-03',
    color: 'pink',
    category: 'תוכן',
  },
  {
    id: 'gaming',
    word: 'גיימינג',
    title: 'משחקים ברשת מדי שבוע',
    stat: '31',
    unit: '%',
    desc: 'כמעט שליש מהגולשים בישראל משחקים ברשת לפחות פעם בשבוע, והשהיה (Ping) הפכה לשיקול מרכזי בבחירת ספק.',
    icons: ['chat', 'hearts', 'ai'],
    swoosh: 'brush-18',
    color: 'sky',
    category: 'פנאי',
  },
  {
    id: 'cloud',
    word: 'ענן',
    title: 'קבצים שנשמרים בענן',
    stat: '2.6',
    unit: 'מיליון TB',
    desc: 'נפח האחסון בענן של משתמשים פרטיים בישראל חצה את רף 2.6 מיליון טרה-בייט — פי שלושה מאשר לפני חמש שנים.',
    icons: ['folder', 'ai', 'settings'],
    swoosh: 'brush-16',
    color: 'blue',
    category: 'דיגיטל',
  },
  {
    id: 'security',
    word: 'אבטחה',
    title: 'בתים עם הגנת סייבר פעילה',
    stat: '68',
    unit: '%',
    desc: 'יותר משני שלישים ממשקי הבית מפעילים שכבת הגנה ברמת הרשת הביתית, לצד עלייה במודעות לניסיונות דיוג.',
    icons: ['shield', 'settings', 'home'],
    swoosh: 'curl-08',
    color: 'sky',
    category: 'בטיחות',
  },
  {
    id: 'wifi',
    word: 'רשת ביתית',
    title: 'מכשירים מחוברים ל-Wi-Fi הביתי',
    stat: '23',
    unit: 'מכשירים',
    desc: 'הרשת הביתית הממוצעת מחזיקה 23 מכשירים מחוברים בו-זמנית — מסכים, חיישנים, רמקולים ושואבי אבק חכמים.',
    icons: ['wifi', 'home', 'settings'],
    swoosh: 'brush-13',
    color: 'blue',
    category: 'בית',
  },
  {
    id: 'smarthome',
    word: 'בית חכם',
    title: 'משקי בית עם רכיב בית חכם',
    stat: '54',
    unit: '%',
    desc: 'יותר ממחצית מהבתים בישראל כוללים לפחות רכיב בית חכם אחד, והתאורה החכמה מובילה את הרשימה.',
    icons: ['home', 'wifi', 'calendar'],
    swoosh: 'brush-02',
    color: 'sky',
    category: 'בית',
  },
  {
    id: 'work',
    word: 'עבודה',
    title: 'עובדים במודל היברידי',
    stat: '43',
    unit: '%',
    desc: 'העבודה ההיברידית התייצבה: 43% מהעובדים בישראל עובדים מהבית לפחות יומיים בשבוע, ושיחות הווידאו בשיא.',
    icons: ['calendar', 'chat', 'folder'],
    swoosh: 'curl-02',
    color: 'sky',
    category: 'קריירה',
  },
  {
    id: 'ai',
    word: 'בינה',
    title: 'שימוש יומי בכלי בינה מלאכותית',
    stat: '58',
    unit: '%',
    desc: 'כלי הבינה המלאכותית נכנסו לשגרה: 58% מהגולשים משתמשים בהם מדי יום — לחיפוש, ללימודים ולעבודה.',
    icons: ['ai', 'search', 'chat'],
    swoosh: 'brush-23',
    color: 'blue',
    category: 'דיגיטל',
  },
];

/** Hero copy. The H1 is one string in the DOM; the canvas sets it on two lines. */
export const COPY = {
  title: 'דוח האינטרנט 2026',
  titleLines: ['דוח האינטרנט', '2026'],
  subtitle: 'איך ישראל גולשת, צופה, משחקת ועובדת — כל המספרים של השנה, בגלילה אחת.',
  /** The hero glyph: one stroke from the supplied library (merge plan §1.4). */
  heroSwoosh: 'streak-03',
  reportYear: '2026',
};
