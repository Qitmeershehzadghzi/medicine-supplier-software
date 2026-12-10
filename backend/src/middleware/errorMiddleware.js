import mongoose from 'mongoose';

export const notFound = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

/**
 * Global Error Handler — the last line of defence so the server NEVER crashes
 * on unhandled errors/rejections inside route handlers.
 *
 * Unified error shape:
 *   { "success": false, "error": "Error description" }
 * (`message` mirrors `error` for backward compatibility with existing clients)
 */
export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';

  // Mongoose: invalid ObjectId (e.g. GET /api/medicines/not-an-id)
  if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid identifier format for field "${err.path}"`;
  }

  // Mongoose: schema validation failure
  if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = Object.values(err.errors).map((e) => e.message).join('. ');
  }

  // MongoDB: duplicate unique key (e.g. same username/email/bill number)
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyValue || {}).join(', ');
    message = `Duplicate value for unique field(s): ${fields || 'unknown'}`;
  }

  // JWT issues
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Session expired, please log in again';
  }

  if (err.type === 'entity.too.large' && req.path.startsWith('/api/imports/')) {
    statusCode = 413;
    message = 'This import request is too large. Split the file into smaller files of up to 1 MB and 300 data rows.';
  }

  // Body parsing errors (malformed JSON)
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON payload';
  }

  if (res.headersSent) return next(err);
  if (statusCode >= 500) {
    console.error(`[API Error] ${statusCode} ${req.method} ${req.id || '-'}`);
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) message = 'The server could not complete this request.';
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    message,
    ...(req.id ? { requestId: req.id } : {})
  });
};
