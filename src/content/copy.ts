/**
 * Every Hebrew string of the site, word for word from docs/COPY.md (draft 2). The manager owns the
 * copy: change docs/COPY.md first, then this file. tests/unit/copy.test.ts keeps the two in step.
 */
export const copy = {
  meta: {
    title: 'המגולגלות של עמית | מגולגלות שוקולד במילוי קרם קינדר',
    description:
      'מגולגלות שוקולד במילוי קרם קינדר, בעבודת יד מהמטבח הביתי. מטבח כשר, כל חומרי הגלם בהשגחת בד״ץ, חלב ישראל. מזמינים בוואטסאפ.',
  },
  nav: {
    brand: 'המגולגלות של עמית',
    skipLink: 'דילוג לתוכן הראשי',
    /** The menu's hidden name. */
    menuLabel: 'ניווט ראשי',
    /** `target` is the id of the section the link scrolls to. */
    links: [
      { label: 'איך זה נעשה', target: 'process' },
      { label: 'כשרות והיגיינה', target: 'trust' },
      { label: 'ליד הקפה', target: 'coffee' },
    ],
    cta: 'להזמנה בוואטסאפ',
  },
  whatsapp: {
    /** 055-6644586 in wa.me form (DECISIONS D7). */
    number: '972556644586',
    message: 'היי עמית, אשמח להזמין מגולגלות',
    actionBar: 'להזמנה בוואטסאפ',
    /** Follows the visible label in every CTA's accessible name. */
    newWindow: ' (נפתח בחלון חדש)',
  },
  hero: {
    h1: 'המגולגלות של עמית',
    lead: 'מגולגלות שוקולד במילוי קרם קינדר. בעבודת יד, מהמטבח הביתי.',
    facts: 'מטבח כשר · כל חומרי הגלם בהשגחת בד״ץ · חלב ישראל',
    cta: 'להזמנה בוואטסאפ',
    secondary: 'איך זה נעשה',
    motionPause: 'השהיית האנימציה',
    motionPlay: 'הפעלת האנימציה',
  },
  process: {
    title: 'ככה מגלגלים מגולגלת',
    steps: [
      { title: 'עלה בצק שוקולד', text: 'מרדדים בצק שוקולד כהה לעלה דק ואחיד.' },
      { title: 'שכבה של קרם קינדר', text: 'מורחים את הקרם בשכבה אחידה, מקצה לקצה.' },
      { title: 'מגלגלים ופורסים', text: 'מהדקים לגליל ופורסים. בכל פרוסה מחכה ספירלה.' },
    ],
  },
  trust: {
    title: 'ביתי, מוקפד, כשר',
    lead: 'הכנה ביתית תוך הקפדה על היגיינה.',
    items: ['מטבח כשר', 'כל חומרי הגלם בהשגחת בד״ץ', 'חלב ישראל'],
  },
  coffee: {
    title: 'בול ליד הקפה',
    text: 'אחת עם הקפה, ועוד אחת לדרך.',
  },
  boxes: {
    title: 'ארוזות ומחכות לכם',
    text: 'בקופסה שקופה וסגורה, עם מדבקת Hand Made.',
    /** The Latin run inside `text`, rendered in an ltr island. */
    latin: 'Hand Made',
  },
  closing: {
    title: 'מתחשק לכם?',
    text: 'שולחים הודעה בוואטסאפ, ונסגור את הפרטים.',
    cta: 'שלחו הודעה בוואטסאפ',
    phone: '055-6644586',
  },
  footer: {
    line: 'המגולגלות של עמית · הכנה ביתית · מטבח כשר',
  },
  notFound: {
    title: 'הדף הזה התגלגל למקום אחר',
    home: 'חזרה לדף הבית',
  },
  alts: {
    process: 'קרם קינדר נמרח על עלה של בצק שוקולד',
    processSlice: 'מגולגלת שוקולד חתוכה לפרוסות על קרש חיתוך',
    coffee: 'שתי פרוסות מגולגלת על צלחת קטנה ליד כוס קפה',
    rolls: 'פרוסות מגולגלת שוקולד עם ספירלות של קרם קינדר',
    singleBox: 'פרוסות מגולגלת בקופסה שקופה עם מדבקת Hand Made',
    slice: 'פרוסת מגולגלת שוקולד עם ספירלה של קרם קינדר',
  },
} as const;
