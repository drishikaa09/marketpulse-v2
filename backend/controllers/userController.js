const mongoose = require('mongoose');
const { ROLES, User } = require('../models/User');

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESPONSE_FIELDS = ['id', 'name', 'email', 'role', 'isActive'];

const getBody = (req) =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

const serializeUser = (user) =>
  Object.fromEntries(
    RESPONSE_FIELDS.map((field) => [field, field === 'id' ? user.id : user[field]])
  );

const isValidName = (name) =>
  typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 100;

const isValidEmail = (email) =>
  typeof email === 'string' && EMAIL_PATTERN.test(email.trim());

const isValidPassword = (password) =>
  typeof password === 'string' &&
  password.length >= MIN_PASSWORD_LENGTH &&
  Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES;

const hasOnlyFields = (body, allowedFields) =>
  Object.keys(body).every((field) => allowedFields.includes(field));

const sendValidationError = (res, message) =>
  res.status(400).json({ success: false, message });

const sendNotFound = (res) =>
  res.status(404).json({ success: false, message: 'User not found' });

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

const validateId = (id, res) => {
  if (!isValidId(id)) {
    sendValidationError(res, 'A valid user ID is required');
    return false;
  }
  return true;
};

const getUsers = async (req, res) => {
  const { page: pageValue, limit: limitValue } = req.query;
  const pageText = pageValue === undefined ? '1' : pageValue;
  const limitText = limitValue === undefined ? '20' : limitValue;

  if (
    typeof pageText !== 'string' ||
    !/^[1-9]\d*$/.test(pageText) ||
    typeof limitText !== 'string' ||
    !/^[1-9]\d*$/.test(limitText)
  ) {
    return sendValidationError(res, 'Page and limit must be positive integers');
  }

  const page = Number(pageText);
  const limit = Number(limitText);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip) || limit > 100) {
    return sendValidationError(res, 'Page is out of range or limit cannot exceed 100');
  }

  const [users, total] = await Promise.all([
    User.find({})
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments({}),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      users: users.map(serializeUser),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
};

const getUserById = async (req, res) => {
  if (!validateId(req.params.id, res)) {
    return;
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return sendNotFound(res);
  }

  return res.status(200).json({ success: true, data: { user: serializeUser(user) } });
};

const createUser = async (req, res) => {
  const body = getBody(req);
  const allowedFields = ['name', 'email', 'password', 'role'];

  if (
    !hasOnlyFields(body, allowedFields) ||
    allowedFields.some((field) => !Object.prototype.hasOwnProperty.call(body, field)) ||
    !isValidName(body.name) ||
    !isValidEmail(body.email) ||
    !isValidPassword(body.password) ||
    !ROLES.includes(body.role)
  ) {
    return sendValidationError(res, 'Valid name, email, password, and role are required');
  }

  const user = new User({
    name: body.name.trim(),
    email: body.email.trim().toLowerCase(),
    password: body.password,
    role: body.role,
  });
  await user.save();

  return res.status(201).json({ success: true, data: { user: serializeUser(user) } });
};

const countOtherActiveAdmins = (user) =>
  User.countDocuments({
    role: 'admin',
    isActive: true,
    _id: { $ne: user._id },
  });

const preventsLastAdminRemoval = async (user, role, isActive) => {
  const demoting = role !== undefined && role !== 'admin';
  const deactivating = isActive === false;
  if (user.role !== 'admin' || !user.isActive || (!demoting && !deactivating)) {
    return false;
  }

  return (await countOtherActiveAdmins(user)) === 0;
};

const updateUser = async (req, res) => {
  if (!validateId(req.params.id, res)) {
    return;
  }

  const body = getBody(req);
  const allowedFields = ['name', 'email', 'role', 'isActive'];
  if (!Object.keys(body).length || !hasOnlyFields(body, allowedFields)) {
    return sendValidationError(res, 'Only name, email, role, and isActive may be updated');
  }
  if (
    (Object.prototype.hasOwnProperty.call(body, 'name') && !isValidName(body.name)) ||
    (Object.prototype.hasOwnProperty.call(body, 'email') && !isValidEmail(body.email)) ||
    (Object.prototype.hasOwnProperty.call(body, 'role') && !ROLES.includes(body.role)) ||
    (Object.prototype.hasOwnProperty.call(body, 'isActive') && typeof body.isActive !== 'boolean')
  ) {
    return sendValidationError(res, 'One or more user fields are invalid');
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return sendNotFound(res);
  }

  const isSelf = user.id === req.user.id;
  const demotingSelf = isSelf && body.role !== undefined && body.role !== 'admin';
  const deactivatingSelf = isSelf && body.isActive === false;
  if (demotingSelf || deactivatingSelf) {
    return sendValidationError(res, 'Admins cannot demote or deactivate themselves');
  }
  if (await preventsLastAdminRemoval(user, body.role, body.isActive)) {
    return sendValidationError(res, 'Cannot demote or deactivate the last active admin');
  }

  if (body.name !== undefined) user.name = body.name.trim();
  if (body.email !== undefined) user.email = body.email.trim().toLowerCase();
  if (body.role !== undefined) user.role = body.role;
  if (body.isActive !== undefined) user.isActive = body.isActive;
  await user.save();

  return res.status(200).json({ success: true, data: { user: serializeUser(user) } });
};

const deactivateUser = async (req, res) => {
  if (!validateId(req.params.id, res)) {
    return;
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return sendNotFound(res);
  }
  if (user.id === req.user.id) {
    return sendValidationError(res, 'Admins cannot deactivate themselves');
  }
  if (await preventsLastAdminRemoval(user, undefined, false)) {
    return sendValidationError(res, 'Cannot deactivate the last active admin');
  }

  user.isActive = false;
  await user.save();
  return res.status(200).json({ success: true, data: { user: serializeUser(user) } });
};

const getMe = (req, res) =>
  res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });

const updateMe = async (req, res) => {
  const body = getBody(req);
  if (
    !Object.prototype.hasOwnProperty.call(body, 'name') ||
    !hasOnlyFields(body, ['name']) ||
    !isValidName(body.name)
  ) {
    return sendValidationError(res, 'Only a valid name may be updated');
  }

  req.user.name = body.name.trim();
  await req.user.save();
  return res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });
};

const updateMyPassword = async (req, res) => {
  const body = getBody(req);
  if (
    !hasOnlyFields(body, ['currentPassword', 'newPassword']) ||
    !Object.prototype.hasOwnProperty.call(body, 'currentPassword') ||
    !isValidPassword(body.currentPassword) ||
    !isValidPassword(body.newPassword)
  ) {
    return sendValidationError(res, 'Current password and a valid new password are required');
  }

  const user = await User.findById(req.user.id).select('+password');
  if (!user || !user.isActive) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  if (!(await user.comparePassword(body.currentPassword))) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect' });
  }

  user.password = body.newPassword;
  await user.save();
  return res.status(200).json({ success: true, data: { user: serializeUser(user) } });
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser,
  getMe,
  updateMe,
  updateMyPassword,
};
