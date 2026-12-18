/**
 * shortReference.ts - "1 Samuel 2:2" -> "1 Sam 2:2", for chips that are short on space.
 * Only English book names are shortened; anything else is returned as it came in.
 */

const SHORT_BOOKS: ReadonlyArray<readonly [string, string]> = [
  ["Song of Solomon", "Song"], ["Song of Songs", "Song"],
  ["1 Corinthians", "1 Cor"], ["2 Corinthians", "2 Cor"],
  ["1 Thessalonians", "1 Thess"], ["2 Thessalonians", "2 Thess"],
  ["1 Chronicles", "1 Chr"], ["2 Chronicles", "2 Chr"],
  ["Deuteronomy", "Deut"], ["Lamentations", "Lam"], ["Ecclesiastes", "Eccl"],
  ["Habakkuk", "Hab"], ["Zephaniah", "Zeph"], ["Philippians", "Phil"], ["Philemon", "Phm"],
  ["Colossians", "Col"], ["Revelation", "Rev"], ["Nehemiah", "Neh"], ["Zechariah", "Zech"],
  ["Ephesians", "Eph"], ["Galatians", "Gal"], ["Leviticus", "Lev"], ["Proverbs", "Prov"],
  ["Jeremiah", "Jer"], ["Obadiah", "Obad"], ["Matthew", "Matt"], ["Malachi", "Mal"],
  ["1 Samuel", "1 Sam"], ["2 Samuel", "2 Sam"], ["1 Timothy", "1 Tim"], ["2 Timothy", "2 Tim"],
  ["Genesis", "Gen"], ["Numbers", "Num"], ["Judges", "Judg"], ["Ezekiel", "Ezek"],
  ["Hebrews", "Heb"], ["Romans", "Rom"], ["Isaiah", "Isa"], ["Joshua", "Josh"],
  ["1 Kings", "1 Kgs"], ["2 Kings", "2 Kgs"], ["1 Peter", "1 Pet"], ["2 Peter", "2 Pet"],
  ["Exodus", "Ex"], ["Esther", "Est"], ["Psalms", "Ps"], ["Psalm", "Ps"], ["Daniel", "Dan"],
  ["Hosea", "Hos"], ["Haggai", "Hag"], ["James", "Jas"], ["Micah", "Mic"], ["Nahum", "Nah"],
];

export function shortReference(label: string): string {
  for (const [book, short] of SHORT_BOOKS) {
    if (label.startsWith(`${book} `)) return `${short}${label.slice(book.length)}`;
  }
  return label;
}
