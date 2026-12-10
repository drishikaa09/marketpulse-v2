const { ROLES } = require('../models/User');

const authorizeRoles = (...allowedRoles) => {
  if (!allowedRoles.length || allowedRoles.some((role) => !ROLES.includes(role))) {
    throw new TypeError('authorizeRoles requires one or more valid user roles');
  }

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this resource',
      });
    }

    return next();
  };
};

module.exports = {
  authorizeRoles,
};
