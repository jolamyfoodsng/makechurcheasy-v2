/**
 * bibleEmbeddings.ts — Pre-computed embedding search for Bible verses
 *
 * The vectors live in one small binary file (8-bit numbers, ~12 MB for the whole KJV, made by
 * scripts/compact-bible-embeddings.cjs). A search compares the spoken sentence with every verse
 * (about 31,000 x 384 multiplications, a few milliseconds), so no index has to be built.
 *
 * Architecture:
 *   Query → Embed → compare with every verse → Top-K Results
 */
import type { FeatureExtractionPipeline } from "@xenova/transformers";

export interface EmbeddedVerse {
  book: string;
  chapter: number;
  verse: number;
  reference: string;
  text: string;
}

export interface EmbeddingSearchResult {
  book: string;
  chapter: number;
  verse: number;
  reference: string;
  text: string;
  score: number;
  semanticScore: number; // Added for reranker compatibility
}

// In-memory storage
let verses: EmbeddedVerse[] = [];
let vectors: Int8Array | null = null;
let scales: Float32Array | null = null;
let dims = 0;
let referenceIndex = new Map<string, number>();
let embeddingsLoadPromise: Promise<void> | null = null;

// Query embedding cache (LRU)
const queryCache = new Map<string, Float32Array>();
const QUERY_CACHE_MAX = 100;
let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

function getQueryExtractor(): Promise<FeatureExtractionPipeline> {
  extractorPromise ??= import("@xenova/transformers")
    .then(({ env, pipeline }) => {
      // The model (~23 MB, MiniLM fine-tuned on Bible versions) and the small program that runs it ship inside the app (public/mce-models,
      // public/mce-wasm), so quote search works with no internet. They sit under their own folder names
      // because the page server answers every unknown address with index.html, and the browser cache is
      // also checked under the local path, so an old page saved under "/models/" would be read as the model.
      if (env) {
        const base = import.meta.env.BASE_URL;
        env.allowLocalModels = true;
        env.allowRemoteModels = false;
        env.localModelPath = `${base}mce-models/`;
        // One thread keeps the CPU low on low-end laptops and needs no special page headers.
        const wasm = env.backends?.onnx?.wasm;
        if (wasm) {
          wasm.wasmPaths = `${base}mce-wasm/`;
          wasm.numThreads = 1;
        }
      }
      return pipeline("feature-extraction", "mce/bible-minilm");
    })
    .catch((error) => {
      extractorPromise = null;
      throw error;
    });
  return extractorPromise;
}

let embeddingsAttempted = false;

/**
 * Load the pre-computed embeddings (about 12 MB). Call once on app init — later searches use
 * the in-memory copy. Safe on low-end laptops: no big JSON parse and nothing is built.
 */
export function loadBibleEmbeddings(): Promise<void> {
  if (vectors || embeddingsAttempted) return Promise.resolve();
  // A transcript can produce several quote searches at the same time. Share
  // one load so concurrent searches never read the files more than once.
  if (embeddingsLoadPromise) return embeddingsLoadPromise;

  embeddingsLoadPromise = loadBibleEmbeddingsInternal().finally(() => {
    embeddingsAttempted = true;
    embeddingsLoadPromise = null;
  });
  return embeddingsLoadPromise;
}

type BibleText = Record<string, Record<string, Record<string, string>>>;

async function loadBibleEmbeddingsInternal(): Promise<void> {
  try {
    const base = import.meta.env.BASE_URL;
    const [binRes, refsRes, textRes] = await Promise.all([
      fetch(`${base}bible-embeddings-en.bin`),
      fetch(`${base}bible-embeddings-en-refs.json`),
      fetch(`${base}bible-kjv.json`),
    ]);
    if (!binRes.ok || !refsRes.ok || !textRes.ok) throw new Error("embedding files not found");

    const buffer = await binRes.arrayBuffer();
    const header = new Uint32Array(buffer, 0, 2);
    const rows = header[0];
    const width = header[1];
    const rowScales = new Float32Array(buffer, 8, rows);
    const rowVectors = new Int8Array(buffer, 8 + rows * 4, rows * width);

    const refs = (await refsRes.json()) as { books: string[]; verses: Array<[number, number, number]> };
    const text = (await textRes.json()) as BibleText;
    if (refs.verses.length !== rows) throw new Error("embedding files do not match");

    const list: EmbeddedVerse[] = new Array(rows);
    const lookup = new Map<string, number>();
    for (let i = 0; i < rows; i++) {
      const [bookIndex, chapter, verse] = refs.verses[i];
      const book = refs.books[bookIndex];
      const reference = `${book} ${chapter}:${verse}`;
      list[i] = { book, chapter, verse, reference, text: String(text[book]?.[chapter]?.[verse] ?? "") };
      lookup.set(reference, i);
    }

    verses = list;
    referenceIndex = lookup;
    scales = rowScales;
    dims = width;
    vectors = rowVectors;
  } catch (error) {
    // Fall back cleanly to the lexical & fuzzy search pipeline.
    console.info("[BibleEmbeddings] Embeddings not available, using lexical & fuzzy search:", error);
  }
}

/**
 * Check if embeddings are loaded and ready.
 */
export function hasEmbeddings(): boolean {
  return vectors !== null && verses.length > 0;
}

/** Similarity (cosine, vectors are unit length) between a query and the verse at `index`. */
function similarityAt(query: Float32Array, index: number): number {
  const data = vectors!;
  const offset = index * dims;
  let dot = 0;
  for (let i = 0; i < dims; i++) dot += query[i] * data[offset + i];
  return dot * scales![index];
}

/**
 * The `limit` verses closest to the query (exact, every verse is compared), best first.
 * One pass over the 8-bit vectors, four sums at a time, keeping only a short sorted list: no
 * array of all 31,000 scores is built or sorted, so it takes about 10 ms and allocates almost nothing.
 */
function closestVerses(query: Float32Array, limit: number, minScore: number): Array<{ id: number; similarity: number }> {
  const data = vectors!;
  const rowScales = scales!;
  const width = dims;
  const rows = verses.length;
  const ids = new Int32Array(limit);
  const sims = new Float32Array(limit);
  let count = 0;
  let floor = minScore;
  const fullWidth = width - (width % 4);
  for (let row = 0, offset = 0; row < rows; row++, offset += width) {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
    let i = 0;
    for (; i < fullWidth; i += 4) {
      s0 += query[i] * data[offset + i];
      s1 += query[i + 1] * data[offset + i + 1];
      s2 += query[i + 2] * data[offset + i + 2];
      s3 += query[i + 3] * data[offset + i + 3];
    }
    for (; i < width; i++) s0 += query[i] * data[offset + i];
    const similarity = (s0 + s1 + s2 + s3) * rowScales[row];
    if (similarity < floor) continue;
    // Insert into the sorted short list (best first).
    let pos = count < limit ? count : limit - 1;
    while (pos > 0 && sims[pos - 1] < similarity) {
      sims[pos] = sims[pos - 1];
      ids[pos] = ids[pos - 1];
      pos--;
    }
    sims[pos] = similarity;
    ids[pos] = row;
    if (count < limit) count++;
    if (count === limit) floor = Math.max(minScore, sims[limit - 1]);
  }
  const out: Array<{ id: number; similarity: number }> = new Array(count);
  for (let k = 0; k < count; k++) out[k] = { id: ids[k], similarity: sims[k] };
  return out;
}

/**
 * Get or compute the embedding for a query string.
 * Uses the browser-based transformers.js pipeline.
 */
export async function embedQuery(text: string): Promise<Float32Array | null> {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return null;

  // Check cache
  const cached = queryCache.get(normalized);
  if (cached) return cached;

  try {
    const extractor = await getQueryExtractor();
    const output = await extractor(normalized, { pooling: "mean", normalize: true });
    const embedding = new Float32Array(output.data);

    // Cache
    if (queryCache.size >= QUERY_CACHE_MAX) {
      const firstKey = queryCache.keys().next().value;
      if (firstKey) queryCache.delete(firstKey);
    }
    queryCache.set(normalized, embedding);

    return embedding;
  } catch (err) {
    console.warn("[BibleEmbeddings] Failed to compute query embedding:", err);
    return null;
  }
}

/**
 * Search for verses similar to the query text using HNSW index.
 * Includes concept-based candidate injection for sermon-style queries.
 * Returns candidates for reranking.
 */
export async function searchByEmbedding(
  query: string,
  limit = 30,
  minScore = 0.25,
): Promise<EmbeddingSearchResult[]> {
  if (!vectors || verses.length === 0) return [];

  const queryEmbedding = await embedQuery(query);
  if (!queryEmbedding) return [];

  if (queryEmbedding.length !== dims) return [];

  // Compare with every verse and keep the best `limit` (more candidates are kept for reranking).
  const top = closestVerses(queryEmbedding, limit, minScore);

  // Build candidate map
  const candidateMap = new Map<string, EmbeddingSearchResult>();
  for (const { id, similarity } of top) {
    const verse = verses[id];
    candidateMap.set(verse.reference, {
      book: verse.book,
      chapter: verse.chapter,
      verse: verse.verse,
      reference: verse.reference,
      text: verse.text,
      score: similarity,
      semanticScore: similarity,
    });
  }

  // Inject concept-related verses
  try {
    const { getConceptVerses } = await import("./scriptureReranker");
    const conceptVerses = getConceptVerses(query);

    for (const ref of conceptVerses) {
      if (candidateMap.has(ref)) continue;

      // Find verse in our list
      const verseIdx = referenceIndex.get(ref);
      if (verseIdx === undefined) continue;

      // Compute semantic similarity for this verse
      const similarity = similarityAt(queryEmbedding, verseIdx);
      if (similarity >= minScore) {
        const verse = verses[verseIdx];
        candidateMap.set(ref, {
          book: verse.book,
          chapter: verse.chapter,
          verse: verse.verse,
          reference: verse.reference,
          text: verse.text,
          score: similarity,
          semanticScore: similarity,
        });
      }
    }
  } catch {
    // Reranker not available — continue without concept injection
  }

  return Array.from(candidateMap.values());
}
