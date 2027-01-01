import i18n from "../i18n";
/**
 * importSafety.ts — checks a file before it is imported (Studio, Media page, Dock).
 *
 * The file name alone is not trusted: a program renamed to "song.jpg" or "notes.pdf" is caught by
 * looking at the first bytes of the file. Programs and scripts (Windows .exe/.msi/.dll/.bat,
 * macOS .app/.dmg/.pkg, Linux ELF, shell and script files, installers) are never imported.
 * Documents must really be the kind of file their name says (a PDF starts with "%PDF", Word and
 * PowerPoint files are zip packages with the right parts inside).
 */

/** Programs, scripts, installers and system files. Never imported, whatever the file really contains. */
export const BLOCKED_IMPORT_EXTENSIONS = new Set([
  "exe", "msi", "msp", "dll", "sys", "drv", "scr", "com", "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "wsf", "wsh", "hta", "cpl", "lnk", "reg", "inf", "pif", "gadget", "jar", "apk", "ipa",
  "js", "mjs", "cjs", "jse", "sh", "bash", "zsh", "command", "py", "pl", "rb", "php", "app", "dmg", "pkg", "deb", "rpm", "appimage", "bin", "run", "iso", "img", "so", "dylib",
]);

/** Old binary Office / Apple formats the Studio cannot read. The message tells people what to do instead. */
const LEGACY_FORMATS: Record<string, string> = {
  get doc() { return i18n.t("ui.oldWordDocFilesCannotBeRead"); },
  get ppt() { return i18n.t("ui.oldPowerpointPptFilesCannotBeRead"); },
  get pps() { return i18n.t("ui.oldPowerpointPpsFilesCannotBeRead"); },
  get ppsx() { return i18n.t("ui.slideShowFilesPpsxCannotBeRead"); },
  key: "Keynote files cannot be read. In Keynote choose File → Export To → PowerPoint or PDF.",
  get pages() { return i18n.t("ui.pagesFilesCannotBeReadInPages"); },
  get xls() { return i18n.t("ui.spreadsheetsAreNotDocumentsTheStudioCan"); },
  get xlsx() { return i18n.t("ui.spreadsheetsAreNotDocumentsTheStudioCan"); },
  get gdoc() { return i18n.t("ui.aGoogleDocsShortcutHasNoContent"); },
  get gslides() { return i18n.t("ui.aGoogleSlidesShortcutHasNoContent"); },
};

export interface ImportCheck {
  ok: boolean;
  /** Plain words for the person, when not ok. */
  reason?: string;
}

const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

async function readHead(file: File, bytes: number): Promise<Uint8Array> {
  try {
    return new Uint8Array(await file.slice(0, bytes).arrayBuffer());
  } catch {
    return new Uint8Array();
  }
}

const startsWith = (head: Uint8Array, bytes: number[]) => bytes.length <= head.length && bytes.every((b, i) => head[i] === b);
const ascii = (head: Uint8Array, from: number, to: number) => String.fromCharCode(...Array.from(head.slice(from, to)));

/** The first bytes of a program: Windows (MZ), Linux (ELF), macOS (Mach-O) or a script (#!). */
function programKind(head: Uint8Array): string {
  if (startsWith(head, [0x4d, 0x5a])) return i18n.t("ui.aWindowsProgram");
  if (startsWith(head, [0x7f, 0x45, 0x4c, 0x46])) return i18n.t("ui.aLinuxProgram");
  if (startsWith(head, [0xcf, 0xfa, 0xed, 0xfe]) || startsWith(head, [0xce, 0xfa, 0xed, 0xfe]) || startsWith(head, [0xca, 0xfe, 0xba, 0xbe]) || startsWith(head, [0xfe, 0xed, 0xfa, 0xce]) || startsWith(head, [0xfe, 0xed, 0xfa, 0xcf])) return i18n.t("ui.aMacosProgram");
  if (startsWith(head, [0x23, 0x21])) return i18n.t("ui.aScript");
  return "";
}

const hasBinary = (head: Uint8Array) => head.slice(0, 4096).some((b) => b === 0);

export const MAX_DOCUMENT_BYTES = 200 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * kind "media" = a picture, video or sound; "document" = PDF, Word, PowerPoint, OpenDocument, RTF,
 * text, Markdown or web page.
 */
export async function checkImportFile(file: File, kind: "media" | "document"): Promise<ImportCheck> {
  const ext = extOf(file.name);
  if (BLOCKED_IMPORT_EXTENSIONS.has(ext)) {
    return { ok: false, reason: i18n.t("ui.isAProgramOrScriptNotA", { name: file.name }) };
  }
  if (LEGACY_FORMATS[ext]) return { ok: false, reason: LEGACY_FORMATS[ext] };
  if (file.size === 0) return { ok: false, reason: i18n.t("ui.isEmpty", { name: file.name }) };
  if (kind === "document" && ["txt", "md", "markdown", "html", "htm", "rtf"].includes(ext) && file.size > 20 * 1024 * 1024) {
    return { ok: false, reason: i18n.t("ui.isATextFileBiggerThan20", { name: file.name }) };
  }
  if (kind === "document" && file.size > MAX_DOCUMENT_BYTES) return { ok: false, reason: i18n.t("ui.isBiggerThan200Mb", { name: file.name }) };
  if (kind === "media" && file.size > MAX_MEDIA_BYTES) return { ok: false, reason: i18n.t("ui.isBiggerThan2Gb", { name: file.name }) };

  const head = await readHead(file, 4100);
  const program = programKind(head);
  if (program) return { ok: false, reason: i18n.t("ui.isWithADifferentNameOnIt", { name: file.name, program }) };

  if (kind === "media") return { ok: true };

  const wrong = (what: string) => ({ ok: false, reason: i18n.t("ui.isNotARealFileItsContent", { name: file.name, what }) });
  if (ext === "pdf") return startsWith(head, [0x25, 0x50, 0x44, 0x46]) || ascii(head, 0, 1024).includes("%PDF-") ? { ok: true } : wrong("PDF");
  if (ext === "docx" || ext === "pptx" || ext === "odt" || ext === "odp") {
    if (!startsWith(head, [0x50, 0x4b, 0x03, 0x04])) return wrong(ext === "docx" ? "Word" : ext === "pptx" ? "PowerPoint" : "OpenDocument");
    return { ok: true };
  }
  if (ext === "rtf") return ascii(head, 0, 5) === "{\\rtf" ? { ok: true } : wrong("RTF");
  if (["txt", "md", "markdown", "html", "htm"].includes(ext)) {
    return hasBinary(head) ? { ok: false, reason: i18n.t("ui.containsBinaryDataSoItIsNot", { name: file.name }) } : { ok: true };
  }
  return { ok: false, reason: i18n.t("ui.isNotADocumentTypeTheStudio", { name: file.name }) };
}

/** Document types the Studio turns into pages. */
export const DOCUMENT_EXTENSIONS = ["pdf", "docx", "pptx", "odt", "odp", "rtf", "txt", "md", "markdown", "html", "htm"] as const;
export const DOCUMENT_ACCEPT = [".pdf", ".docx", ".pptx", ".odt", ".odp", ".rtf", ".txt", ".md", ".html", ".htm", "application/pdf"].join(",");
