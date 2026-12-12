const notificationApiService = require('../services/notificationApiService');

const serializeNotification = (notification) => ({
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

const getNotifications = async (req, res) => {
  const result = await notificationApiService.listNotifications(
    req.query,
    req.user._id
  );
  return res.status(200).json({
    success: true,
    data: {
      notifications: result.notifications.map(serializeNotification),
      pagination: result.pagination,
    },
  });
};

const getUnreadCount = async (req, res) => {
  const unreadCount = await notificationApiService.getUnreadCount(req.user._id);
  return res.status(200).json({ success: true, data: { unreadCount } });
};

const markNotificationRead = async (req, res) => {
  const notification = await notificationApiService.markNotificationRead(
    req.params.id,
    req.user._id
  );
  return res.status(200).json({
    success: true,
    data: { notification: serializeNotification(notification) },
  });
};

const markAllNotificationsRead = async (req, res) => {
  const modifiedCount = await notificationApiService.markAllNotificationsRead(
    req.user._id
  );
  return res.status(200).json({ success: true, data: { modifiedCount } });
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
};
