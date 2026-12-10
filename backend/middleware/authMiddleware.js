const { User } = require('../models/User');
const { verifyToken } = require('../utils/jwt');

const sendUnauthorized = (res) =>
  res.status(401).json({
    success: false,
    message: 'Authentication required',
  });

const authenticateToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  const match =
    typeof authorization === 'string' && authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return sendUnauthorized(res);
  }

  try {
    const payload = verifyToken(match[1]);
    if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
      return sendUnauthorized(res);
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return sendUnauthorized(res);
    }

    req.user = user;
    return next();
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      return sendUnauthorized(res);
    }
    return next(error);
  }
};

module.exports = {
  authenticateToken,
};
