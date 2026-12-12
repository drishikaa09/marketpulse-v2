const DEFAULT_CORS_ORIGINS = ['http://localhost:5173'];

const getAllowedOrigins = () => {
  const raw = process.env.CORS_ORIGINS;
  if (typeof raw !== 'string' || !raw.trim()) {
    return DEFAULT_CORS_ORIGINS;
  }
  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : DEFAULT_CORS_ORIGINS;
};

module.exports = {
  getAllowedOrigins,
};
