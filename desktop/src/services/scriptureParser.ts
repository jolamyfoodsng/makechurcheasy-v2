/**
 * scriptureParser.ts — Fast Bible reference parser (no LLM, <1ms)
 *
 * Parses spoken references like:
 *   "John 3:16"                    → { book: "John", chapter: 3, verse: 16 }
 *   "Romans chapter 8 verse 28"    → { book: "Romans", chapter: 8, verse: 28 }
 *   "Psalm 23"                     → { book: "Psalms", chapter: 23, verse: null }
 *   "First Corinthians 13"         → { book: "1 Corinthians", chapter: 13, verse: null }
 *   "verse 28"                     → { book: null, chapter: null, verse: 28 }  (relative)
 *   "chapter 3 verse 16"           → { book: null, chapter: 3, verse: 16 }    (relative)
 *
 * Pure TypeScript. No AI. No embeddings.
 */

import { BOOK_CHAPTERS } from "../dock/dockTypes";
import { normalizeNumberedBookNames } from "../bible/bookAliasGenerator";

// ---------------------------------------------------------------------------
// Result type
// ---------------------------------------------------------------------------

export interface ParsedReference {
  book: string | null;
  chapter: number | null;
  verse: number | null;
  endVerse?: number | null;
  /** Was this a relative reference (no book mentioned)? */
  isRelative: boolean;
}

export type ScriptureReferenceKind =
  | "book_reference"
  | "chapter_reference"
  | "verse_reference"
  | "range_reference"
  | "relative_reference";

export interface ScriptureSpeechState {
  lastBook: string | null;
  lastChapter: number | null;
  lastVerse: number | null;
  lastReferenceTimestamp: number;
  /** A finalized ASR turn may stop between "first" and "Corinthians". */
  pendingBookOrdinal?: { digit: string; timestamp: number };
}

export interface ScriptureSpeechResolution extends ParsedReference {
  kind: ScriptureReferenceKind;
  shouldProject: boolean;
  isCorrection: boolean;
}

// ---------------------------------------------------------------------------
// Book aliases — spoken forms, misspellings, abbreviations, Nigerian accents
// ---------------------------------------------------------------------------
// Strategy: exact aliases for known forms, then fuzzy Levenshtein fallback.

const BOOK_ALIAS_MAP = new Map<string, string>();

function alias(from: string, to: string): void {
  BOOK_ALIAS_MAP.set(from.toLowerCase(), to);
}

function aliases(canonical: string, spoken: string[]): void {
  for (const s of spoken) alias(s, canonical);
  // Also add the canonical lowercase and no-space form
  alias(canonical, canonical);
  alias(canonical.replace(/\s+/g, ""), canonical);
}

// ---------------------------------------------------------------------------
// Levenshtein distance — for fuzzy fallback when alias lookup fails
// ---------------------------------------------------------------------------
function levenshtein(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = b[i - 1] === a[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return matrix[b.length][a.length];
}

/**
 * Fuzzy match a word against all 66 canonical book names.
 * Returns the best match and its confidence score (0-1).
 * Threshold: Levenshtein distance <= 3 for short words, <= floor(len/3) for longer.
 */
const ALL_BOOKS: string[] = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy",
  "Joshua", "Judges", "Ruth",
  "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles",
  "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes",
  "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel",
  "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum",
  "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
  "Matthew", "Mark", "Luke", "John", "Acts", "Romans",
  "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians",
  "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy",
  "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter",
  "1 John", "2 John", "3 John", "Jude", "Revelation",
  // Base forms for numbered books (needed for fuzzy matching accent variants)
  "Samuel", "Kings", "Chronicles", "Corinthians", "Thessalonians",
  "Timothy", "Peter",
];

// Single-word book names for fuzzy matching (strip "1 "/"2 "/"3 " prefixes)
const SINGLE_WORD_BOOKS = ALL_BOOKS.filter((b) => !b.startsWith("1 ") && !b.startsWith("2 ") && !b.startsWith("3 "));

function fuzzyMatchBook(input: string): { book: string; score: number } | null {
  const lower = input.toLowerCase().trim();
  if (lower.length < 3) return null;

  let best: { book: string; score: number } | null = null;

  for (const book of SINGLE_WORD_BOOKS) {
    const bookLower = book.toLowerCase();
    const dist = levenshtein(lower, bookLower);
    const maxLen = Math.max(lower.length, bookLower.length);
    const score = 1 - dist / maxLen;

    // Accept if distance is reasonable (≤3 edits, or ≤30% of word length)
    const threshold = Math.min(3, Math.floor(bookLower.length / 3));
    if (dist <= threshold && score > 0.5) {
      if (!best || score > best.score) {
        best = { book, score };
      }
    }
  }

  return best;
}

// ---------------------------------------------------------------------------
// Numbered book resolver — handles spoken, ordinal, and accent variants
// ---------------------------------------------------------------------------
// Maps spoken number words to digits (Nigerian accent variants included)
const ORDINAL_MAP: Record<string, string> = {
  first: "1", second: "2", third: "3",
  // Standard digit words
  one: "1", two: "2", three: "3",
  // Nigerian accent / ASR variants
  won: "1",       // "won" ≈ "one" in Nigerian English
  to: "2",        // "to" ≈ "two"
  too: "2",       // "too" ≈ "two"
  tu: "2",        // "tu" ≈ "two" (Yoruba influence)
  tree: "3",      // "tree" ≈ "three" (West African)
  free: "3",      // "free" ≈ "three" (ASR confusion)
  // Abbreviated
  "1st": "1", "2nd": "2", "3rd": "3",
  // Roman numerals as read by some ASR engines/UI text
  i: "1", ii: "2", iii: "3",
};

/**
 * Try to resolve a leading number-word to a digit string ("1", "2", "3").
 * Handles: "first", "one", "won", "1st", "1", etc.
 */
function resolveOrdinal(token: string): string | null {
  const lower = token.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (ORDINAL_MAP[lower]) return ORDINAL_MAP[lower];
  if (/^[123]$/.test(lower)) return lower;
  return null;
}

// ---------------------------------------------------------------------------
// Numbered book definitions — canonical + abbreviations
// ---------------------------------------------------------------------------
interface NumberedBookDef {
  base: string;          // Plural canonical suffix: "Samuel", "Kings"
  singular: string;      // Singular: "Samuel", "King"
  abbreviations: string[];
}

const NUMBERED_BOOKS: NumberedBookDef[] = [
  { base: "Samuel", singular: "Samuel", abbreviations: ["sam", "sa", "sm", "s"] },
  { base: "Kings", singular: "King", abbreviations: ["kgs", "ki", "k", "kin"] },
  { base: "Chronicles", singular: "Chronicle", abbreviations: ["chr", "ch", "chron", "chroni"] },
  { base: "Corinthians", singular: "Corinthian", abbreviations: ["cor", "co", "corinth", "corinthi"] },
  { base: "Thessalonians", singular: "Thessalonian", abbreviations: ["thes", "th", "thess", "thesal"] },
  { base: "Timothy", singular: "Timothy", abbreviations: ["tim", "ti", "tm"] },
  { base: "Peter", singular: "Peter", abbreviations: ["pet", "pe", "pt"] },
  { base: "John", singular: "John", abbreviations: ["jn", "jo", "joh", "johh", "jon", "jhon", "johnn"] },
];

function normalizeBookSuffixToken(token: string): string {
  return token.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function numberedBookSuffixMatches(suffixToken: string, def: NumberedBookDef): boolean {
  const suffix = normalizeBookSuffixToken(suffixToken);
  if (!suffix) return false;

  const aliases = [
    def.base,
    def.singular,
    ...def.abbreviations,
  ].map(normalizeBookSuffixToken);

  if (aliases.includes(suffix)) return true;

  // Only fuzzy-match meaningful suffixes. Very short abbreviations must stay
  // exact or ordinary words after "first/second" can become false references.
  if (suffix.length < 4) return false;

  const longAliases = aliases.filter((value) => value.length >= 4);
  return longAliases.some((aliasValue) => {
    const dist = levenshtein(suffix, aliasValue);
    const threshold = Math.min(3, Math.max(1, Math.floor(aliasValue.length / 3)));
    return dist <= threshold;
  });
}

interface NumberedBookResult {
  book: string;
  /** Index after the last matched token (e.g., if book is at indices 4-5, this is 6) */
  afterBookIdx: number;
}

function resolveNumberedBookWithTokens(text: string): NumberedBookResult | null {
  const tokens = text.toLowerCase().trim().split(/\s+/);
  if (tokens.length < 2) return null;

  for (let i = 0; i < tokens.length - 1; i++) {
    const digit = resolveOrdinal(tokens[i]);
    if (!digit) continue;
    if (tokens[i] === "to" && i > 0 && /^(?:john|jhon|jon|jn)$/.test(tokens[i + 1])) continue;

    for (const def of NUMBERED_BOOKS) {
      if (numberedBookSuffixMatches(tokens[i + 1], def)) {
        return { book: `${digit} ${def.base}`, afterBookIdx: i + 2 };
      }
    }
  }
  return null;
}

interface ChapterVerseResult {
  chapter: number;
  verse: number | null;
  endVerse: number | null;
}

function parseChapterVerseFromTokens(tokens: string[]): ChapterVerseResult | null {
  const text = tokens.join(" ");
  // Numbers belong to the reference only while they are adjacent to its book.
  // Never harvest unrelated numbers from the rest of a sermon sentence.
  const match = text.match(/^(?:chapter\s+)?(\d+)(?:\s*:\s*|\s+(?:verse\s+)?)(\d+)(?:\s*(?:-|to|through|thru|and)\s*(?:verse\s+)?(\d+))?/)
    ?? text.match(/^(?:chapter\s+)?(\d+)(?![\d:])/);
  if (!match) return null;
  const tail = text.slice(match[0].length);
  if (/^\s+chapter\b/.test(tail)) return null;
  return {
    chapter: Number(match[1]),
    verse: match[2] ? Number(match[2]) : null,
    endVerse: match[3] ? Number(match[3]) : null,
  };
}

function parseTrailingVerseAfterChapter(
  tokens: string[],
  chapterResult: ChapterVerseResult,
): Pick<ChapterVerseResult, "verse" | "endVerse"> | null {
  if (chapterResult.verse !== null) return null;

  const chapterTokenIndex = tokens[0] === "chapter" ? 1 : 0;
  const trailingSpeech = tokens.slice(chapterTokenIndex + 1).join(" ");
  const match = trailingSpeech.match(
    /\b(?:from|read\s+from|starting\s+(?:at|from)|begin(?:ning)?\s+(?:at|from))\s+verse\s+(\d+)(?:\s*(?:-|to|through|thru|and)\s*(?:verse\s+)?(\d+))?/,
  );
  if (!match) return null;

  return {
    verse: Number(match[1]),
    endVerse: match[2] ? Number(match[2]) : null,
  };
}

// ---------------------------------------------------------------------------
// Pre-register all numbered book aliases (digit-based)
// ---------------------------------------------------------------------------
function numberedBook(base: string, _canonical: string, spoken: string[]): void {
  const spokenLower = base.toLowerCase();
  const singularLower = spokenLower.endsWith("s") ? spokenLower.slice(0, -1) : spokenLower;
  const ordinals: Array<{ digit: string; word: string; ord: string }> = [
    { digit: "1", word: "first", ord: "1st" },
    { digit: "2", word: "second", ord: "2nd" },
    { digit: "3", word: "third", ord: "3rd" },
  ];

  for (const { digit, word, ord } of ordinals) {
    const full = `${digit} ${base}`;
    if (!BOOK_CHAPTERS[full]) continue;
    const entries = [
      `${digit}${spokenLower}`, `${digit} ${spokenLower}`,
      ...spoken.map((s) => `${digit}${s}`), ...spoken.map((s) => `${digit} ${s}`),
      `${word} ${spokenLower}`, `${word}${spokenLower}`,
      ...spoken.map((s) => `${word} ${s}`), ...spoken.map((s) => `${word}${s}`),
      `${ord} ${spokenLower}`, `${ord}${spokenLower}`,
      ...spoken.map((s) => `${ord} ${s}`), ...spoken.map((s) => `${ord}${s}`),
      `${digit}${singularLower}`, `${digit} ${singularLower}`,
      `${word} ${singularLower}`, `${word}${singularLower}`,
      `${ord} ${singularLower}`, `${ord}${singularLower}`,
    ];
    aliases(full, entries);
  }
  // Roman numeral variants
  const roman: Record<string, string> = { "1": "i", "2": "ii", "3": "iii" };
  for (const [digit, rom] of Object.entries(roman)) {
    const full = `${digit} ${base}`;
    if (!BOOK_CHAPTERS[full]) continue;
    aliases(full, [
      `${rom}${spokenLower}`, `${rom} ${spokenLower}`,
      ...(singularLower !== spokenLower ? [`${rom}${singularLower}`, `${rom} ${singularLower}`] : []),
    ]);
  }
}

// ── OLD TESTAMENT ──
aliases("Genesis", ["genesis", "gen", "ge", "gn", "gs", "geneis", "genisis", "jenesis", "genny"]);
aliases("Exodus", ["exodus", "exo", "ex", "exod", "exxodus", "exodos", "exadus"]);
aliases("Leviticus", ["leviticus", "lev", "le", "lv", "leveticus", "levitcus", "laviticus"]);
aliases("Numbers", ["numbers", "num", "nu", "nm", "nb", "nombers", "numburs", "number"]);
aliases("Deuteronomy", [
  "deuteronomy", "deut", "de", "dt", "deuteronmy", "deuternomy",
  "ditatonomy", "the theonomy", "theonomy", "diteronomy", "titeronomy",
  "duteronomy", "dutaronomy", "dutronomy", "dueteronomy", "deuteronome", "deuteromy",
  "deteronomy", "dootronomy", "dooteronomy", "dootyronomy", "dewteronomy",
  "duteronimy", "deuteronimi", "deuteronomic", "deuto", "deutro", "deuter", "duto", "deuteron",
  "due to ronomy", "due toronomy", "due to economy", "due autonomy", "due to autonomy",
  "duty ronomy", "duty autonomy", "dew teronomy", "dew tronomy", "due to ronamy", "due to run me",
  "deut dynamometer", "dynamometer",
]);
aliases("Joshua", ["joshua", "josh", "jos", "jsh", "joshu", "josua", "joshwa"]);
aliases("Judges", ["judges", "judg", "jdg", "jg", "jdgs", "juds", "judgess"]);
aliases("Ruth", ["ruth", "rth", "ru", "ruths"]);
numberedBook("Samuel", "1 Samuel", ["sam", "sa", "sm", "s", "samuel"]);
numberedBook("Kings", "1 Kings", ["kgs", "ki", "k", "kin", "king", "kings"]);
numberedBook("Chronicles", "1 Chronicles", ["chr", "ch", "chron", "chronicles", "chronicle"]);
aliases("Ezra", ["ezra", "ezr", "ez", "ezera"]);
aliases("Nehemiah", ["nehemiah", "neh", "ne", "nehimiah", "nehimya", "nehemiah"]);
aliases("Esther", ["esther", "esth", "est", "es", "ester", "esters"]);
aliases("Job", ["job", "jobs", "jb"]);
aliases("Psalms", ["psalms", "psalm", "psa", "ps", "pss", "salms", "salm", "psums", "psams"]);
aliases("Proverbs", ["proverbs", "prov", "pro", "pr", "prv", "prover", "proberbs", "probrs"]);
aliases("Ecclesiastes", [
  "ecclesiastes", "eccl", "ecc", "ec", "eccles", "ecclesiasties", "ecclesiates",
  "ecclesiats", "ecclesiaste", "eclesiastes", "eklesiastes", "ecclesaisties",
]);
aliases("Song of Solomon", [
  "song of solomon", "song", "sos", "ss", "sol", "sg",
  "songs of solomon", "song of songs", "song of solomn",
  "songs of solomn", "song of solo", "solomon",
]);
aliases("Isaiah", ["isaiah", "isa", "is", "isaih", "isiah", "izaya", "isayiah"]);
aliases("Jeremiah", ["jeremiah", "jer", "je", "jr", "jeramiah", "jerimiah", "jeremiyah"]);
aliases("Lamentations", ["lamentations", "lam", "la", "lamantations", "lamentaion", "lamenations"]);
aliases("Ezekiel", ["ezekiel", "ezek", "eze", "ezk", "ezekial", "ezekel", "ezikiel"]);
aliases("Daniel", ["daniel", "dan", "da", "dn", "danyel", "daniell"]);
aliases("Hosea", ["hosea", "hos", "ho", "hoseiah", "hosiah"]);
aliases("Joel", ["joel", "jl", "joels"]);
aliases("Amos", ["amos", "am", "amos"]);
aliases("Obadiah", ["obadiah", "obad", "ob", "obadia", "obadya", "obedia", "obediah", "obidiah"]);
aliases("Jonah", ["jonah", "jon", "jnh", "jona"]);
aliases("Micah", ["micah", "mic", "mc", "mica", "mycah"]);
aliases("Nahum", ["nahum", "nah", "na", "naha", "nahim"]);
aliases("Habakkuk", ["habakkuk", "hab", "hb", "habbakuk", "habakuk", "habakook", "habacuc", "abacus", "haba cook"]);
aliases("Zephaniah", ["zephaniah", "zeph", "zep", "zp", "zepheniah", "zefaniah", "zefanias", "stephaniah", "zephania"]);
aliases("Haggai", ["haggai", "hag", "hg", "hagai", "hagee"]);
aliases("Zechariah", ["zechariah", "zech", "zec", "zc", "zekariah", "zechriah", "zachariah", "zaccariah"]);
aliases("Malachi", ["malachi", "mal", "ml", "malakai", "malachai"]);

// ── NEW TESTAMENT ──
aliases("Matthew", ["matthew", "matt", "mat", "mt", "mathew", "mathew", "mathtew", "matthieu"]);
aliases("Mark", ["mark", "mrk", "mk", "marc", "marrk"]);
aliases("Luke", [
  "luke", "luk", "lk", "look", "luck", "luc", "loop", "louk", "louke",
  "loock", "looock",
]);
aliases("John", ["john", "joh", "jhn", "jn", "j", "jon", "johnn", "johnny", "joan", "jone", "jhon", "johnn"]);
aliases("Acts", ["acts", "act", "ac", "arts", "axe", "hacks", "acts"]);
aliases("Romans", [
  "romans", "roman", "romance", "rom", "ro", "rm",
  "roomans", "rumans", "romens", "rohmans", "woman", "womans",
  "romans", "romman", "rhomans",
]);
numberedBook("Corinthians", "1 Corinthians", [
  "cor", "co", "corinthian", "corinthins", "corintians",
  "currentians", "korinthians", "corinti", "corinth",
]);
aliases("Galatians", ["galatians", "gal", "ga", "galatans", "galations", "galatians"]);
aliases("Ephesians", ["ephesians", "eph", "ep", "efficients", "efesians", "effesians", "efezians", "epheseans"]);
aliases("Philippians", [
  "philippians", "phil", "php", "pp", "filippians",
  "phillipians", "philipians", "fillipians", "filipians", "phillipiens",
]);
aliases("Colossians", ["colossians", "col", "coloss", "collossians", "collossans", "colosans"]);
numberedBook("Thessalonians", "1 Thessalonians", [
  "thes", "th", "thess", "thesalonians", "theselonians", "tesalonians",
  "teselonians", "thessalonians", "thesolonians",
]);
numberedBook("Timothy", "1 Timothy", ["tim", "ti", "tm", "timo", "timithy", "timoty"]);
aliases("Titus", ["titus", "tit", "ti", "tytus", "tius"]);
aliases("Philemon", [
  "philemon", "phm", "phlm", "philem", "pm",
  "filemon", "filimon", "phileman", "fileman", "philamon", "fillimon",
]);
aliases("Hebrews", ["hebrews", "heb", "he", "hebrew", "ebrews", "heebrews", "hebros", "hebrows"]);
aliases("James", ["james", "jas", "ja", "jm", "jims", "jams", "jaymes", "jaims"]);
numberedBook("Peter", "1 Peter", ["pet", "pe", "pt", "peter"]);
numberedBook("John", "1 John", ["jn", "jo", "joh", "john"]);
aliases("1 Peter", ["firstpetter", "first petter", "first peta"]);
aliases("1 Corinthians", ["first cors"]);
aliases("2 Timothy", ["second timoty"]);
aliases("Jude", ["jude", "jud", "jd", "judy", "jood", "joode", "judde"]);
aliases("Revelation", [
  "revelation", "rev", "re", "rv", "revelations", "revelating",
  "revelatings", "revelation", "revalation", "revelaion", "revelatons",
]);

// ---------------------------------------------------------------------------
// Spoken number words
// ---------------------------------------------------------------------------

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  "twenty one": 21, "twenty-one": 21, "twenty two": 22, "twenty-two": 22,
  "twenty three": 23, "twenty-three": 23, "twenty four": 24, "twenty-four": 24,
  "twenty five": 25, "twenty-five": 25, "twenty six": 26, "twenty-six": 26,
  "twenty seven": 27, "twenty-seven": 27, "twenty eight": 28, "twenty-eight": 28,
  "twenty nine": 29, "twenty-nine": 29, thirty: 30,
  "thirty one": 31, "thirty-one": 31, "thirty two": 32, "thirty-two": 32,
  "thirty three": 33, "thirty-three": 33, "thirty four": 34, "thirty-four": 34,
  "thirty five": 35, "thirty-five": 35, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
};

const CORRECTION_PREFIX_RE = /^(?:sorry(?:\s+sorry)?|rather|i\s+mean|correction|let\s+me\s+correct\s+that|make\s+that|change\s+that\s+to|not)\b\s*/i;
const CORRECTION_WINDOW_MS = 8_000;

export function parseNumberWord(text: string): number | null {
  const key = text.toLowerCase().trim().replace(/-/g, " ").replace(/\s+/g, " ");
  if (/^\d+(?:st|nd|rd|th)?$/.test(key)) {
    const value = Number.parseInt(key, 10);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (NUMBER_WORDS[key] !== undefined) return NUMBER_WORDS[key];
  const hundred = key.match(/^(?:(one|two|three|four|five|six|seven|eight|nine) )?hundred(?: (?:and )?(.+))?$/);
  if (hundred) {
    const remainder = hundred[2] ? parseNumberWord(hundred[2]) : 0;
    if (remainder === null || remainder >= 100) return null;
    return (hundred[1] ? NUMBER_WORDS[hundred[1]] : 1) * 100 + remainder;
  }
  const compound = key.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety) (one|two|three|four|five|six|seven|eight|nine)$/);
  return compound ? NUMBER_WORDS[compound[1]] + NUMBER_WORDS[compound[2]] : null;
}

/** Collapse cardinal phrases without joining separate chapter/verse numbers. */
function normalizeSpokenNumbers(text: string): string {
  const unit = "one|two|three|four|five|six|seven|eight|nine";
  const small = `${unit}|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen`;
  const tens = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety";
  const underHundred = `(?:(?:${tens})(?:[ -](?:${unit}))?|${small})`;
  const pattern = new RegExp(`\\b(?:(?:(?:${unit}) )?hundred(?: (?:and )?${underHundred})?|${underHundred})\\b`, "gi");
  return text.replace(pattern, (value) => String(parseNumberWord(value) ?? value));
}

// ---------------------------------------------------------------------------
// Intent type — structured navigation commands
// ---------------------------------------------------------------------------

export type ScriptureIntent =
  | { type: "open"; book: string; chapter: number; verse?: number; endVerse?: number; navigationOnly?: boolean; candidates?: Array<{ chapter: number; verse?: number; endVerse?: number }> }
  | { type: "set-verse"; verse: number; endVerse?: number }
  | { type: "set-chapter"; chapter: number }
  | { type: "next-verse"; count: number }
  | { type: "prev-verse"; count: number }
  | { type: "next-chapter"; count: number }
  | { type: "prev-chapter"; count: number }
  | { type: "first-chapter" }
  | { type: "last-chapter" }
  | { type: "middle-of-chapter" }
  | { type: "return-to-passage" }
  | { type: "use-translation"; translation: string }
  | null;

// Translation aliases
const TRANSLATION_ALIASES: Record<string, string> = {
  // KJV
  kjv: "KJV", "king james": "KJV", "king james version": "KJV",
  // NKJV
  nkjv: "NKJV", nkj: "NKJV", "new king james": "NKJV", "new king james version": "NKJV",
  // NIV
  niv: "NIV", "new international version": "NIV",
  // ESV
  esv: "ESV", "english standard version": "ESV",
  // NLT
  nlt: "NLT", "new living translation": "NLT",
  // NASB
  nasb: "NASB", nassb: "NASB", "new american standard": "NASB", "new american standard bible": "NASB",
  // MSG
  msg: "MSG", message: "MSG", "the message": "MSG",
  // AMP
  amp: "AMP", amplified: "AMP", "amplified bible": "AMP",
  // CSB
  csb: "CSB", "christian standard bible": "CSB", hcsb: "CSB",
  // NET
  net: "NET", "new english translation": "NET",
  // WEB
  web: "WEB", "world english bible": "WEB",
  // CEB
  ceb: "CEB", "common english bible": "CEB",
  // GNT
  gnt: "GNT", "good news translation": "GNT", "good news bible": "GNT", gnb: "GNT",
  // NRSV
  nrsv: "NRSV", "new revised standard version": "NRSV",
  // RSV
  rsv: "RSV", "revised standard version": "RSV",
  // TLB
  tlb: "TLB", "living bible": "TLB",
  // TPT
  tpt: "TPT", "the passion translation": "TPT",
  // ICB
  icb: "ICB", "international children's bible": "ICB",
  // ERV
  erv: "ERV", "easy-to-read version": "ERV",
  // NIRV
  nirv: "NIRV", "new international readers version": "NIRV",
};

/**
 * Parse a transcript into a structured ScriptureIntent.
 * Fast (<1ms), no LLM. Returns null if no intent recognized.
 *
 * Handles:
 *   "open to john 3:16"           → { type: "open", book: "John", chapter: 3, verse: 16 }
 *   "go to next verse"            → { type: "next-verse", count: 1 }
 *   "go to the next verse"        → { type: "next-verse", count: 1 }
 *   "next two verses"             → { type: "next-verse", count: 2 }
 *   "go forward one verse"        → { type: "next-verse", count: 1 }
 *   "previous verse"              → { type: "prev-verse", count: 1 }
 *   "go to the previous verse"    → { type: "prev-verse", count: 1 }
 *   "go back two verses"          → { type: "prev-verse", count: 2 }
 *   "go back to the previous verse" → { type: "prev-verse", count: 1 }
 *   "last 3 verses"               → { type: "prev-verse", count: 3 }
 *   "next chapter"                → { type: "next-chapter" }
 *   "go to the next chapter"      → { type: "next-chapter" }
 *   "previous chapter"            → { type: "prev-chapter" }
 *   "go to the previous chapter"  → { type: "prev-chapter" }
 *   "go to the first chapter"     → { type: "first-chapter" }
 *   "go to the last chapter"      → { type: "last-chapter" }
 *   "jump to the beginning"       → { type: "first-chapter" }
 *   "jump to the end"             → { type: "last-chapter" }
 *   "skip to verse 10"            → { type: "set-verse", verse: 10 }
 *   "start from verse 1"          → { type: "set-verse", verse: 1 }
 *   "move to middle of chapter"   → { type: "middle-of-chapter" }
 *   "return to last passage"      → { type: "return-to-passage" }
 *   "go to verse 5"               → { type: "set-verse", verse: 5 }
 *   "chapter 3"                   → { type: "set-chapter", chapter: 3 }
 *   "use NIV"                     → { type: "use-translation", translation: "NIV" }
 */
export function parseScriptureIntent(text: string): ScriptureIntent {
  if (!text) return null;
  let lower = normalizeSpokenNumbers(text.toLowerCase().trim()).replace(/[.,!?;]+$/g, "").trim();

  // ── STT misrecognition correction ──
  // Speech recognition can mishear "verse" as "vase", "vas", "vass", "worse"
  lower = lower
    .replace(/\bnext\s+(?:vase|vas|vass|worse|first)\b/g, "next verse")
    .replace(/\bprevious\s+(?:vase|vas|vass|worse)\b/g, "previous verse")
    .replace(/\b(\d+)\s+(?:vase|vas|vass)\b/g, "$1 verse")
    .replace(/\bverse?\s*\.\s*$/g, "verse");

  // ── Noise filtering: ignore vague, incomplete, or nonsensical inputs ──
  // Pure numbers, vague thresholds, or misrecognized speech
  if (/^\d+$/.test(lower)) return null; // Just a number: "100", "50"
  if (/^(over|under|above|below|around|about|nearly|almost|more than|less than)\s+\d+$/.test(lower)) return null; // "over 100", "about 50"
  if (/^(um|uh|hmm|ah|er|well|so|okay|ok|right|yes|yeah|no|nah|false|true|thanks|thank you|bye|hello|hi|hey|good|bad|great|fine|sure|maybe|please|sorry|stop|wait|hello|goodbye|alright|alrighty|yep|yup|nah|nope|nah|yep|yup)$/i.test(lower)) return null; // Filler words & ASR hallucinations
  if (lower.length < 2) return null; // Too short to be meaningful

  // ── Translation command ──
  // High priority — must be checked BEFORE reference parsing
  const transPatterns = [
    /\b(?:use|switch to|change to|set|give me|show me|show|give|go to|open|turn to)\s+(?:the\s+)?(.+?)(?:\s+(?:version|translation|transition))?$/i,
    /^(.+?)\s+(?:version|translation)$/i,
    /^(kjv|nkjv|nkj|niv|esv|nlt|nasb|nassb|msg|amp|csb|hcsb|net|web|ceb|gnt|gnb|nrsv|rsv|tlb|tpt|icb|erv|nirv|asv)$/i,
  ];

  for (const pattern of transPatterns) {
    const transMatch = lower.match(pattern);
    if (transMatch) {
      const key = transMatch[1].trim().toLowerCase();
      if (TRANSLATION_ALIASES[key]) {
        return { type: "use-translation", translation: TRANSLATION_ALIASES[key] };
      }
    }
  }

  // ── Open / Go to a specific reference ──
  // "open to john 3:16", "go to genesis 1", "turn to psalm 23", "romans 11"
  const openMatch = lower.match(/\b(?:open|turn|go|read|take|bring|move|switch)\s+(?:to\s+)?(.+)/);
  if (openMatch) {
    const rest = openMatch[1].trim();
    // Try to parse as a full reference — get ALL possible interpretations
    const allRefs = parseScriptureReferenceAll(rest);
    if (allRefs.length > 0) {
      const primary = allRefs[0];
      if (primary.book && primary.chapter !== null) {
        const hasVerse = primary.verse != null;
        // If multiple interpretations, include all as candidates
        const candidates = allRefs
          .filter((r) => r.book === primary.book && r.chapter !== null)
          .map((r) => ({ chapter: r.chapter!, verse: r.verse ?? undefined, endVerse: r.endVerse ?? undefined }));

        return {
          type: "open",
          book: primary.book,
          chapter: primary.chapter ?? 1,
          verse: primary.verse ?? undefined,
          endVerse: primary.endVerse ?? undefined,
          navigationOnly: !hasVerse,
          candidates: candidates.length > 1 ? candidates : undefined,
        };
      }
    }
  }

  // ── Direct book + number without "go to" prefix ──
  // "romans 11", "john 3", "genesis 1"
  const directRef = parseScriptureReferenceAll(lower);
  if (directRef.length > 0) {
    const primary = directRef[0];
    if (primary.book) {
      const hasVerse = primary.verse != null || primary.endVerse != null;
      if (primary.chapter === null && !hasVerse) {
        return null;
      }
      const candidates = directRef
        .filter((r) => r.book === primary.book && r.chapter !== null)
        .map((r) => ({ chapter: r.chapter!, verse: r.verse ?? undefined, endVerse: r.endVerse ?? undefined }));

      return {
        type: "open",
        book: primary.book,
        chapter: primary.chapter!,
        verse: primary.verse ?? undefined,
        endVerse: primary.endVerse ?? undefined,
        navigationOnly: !hasVerse,
        candidates: candidates.length > 1 ? candidates : undefined,
      };
    }
  }

  if (isLikelyScriptureReferenceAttempt(lower) && !directRef[0]?.isRelative) {
    return null;
  }

  // ── Return to last passage ──
  if (/\breturn\s+(?:to\s+)?(?:the\s+)?last\s+passage\b/.test(lower) ||
    /\bgo\s+back\s+(?:to\s+)?(?:the\s+)?last\s+passage\b/.test(lower)) {
    return { type: "return-to-passage" };
  }

  // ── Jump to beginning / end ──
  if (/\b(?:jump|skip|go|move)\s+(?:to\s+)?(?:the\s+)?beginning\b/.test(lower)) {
    return { type: "first-chapter" };
  }
  if (/\b(?:jump|skip|go|move)\s+(?:to\s+)?(?:the\s+)?end\b/.test(lower)) {
    return { type: "last-chapter" };
  }

  // ── Move to middle of chapter ──
  if (/\b(?:move|go|jump|skip)\s+(?:to\s+)?(?:the\s+)?middle\s+(?:of\s+)?(?:the\s+)?chapter\b/.test(lower)) {
    return { type: "middle-of-chapter" };
  }

  // ── Next verse / Next N verses ──
  // "next verse", "go to next verse", "go to the next verse", "next two verses", "go forward one verse"
  const nextVerseMatch = lower.match(/\b(?:(?:go|move|jump|skip)\s+(?:to\s+)?(?:the\s+)?|go\s+)?(?:forward\s+)?next\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?verses?\b/) ||
    lower.match(/\bgo\s+forward\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?verses?\b/) ||
    lower.match(/\bgo\s+forward\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten))\b/);
  if (nextVerseMatch) {
    const count = nextVerseMatch[1] ? parseNumberWord(nextVerseMatch[1]) ?? 1 : 1;
    return { type: "next-verse", count };
  }
  // Standalone "next" (without "verse") after a reference context
  if (/^next$/.test(lower) || /^go\s+(?:to\s+the\s+)?next$/.test(lower)) {
    return { type: "next-verse", count: 1 };
  }

  // ── Previous verse / Previous N verses ──
  // "previous verse", "go to the previous verse", "go back two verses", "go back to the previous verse"
  const prevVerseMatch = lower.match(/\b(?:go\s+(?:back\s+)?(?:to\s+)?(?:the\s+)?)?(?:previous|prev|last)\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?verses?\b/) ||
    lower.match(/\bgo\s+back\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?verses?\b/) ||
    lower.match(/\bgo\s+back\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten))\b/);
  if (prevVerseMatch) {
    const count = prevVerseMatch[1] ? parseNumberWord(prevVerseMatch[1]) ?? 1 : 1;
    return { type: "prev-verse", count };
  }
  // Standalone "previous" / "back"
  if (/^(?:previous|prev|back|go\s+(?:back|to\s+the\s+back))$/.test(lower)) {
    return { type: "prev-verse", count: 1 };
  }

  // ── Verse range (relative) ──
  // "verse 7 to 9", "verse 7 through 9", "from verse 7 to verse 9", "read from 8 to 12"
  const rangePatterns = [
    /\b(?:go\s+to\s+|move\s+to\s+|take\s+me\s+to\s+|continue\s+to\s+|read\s+)?(?:from\s+)?verse\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:to|through|thru|and)\s+(?:verse\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/,
    /\bread\s+from\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:to|through|thru)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/,
    /\bread\s+from\s+verse\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:to|through|thru)\s+(?:verse\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/,
  ];
  for (const pattern of rangePatterns) {
    const rangeMatch = lower.match(pattern);
    if (rangeMatch) {
      const startVerse = parseNumberWord(rangeMatch[1]);
      const endVerse = parseNumberWord(rangeMatch[2]);
      if (startVerse !== null && endVerse !== null && endVerse >= startVerse) {
        return { type: "set-verse", verse: startVerse, endVerse };
      }
    }
  }

  // ── Skip to verse / Start from verse ──
  const skipVerseMatch = lower.match(/\b(?:skip|start|jump|move|go)\s+(?:to\s+)?(?:from\s+)?(?:verse\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/);
  if (skipVerseMatch) {
    const verse = parseNumberWord(skipVerseMatch[1]);
    if (verse !== null) return { type: "set-verse", verse };
  }

  // ── Next chapter / Next N chapters ──
  const nextChapterMatch = lower.match(/\b(?:go|move|jump|skip)\s+(?:to\s+)?(?:the\s+)?next\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?chapters?\b/) ||
    lower.match(/\bnext\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?chapters?\b/);
  if (nextChapterMatch) {
    const count = nextChapterMatch[1] ? parseNumberWord(nextChapterMatch[1]) ?? 1 : 1;
    return { type: "next-chapter", count };
  }

  // ── Previous chapter / Previous N chapters ──
  const prevChapterMatch = lower.match(/\b(?:go|move|jump|skip)\s+(?:to\s+)?(?:the\s+)?(?:previous|prev)\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?chapters?\b/) ||
    lower.match(/\b(?:previous|prev)\s+(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?chapters?\b/);
  if (prevChapterMatch) {
    const count = prevChapterMatch[1] ? parseNumberWord(prevChapterMatch[1]) ?? 1 : 1;
    return { type: "prev-chapter", count };
  }

  // ── First chapter ──
  if (/\b(?:go|move|jump|skip)\s+(?:to\s+)?(?:the\s+)?first\s+chapter\b/.test(lower) ||
    /\bfirst\s+chapter\b/.test(lower)) {
    return { type: "first-chapter" };
  }

  // ── Last chapter ──
  if (/\b(?:go|move|jump|skip)\s+(?:to\s+)?(?:the\s+)?last\s+chapter\b/.test(lower) ||
    /\blast\s+chapter\b/.test(lower)) {
    return { type: "last-chapter" };
  }

  // ── Go to chapter X ──
  const goChapterMatch = lower.match(/\b(?:go|move|jump|skip)\s+(?:to\s+)?(?:chapter\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b/);
  if (goChapterMatch) {
    const chapter = parseNumberWord(goChapterMatch[1]);
    if (chapter !== null) return { type: "set-chapter", chapter };
  }

  // ── Set verse (relative) ──
  // "go to verse 5", "verse 5", "move to verse 10", "continue to verse 15"
  const setVerseMatch = lower.match(/\b(?:go\s+to\s+|move\s+to\s+|take\s+me\s+to\s+|continue\s+to\s+)?verse\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/);
  if (setVerseMatch) {
    const verse = parseNumberWord(setVerseMatch[1]);
    if (verse !== null) return { type: "set-verse", verse };
  }

  // ── Set chapter (relative) ──
  // "go to chapter 3", "chapter 5"
  const setChapterMatch = lower.match(/\b(?:go\s+to\s+)?chapter\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b/);
  if (setChapterMatch) {
    const chapter = parseNumberWord(setChapterMatch[1]);
    if (chapter !== null) return { type: "set-chapter", chapter };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

/**
 * Strip filler words and normalize whitespace.
 */
function cleanTranscript(text: string): string {
  return normalizeSpokenNumbers(normalizeNumberedBookNames(text.toLowerCase()))
    .replace(/[’']/g, "'")
    .replace(/\b(?:due\s+to\s+ron[oa]my|due\s+toron[oa]my|due\s+to\s+economy|due\s+to\s+autonomy|due\s+autonomy|duty\s+ron[oa]my|duty\s+autonomy|dew\s+teron[oa]my|dewteron[oa]my|dew\s+tronomy|due\s+to\s+run\s+me|due\s+to\s+run\s+my|ditatonomy|the\s+theonomy|theonomy|deut\s+dynamometer|dynamometer)\b/g, " deuteronomy ")
    .replace(/\b(chapter|chap|ch|chapt|capter|captor|capture)\b/g, " chapter ")
    // Separate 'vs' or 'v' attached to numbers like '7vs7' -> '7 vs 7'
    .replace(/(\d)\s*(?:vs|vrs|v)\s*(\d)/gi, "$1:$2")
    .replace(/(\d)\s*(?:vs|vrs|v)\b/gi, "$1 verse ")
    .replace(/\b(?:vs|vrs|v)\s*(\d)/gi, " verse $1")
    .replace(/\b(verse|verses|vs|vrs|vase|vas|vass|buzz|bah|bus|bas|worse)\b/g, " verse ")
    .replace(/[–—]/g, "-")
    .replace(/(\d)\s*:\s*(\d)/g, "$1:$2")
    .replace(/[^\w\s:-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseScriptureReference(text: string): ParsedReference | null {
  const cleaned = cleanTranscript(text);
  if (!cleaned) return null;
  const tokens = cleaned.split(" ");

  const makeReference = (book: string, afterBookIdx: number): ParsedReference | null => {
    const after = tokens.slice(afterBookIdx);
    const suffix = after.join(" ");
    const singleChapter = BOOK_CHAPTERS[book] === 1;
    const verseOnly = suffix.match(/^verse\s+(\d+)(?:\s*(?:-|to|through|thru|and)\s*(?:verse\s+)?(\d+))?/);
    if (verseOnly) return {
      book, chapter: singleChapter ? 1 : null, verse: Number(verseOnly[1]),
      endVerse: verseOnly[2] ? Number(verseOnly[2]) : null, isRelative: false,
    };
    const ref = parseChapterVerseFromTokens(after);
    if (ref) {
      const trailingVerse = parseTrailingVerseAfterChapter(after, ref);
      if (trailingVerse) {
        ref.verse = trailingVerse.verse;
        ref.endVerse = trailingVerse.endVerse;
      }
      if (singleChapter && ref.chapter > 1 && ref.verse === null) {
        ref.verse = ref.chapter;
        ref.chapter = 1;
      }
      return { book, ...ref, isRelative: false };
    }
    // A bare book is useful context. A book-like word within ordinary speech
    // ("look at what God did") must not suppress the quotation search.
    if (after.length > 0 && !/^(?:chapter|verse)$/.test(suffix)) return null;
    return { book, chapter: null, verse: null, endVerse: null, isRelative: false };
  };

  const numbered = resolveNumberedBookWithTokens(cleaned);
  if (numbered) {
    const result = makeReference(numbered.book, numbered.afterBookIdx);
    if (result) return result;
  }

  // Exact aliases take priority over fuzzy matches; prefer the longest name.
  for (let len = Math.min(tokens.length, 5); len >= 1; len--) {
    for (let i = 0; i <= tokens.length - len; i++) {
      const candidate = tokens.slice(i, i + len).join(" ");
      const book = BOOK_ALIAS_MAP.get(candidate) ?? BOOK_ALIAS_MAP.get(candidate.replace(/\s+/g, ""));
      if (!book) continue;
      const result = makeReference(book, i + len);
      if (!result) continue;
      if (result.chapter === null && result.verse === null && i > 0 &&
          !/^(?:(?:let s|lets|please|can we|now|open|turn|go|read|take|bring|move|switch|to|the|book|of)\s*)+$/.test(tokens.slice(0, i).join(" "))) continue;
      return result;
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    if (!/^(?:\d|chapter$|verse$)/.test(tokens[i + 1] ?? "")) continue;
    const fuzzy = fuzzyMatchBook(tokens[i]);
    if (fuzzy) {
      const result = makeReference(fuzzy.book, i + 1);
      if (result) return result;
    }
  }
  if (hasMalformedBookReference(tokens)) return null;
  return parseRelativeReference(tokens);
}

function hasMalformedBookReference(tokens: string[]): boolean {
  return tokens.some((token, index) =>
    (BOOK_ALIAS_MAP.has(token) || fuzzyMatchBook(token) !== null) &&
    /^\d+$/.test(tokens[index + 1] ?? "") && tokens[index + 2] === "chapter",
  );
}

export function isLikelyScriptureReferenceAttempt(text: string): boolean {
  const parsed = parseScriptureReference(text);
  return parsed !== null || hasMalformedBookReference(cleanTranscript(text).split(" "));
}

/**
 * Parse a relative reference (no book name found).
 */
function parseRelativeReference(tokens: string[]): ParsedReference | null {
  const text = tokens.join(" ");
  const chapterMatch = text.match(/\bchapter\s+\d+/);
  if (chapterMatch?.index !== undefined) {
    const ref = parseChapterVerseFromTokens(text.slice(chapterMatch.index).split(" "));
    if (ref) return { book: null, ...ref, isRelative: true };
  }
  const verseMatch = text.match(/\bverse\s+(\d+)(?:\s*(?:-|to|through|thru|and)\s*(?:verse\s+)?(\d+))?/);
  if (!verseMatch) return null;
  return { book: null, chapter: null, verse: Number(verseMatch[1]),
    endVerse: verseMatch[2] ? Number(verseMatch[2]) : null, isRelative: true };
}

/**
 * Parse all possible Bible references from text.
 * Returns multiple candidates for jammed numbers (e.g. "231" → "2:31" and "23:1").
 * Chapter:verse splits are prioritized over chapter-only interpretations.
 */
export function parseScriptureReferenceAll(text: string): ParsedReference[] {
  const result = parseScriptureReference(text);
  if (!result) return [];

  // If we have a book + single number that could be jammed chapter:verse,
  // try all valid splits
  if (result.book && result.chapter !== null && result.verse === null) {
    const maxCh = BOOK_CHAPTERS[result.book];
    if (maxCh !== undefined) {
      const num = result.chapter;
      const numStr = String(num);

      if (num > maxCh && numStr.length >= 2 && !/\bchapter\b/i.test(text)) {
        const candidates: ParsedReference[] = [];

        // Try splitting into chapter:verse FIRST (higher priority)
        for (let splitAt = 1; splitAt < numStr.length; splitAt++) {
          const chStr = numStr.slice(0, splitAt);
          const vsStr = numStr.slice(splitAt);
          const ch = parseInt(chStr, 10);
          const vs = parseInt(vsStr, 10);

          if (ch >= 1 && ch <= maxCh && vs >= 1 && vs <= 176) {
            candidates.push({
              book: result.book,
              chapter: ch,
              verse: vs,
              endVerse: null,
              isRelative: false,
            });
          }
        }

        // Include chapter-only interpretation after splits
        if (num <= maxCh) {
          candidates.push(result);
        }

        if (candidates.length > 0) return candidates;
      }
    }
  }

  return [result];
}

export function createScriptureSpeechState(): ScriptureSpeechState {
  return {
    lastBook: null,
    lastChapter: null,
    lastVerse: null,
    lastReferenceTimestamp: 0,
  };
}

function stripCorrectionPrefix(text: string): { text: string; isCorrection: boolean } {
  let current = text.trim();
  let isCorrection = false;

  while (current) {
    const next = current.replace(CORRECTION_PREFIX_RE, "");
    if (next === current) break;
    current = next.trimStart();
    isCorrection = true;
  }

  return { text: current, isCorrection };
}

function classifySpeechReference(reference: ParsedReference, hasCorrection: boolean): ScriptureReferenceKind {
  if (reference.book && reference.chapter === null && reference.verse === null) {
    return "book_reference";
  }

  if (reference.verse !== null && reference.endVerse !== null) {
    return "range_reference";
  }

  if (reference.book && reference.chapter !== null) {
    return reference.verse !== null ? "verse_reference" : "chapter_reference";
  }

  if (!reference.book && reference.chapter !== null && reference.verse !== null) {
    return "relative_reference";
  }

  if (!reference.book && reference.chapter !== null) {
    return "relative_reference";
  }

  if (!reference.book && reference.verse !== null) {
    return hasCorrection ? "verse_reference" : "relative_reference";
  }

  return "relative_reference";
}

function updateSpeechState(state: ScriptureSpeechState, reference: ParsedReference, timestamp: number): void {
  delete state.pendingBookOrdinal;
  if (reference.book) state.lastBook = reference.book;
  state.lastChapter = reference.chapter;
  state.lastVerse = reference.verse;
  state.lastReferenceTimestamp = timestamp;
}

function resolveWithSpeechState(
  parsed: ParsedReference,
  state: ScriptureSpeechState,
  isCorrection: boolean,
  timestamp: number,
): ParsedReference | null {
  const sameBook = !parsed.book || parsed.book === state.lastBook;
  const resolved: ParsedReference = {
    ...parsed,
    book: parsed.book ?? state.lastBook,
    chapter: parsed.chapter ?? (sameBook && parsed.verse !== null ? state.lastChapter : null),
  };
  if (!resolved.book) return null;
  if (isCorrection && sameBook && parsed.chapter !== null && parsed.verse === null) {
    resolved.verse = state.lastVerse;
  }
  updateSpeechState(state, resolved, timestamp);
  return resolved;
}

/**
 * Resolve spoken scripture using conversational state.
 * This is the fast live path for book/chapter continuations and corrections.
 */
export function resolveScriptureSpeech(
  text: string,
  state: ScriptureSpeechState,
  timestamp = Date.now(),
): ScriptureSpeechResolution | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const inlineCorrection = trimmed.match(/\b(?:sorry|rather|i mean|correction|make that)\b/i);
  if (inlineCorrection && inlineCorrection.index! > 0) {
    const leading = resolveScriptureSpeech(trimmed.slice(0, inlineCorrection.index), state, timestamp);
    if (leading) {
      return resolveScriptureSpeech(trimmed.slice(inlineCorrection.index), state, timestamp) ?? leading;
    }
  }

  const lower = trimmed.toLowerCase();
  const { text: stripped, isCorrection } = stripCorrectionPrefix(lower);
  const ordinalText = stripped.replace(/[.,!?]/g, " ").replace(/\s+/g, " ").trim();
  const ordinalWithoutCommand = ordinalText.replace(/^(?:(?:please|now|let s|lets|open|turn|go|read|to|the|book|of)\s+)+/, "");
  const ordinalTokens = ordinalWithoutCommand.split(" ");
  const ordinals = ordinalTokens.map(resolveOrdinal);
  if (ordinals.length <= 3 && ordinals[0] && ordinals.every((digit) => digit === ordinals[0]) &&
      (!state.lastBook || ordinalWithoutCommand !== ordinalText || /^(?:first|second|third|1st|2nd|3rd|i{1,3})$/.test(ordinalTokens[0]))) {
    state.pendingBookOrdinal = { digit: ordinals[0], timestamp };
    return { book: null, chapter: null, verse: null, endVerse: null, isRelative: false,
      kind: "book_reference", shouldProject: false, isCorrection };
  }

  // Only the immediately following turn can complete an ordinal, within the
  // same short conversation window used for numeric continuations.
  const pendingOrdinal = state.pendingBookOrdinal;
  delete state.pendingBookOrdinal;
  if (pendingOrdinal && timestamp - pendingOrdinal.timestamp <= CORRECTION_WINDOW_MS) {
    const combined = normalizeNumberedBookNames(`${pendingOrdinal.digit} ${stripped}`);
    const parsed = parseScriptureReference(combined);
    if (parsed?.book?.startsWith(`${pendingOrdinal.digit} `) &&
        combined.toLowerCase().startsWith(parsed.book.toLowerCase())) {
      const resolved = resolveWithSpeechState({ ...parsed, isRelative: true }, state, isCorrection, timestamp);
      if (resolved) return { ...resolved, kind: classifySpeechReference(resolved, isCorrection),
        shouldProject: resolved.chapter !== null && resolved.verse !== null, isCorrection };
    }
  }

  const normalized = cleanTranscript(stripped);
  if (!normalized) return null;

  const bareNumber = parseNumberWord(normalized);
  if (bareNumber !== null && state.lastBook && (timestamp - state.lastReferenceTimestamp) <= CORRECTION_WINDOW_MS) {
    const resolved: ParsedReference = {
      book: state.lastBook,
      chapter: state.lastChapter ?? bareNumber,
      verse: state.lastChapter === null ? null : bareNumber,
      endVerse: null,
      isRelative: true,
    };
    updateSpeechState(state, resolved, timestamp);
    return { ...resolved, kind: classifySpeechReference(resolved, isCorrection),
      shouldProject: resolved.verse !== null, isCorrection };
  }

  const explicit = parseScriptureReference(normalized);
  let parsed = explicit;

  if (!parsed) return null;

  const resolved = resolveWithSpeechState(parsed, state, isCorrection, timestamp);
  if (!resolved) return null;

  const kind = classifySpeechReference(resolved, isCorrection);
  const shouldProject = resolved.chapter !== null && resolved.verse !== null;

  return {
    ...resolved,
    kind,
    shouldProject,
    isCorrection,
  };
}

/**
 * Parse a relative reference using context from a previous reference.
 * e.g., context = { book: "Romans", chapter: 8 } + "verse 28" → Romans 8:28
 */
export function resolveWithContext(
  parsed: ParsedReference,
  context: ScriptureContext,
): { book: string; chapter: number; verse: number | null } | null {
  // Complete reference: book + chapter (and optionally verse)
  if (parsed.book && parsed.chapter !== null) {
    return {
      book: parsed.book,
      chapter: parsed.chapter,
      verse: parsed.verse,
    };
  }

  // Relative reference: use context stack
  if (parsed.isRelative) {
    return resolveRelativeReference(parsed, context);
  }

  return null;
}

// ---------------------------------------------------------------------------
// Scripture context — stacked for book transitions
// ---------------------------------------------------------------------------

export interface ScriptureContextEntry {
  book: string;
  chapter: number;
  verse: number | null;
  timestamp: number;
}

export interface ScriptureContext {
  stack: ScriptureContextEntry[];
}

export function createScriptureContext(): ScriptureContext {
  return { stack: [] };
}

export function pushScriptureContext(
  ctx: ScriptureContext,
  book: string,
  chapter: number,
  verse: number | null,
  isRelative: boolean,
): ScriptureContext {
  const entry: ScriptureContextEntry = { book, chapter, verse, timestamp: Date.now() };

  if (isRelative) {
    // Relative reference ("verse 28") — append to stack
    return { stack: [entry, ...ctx.stack].slice(0, 10) };
  }

  // Explicit book mention — HARD RESET: clear entire previous context
  // "go back to genesis chapter 1" must not inherit John 3:16
  return { stack: [entry] };
}

/**
 * Resolve a relative reference using the most recent matching context.
 * "verse 28" → uses most recent book + chapter
 * "chapter 5" → uses most recent book
 */
/**
 * Resolve a relative reference using explicit priority rules.
 *
 * Resolution order:
 *   1. Most recent full reference (book + chapter) in the stack
 *   2. Most recent entry with a book (even without chapter)
 *   3. Return null — do not guess
 *
 * This prevents misbinding when the sermon jumps books:
 *   "John 3" → "Genesis 1" → "verse 2" → Genesis 1:2 (most recent full ref)
 *   "John 3" → "Genesis" → "verse 2" → null (no chapter for Genesis)
 */
export function resolveRelativeReference(
  parsed: ParsedReference,
  ctx: ScriptureContext,
): { book: string; chapter: number; verse: number | null } | null {
  if (ctx.stack.length === 0) return null;

  // Priority 1: Most recent entry with both book AND chapter
  const fullRef = ctx.stack.find((e) => e.chapter !== null);
  if (!fullRef) return null; // no chapter context — cannot resolve

  if (parsed.verse !== null && parsed.chapter === null) {
    // "verse 28" — needs book + chapter from context
    return { book: fullRef.book, chapter: fullRef.chapter, verse: parsed.verse };
  }

  if (parsed.chapter !== null) {
    // "chapter 5" — needs book from context, overrides chapter
    return { book: fullRef.book, chapter: parsed.chapter, verse: parsed.verse };
  }

  return null;
}
