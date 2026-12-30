import mongoose from 'mongoose';
import { MongoDBAtlasVectorSearch } from '@langchain/mongodb';
import { connectDB } from '../config/db.js';
import { getEmbeddings, RAG_COLLECTION, RAG_INDEX_NAME, EMBEDDING_DIMENSIONS } from './config.js';

async function ensureConnected() {
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) return mongoose.connection;
  await connectDB();
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error('MongoDB connection is not ready.');
  }
  return mongoose.connection;
}

/** Reuse the existing Mongoose Atlas connection - never open a second pool. */
export async function getCollection() {
  const connection = await ensureConnected();
  return connection.db.collection(RAG_COLLECTION);
}

export async function getVectorStore() {
  const collection = await getCollection();
  return new MongoDBAtlasVectorSearch(getEmbeddings(), {
    collection,
    indexName: RAG_INDEX_NAME,
    textKey: 'text',
    embeddingKey: 'embedding',
  });
}

export function indexDefinition(dimensions = EMBEDDING_DIMENSIONS) {
  return {
    name: RAG_INDEX_NAME,
    type: 'vectorSearch',
    definition: {
      fields: [
        {
          type: 'vector',
          path: 'embedding',
          numDimensions: dimensions,
          similarity: 'cosine',
        },
        { type: 'filter', path: 'sourceType' },
        { type: 'filter', path: 'category' },
      ],
    },
  };
}

/** JSON to paste into the Atlas UI if the driver lacks index privileges. */
export function atlasUiDefinition(dimensions = EMBEDDING_DIMENSIONS) {
  return JSON.stringify(indexDefinition(dimensions).definition, null, 2);
}

async function listIndexes(collection) {
  try {
    return await collection.listSearchIndexes(RAG_INDEX_NAME).toArray();
  } catch (error) {
    // Older Atlas clusters or restricted roles can reject listSearchIndexes.
    if (/not authorized|requires authentication|CommandNotFound|not supported/i.test(error?.message || '')) {
      return null;
    }
    throw error;
  }
}

/**
 * Create (or verify) the Atlas Vector Search index with the exact vector size.
 * Returns { ok, status, dimensions, manualDefinition? }.
 */
export async function ensureVectorSearchIndex(dimensions = EMBEDDING_DIMENSIONS) {
  const collection = await getCollection();
  const def = indexDefinition(dimensions);

  // Atlas cannot build a search index on a namespace that does not exist yet.
  try {
    const names = await collection.db.listCollections({ name: RAG_COLLECTION }, { nameOnly: true }).toArray();
    if (!names.length) await collection.db.createCollection(RAG_COLLECTION);
  } catch {
    // Namespace already exists or creation is not allowed; continue.
  }

  const existing = await listIndexes(collection);
  if (existing && existing.some((index) => index.name === RAG_INDEX_NAME)) {
    const current = existing.find((index) => index.name === RAG_INDEX_NAME);
    const currentDims = current?.latestDefinition?.fields?.find((f) => f.type === 'vector')?.numDimensions;
    if (currentDims && currentDims !== dimensions) {
      return {
        ok: false,
        status: 'dimension-mismatch',
        dimensions: currentDims,
        message: `Index ${RAG_INDEX_NAME} has numDimensions ${currentDims}, but vectors are ${dimensions}. Drop it in Atlas and re-run ingestion.`,
        manualDefinition: atlasUiDefinition(dimensions),
      };
    }
    return { ok: true, status: current?.status || 'READY', dimensions };
  }

  try {
    await collection.createSearchIndex(def);
  } catch (error) {
    const message = String(error?.message || 'unknown error');
    console.warn(
      `[rag] could not create search index automatically (${message}). Create it manually in Atlas with this definition:`,
    );
    console.log(atlasUiDefinition(dimensions));
    return {
      ok: false,
      status: 'manual-required',
      dimensions,
      manualDefinition: atlasUiDefinition(dimensions),
    };
  }

  // Wait briefly for Atlas to finish building the index.
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const listed = await listIndexes(collection);
    const current = listed?.find((index) => index.name === RAG_INDEX_NAME);
    if (current?.status === 'READY') {
      return { ok: true, status: 'READY', dimensions };
    }
  }

  return { ok: true, status: 'BUILDING', dimensions };
}

export default { getCollection, getVectorStore, ensureVectorSearchIndex };
