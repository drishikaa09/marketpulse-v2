const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS = 20;
const requestWindows = new Map();

const aiRateLimit = (req, res, next) => {
  const key = String(req.user?._id || req.user?.id || '');
  const now = Date.now();
  let window = requestWindows.get(key);
  if (!window || now - window.startedAt >= WINDOW_MS) {
    window = { startedAt: now, count: 0 };
  }
  if (window.count >= MAX_REQUESTS) {
    requestWindows.set(key, window);
    return res.status(429).json({ success: false, message: 'AI request limit reached. Try again later.' });
  }
  window.count += 1;
  requestWindows.set(key, window);
  return next();
};

module.exports = { WINDOW_MS, MAX_REQUESTS, requestWindows, aiRateLimit };
