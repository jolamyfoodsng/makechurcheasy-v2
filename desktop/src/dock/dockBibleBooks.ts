/**
 * Book lists for the Dock's book picker, limited to the books the active
 * translation has. Partial translations such as TPT leave out books (no Exodus
 * yet), and listing them would open an empty "No Verses Available" chapter.
 */

/** Keep only books the translation has; with no list (still loading), keep all. */
export function filterBooksForTranslation(
  books: readonly string[],
  available: ReadonlySet<string> | null,
): string[] {
  if (!available || available.size === 0) return [...books];
  return books.filter((book) => available.has(book));
}

/** The next or previous book the translation has, skipping missing books. */
export function getAdjacentAvailableBook(
  order: readonly string[],
  current: string,
  delta: -1 | 1,
  available: ReadonlySet<string> | null,
): string | null {
  let index = order.indexOf(current);
  if (index < 0) return null;
  for (index += delta; index >= 0 && index < order.length; index += delta) {
    const book = order[index];
    if (!available || available.size === 0 || available.has(book)) return book;
  }
  return null;
}
