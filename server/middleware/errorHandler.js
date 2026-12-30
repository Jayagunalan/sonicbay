import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/** eslint-disable-next-line no-unused-vars */
export function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Something went wrong';
  let details = error.details || null;

  if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = 'Invalid identifier';
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 422;
    message = Object.values(error.errors)[0]?.message || 'Validation failed';
  } else if (error.code === 11000) {
    statusCode = 409;
    const field = Object.keys(error.keyPattern || {})[0] || 'value';
    message = `That ${field} is already in use`;
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Session is no longer valid';
  }

  if (statusCode >= 500) {
    console.error('[api] error:', error);
    if (process.env.NODE_ENV === 'production') {
      message = 'Server error';
      details = null;
    }
  }

  const body = { success: false, message };
  if (error instanceof ApiError && error.code) body.code = error.code;
  if (details) body.errors = details;
  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) body.stack = error.stack;

  res.status(statusCode).json(body);
}

export default errorHandler;
