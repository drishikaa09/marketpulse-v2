/**
 * Handle unmatched routes with a 404 error passed to the central handler.
 */
const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

/**
 * Centralized Express error-handling middleware.
 */
const errorHandler = (err, req, res, next) => {
  const statusCode =
    err.statusCode ||
    (err.status >= 400 && err.status < 500 ? err.status : null) ||
    (err.name === 'ValidationError' ? 400 : null) ||
    (err.code === 11000 ? 409 : null) ||
    (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);

  res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500
        ? 'Internal Server Error'
        : err.code === 11000
          ? 'Email already exists'
          : err.message || 'Request failed',
  });
};

module.exports = {
  notFound,
  errorHandler,
};
