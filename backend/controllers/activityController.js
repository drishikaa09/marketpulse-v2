const mongoose = require('mongoose');
const { Activity, ACTIVITY_EVENT_TYPES } = require('../models/Activity');
const { Company } = require('../models/Company');

const EVENT_POINTS = Object.freeze({
  homepage_visit: 5,
  product_page_visit: 10,
  pricing_page_visit: 20,
  brochure_download: 15,
  contact_form_submission: 30,
  repeated_visit: 10,
});

const TRACKED_FIELDS = [
  'companyId',
  'eventId',
  'eventType',
  'page',
  'sessionId',
  'metadata',
  'occurredAt',
  'points',
];

const getBody = (req) =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

const sendValidationError = (res, message) =>
  res.status(400).json({ success: false, message });

const serializeActivity = (activity) => ({
  id: activity.id,
  companyId: String(activity.companyId),
  eventId: activity.eventId,
  eventType: activity.eventType,
  page: activity.page,
  sessionId: activity.sessionId,
  metadata: activity.metadata,
  occurredAt: activity.occurredAt,
  points: activity.points,
  createdAt: activity.createdAt,
  updatedAt: activity.updatedAt,
});

const createDuplicateResponse = (res) =>
  res.status(200).json({
    success: true,
    duplicate: true,
  });

const validateTrackingBody = (body) => {
  if (Object.keys(body).some((field) => !TRACKED_FIELDS.includes(field))) {
    return 'Only supported activity fields may be provided; points are server-assigned';
  }
  if (
    typeof body.companyId !== 'string' ||
    !mongoose.isObjectIdOrHexString(body.companyId)
  ) {
    return 'A valid companyId is required';
  }
  if (typeof body.eventId !== 'string' || !body.eventId.trim()) {
    return 'A non-empty eventId is required';
  }
  if (!ACTIVITY_EVENT_TYPES.includes(body.eventType)) {
    return 'A valid eventType is required';
  }
  if (body.page !== undefined && typeof body.page !== 'string') {
    return 'page must be a string';
  }
  if (body.sessionId !== undefined && typeof body.sessionId !== 'string') {
    return 'sessionId must be a string';
  }
  if (
    body.metadata !== undefined &&
    (body.metadata === null || typeof body.metadata !== 'object' || Array.isArray(body.metadata))
  ) {
    return 'metadata must be an object';
  }
  if (
    body.occurredAt !== undefined &&
    (typeof body.occurredAt !== 'string' && !(body.occurredAt instanceof Date))
  ) {
    return 'occurredAt must be a valid date';
  }
  if (
    body.occurredAt !== undefined &&
    Number.isNaN(new Date(body.occurredAt).getTime())
  ) {
    return 'occurredAt must be a valid date';
  }
  return null;
};

const getUtcDayBounds = (date) => {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
};

const recomputeCompanyIntent = async (company) => {
  const [result] = await Activity.aggregate([
    { $match: { companyId: company._id } },
    { $group: { _id: null, points: { $sum: '$points' } } },
  ]);
  company.intentScore = Math.min(100, result ? result.points : 0);
  await company.save();
};

const recordActivity = async (req, res) => {
  const body = getBody(req);
  const validationMessage = validateTrackingBody(body);
  if (validationMessage) {
    return sendValidationError(res, validationMessage);
  }

  const eventId = body.eventId.trim();
  const duplicate = await Activity.findOne({ eventId });
  if (duplicate) {
    return createDuplicateResponse(res);
  }

  const company = await Company.findById(body.companyId);
  if (!company) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }
  if (company.isArchived) {
    return sendValidationError(res, 'Archived companies cannot receive activities');
  }

  const occurredAt = body.occurredAt === undefined ? new Date() : new Date(body.occurredAt);
  let points = EVENT_POINTS[body.eventType];
  if (body.eventType === 'repeated_visit') {
    const { start, end } = getUtcDayBounds(occurredAt);
    const earlierVisit = await Activity.findOne({
      companyId: company._id,
      eventType: 'repeated_visit',
      occurredAt: { $gte: start, $lt: end },
    });
    if (earlierVisit) {
      points = 0;
    }
  }

  const activity = new Activity({
    companyId: company._id,
    eventId,
    eventType: body.eventType,
    page: body.page,
    sessionId: body.sessionId,
    metadata: body.metadata,
    occurredAt,
    points,
  });

  try {
    await activity.save();
  } catch (error) {
    if (error.code === 11000) {
      const eventWithSameId = await Activity.findOne({ eventId });
      if (eventWithSameId) {
        return createDuplicateResponse(res);
      }
    }
    throw error;
  }

  await recomputeCompanyIntent(company);
  return res.status(201).json({
    success: true,
    duplicate: false,
    data: { activity: serializeActivity(activity) },
  });
};

const parsePositiveInteger = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

const listActivities = async (req, res) => {
  const page = parsePositiveInteger(req.query.page, 1);
  const limit = parsePositiveInteger(req.query.limit, 10);
  if (page === null || limit === null || limit > 100) {
    return sendValidationError(res, 'Page must be positive and limit must be from 1 to 100');
  }

  const filter = {};
  let requestedCompanyId;
  if (req.query.companyId !== undefined) {
    if (
      typeof req.query.companyId !== 'string' ||
      !mongoose.isObjectIdOrHexString(req.query.companyId)
    ) {
      return sendValidationError(res, 'A valid companyId is required');
    }
    requestedCompanyId = req.query.companyId;
    filter.companyId = new mongoose.Types.ObjectId(requestedCompanyId);
  }
  if (req.user.role === 'sales_representative') {
    const assignedCompanies = await Company.find({ assignedTo: req.user._id }).select('_id');
    const assignedIds = assignedCompanies.map((company) => String(company._id));
    if (requestedCompanyId) {
      if (!assignedIds.includes(requestedCompanyId)) {
        return res.status(403).json({
          success: false,
          message: 'Company is not assigned to this sales representative',
        });
      }
    } else {
      filter.companyId = { $in: assignedCompanies.map((company) => company._id) };
    }
  }
  if (req.query.eventType !== undefined) {
    if (
      typeof req.query.eventType !== 'string' ||
      !ACTIVITY_EVENT_TYPES.includes(req.query.eventType)
    ) {
      return sendValidationError(res, 'A valid eventType is required');
    }
    filter.eventType = req.query.eventType;
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return sendValidationError(res, 'Page is out of range');
  }

  const [activities, total] = await Promise.all([
    Activity.find(filter).sort({ occurredAt: -1 }).skip(skip).limit(limit),
    Activity.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      activities: activities.map(serializeActivity),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
};

const classifyIntent = (score) => {
  if (score < 40) return 'low';
  if (score < 70) return 'medium';
  return 'high';
};

const getCompanyIntent = async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return sendValidationError(res, 'A valid company ID is required');
  }

  const company = await Company.findById(req.params.id);
  if (!company) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }
  if (
    req.user.role === 'sales_representative' &&
    (!company.assignedTo || String(company.assignedTo) !== String(req.user._id))
  ) {
    return res.status(403).json({
      success: false,
      message: 'Company is not assigned to this sales representative',
    });
  }

  const groups = await Activity.aggregate([
    { $match: { companyId: company._id } },
    {
      $group: {
        _id: '$eventType',
        count: { $sum: 1 },
        points: { $sum: '$points' },
      },
    },
  ]);
  const breakdownByType = new Map(
    groups.map((group) => [
      group._id,
      { eventType: group._id, count: group.count, points: group.points },
    ])
  );
  const breakdown = ACTIVITY_EVENT_TYPES.map(
    (eventType) =>
      breakdownByType.get(eventType) || { eventType, count: 0, points: 0 }
  );

  return res.status(200).json({
    success: true,
    data: {
      intentScore: company.intentScore,
      classification: classifyIntent(company.intentScore),
      breakdown,
    },
  });
};

module.exports = {
  EVENT_POINTS,
  recordActivity,
  listActivities,
  getCompanyIntent,
};
