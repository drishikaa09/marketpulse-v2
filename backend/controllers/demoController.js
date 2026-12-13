const mongoose = require('mongoose');
const activityService = require('../services/activityService');
const { ACTIVITY_EVENT_TYPES } = require('../models/Activity');
const { requireTrackingKey } = require('../middleware/trackingKeyMiddleware');

const applyServerTrackingKey = (req, res, next) => {
  req.headers['x-tracking-key'] = process.env.TRACKING_KEY;
  return requireTrackingKey(req, res, next);
};

const validateDemoBody = (body) => {
  const required = ['companyId', 'eventType', 'pageUrl', 'sessionId', 'eventId'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((field) => !required.includes(field))) return 'Only supported demo tracking fields may be provided';
  if (typeof body.companyId !== 'string' || !mongoose.isObjectIdOrHexString(body.companyId)) return 'A valid companyId is required';
  if (!ACTIVITY_EVENT_TYPES.includes(body.eventType)) return 'A valid eventType is required';
  if (typeof body.pageUrl !== 'string' || !body.pageUrl.trim() || body.pageUrl.length > 2048) return 'pageUrl must be a non-empty string up to 2048 characters';
  if (typeof body.sessionId !== 'string' || !body.sessionId.trim() || body.sessionId.length > 200) return 'sessionId must be a non-empty string up to 200 characters';
  if (typeof body.eventId !== 'string' || !body.eventId.trim() || body.eventId.length > 200) return 'A non-empty eventId is required';
  return null;
};

const trackDemoActivity = async (req, res) => {
  const message = validateDemoBody(req.body);
  if (message) return res.status(400).json({ success: false, message });
  const { companyId, eventType, pageUrl, sessionId, eventId } = req.body;
  const result = await activityService.recordActivity({ companyId, eventType, page: pageUrl, sessionId, eventId });
  if (result.duplicate) return res.status(200).json({ success: true, duplicate: true });
  const activity = result.activity;
  return res.status(201).json({
    success: true,
    duplicate: false,
    data: { activity: {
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
    } },
  });
};

module.exports = { applyServerTrackingKey, validateDemoBody, trackDemoActivity };
