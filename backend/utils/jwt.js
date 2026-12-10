const jwt = require('jsonwebtoken');

const JWT_ALGORITHM = 'HS256';
const DEFAULT_EXPIRES_IN = '1d';

const getSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim().length < 32) {
    const error = new Error('JWT_SECRET must contain at least 32 characters');
    error.statusCode = 500;
    throw error;
  }

  return secret;
};

const signToken = (userId) =>
  jwt.sign({ sub: userId }, getSecret(), {
    algorithm: JWT_ALGORITHM,
    expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_EXPIRES_IN,
  });

const verifyToken = (token) =>
  jwt.verify(token, getSecret(), {
    algorithms: [JWT_ALGORITHM],
  });

module.exports = {
  signToken,
  verifyToken,
};
