const mongoose = require('mongoose');
const { Notification } = require('../models/Notification');
const { emitToUser } = require('./socketService');

const createNotification = async (data) => {
  if (mongoose.connection.readyState !== 1) {
    if (!process.env.NODE_TEST_CONTEXT) {
      console.error('Failed to create notification: MongoDB is not connected');
    }
    return null;
  }
  let notification;
  try {
    notification = await new Notification(data).save();
  } catch (error) {
    console.error('Failed to create notification:', error);
    return null;
  }
  try {
    emitToUser(String(notification.userId), 'notification:new', {
      id: String(notification._id),
      userId: String(notification.userId),
      type: notification.type,
      title: notification.title,
      message: notification.message,
      entityType: notification.entityType,
      entityId: String(notification.entityId),
      isRead: notification.isRead,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
    });
  } catch (error) {
    console.error('Failed to emit notification to socket:', error);
  }
  return notification;
};

module.exports = {
  createNotification,
};
