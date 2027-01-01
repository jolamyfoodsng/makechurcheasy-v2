/**
 * frenchReferences.ts — Reads Bible references spoken in French.
 *
 * Turns "Ouvrons nos Bibles dans Jean chapitre trois verset seize" into "John chapter 3 verse 16", which
 * the English parser (scriptureParser.ts) already understands. Only the reference is passed on, never the
 * rest of the sentence: the English parser reads "le", "la", "de" and "est" as short names of books, so
 * "le 3 janvier" would open Leviticus 3.
 *
 * Used only when the church chose "English and French" (see speechLanguage.ts). Pure, no AI, well under 1ms.
 */

/** French names, without accents. Names that are the same in English are listed too, for French sentences. */
const BOOKS: Record<string, string[]> = {
  Genesis: ["genese"], Exodus: ["exode"], Leviticus: ["levitique"], Numbers: ["nombres"],
  Deuteronomy: ["deuteronome"], Joshua: ["josue"], Judges: ["juges"], Ruth: ["ruth"],
  Ezra: ["esdras"], Nehemiah: ["nehemie"], Esther: ["esther"], Job: ["job"],
  Psalms: ["psaume", "psaumes"], Proverbs: ["proverbes", "proverbe"], Ecclesiastes: ["ecclesiaste", "qohelet"],
  "Song of Solomon": ["cantique des cantiques", "cantiques des cantiques", "cantique", "cantiques"],
  Isaiah: ["esaie", "isaie"], Jeremiah: ["jeremie"], Lamentations: ["lamentations"], Ezekiel: ["ezechiel"],
  Daniel: ["daniel"], Hosea: ["osee"], Joel: ["joel"], Amos: ["amos"], Obadiah: ["abdias"], Jonah: ["jonas"],
  Micah: ["michee"], Nahum: ["nahum"], Habakkuk: ["habacuc", "habaquq"], Zephaniah: ["sophonie"], Haggai: ["aggee"],
  Zechariah: ["zacharie"], Malachi: ["malachie"],
  Matthew: ["matthieu", "mathieu"], Mark: ["marc"], Luke: ["luc"], John: ["jean"],
  Acts: ["actes des apotres", "actes"], Romans: ["romains", "romain"], Galatians: ["galates", "galate"],
  Ephesians: ["ephesiens", "ephesien"], Philippians: ["philippiens", "philippien"], Colossians: ["colossiens", "colossien"],
  Titus: ["tite"], Philemon: ["philemon"], Hebrews: ["hebreux", "hebreu"], James: ["jacques"], Jude: ["jude"],
  Revelation: ["apocalypse"],
};

const NUMBERED_BOOKS: Record<string, string> = {
  samuel: "Samuel", rois: "Kings", roi: "Kings", chroniques: "Chronicles", chronique: "Chronicles",
  corinthiens: "Corinthians", corinthien: "Corinthians", thessaloniciens: "Thessalonians", thessalonicien: "Thessalonians",
  timothee: "Timothy", pierre: "Peter", jean: "John",
};

const BOOK_ORDINALS: Record<string, string> = {
  "1": "1", "1er": "1", "1ere": "1", "1re": "1", i: "1", un: "1", une: "1", premier: "1", premiere: "1", premiers: "1",
  "2": "2", "2e": "2", "2eme": "2", "2nd": "2", "2nde": "2", ii: "2", deux: "2", deuxieme: "2", second: "2", seconde: "2",
  "3": "3", "3e": "3", "3eme": "3", iii: "3", trois: "3", troisieme: "3",
};

const CHAPTER_ORDINALS: Record<string, number> = {
  premier: 1, deuxieme: 2, second: 2, troisieme: 3, quatrieme: 4, cinquieme: 5,
  sixieme: 6, septieme: 7, huitieme: 8, neuvieme: 9, dixieme: 10,
};

const UNITS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
};
const TEENS: Record<string, number> = { dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16 };
const TENS: Record<string, number> = {
  vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
  septante: 70, huitante: 80, octante: 80, nonante: 90,
};

/** Words that may stand between the parts of one reference: "Jean, au chapitre 3, à partir du verset 16". */
const GLUE = new Set([
  ",", ":", "de", "du", "des", "d", "la", "le", "les", "l", "a", "au", "aux", "dans", "en", "et", "selon", "saint",
  "livre", "evangile", "epitre", "lettre", "apotre", "paul", "partir", "depuis", "lisons", "lire",
]);
const ORDINAL_GLUE = new Set(["livre", "epitre", "lettre", "de", "des", "du", "d", "a", "au", "aux", "la", "le", "les", "l", "saint", "apotre", "paul"]);
/** Books that only exist with a number in front. Without it, the reference cannot be placed. */
const NEEDS_NUMBER = /^(?:corinthiens?|thessaloniciens?|timothee|chroniques?)$/;

/** A sentence that only names a book ("Ouvrons nos Bibles dans Jean") sets the book for the next words. */
const BOOK_LEAD_IN = new Set([
  ...GLUE, ".", "ouvrons", "ouvrez", "ouvre", "ouvrir", "prenons", "prenez", "allons", "allez", "tournons", "tournez", "lisez",
  "nos", "vos", "bible", "bibles", "maintenant", "ensemble", "nous", "avec", "moi", "alors", "s", "il", "vous", "plait",
]);

/** Words heard before "verset 5" when the preacher stays in the same book: "regardez ce que Paul dit au verset 5". */
const STAYING_WORDS = new Set([
  "continuons", "continuez", "continue", "regardons", "regardez", "regarde", "voyons", "voyez", "passons", "passez", "reprenons",
  "revenons", "retournons", "retournez", "descendons", "montons", "ecoutez", "ecoutons", "suivez", "notez", "voici", "voila",
  "passage", "texte", "suite", "meme", "parole", "ecriture", "ecritures", "ici", "puis", "ensuite", "apres", "avant", "encore",
  "aussi", "oui", "amen", "alleluia", "ok", "jusqu", "jusque", "on", "y", "va", "vais", "peut", "pouvez", "lit",
  "ecrit", "parle", "declare", "jesus", "christ", "paul", "pierre", "moise", "david", "chapitre", "chapitres", "verset", "versets",
  "premier", "premiere", "dernier", "debut", "fin", "eglise", "freres", "soeurs", "mes", "c", "n", "qu", "si", "quand",
]);

const CORRECTION = /\b(?:pardon|excusez moi|desolee?|je veux dire|je voulais dire|ou plutot|plutot)\b/;

/** Everyday French words that are not also everyday English words. */
const FRENCH_WORDS = new Set([
  "le", "la", "les", "des", "du", "est", "et", "dans", "nous", "vous", "que", "qui", "une", "avec", "pour", "pas", "sur",
  "au", "aux", "ce", "cette", "ces", "je", "tu", "il", "elle", "ils", "elles", "mais", "ou", "donc", "car", "ne", "se",
  "sa", "ses", "mon", "ton", "notre", "votre", "leur", "sont", "etait", "sera", "dieu", "seigneur", "bonjour", "merci",
  "tout", "tous", "toute", "comme", "aussi", "bien", "fait", "dit", "aime", "monde", "fils", "pere", "un",
]);
const ENGLISH_WORDS = new Set([
  "the", "and", "is", "of", "to", "in", "that", "he", "she", "we", "you", "they", "this", "with", "for", "was", "are",
  "it", "his", "her", "our", "god", "lord", "be", "have", "has", "not", "but", "will", "my", "your", "open", "go", "let",
]);

interface Item {
  type: "book" | "chapter" | "verse";
  book?: string;
  value?: number;
  end?: number;
  next: number;
}

interface Reference {
  book?: string;
  chapter?: number;
  verse?: number;
  end?: number;
  start: number;
  next: number;
}

function simplify(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").replace(/[’']/g, " ");
}

function tokenize(text: string): string[] {
  return simplify(text)
    .replace(/[–—]/g, "-")
    .replace(/(\d)\s*-\s*(?=\d)/g, "$1 ~ ")
    .replace(/-/g, " ")
    .replace(/\bv(?:s|\.)?\s*(?=\d)/g, " verset ")
    .replace(/(\d)\s*[h.](?=\d)/g, "$1 : ")
    .replace(/[^a-z0-9~:,.\s]/g, " ")
    .replace(/([:,.~])/g, " $1 ")
    .split(/\s+/)
    .filter(Boolean);
}

/** "quatre vingt dix neuf" → 99. Two numbers in a row stay apart: "trois seize" reads as 3. */
function numberAt(tokens: string[], i: number): { value: number; next: number } | null {
  const word = tokens[i] ?? "";
  if (/^\d{1,3}$/.test(word)) return Number(word) > 0 ? { value: Number(word), next: i + 1 } : null;
  if (word === "cent") {
    const rest = numberAt(tokens, i + 1);
    return rest && rest.value < 100 && !/^\d/.test(tokens[i + 1]) ? { value: 100 + rest.value, next: rest.next } : { value: 100, next: i + 1 };
  }
  if (word === "quatre" && /^vingts?$/.test(tokens[i + 1] ?? "")) return addUnder20(tokens, 80, i + 2);
  if (word === "soixante") return addUnder20(tokens, 60, i + 1);
  if (TENS[word]) return addUnits(tokens, TENS[word], i + 1);
  if (word === "dix" && /^(?:sept|huit|neuf)$/.test(tokens[i + 1] ?? "")) return { value: 10 + UNITS[tokens[i + 1]], next: i + 2 };
  const value = TEENS[word] ?? UNITS[word];
  return value ? { value, next: i + 1 } : null;
}

function addUnits(tokens: string[], base: number, i: number): { value: number; next: number } {
  if (tokens[i] === "et" && /^une?$/.test(tokens[i + 1] ?? "")) return { value: base + 1, next: i + 2 };
  const unit = UNITS[tokens[i] ?? ""];
  return unit ? { value: base + unit, next: i + 1 } : { value: base, next: i };
}

function addUnder20(tokens: string[], base: number, i: number): { value: number; next: number } {
  if (tokens[i] === "et" && tokens[i + 1] === "onze") return { value: base + 11, next: i + 2 };
  if (TEENS[tokens[i] ?? ""]) {
    const teen = numberAt(tokens, i)!;
    return { value: base + teen.value, next: teen.next };
  }
  return addUnits(tokens, base, i);
}

const BOOK_BY_NAME = new Map(Object.entries(BOOKS).flatMap(([book, names]) => names.map((name) => [name, book] as const)));

function bookAt(tokens: string[], i: number): { book: string; next: number } | null {
  const ordinal = BOOK_ORDINALS[tokens[i] ?? ""];
  if (ordinal) {
    let j = i + 1;
    // "épître aux" is sometimes written as one word ("Épitreau").
    while (j < i + 7 && (ORDINAL_GLUE.has(tokens[j] ?? "") || /^epitre/.test(tokens[j] ?? ""))) j++;
    const base = NUMBERED_BOOKS[tokens[j] ?? ""];
    if (base && (ordinal !== "3" || base === "John")) return { book: `${ordinal} ${base}`, next: j + 1 };
  }
  for (let length = 3; length >= 1; length--) {
    const book = BOOK_BY_NAME.get(tokens.slice(i, i + length).join(" "));
    if (book) return { book, next: i + length };
  }
  return null;
}

function verseRange(tokens: string[], i: number): { value: number; end?: number; next: number } | null {
  const first = numberAt(tokens, i);
  if (!first) return null;
  let j = first.next;
  if (tokens[j] === "jusqu") j++;
  if (/^(?:~|a|au|aux|et)$/.test(tokens[j] ?? "")) {
    j++;
    while (/^(?:le|au)$/.test(tokens[j] ?? "")) j++;
    if (/^versets?$/.test(tokens[j] ?? "")) j++;
    const last = numberAt(tokens, j);
    if (last && last.value > first.value && !/^(?:chapitres?|:)$/.test(tokens[last.next] ?? "")) {
      return { value: first.value, end: last.value, next: last.next };
    }
  }
  return first;
}

function itemAt(tokens: string[], i: number, found: Reference, touching: boolean): Item | null {
  const word = tokens[i];
  if (/^chapitres?$/.test(word)) {
    const number = numberAt(tokens, i + 1);
    return number && { type: "chapter", value: number.value, next: number.next };
  }
  if (/^versets?$/.test(word)) {
    const range = verseRange(tokens, i + 1);
    return range && { type: "verse", ...range };
  }
  if (CHAPTER_ORDINALS[word] && tokens[i + 1] === "chapitre") return { type: "chapter", value: CHAPTER_ORDINALS[word], next: i + 2 };
  // A bare number belongs to the reference only right after the book, or right after the chapter.
  if (touching && found.chapter === undefined && found.book) {
    const number = numberAt(tokens, i);
    if (number) return { type: "chapter", value: number.value, next: number.next };
  }
  if (touching && found.chapter !== undefined && found.verse === undefined) {
    const range = verseRange(tokens, i);
    if (range) return { type: "verse", ...range };
  }
  const book = bookAt(tokens, i);
  return book && { type: "book", book: book.book, next: book.next };
}

/** Collects the parts of one reference in any order: "Jean 3:16", "le verset 16 du chapitre 3 de Jean". */
function referenceAt(tokens: string[], start: number, seed: Partial<Reference> = {}): Reference | null {
  const found: Reference = { start, next: start, ...seed };
  let i = start;
  let glue = 0;
  let touching = Boolean(seed.book || seed.chapter);
  while (i < tokens.length && glue <= 6) {
    const item = itemAt(tokens, i, found, touching);
    if (item) {
      if (found[item.type] !== undefined) break;
      if (item.type === "book") found.book = item.book;
      else found[item.type] = item.value;
      if (item.end) found.end = item.end;
      i = found.next = item.next;
      glue = 0;
      touching = true;
      continue;
    }
    if (found.next === start || !GLUE.has(tokens[i])) break;
    if (tokens[i] !== "," && tokens[i] !== ":") touching = false;
    glue++;
    i++;
  }
  return found.next > start ? found : null;
}

function describe(ref: Reference): string {
  return [
    ref.book,
    ref.chapter !== undefined && `chapter ${ref.chapter}`,
    ref.verse !== undefined && `verse ${ref.verse}`,
    ref.end !== undefined && `to ${ref.end}`,
  ].filter(Boolean).join(" ");
}

function bestReference(tokens: string[]): Reference | null {
  const all: Reference[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const ref = referenceAt(tokens, i);
    if (!ref) continue;
    // A name on its own ("Jean a dit que…") is a person, not a reference.
    if (ref.chapter !== undefined || ref.verse !== undefined) all.push(ref);
    else if ([...tokens.slice(0, ref.start), ...tokens.slice(ref.next)].every((t) => BOOK_LEAD_IN.has(t))) all.push(ref);
    i = ref.next - 1;
  }
  const named = all.find((r) => r.book && r.chapter !== undefined && r.verse !== undefined)
    ?? all.find((r) => r.book && (r.chapter !== undefined || r.verse !== undefined));
  if (named) return named;
  // "Corinthiens chapitre 13" with its number lost must not open chapter 13 of the last book.
  return tokens.some((t) => NEEDS_NUMBER.test(t)) ? null : all[0] ?? null;
}

/**
 * A chapter or verse was heard next to words that look like a badly heard book name: "Song 91, verset 1" for
 * "Psaume 91, verset 1". Opening it would show that verse in the last book, so the caller shows nothing and
 * forgets the last book. "Verset 5" alone, or after everyday words, still means the last book.
 */
export function frenchBookIsUnclear(text: string): boolean {
  const plain = simplify(text);
  if (!/\b(?:chapitres?|versets?)\b/.test(plain) || CORRECTION.test(plain)) return false;
  const tokens = tokenize(text);
  const ref = bestReference(tokens);
  if (!ref) return tokens.some((t) => NEEDS_NUMBER.test(t));
  if (ref.book) return false;

  const known = (t: string) => GLUE.has(t) || BOOK_LEAD_IN.has(t) || STAYING_WORDS.has(t) || FRENCH_WORDS.has(t);
  const before = tokens.slice(0, ref.start).filter((t) => !/^[.,:~]$/.test(t));
  // A chapter number left over from the lost name: "Song 91, verset 1".
  if (/\d/.test(before[before.length - 1] ?? "")) return true;
  const sentence = ref.chapter === undefined && looksFrench(before.join(" "));
  if (!sentence && before.slice(-4).some((t) => !known(t))) return true;

  // "le verset 16 du chapitre 3 de …"
  if (!/^(?:de|du)$/.test(tokens[ref.next] ?? "")) return false;
  const name = tokens.slice(ref.next).find((t) => !GLUE.has(t) && t !== ".");
  return name !== undefined && !known(name);
}

/** "verset suivant", "les deux versets suivants", "chapitre précédent". */
function command(tokens: string[]): string {
  for (let i = 0; i < tokens.length; i++) {
    const kind = /^versets?$/.test(tokens[i]) ? "verse" : /^chapitres?$/.test(tokens[i]) ? "chapter" : null;
    if (!kind) continue;
    const near = [tokens[i - 1], tokens[i - 2], tokens[i + 1]].filter(Boolean);
    const after = tokens.slice(i + 1, i + 3).join(" ");
    const direction = near.some((t) => /^(?:suivante?s?|prochaine?s?)$/.test(t)) || after === "d apres" ? "next"
      : near.some((t) => /^precedente?s?$/.test(t)) || after === "d avant" ? "previous"
        : null;
    if (!direction) {
      if (kind === "chapter" && tokens[i - 1] === "dernier") return "last chapter";
      continue;
    }
    const count = [tokens[i - 1], tokens[i - 2]].map((t) => (/^\d$/.test(t ?? "") ? Number(t) : UNITS[t ?? ""] ?? 0)).find((n) => n > 1);
    return count ? `${direction} ${count} ${kind}s` : `${direction} ${kind}`;
  }
  return "";
}

/** Most of the everyday words in this sentence are French. */
export function looksFrench(text: string): boolean {
  const words = simplify(text).split(/[^a-z]+/).filter(Boolean);
  const french = new Set(words.filter((w) => FRENCH_WORDS.has(w))).size;
  const english = new Set(words.filter((w) => ENGLISH_WORDS.has(w))).size;
  return french >= 2 && french > english;
}

function convert(text: string, startsWithNumber = false): string {
  const tokens = tokenize(text);
  if (startsWithNumber) {
    const lead = tokens.findIndex((t) => t !== ",");
    // After a correction the book is known: "Jean 3:16, pardon, 4:16" or "pardon, 17".
    if (lead >= 0 && numberAt(tokens, lead) && !bookAt(tokens, lead)) {
      const first = numberAt(tokens, lead)!;
      const range = /^[:,]$/.test(tokens[first.next] ?? "") ? verseRange(tokens, first.next + 1) : null;
      return range ? describe({ chapter: first.value, verse: range.value, end: range.end, start: 0, next: 0 }) : `verse ${first.value}`;
    }
  }
  const ref = bestReference(tokens);
  return ref ? describe(ref) : command(tokens);
}

/**
 * The reference in this French sentence, in English words. "" when it is French but holds no reference.
 * null when the sentence is not French, so the caller reads it as English.
 */
export function frenchReferenceToEnglish(text: string): string | null {
  const plain = simplify(text);
  const correction = plain.match(CORRECTION);
  if (correction?.index !== undefined) {
    const before = convert(plain.slice(0, correction.index));
    const after = convert(plain.slice(correction.index + correction[0].length), true);
    if (after) return `${before} sorry ${after}`.trim();
    if (before) return before;
  }

  const tokens = tokenize(text);
  const words = tokens.filter((t) => t !== "." && t !== ",");
  const alone = /[a-z]/.test(words[0] ?? "") ? numberAt(words, 0) : null;
  if (alone && alone.next === words.length) return String(alone.value);

  const strong = /\b(?:chapitres?|versets?)\b/.test(plain);
  const result = convert(text);
  if (result) {
    // Words no English sentence has, or a French-only book name with its number.
    if (strong || looksFrench(text)) return result;
    const ref = bestReference(tokens);
    const isFrenchName = ref?.book && !plain.includes(ref.book.toLowerCase().replace(/^\d /, ""));
    if (isFrenchName) return result;
    return null;
  }
  return strong || looksFrench(text) ? "" : null;
}
