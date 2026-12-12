const { Task } = require('../models/Task');
const notificationService = require('./notificationService');

const notifyDueSoonTasks = async (now = new Date()) => {
  const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tasks = await Task.find({
    status: { $ne: 'completed' },
    dueDate: { $gt: now, $lte: end },
    dueSoonNotifiedAt: { $exists: false },
  });
  let notified = 0;

  for (const task of tasks) {
    if (!task.assignedTo) continue;
    const notification = await notificationService.createNotification({
      userId: task.assignedTo,
      type: 'task_due_soon',
      title: 'Task due soon',
      message: `"${task.title}" is due within 24 hours.`,
      entityType: 'task',
      entityId: task._id,
    });
    if (!notification) continue;

    task.dueSoonNotifiedAt = now;
    try {
      await task.save();
      notified += 1;
    } catch (error) {
      console.error('Failed to mark task due-soon notification:', error);
    }
  }

  return notified;
};

const startDueSoonScheduler = () => {
  if (process.env.NODE_ENV === 'test') return null;
  const timer = setInterval(() => {
    notifyDueSoonTasks().catch((error) => {
      console.error('Due-soon notification scan failed:', error);
    });
  }, 15 * 60 * 1000);
  timer.unref?.();
  return timer;
};

module.exports = {
  notifyDueSoonTasks,
  startDueSoonScheduler,
};
