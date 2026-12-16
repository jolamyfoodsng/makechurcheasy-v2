#!/usr/bin/env node
/**
 * compact-bible-embeddings.cjs
 *
 * Turns the huge public/bible-embeddings-kjv.json (verse text + 384 decimals per verse, ~257 MB)
 * into two small files the app reads directly:
 *   public/bible-embeddings-en.bin        8-bit vectors + one scale per verse (~12 MB)
 *   public/bible-embeddings-en-refs.json  book / chapter / verse per row (verse text comes from bible-kjv.json)
 *
 * Usage: node --max-old-space-size=6144 scripts/compact-bible-embeddings.cjs [input.json]
 * (No model download: it only re-saves vectors that already exist.)
 *
 * .bin layout (little endian): uint32 rows, uint32 dims, float32 scale[rows], int8 vectors[rows*dims].
 * A stored value times its row's scale gives the original number (vectors are unit length).
 */
const fs = require("fs");
const path = require("path");

const PUBLIC = path.join(__dirname, "..", "public");
const INPUT = process.argv[2] || path.join(PUBLIC, "bible-embeddings-kjv.json");
const BIN = path.join(PUBLIC, "bible-embeddings-en.bin");
const REFS = path.join(PUBLIC, "bible-embeddings-en-refs.json");

console.log(`Reading ${INPUT} ...`);
const rows = JSON.parse(fs.readFileSync(INPUT, "utf8"));
const n = rows.length;
const dims = rows[0].embedding.length;
console.log(`${n} verses, ${dims} numbers each`);

const header = Buffer.alloc(8);
header.writeUInt32LE(n, 0);
header.writeUInt32LE(dims, 4);
const scales = new Float32Array(n);
const data = new Int8Array(n * dims);
const books = [];
const refs = [];

for (let i = 0; i < n; i++) {
  const row = rows[i];
  let max = 0;
  for (let d = 0; d < dims; d++) max = Math.max(max, Math.abs(row.embedding[d]));
  const scale = max > 0 ? max / 127 : 1;
  scales[i] = scale;
  for (let d = 0; d < dims; d++) data[i * dims + d] = Math.round(row.embedding[d] / scale);
  let b = books.indexOf(row.book);
  if (b < 0) { b = books.length; books.push(row.book); }
  refs.push([b, row.chapter, row.verse]);
}

fs.writeFileSync(BIN, Buffer.concat([header, Buffer.from(scales.buffer), Buffer.from(data.buffer)]));
fs.writeFileSync(REFS, JSON.stringify({ dims, books, verses: refs }));
const mb = (f) => (fs.statSync(f).size / 1024 / 1024).toFixed(1);
console.log(`Wrote ${BIN} (${mb(BIN)} MB) and ${REFS} (${mb(REFS)} MB)`);
