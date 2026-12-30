import mongoose from 'mongoose';
import { recordMetric } from '../utils/vercel.js';

const DEFAULT_DB_NAME = 'sonicbay';

let connectionPromise = null;

/**
 * Extract the hostname from a MongoDB URI without exposing credentials.
 */
function hostFromUri(uri) {
  const m = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?#]+)/.exec(String(uri || '').trim());
  return m ? m[1] : '(unknown host)';
}

/**
 * Extract the database path from a MongoDB URI (empty string if absent).
 */
function dbNameFromUri(uri) {
  const withoutScheme = String(uri || '').trim().replace(/^mongodb(?:\+srv)?:\/\//, '');
  const slash = withoutScheme.indexOf('/');
  if (slash === -1) return '';
  return withoutScheme.slice(slash + 1).split('?')[0].trim();
}

function redact(message, uri) {
  let safe = String(message || 'connection failed');
  if (uri) safe = safe.split(uri).join('[redacted]');
  return safe;
}

/**
 * Connect once and cache the promise (safe for local dev and serverless).
 * Mongoose 9 needs no legacy parser options.
 */
export async function connectDB() {
  const uri = String(process.env.MONGO_URI || '').trim();
  if (!uri) {
    throw new Error(
      'MONGO_URI is missing. Add your MongoDB Atlas connection string to server/.env (MONGO_URI=mongodb+srv://<user>:<pass>@<host>/sonicbay?retryWrites=true&w=majority).',
    );
  }
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGO_URI must start with mongodb:// or mongodb+srv://.');
  }

  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connectionPromise) return connectionPromise;

  connectionPromise = (async () => {
    const startedAt = performance.now();
    mongoose.set('strictQuery', true);
    const options = { serverSelectionTimeoutMS: 15000 };
    // The saved URI has no database path; target `sonicbay` explicitly so
    // Mongoose does not fall back to the `test` database.
    if (!dbNameFromUri(uri)) options.dbName = DEFAULT_DB_NAME;

    try {
      await mongoose.connect(uri, options);
      recordMetric('db.connect', 1, { outcome: 'success' });
      recordMetric('db.connect.duration_ms', performance.now() - startedAt, { outcome: 'success' });
      console.log(
        `[db] connected to host ${mongoose.connection.host} database ${mongoose.connection.name}`,
      );
      return mongoose.connection;
    } catch (error) {
      recordMetric('db.connect', 1, { outcome: 'error' });
      recordMetric('db.connect.duration_ms', performance.now() - startedAt, { outcome: 'error' });
      const hint =
        /bad auth|authentication/i.test(error.message || '')
          ? ' Check the MongoDB username/password and URL-encoding in server/.env.'
          : /querySrv|ENOTFOUND|DNS/i.test(error.message || '')
            ? ' Check DNS/network access to the Atlas cluster.'
            : /timeout|ETIMEDOUT|Server selection/i.test(error.message || '')
              ? ' Check your MongoDB Atlas IP Access List and network access.'
              : '';
      throw new Error(`MongoDB connection failed (host ${hostFromUri(uri)}): ${redact(error.message, uri)}.${hint}`);
    } finally {
      connectionPromise = null;
    }
  })();

  return connectionPromise;
}

export function dbState() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
}

export async function disconnectDB() {
  connectionPromise = null;
  await mongoose.disconnect();
}

export default connectDB;
