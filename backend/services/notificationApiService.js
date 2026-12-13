const mongoose = require('mongoose');
const { Notification } = require('../models/Notification');

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const parsePositiveInt = (value, defaultValue, field) => {
  const text = value === undefined ? String(defaultValue) : value;
  if (typeof text !== 'string' || !/^[1-9]\d*$/.test(text)) {
    throw createHttpError(400, `${field} must be a positive integer`);
  }
  const number = Number(text);
  if (!Number.isSafeInteger(number)) {
    throw createHttpError(400, `${field} is out of range`);
  }
  return number;
};

const listNotifications = async (query, userId) => {
  if (Object.keys(query).some((key) => !['page', 'limit', 'unread'].includes(key))) {
    throw createHttpError(400, 'Unsupported notification query parameter');
  }
  const page = parsePositiveInt(query.page, 1, 'Page');
  const limit = parsePositiveInt(query.limit, DEFAULT_LIMIT, 'Limit');
  if (limit > MAX_LIMIT) {
    throw createHttpError(400, `Limit cannot exceed ${MAX_LIMIT}`);
  }
  if (query.unread !== undefined && query.unread !== 'true') {
    throw createHttpError(400, 'unread must be true when provided');
  }

  const filter = { userId };
  if (query.unread === 'true') filter.isRead = false;
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw createHttpError(400, 'Page is out of range');
  }
  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit),
    Notification.countDocuments(filter),
  ]);
  return {
    notifications,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getUnreadCount = (userId) => Notification.countDocuments({ userId, isRead: false });

const markNotificationRead = async (id, userId) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createHttpError(400, 'A valid notification ID is required');
  }
  const notification = await Notification.findOne({ _id: id, userId });
  if (!notification) {
    throw createHttpError(404, 'Notification not found');
  }
  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }
  return notification;
};

const markAllNotificationsRead = async (userId) => {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return result.modifiedCount;
};

module.exports = {
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
};
