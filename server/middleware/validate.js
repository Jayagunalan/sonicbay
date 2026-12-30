import { validationResult } from 'express-validator';
import { ApiError } from '../utils/ApiError.js';

/** Turns express-validator errors into a clean 422 response. */
export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array().map((error) => ({
    field: error.path,
    message: error.msg,
  }));
  return next(new ApiError(422, errors[0]?.message || 'Validation failed', errors));
}

export default validate;
