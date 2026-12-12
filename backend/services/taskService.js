const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const { Lead } = require('../models/Lead');
const { Task, TASK_STATUSES } = require('../models/Task');
const { User } = require('../models/User');
const notificationService = require('./notificationService');

const TASK_ROLES = Object.freeze([
  'admin',
  'sales_manager',
  'sales_representative',
]);
const TASK_FILTER_STATUSES = Object.freeze([...TASK_STATUSES, 'overdue']);
const ALLOWED_MUTATION_FIELDS = Object.freeze([
  'title',
  'description',
  'dueDate',
  'status',
  'assignedTo',
  'companyId',
  'leadId',
]);
const ALLOWED_LIST_QUERY_FIELDS = Object.freeze([
  'status',
  'assignedTo',
  'companyId',
  'leadId',
  'page',
  'limit',
]);
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isValidObjectId = (id) =>
  typeof id === 'string' &&
  OBJECT_ID_PATTERN.test(id) &&
  mongoose.isObjectIdOrHexString(id);

const parsePositiveInt = (value, defaultValue, fieldName) => {
  const text = value === undefined ? String(defaultValue) : value;
  if (typeof text !== 'string' || !/^[1-9]\d*$/.test(text)) {
    throw createHttpError(400, `${fieldName} must be a positive integer`);
  }
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed)) {
    throw createHttpError(400, `${fieldName} is out of range`);
  }
  return parsed;
};

const parsePagination = (query = {}) => {
  const page = parsePositiveInt(query.page, DEFAULT_PAGE, 'Page');
  const limit = parsePositiveInt(query.limit, DEFAULT_LIMIT, 'Limit');
  if (limit > MAX_LIMIT) {
    throw createHttpError(400, `Limit cannot exceed ${MAX_LIMIT}`);
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw createHttpError(400, 'Page is out of range');
  }
  return { page, limit, skip };
};

const assertTaskRole = (user) => {
  if (!user || !TASK_ROLES.includes(user.role)) {
    throw createHttpError(403, 'You do not have permission to access tasks');
  }
};

const assertTaskAccess = (task, user) => {
  assertTaskRole(user);
  if (
    user.role === 'sales_representative' &&
    String(task.assignedTo) !== String(user._id)
  ) {
    throw createHttpError(403, 'Task is not assigned to this sales representative');
  }
};

const computeTaskStatus = (task, now = new Date()) => {
  if (
    (task.status === 'pending' || task.status === 'in_progress') &&
    task.dueDate &&
    new Date(task.dueDate).getTime() < now.getTime()
  ) {
    return 'overdue';
  }
  return task.status;
};

const parseDueDate = (value) => {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw createHttpError(400, 'dueDate must be a valid date');
  }
  if (typeof value === 'string' && !value.trim()) {
    throw createHttpError(400, 'dueDate must be a valid date');
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw createHttpError(400, 'dueDate must be a valid date');
  }
  return parsed;
};

const getAssignedSalesRep = async (id) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'assignedTo must be a valid user ID');
  }
  const rep = await User.findById(id);
  if (!rep) {
    throw createHttpError(404, 'Assigned sales representative not found');
  }
  if (rep.role !== 'sales_representative' || !rep.isActive) {
    throw createHttpError(
      400,
      'assignedTo must reference an active sales representative'
    );
  }
  return rep._id;
};

const resolveCompanyId = async (companyId, user) => {
  if (companyId === null) {
    return undefined;
  }
  if (!isValidObjectId(companyId)) {
    throw createHttpError(400, 'A valid companyId is required');
  }
  const company = await Company.findById(companyId);
  if (!company) {
    throw createHttpError(404, 'Company not found');
  }
  if (
    user.role === 'sales_representative' &&
    (!company.assignedTo || String(company.assignedTo) !== String(user._id))
  ) {
    throw createHttpError(
      403,
      'Company is not assigned to this sales representative'
    );
  }
  return company._id;
};

const resolveLeadId = async (leadId, user) => {
  if (leadId === null) {
    return undefined;
  }
  if (!isValidObjectId(leadId)) {
    throw createHttpError(400, 'A valid leadId is required');
  }
  const lead = await Lead.findById(leadId);
  if (!lead) {
    throw createHttpError(404, 'Lead not found');
  }
  if (
    user.role === 'sales_representative' &&
    (!lead.assignedTo || String(lead.assignedTo) !== String(user._id))
  ) {
    throw createHttpError(
      403,
      'Lead is not assigned to this sales representative'
    );
  }
  return lead._id;
};

const validateStatusValue = (status) => {
  if (typeof status !== 'string' || !TASK_STATUSES.includes(status)) {
    throw createHttpError(
      400,
      `Status must be one of: ${TASK_STATUSES.join(', ')}`
    );
  }
};

const validateTaskPayload = async (body, user, { isCreate }) => {
  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const keys = Object.keys(body);
  if (!isCreate && keys.length === 0) {
    throw createHttpError(400, 'At least one updatable field is required');
  }

  const disallowedFields = keys.filter(
    (field) => !ALLOWED_MUTATION_FIELDS.includes(field)
  );
  if (disallowedFields.length > 0) {
    throw createHttpError(
      400,
      `Unsupported or protected fields: ${disallowedFields.join(', ')}`
    );
  }

  const normalized = {};

  if (isCreate || Object.prototype.hasOwnProperty.call(body, 'title')) {
    if (
      typeof body.title !== 'string' ||
      body.title.trim().length < 1 ||
      body.title.trim().length > 200
    ) {
      throw createHttpError(
        400,
        'Task title must be a non-empty string up to 200 characters'
      );
    }
    normalized.title = body.title.trim();
  }

  if (Object.prototype.hasOwnProperty.call(body, 'description')) {
    if (body.description === null) {
      normalized.description = undefined;
    } else {
      if (typeof body.description !== 'string') {
        throw createHttpError(400, 'description must be a string');
      }
      const trimmed = body.description.trim();
      if (trimmed.length > 2000) {
        throw createHttpError(400, 'description cannot exceed 2000 characters');
      }
      normalized.description = trimmed || undefined;
    }
  }

  if (isCreate || Object.prototype.hasOwnProperty.call(body, 'dueDate')) {
    if (body.dueDate === undefined || body.dueDate === null) {
      throw createHttpError(400, 'dueDate is required');
    }
    normalized.dueDate = parseDueDate(body.dueDate);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    validateStatusValue(body.status);
    normalized.status = body.status;
  }

  if (isCreate) {
    if (user.role === 'sales_representative') {
      if (
        Object.prototype.hasOwnProperty.call(body, 'assignedTo') &&
        body.assignedTo !== undefined
      ) {
        if (!isValidObjectId(body.assignedTo)) {
          throw createHttpError(400, 'assignedTo must be a valid user ID');
        }
        if (String(body.assignedTo) !== String(user._id)) {
          throw createHttpError(
            403,
            'Sales representatives may only create tasks for themselves'
          );
        }
      }
      if (!user.isActive) {
        throw createHttpError(
          400,
          'assignedTo must reference an active sales representative'
        );
      }
      normalized.assignedTo = user._id;
    } else {
      if (body.assignedTo === undefined || body.assignedTo === null) {
        throw createHttpError(400, 'assignedTo is required');
      }
      normalized.assignedTo = await getAssignedSalesRep(body.assignedTo);
    }
  } else if (Object.prototype.hasOwnProperty.call(body, 'assignedTo')) {
    if (user.role === 'sales_representative') {
      if (!isValidObjectId(body.assignedTo)) {
        throw createHttpError(400, 'assignedTo must be a valid user ID');
      }
      if (String(body.assignedTo) !== String(user._id)) {
        throw createHttpError(
          403,
          'Sales representatives may only assign tasks to themselves'
        );
      }
      normalized.assignedTo = user._id;
    } else {
      normalized.assignedTo = await getAssignedSalesRep(body.assignedTo);
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(body, 'companyId') &&
    body.companyId !== undefined
  ) {
    normalized.companyId = await resolveCompanyId(body.companyId, user);
  }

  if (
    Object.prototype.hasOwnProperty.call(body, 'leadId') &&
    body.leadId !== undefined
  ) {
    normalized.leadId = await resolveLeadId(body.leadId, user);
  }

  return normalized;
};

const listTasks = async (query = {}, user, now = new Date()) => {
  assertTaskRole(user);
  if (
    Object.keys(query).some((field) => !ALLOWED_LIST_QUERY_FIELDS.includes(field))
  ) {
    throw createHttpError(400, 'Unsupported task query parameter');
  }

  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.status !== undefined) {
    if (
      typeof query.status !== 'string' ||
      !TASK_FILTER_STATUSES.includes(query.status)
    ) {
      throw createHttpError(
        400,
        `Status filter must be one of: ${TASK_FILTER_STATUSES.join(', ')}`
      );
    }
    if (query.status === 'overdue') {
      filter.status = { $in: ['pending', 'in_progress'] };
      filter.dueDate = { $lt: now };
    } else if (query.status === 'pending' || query.status === 'in_progress') {
      filter.status = query.status;
      filter.dueDate = { $gte: now };
    } else {
      filter.status = 'completed';
    }
  }

  if (user.role === 'sales_representative') {
    if (query.assignedTo !== undefined) {
      if (!isValidObjectId(query.assignedTo)) {
        throw createHttpError(400, 'assignedTo must be a valid user ID');
      }
      if (String(query.assignedTo) !== String(user._id)) {
        throw createHttpError(
          403,
          'Sales representatives may only view their assigned tasks'
        );
      }
    }
    filter.assignedTo = user._id;
  } else if (query.assignedTo !== undefined) {
    if (!isValidObjectId(query.assignedTo)) {
      throw createHttpError(400, 'assignedTo must be a valid user ID');
    }
    filter.assignedTo = new mongoose.Types.ObjectId(query.assignedTo);
  }

  if (query.companyId !== undefined) {
    if (!isValidObjectId(query.companyId)) {
      throw createHttpError(400, 'A valid companyId is required');
    }
    filter.companyId = new mongoose.Types.ObjectId(query.companyId);
  }

  if (query.leadId !== undefined) {
    if (!isValidObjectId(query.leadId)) {
      throw createHttpError(400, 'A valid leadId is required');
    }
    filter.leadId = new mongoose.Types.ObjectId(query.leadId);
  }

  const [tasks, total] = await Promise.all([
    Task.find(filter).sort({ dueDate: 1, createdAt: -1 }).skip(skip).limit(limit),
    Task.countDocuments(filter),
  ]);

  return {
    tasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const createTask = async (body, user, now = new Date()) => {
  assertTaskRole(user);
  const data = await validateTaskPayload(body, user, { isCreate: true });
  const task = new Task({
    ...data,
    createdBy: user._id,
    ...(data.status === 'completed' ? { completedAt: now } : {}),
  });
  const savedTask = await task.save();
  if (String(savedTask.assignedTo) !== String(user._id)) {
    await notificationService.createNotification({
      userId: savedTask.assignedTo,
      type: 'task_assigned',
      title: 'Task assigned',
      message: `You were assigned "${savedTask.title}".`,
      entityType: 'task',
      entityId: savedTask._id,
    });
  }
  return savedTask;
};

const getTaskById = async (id, user) => {
  assertTaskRole(user);
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid task ID is required');
  }
  const task = await Task.findById(id);
  if (!task) {
    throw createHttpError(404, 'Task not found');
  }
  assertTaskAccess(task, user);
  return task;
};

const updateTask = async (id, body, user, now = new Date()) => {
  const task = await getTaskById(id, user);
  const previousAssignee = String(task.assignedTo);
  const updates = await validateTaskPayload(body, user, { isCreate: false });

  for (const field of ALLOWED_MUTATION_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      task[field] = updates[field];
    }
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
    task.completedAt =
      updates.status === 'completed' ? task.completedAt || now : undefined;
  }

  const savedTask = await task.save();
  if (
    String(savedTask.assignedTo) !== previousAssignee &&
    String(savedTask.assignedTo) !== String(user._id)
  ) {
    await notificationService.createNotification({
      userId: savedTask.assignedTo,
      type: 'task_assigned',
      title: 'Task assigned',
      message: `You were assigned "${savedTask.title}".`,
      entityType: 'task',
      entityId: savedTask._id,
    });
  }
  return savedTask;
};

const updateTaskStatus = async (id, body, user, now = new Date()) => {
  const task = await getTaskById(id, user);
  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'status') {
    throw createHttpError(400, 'Only status may be updated');
  }
  validateStatusValue(body.status);

  task.status = body.status;
  task.completedAt =
    body.status === 'completed' ? task.completedAt || now : undefined;

  return task.save();
};

const deleteTask = async (id, user) => {
  const task = await getTaskById(id, user);
  await task.deleteOne();
  return task;
};

module.exports = {
  TASK_ROLES,
  TASK_FILTER_STATUSES,
  ALLOWED_MUTATION_FIELDS,
  computeTaskStatus,
  listTasks,
  createTask,
  getTaskById,
  updateTask,
  updateTaskStatus,
  deleteTask,
};
