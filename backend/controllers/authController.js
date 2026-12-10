const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const DEFAULT_ROLE = 'sales_representative';

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const getRequestBody = (req) =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

const serializeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const register = async (req, res) => {
  const body = getRequestBody(req);
  const { name, email, password } = body;

  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    typeof email !== 'string' ||
    !isValidEmail(email.trim()) ||
    typeof password !== 'string' ||
    password.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES
  ) {
    return res.status(400).json({
      success: false,
      message: 'Name, valid email, and a password of 8 to 72 bytes are required',
    });
  }

  if (Object.prototype.hasOwnProperty.call(body, 'role')) {
    return res.status(400).json({
      success: false,
      message: 'Role cannot be assigned during registration',
    });
  }

  const user = new User({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    role: DEFAULT_ROLE,
  });
  await user.save();

  return res.status(201).json({
    success: true,
    data: {
      user: serializeUser(user),
      token: signToken(user.id),
    },
  });
};

const login = async (req, res) => {
  const { email, password } = getRequestBody(req);

  if (
    typeof email !== 'string' ||
    !isValidEmail(email.trim()) ||
    typeof password !== 'string' ||
    password.length === 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'A valid email and password are required',
    });
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !user.isActive || !(await user.comparePassword(password))) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      user: serializeUser(user),
      token: signToken(user.id),
    },
  });
};

const getMe = (req, res) =>
  res.status(200).json({
    success: true,
    data: {
      user: serializeUser(req.user),
    },
  });

module.exports = {
  register,
  login,
  getMe,
};
