const crypto = require('node:crypto');

const requireTrackingKey = (req, res, next) => {
  const expectedKey = process.env.TRACKING_KEY;
  const providedKey = req.get('x-tracking-key');

  if (
    !expectedKey ||
    !providedKey ||
    Buffer.byteLength(expectedKey) !== Buffer.byteLength(providedKey) ||
    !crypto.timingSafeEqual(Buffer.from(providedKey), Buffer.from(expectedKey))
  ) {
    return res.status(401).json({
      success: false,
      message: 'Tracking key is missing or invalid',
    });
  }

  return next();
};

module.exports = {
  requireTrackingKey,
};
