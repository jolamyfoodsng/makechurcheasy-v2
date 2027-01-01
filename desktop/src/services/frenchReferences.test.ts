import { describe, expect, it } from "vitest";
import { BOOK_CHAPTERS } from "../dock/dockTypes";
import { frenchBookIsUnclear, frenchReferenceToEnglish, looksFrench } from "./frenchReferences";
import { parseScriptureIntent, parseScriptureReference } from "./scriptureParser";

const read = (text: string) => {
  const english = frenchReferenceToEnglish(text);
  const ref = parseScriptureReference(english ?? text);
  return ref && [ref.book, ref.chapter, ref.verse, ref.endVerse ?? null];
};

describe("French Bible references", () => {
  it.each([
    ["Jean 3:16", ["John", 3, 16, null]],
    ["Jean 3, 16", ["John", 3, 16, null]],
    ["Jean trois seize", ["John", 3, 16, null]],
    ["Jean chapitre 3 verset 16", ["John", 3, 16, null]],
    ["Ouvrons nos Bibles dans Jean chapitre trois verset seize.", ["John", 3, 16, null]],
    ["Lisons dans l'évangile de Jean, au chapitre 3, à partir du verset 16", ["John", 3, 16, null]],
    ["le verset 16 du chapitre 3 de l’évangile selon Jean", ["John", 3, 16, null]],
    ["au troisième chapitre de Jean, verset 16", ["John", 3, 16, null]],
    ["Matthieu chapitre 5 versets 3 à 12", ["Matthew", 5, 3, 12]],
    ["Matthieu 5:3-12", ["Matthew", 5, 3, 12]],
    ["Matthieu 5 du verset 3 jusqu'au verset 12", ["Matthew", 5, 3, 12]],
    ["Genèse chapitre un verset un", ["Genesis", 1, 1, null]],
    ["Ésaïe quarante verset trente et un", ["Isaiah", 40, 31, null]],
    ["Psaume 23 verset 1", ["Psalms", 23, 1, null]],
    ["Psaume cent dix-neuf verset cent cinq", ["Psalms", 119, 105, null]],
    ["Psaume quatre-vingt-onze verset un", ["Psalms", 91, 1, null]],
    ["Psaume soixante et onze", ["Psalms", 71, null, null]],
    ["Psaume quatre-vingt-dix-neuf", ["Psalms", 99, null, null]],
    ["Romains 8 verset 28", ["Romans", 8, 28, null]],
    ["l'épître de Paul aux Romains, chapitre 8, verset 28", ["Romans", 8, 28, null]],
    ["1 Corinthiens 13:4", ["1 Corinthians", 13, 4, null]],
    ["première épître de Paul aux Corinthiens chapitre 13 verset 4", ["1 Corinthians", 13, 4, null]],
    ["Premier Épitreau Corinthiens Chapitre 13, verset 4.", ["1 Corinthians", 13, 4, null]],
    ["Premier épitre au Corinthien Chapitre 13 verset 4.", ["1 Corinthians", 13, 4, null]],
    ["deuxième Timothée chapitre 1 verset 7", ["2 Timothy", 1, 7, null]],
    ["Première de Jean chapitre 1 verset 9", ["1 John", 1, 9, null]],
    ["troisième épître de Jean verset 2", ["3 John", 1, 2, null]],
    ["premier livre des Rois chapitre 18 verset 21", ["1 Kings", 18, 21, null]],
    ["Actes des Apôtres chapitre 2 verset 38", ["Acts", 2, 38, null]],
    ["Jude verset 24", ["Jude", 1, 24, null]],
    ["Apocalypse 21 verset 4", ["Revelation", 21, 4, null]],
    ["Jacques 1:5", ["James", 1, 5, null]],
    ["Hébreux onze un", ["Hebrews", 11, 1, null]],
    ["chapitre 3 verset 16", [null, 3, 16, null]],
    ["lisons le verset dix-sept", [null, null, 17, null]],
    ["Ouvrons nos Bibles dans Jean", ["John", null, null, null]],
  ])("reads %s", (spoken, expected) => {
    expect(read(spoken)).toEqual(expected);
  });

  it("knows every book, with its last chapter", () => {
    const names = `Genèse Exode Lévitique Nombres Deutéronome Josué Juges Ruth 1_Samuel 2_Samuel 1_Rois 2_Rois 1_Chroniques
      2_Chroniques Esdras Néhémie Esther Job Psaumes Proverbes Ecclésiaste Cantique_des_Cantiques Ésaïe Jérémie Lamentations
      Ézéchiel Daniel Osée Joël Amos Abdias Jonas Michée Nahum Habacuc Sophonie Aggée Zacharie Malachie Matthieu Marc Luc Jean
      Actes Romains 1_Corinthiens 2_Corinthiens Galates Éphésiens Philippiens Colossiens 1_Thessaloniciens 2_Thessaloniciens
      1_Timothée 2_Timothée Tite Philémon Hébreux Jacques 1_Pierre 2_Pierre 1_Jean 2_Jean 3_Jean Jude Apocalypse`
      .split(/\s+/).map((n) => n.replace(/_/g, " "));
    const books = Object.keys(BOOK_CHAPTERS);
    expect(names).toHaveLength(66);
    expect(new Set(names.map((n) => read(`${n} chapitre 1 verset 2`)?.[0]))).toEqual(new Set(books));
    for (const n of names) expect(read(`${n} chapitre 1 verset 2`)?.slice(1)).toEqual([1, 2, null]);
  });

  it("reads every number from 1 to 176 the way it is said", () => {
    const units = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize",
      "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
    const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
    const say = (n: number): string => {
      if (n >= 100) return `cent ${say(n - 100)}`.trim();
      if (n < 20) return units[n];
      const ten = Math.floor(n / 10);
      const rest = ten === 7 || ten === 9 ? n - (ten - 1) * 10 : n % 10;
      if (rest === 0) return ten === 8 ? "quatre-vingts" : tens[ten];
      return ten < 8 && (rest === 1 || rest === 11) ? `${tens[ten]} et ${units[rest]}` : `${tens[ten]}-${units[rest]}`;
    };
    for (let n = 1; n <= 176; n++) expect([n, read(`Psaume 119 verset ${say(n)}`)?.[2]]).toEqual([n, n]);
  });

  it.each([
    ["verset suivant", { type: "next-verse", count: 1 }],
    ["Passons au prochain verset", { type: "next-verse", count: 1 }],
    ["les deux versets suivants", { type: "next-verse", count: 2 }],
    ["le verset précédent", { type: "prev-verse", count: 1 }],
    ["chapitre suivant", { type: "next-chapter", count: 1 }],
    ["le chapitre précédent", { type: "prev-chapter", count: 1 }],
    ["allons au verset 5", { type: "set-verse", verse: 5 }],
  ])("follows %s", (spoken, expected) => {
    expect(parseScriptureIntent(frenchReferenceToEnglish(spoken) ?? "")).toEqual(expected);
  });

  it("hears a correction and a number on its own", () => {
    expect(frenchReferenceToEnglish("pardon, verset 17")).toBe("sorry verse 17");
    expect(frenchReferenceToEnglish("Jean 3:16, pardon, 4:16")).toBe("John chapter 3 verse 16 sorry chapter 4 verse 16");
    expect(frenchReferenceToEnglish("seize.")).toBe("16");
  });

  it.each([
    "Le 3 janvier nous avons prié avec vous.",
    "La 2 est pour les enfants de l'église.",
    "Il est 5 heures et nous sommes dans la joie.",
    "Il y a de 3 à 4 personnes dans le groupe.",
    "Jean a dit que nous sommes tous frères.",
    "Pierre et Jacques sont venus avec 3 amis.",
    "Car Dieu a tant aimé le monde qu'il a donné son Fils unique.",
    "Un jour, Marc est venu me voir.",
    "Corinthiens chapitre 13 verset 4",
  ])("opens nothing for: %s", (spoken) => {
    expect(frenchReferenceToEnglish(spoken)).toBe("");
  });

  it.each([
    "John chapter 3 verse 16", "Open your Bibles to Romans 8:28", "Daniel 3:5", "First Corinthians 13 verse 4", "next verse",
    "For God so loved the world that He gave His only begotten Son", "go to verse 5", "Job 3 verse 5", "16", "Lamentations 3:22",
  ])("leaves English alone: %s", (spoken) => {
    expect(frenchReferenceToEnglish(spoken)).toBeNull();
  });

  it.each([
    "Song 91, verset 1.", "Somme 91, verset 1.", "Ezechaltris40, verset 31.", "Eye Chalpris 40, verset 31.", "Brush alpite rose, verset 1.",
    "Il brushalprite rose, verset 1.", "Deuxième Timothée, Chapris Crain, verset 7.", "Deuxième aimanté, chapitre, verset 7.",
    "Ouvrons nos bibles d'anges chapitre 3, verset 16.", "Premier puisque Corinthiens chapitre 13, verset 4.",
    "le verset 16 du chapitre 3 de Jambe",
  ])("knows the book is unclear: %s", (spoken) => {
    expect(frenchBookIsUnclear(spoken)).toBe(true);
  });

  it.each([
    "Verset 1.", "Lisons le verset vingt.", "Chapitre 4, verset 2", "allons au verset 5", "Continuons au verset 5", "le verset suivant",
    "Regardez ce que Paul dit au verset 5", "Maintenant, au chapitre 4, verset 2", "Car Dieu a tant aimé le monde, verset 16",
    "le verset 5 de ce chapitre", "Jean dit au verset 5", "Amen, verset 6", "pardon, verset 17", "Mes frères, lisons ensemble le verset 8",
    "Jean chapitre 3 verset 16", "le verset 16 du chapitre 3 de Jean", "le chapitre 3 de Jean, verset 16", "John chapter 3 verse 16", "next verse",
    "Le 3 janvier nous avons prié avec vous.",
  ])("does not call the book unclear: %s", (spoken) => {
    expect(frenchBookIsUnclear(spoken)).toBe(false);
  });

  it("tells French from English", () => {
    expect(looksFrench("Car Dieu a tant aimé le monde")).toBe(true);
    expect(looksFrench("For God so loved the world")).toBe(false);
    expect(looksFrench("la la la")).toBe(false);
  });
});
