import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { getEmbeddings, RAG_COLLECTION, RAG_INDEX_NAME } from './config.js';
import { buildAllDocuments } from './buildDocuments.js';
import { getCollection, ensureVectorSearchIndex } from './vectorStore.js';

const EMBED_BATCH_SIZE = 10;
const INSERT_BATCH_SIZE = 25;
const MAX_RETRIES = 4;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(label, task) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      const message = String(error?.message || '');
      const retryable = /429|rate|quota|RESOURCE_EXHAUSTED|503|overloaded|timeout|ECONNRESET/i.test(message);
      if (!retryable || attempt === MAX_RETRIES) break;
      const delay = 1500 * 2 ** (attempt - 1);
      console.warn(`[rag] ${label} failed (attempt ${attempt}), retrying in ${delay}ms`);
      await wait(delay);
    }
  }
  throw lastError;
}

/**
 * Embed all public SonicBay documents and replace the RAG collection contents.
 * Returns a safe summary (no secrets).
 */
export async function ingestRag({ onProgress } = {}) {
  const progress = typeof onProgress === 'function' ? onProgress : () => {};

  if (mongoose.connection.readyState !== 1) await connectDB();
  const connection = mongoose.connection;
  const collection = await getCollection();
  const embeddings = getEmbeddings();

  progress('building documents');
  const documents = await buildAllDocuments();
  if (!documents.length) {
    throw new Error('No documents to ingest.');
  }

  progress('probing embedding dimensions');
  const probe = await withRetry('embed probe', () => embeddings.embedQuery('sonicbay headphones catalog'));
  const dimensions = Array.isArray(probe) ? probe.length : 0;
  if (!dimensions) throw new Error('Embedding probe returned an empty vector.');
  console.log(`[rag] embedding vector length = ${dimensions}, documents = ${documents.length}`);

  // Embed everything first so live chat keeps working while we swap data.
  progress('embedding documents');
  const vectors = [];
  for (let i = 0; i < documents.length; i += EMBED_BATCH_SIZE) {
    const batch = documents.slice(i, i + EMBED_BATCH_SIZE);
    const texts = batch.map((doc) => doc.pageContent);
    const embedded = await withRetry('embed batch', () => embeddings.embedDocuments(texts));
    for (const vector of embedded) {
      if (!Array.isArray(vector) || vector.length !== dimensions) {
        throw new Error(`Embedding dimension mismatch: expected ${dimensions}, got ${vector?.length}`);
      }
      vectors.push(vector);
    }
    progress(`embedded ${Math.min(i + EMBED_BATCH_SIZE, documents.length)}/${documents.length}`);
  }

  progress('replacing collection records');
  await collection.deleteMany({});

  const rows = documents.map((doc, index) => ({
    _id: doc.metadata.docId,
    text: doc.pageContent,
    embedding: vectors[index],
    ...doc.metadata,
  }));

  for (let i = 0; i < rows.length; i += INSERT_BATCH_SIZE) {
    const batch = rows.slice(i, i + INSERT_BATCH_SIZE);
    // eslint-disable-next-line no-await-in-loop
    await withRetry('insert batch', () => collection.insertMany(batch, { ordered: false }));
  }

  // Atlas needs the collection to exist before a search index can be created,
  // so ensure the index after the documents are in place.
  progress('ensuring vector search index');
  const indexResult = await ensureVectorSearchIndex(dimensions);

  const count = await collection.countDocuments({});
  const summary = {
    collection: RAG_COLLECTION,
    indexName: RAG_INDEX_NAME,
    dimensions,
    chunks: count,
    documents: documents.length,
    database: connection.name,
    indexStatus: indexResult.status,
    manualDefinition: indexResult.manualDefinition || null,
    indexMessage: indexResult.message || null,
  };
  console.log(
    `[rag] ingest complete: ${summary.chunks} chunks, ${summary.dimensions} dimensions, collection ${summary.collection}, index ${summary.indexName} (${summary.indexStatus})`,
  );
  return summary;
}

export default ingestRag;
