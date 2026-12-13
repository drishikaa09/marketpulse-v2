const { User } = require('../models/User');
const { verifyToken } = require('./jwt');

const getActiveUserFromToken = async (token) => {
  const payload = verifyToken(token);
  if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
    return null;
  }
  const user = await User.findById(payload.sub);
  return user && user.isActive ? user : null;
};

module.exports = {
  getActiveUserFromToken,
};
