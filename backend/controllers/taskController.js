const taskService = require('../services/taskService');

const toId = (value) =>
  value === undefined || value === null ? value : String(value._id || value);

const serializeTask = (task, now = new Date()) => ({
  id: task.id,
  title: task.title,
  description: task.description,
  dueDate: task.dueDate,
  status: taskService.computeTaskStatus(task, now),
  assignedTo: toId(task.assignedTo),
  createdBy: toId(task.createdBy),
  companyId: toId(task.companyId),
  leadId: toId(task.leadId),
  completedAt: task.completedAt,
  createdAt: task.createdAt,
  updatedAt: task.updatedAt,
});

const getTasks = async (req, res) => {
  const now = new Date();
  const result = await taskService.listTasks(req.query, req.user, now);
  return res.status(200).json({
    success: true,
    data: {
      tasks: result.tasks.map((task) => serializeTask(task, now)),
      pagination: result.pagination,
    },
  });
};

const createTask = async (req, res) => {
  const task = await taskService.createTask(req.body, req.user);
  return res.status(201).json({
    success: true,
    data: { task: serializeTask(task) },
  });
};

const getTaskById = async (req, res) => {
  const task = await taskService.getTaskById(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    data: { task: serializeTask(task) },
  });
};

const updateTask = async (req, res) => {
  const task = await taskService.updateTask(req.params.id, req.body, req.user);
  return res.status(200).json({
    success: true,
    data: { task: serializeTask(task) },
  });
};

const updateTaskStatus = async (req, res) => {
  const task = await taskService.updateTaskStatus(
    req.params.id,
    req.body,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: { task: serializeTask(task) },
  });
};

const deleteTask = async (req, res) => {
  const task = await taskService.deleteTask(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    data: { task: serializeTask(task) },
  });
};

module.exports = {
  getTasks,
  createTask,
  getTaskById,
  updateTask,
  updateTaskStatus,
  deleteTask,
};
