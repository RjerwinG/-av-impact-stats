const ROOTS = [
  "damn",
  "hell",
  "ass",
  "shit",
  "fuck",
  "bitch",
  "crap",
  "bastard",
  "piss",
  "dick",
  "cock",
  "cunt",
  "slut",
  "whore",
  "tit",
  "asshole",
  "bullshit",
  "goddamn",
  "motherfucker",
  "jackass",
  "dipshit",
  "dammit",
];

const EXTRAS = [
  "tits",
  "shitting",
  "shitted",
  "shitty",
  "fucker",
  "fuckers",
  "crappy",
  "goddammit",
  "goddamnit",
  "damnit",
  "motherfucking",
  "motherfuckers",
];

function inflect(root: string): string[] {
  const words = new Set<string>([root]);
  if (/(?:s|x|z|ch|sh)$/.test(root)) words.add(root + "es");
  else words.add(root + "s");
  if (root.endsWith("e")) {
    words.add(root + "d");
    words.add(root.slice(0, -1) + "ing");
  } else {
    words.add(root + "ed");
    words.add(root + "ing");
  }
  return [...words];
}

const SWEAR_WORDS = new Set<string>([...ROOTS.flatMap(inflect), ...EXTRAS]);

const TOKEN = /[A-Za-z*][A-Za-z*']*/g;

function isSwear(token: string): boolean {
  if (/[A-Za-z]\*+/.test(token)) return true;
  const key = token.toLowerCase().replace(/'/g, "");
  return SWEAR_WORDS.has(key);
}

export function scanSwears(text: string): { text: string; count: number } {
  let count = 0;
  const cleaned = text.replace(TOKEN, (token) => {
    if (!isSwear(token)) return token;
    count += 1;
    return " ";
  });
  return { text: cleaned, count };
}

export function countSwears(text: string): number {
  return scanSwears(text).count;
}

export function withoutSwears(text: string): string {
  return scanSwears(text).text;
}
