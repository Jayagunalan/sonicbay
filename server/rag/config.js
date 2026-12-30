import { GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI } from '@langchain/google-genai';

/**
 * Central RAG configuration. Secrets are read from the environment only and
 * never logged or returned to callers.
 */

export const GEMINI_CHAT_MODEL = String(process.env.GEMINI_CHAT_MODEL || '').trim() || 'gemini-3.5-flash-lite';
export const GEMINI_EMBEDDING_MODEL =
  String(process.env.GEMINI_EMBEDDING_MODEL || '').trim() || 'gemini-embedding-001';

export const RAG_COLLECTION = String(process.env.RAG_COLLECTION || '').trim() || 'rag_chunks';
export const RAG_INDEX_NAME = String(process.env.RAG_INDEX_NAME || '').trim() || 'sonicbay_vector_index';

/** Minimum cosine similarity for a chunk to be treated as on-topic for SonicBay. */
export function getMinScore() {
  const parsed = Number(process.env.RAG_MIN_SCORE);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1) return parsed;
  // Calibrated on real scores: on-topic tops are 0.80-0.90, off-topic tops are 0.71-0.74.
  return 0.77;
}

export const RAG_MIN_SCORE = getMinScore();

export const CHAT_SESSIONS_COLLECTION = 'chat_sessions';
export const SESSION_TTL_SECONDS = 86400;
export const MAX_HISTORY_MESSAGES = 6;
export const TOP_K = 5;

/** 768 dimensions keeps Atlas M0 storage small (Gemini embedding-001 supports MRL truncation). */
export const EMBEDDING_DIMENSIONS = 768;

export function hasGeminiKey() {
  return Boolean(String(process.env.GEMINI_API_KEY || '').trim());
}

function apiKey() {
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  if (!key) {
    const error = new Error('GEMINI_API_KEY is not configured.');
    error.code = 'GEMINI_NOT_CONFIGURED';
    throw error;
  }
  return key;
}

/**
 * Build a GoogleGenerativeAIEmbeddings instance.
 * `outputDimensionality` is passed only when the installed package supports it.
 */
export function getEmbeddings() {
  const common = {
    apiKey: apiKey(),
    model: GEMINI_EMBEDDING_MODEL,
  };
  try {
    return new GoogleGenerativeAIEmbeddings({
      ...common,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    });
  } catch {
    // Older @langchain/google-genai versions do not accept outputDimensionality.
    const fallback = new GoogleGenerativeAIEmbeddings(common);
    fallback.__dimensionsSupported = false;
    return fallback;
  }
}

export function getChatModel() {
  return new ChatGoogleGenerativeAI({
    apiKey: apiKey(),
    model: GEMINI_CHAT_MODEL,
    temperature: 0.2,
    maxOutputTokens: 350,
  });
}
