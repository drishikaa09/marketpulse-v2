const { getActiveUserFromToken } = require('../utils/socketAuth');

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
    const user = await getActiveUserFromToken(match[1]);
    if (!user) return sendUnauthorized(res);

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
