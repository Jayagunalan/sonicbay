/**
 * Standalone RAG ingestion for the public SonicBay catalog and store-help docs.
 * Run from the server folder: `node scripts/ingestRag.js`
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { ingestRag } from '../rag/ingest.js';

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is missing in server/.env');
  }
  await connectDB();
  const summary = await ingestRag();
  console.log(
    JSON.stringify(
      {
        database: summary.database,
        collection: summary.collection,
        indexName: summary.indexName,
        dimensions: summary.dimensions,
        chunks: summary.chunks,
        indexStatus: summary.indexStatus,
      },
      null,
      2,
    ),
  );
  if (summary.manualDefinition) {
    console.log('[rag] Paste this JSON into Atlas > Database > Search Indexes:', summary.manualDefinition);
  }
}

main()
  .then(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[rag] ingestion failed:', error?.message || error);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
