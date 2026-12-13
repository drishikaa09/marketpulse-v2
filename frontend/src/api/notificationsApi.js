import apiClient from './client';

export const getNotificationsRequest = async (params = {}) => {
  const response = await apiClient.get('/notifications', { params });
  return response.data.data;
};

export const getUnreadNotificationCountRequest = async () => {
  const response = await apiClient.get('/notifications/unread-count');
  return response.data.data.unreadCount;
};

export const markNotificationReadRequest = async (notificationId) => {
  const response = await apiClient.patch(`/notifications/${notificationId}/read`);
  return response.data.data.notification;
};

export const markAllNotificationsReadRequest = async () => {
  const response = await apiClient.patch('/notifications/read-all');
  return response.data.data.modifiedCount;
};
