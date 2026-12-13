const mongoose = require('mongoose');
const { Activity, ACTIVITY_EVENT_TYPES } = require('../models/Activity');
const { Company } = require('../models/Company');
const { User } = require('../models/User');
const notificationService = require('./notificationService');

const EVENT_POINTS = Object.freeze({
  homepage_visit: 5,
  product_page_visit: 10,
  pricing_page_visit: 20,
  brochure_download: 15,
  contact_form_submission: 30,
  repeated_visit: 10,
});

const getUtcDayBounds = (date) => {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
};

const recomputeCompanyIntent = async (company) => {
  const [result] = await Activity.aggregate([
    { $match: { companyId: company._id } },
    { $group: { _id: null, points: { $sum: '$points' } } },
  ]);
  company.intentScore = Math.min(100, result ? result.points : 0);
  await company.save();
  return company.intentScore;
};

const notifyHighIntentCrossing = async (company) => {
  if (mongoose.connection.readyState !== 1) {
    if (!process.env.NODE_TEST_CONTEXT) {
      console.error('Failed to notify users about high company intent: MongoDB is not connected');
    }
    return;
  }
  const recipients = [];
  if (company.assignedTo) recipients.push(company.assignedTo);
  try {
    const managers = await User.find({ role: 'sales_manager', isActive: true }).select('_id');
    recipients.push(...managers.map((manager) => manager._id));
    for (const userId of new Set(recipients.map(String))) {
      await notificationService.createNotification({
        userId,
        type: 'high_intent_company',
        title: 'High-intent company',
        message: `${company.name} has reached a high intent score.`,
        entityType: 'company',
        entityId: company._id,
      });
    }
  } catch (error) {
    console.error('Failed to notify users about high company intent:', error);
  }
};

const recordActivity = async (body) => {
  if (typeof body.companyId !== 'string' || !mongoose.isObjectIdOrHexString(body.companyId)) {
    const error = new Error('A valid companyId is required');
    error.statusCode = 400;
    throw error;
  }
  if (typeof body.eventId !== 'string' || !body.eventId.trim()) {
    const error = new Error('A non-empty eventId is required');
    error.statusCode = 400;
    throw error;
  }
  if (!ACTIVITY_EVENT_TYPES.includes(body.eventType)) {
    const error = new Error('A valid eventType is required');
    error.statusCode = 400;
    throw error;
  }

  const eventId = body.eventId.trim();
  const existing = await Activity.findOne({ eventId });
  if (existing) {
    return { duplicate: true, activity: null };
  }

  const company = await Company.findById(body.companyId);
  if (!company) {
    const error = new Error('Company not found');
    error.statusCode = 404;
    throw error;
  }
  if (company.isArchived) {
    const error = new Error('Archived companies cannot receive activities');
    error.statusCode = 400;
    throw error;
  }

  const occurredAt =
    body.occurredAt === undefined ? new Date() : new Date(body.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) {
    const error = new Error('occurredAt must be a valid date');
    error.statusCode = 400;
    throw error;
  }

  let points = EVENT_POINTS[body.eventType];
  if (body.eventType === 'repeated_visit') {
    const { start, end } = getUtcDayBounds(occurredAt);
    const earlierVisit = await Activity.findOne({
      companyId: company._id,
      eventType: 'repeated_visit',
      occurredAt: { $gte: start, $lt: end },
    });
    if (earlierVisit) points = 0;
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
      return { duplicate: true, activity: null };
    }
    throw error;
  }

  const previousIntentScore = company.intentScore;
  const intentScore = await recomputeCompanyIntent(company);
  if (previousIntentScore < 70 && intentScore >= 70) {
    await notifyHighIntentCrossing(company);
  }
  return { duplicate: false, activity };
};

module.exports = {
  EVENT_POINTS,
  recordActivity,
  recomputeCompanyIntent,
  notifyHighIntentCrossing,
};
