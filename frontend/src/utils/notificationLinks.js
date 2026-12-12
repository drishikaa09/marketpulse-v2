export const getNotificationPath = (notification) => {
  const id = encodeURIComponent(notification.entityId);
  switch (notification.entityType) {
    case 'company':
      return `/companies/${id}`;
    case 'lead':
      return `/leads?leadId=${id}`;
    case 'task':
      return `/tasks?taskId=${id}`;
    case 'campaign':
      return `/campaigns/${id}`;
    default:
      return '/notifications';
  }
};
