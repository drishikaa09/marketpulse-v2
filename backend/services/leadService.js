const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead, LEAD_STATUSES } = require('../models/Lead');
const { User } = require('../models/User');
const { Campaign } = require('../models/Campaign');
const { CampaignAccount } = require('../models/CampaignAccount');
const campaignService = require('./campaignService');
const notificationService = require('./notificationService');

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isValidObjectId = (id) =>
  typeof id === 'string' && mongoose.isObjectIdOrHexString(id);

const getCompany = async (id) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid companyId is required');
  }
  const company = await Company.findById(id);
  if (!company) {
    throw createHttpError(404, 'Company not found');
  }
  return company;
};

const assertAssignedCompany = (company, user) => {
  if (!company.assignedTo || String(company.assignedTo) !== String(user._id)) {
    throw createHttpError(403, 'Company is not assigned to this sales representative');
  }
};

const getAssignedUser = async (id) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'assignedTo must be a valid user ID');
  }
  const user = await User.findById(id);
  if (!user) {
    throw createHttpError(404, 'Assigned sales representative not found');
  }
  if (user.role !== 'sales_representative' || !user.isActive) {
    throw createHttpError(400, 'assignedTo must reference an active sales representative');
  }
  return user._id;
};

const getContact = async (companyId, contactId) => {
  if (contactId === null || contactId === undefined) {
    return contactId;
  }
  if (!isValidObjectId(contactId)) {
    throw createHttpError(400, 'A valid contactId is required');
  }
  const contact = await Contact.findById(contactId);
  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }
  if (String(contact.companyId) !== String(companyId)) {
    throw createHttpError(400, 'Contact must belong to the lead company');
  }
  return contact._id;
};

const validateStatus = (status) => {
  if (typeof status !== 'string' || !LEAD_STATUSES.includes(status)) {
    throw createHttpError(400, `Status must be one of: ${LEAD_STATUSES.join(', ')}`);
  }
};

const validateValue = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw createHttpError(400, 'Lead value must be a non-negative number');
  }
};

const validateFollowUpDate = (date) => {
  if (date === null) return null;
  if (
    (typeof date !== 'string' && !(date instanceof Date)) ||
    Number.isNaN(new Date(date).getTime())
  ) {
    throw createHttpError(400, 'followUpDate must be a valid date or null');
  }
  return new Date(date);
};

const assertLeadAccess = (lead, user) => {
  if (
    user.role === 'sales_representative' &&
    String(lead.assignedTo) !== String(user._id)
  ) {
    throw createHttpError(403, 'Lead is not assigned to this sales representative');
  }
};

const notifyLeadAssignee = async (lead, userId, type, title, message) => {
  if (!lead.assignedTo || String(lead.assignedTo) === String(userId)) return;
  await notificationService.createNotification({
    userId: lead.assignedTo,
    type,
    title,
    message,
    entityType: 'lead',
    entityId: lead._id,
  });
};

const notifyCampaignGoalsReached = async (lead) => {
  try {
    const links = await CampaignAccount.find({ companyId: lead.companyId });
    if (!links.length) return;
    const campaigns = await Campaign.find({
      _id: { $in: links.map((link) => link.campaignId) },
      status: 'active',
      isArchived: false,
      goalConvertedLeads: { $exists: true },
      $or: [
        { targetReachedNotifiedAt: { $exists: false } },
        { targetReachedNotifiedAt: null },
      ],
    });
    for (const campaign of campaigns) {
      const analytics = await campaignService.computeCampaignAnalytics(campaign);
      if (analytics.convertedLeads < campaign.goalConvertedLeads) continue;
      await notificationService.createNotification({
        userId: campaign.createdBy,
        type: 'campaign_target_reached',
        title: 'Campaign target reached',
        message: `${campaign.name} reached its converted-lead goal.`,
        entityType: 'campaign',
        entityId: campaign._id,
      });
      campaign.targetReachedNotifiedAt = new Date();
      try {
        await campaign.save();
      } catch (error) {
        console.error('Failed to mark campaign target notification:', error);
      }
    }
  } catch (error) {
    console.error('Failed to check campaign conversion goals:', error);
  }
};

const handleLeadStatusChange = async (lead, previousStatus, user) => {
  if (previousStatus === lead.status) return;
  await notifyLeadAssignee(
    lead,
    user._id,
    'lead_status_changed',
    'Lead status changed',
    `A lead assigned to you moved to ${lead.status.replace('_', ' ')}.`
  );
  if (lead.status === 'converted') {
    await notifyCampaignGoalsReached(lead);
  }
};

const listLeads = async (query, user) => {
  const allowedFilters = ['companyId', 'status', 'assignedTo'];
  if (Object.keys(query).some((field) => !allowedFilters.includes(field))) {
    throw createHttpError(400, 'Unsupported lead filter');
  }

  const filter = {};
  if (query.companyId !== undefined) {
    if (!isValidObjectId(query.companyId)) {
      throw createHttpError(400, 'A valid companyId is required');
    }
    filter.companyId = new mongoose.Types.ObjectId(query.companyId);
  }
  if (query.status !== undefined) {
    validateStatus(query.status);
    filter.status = query.status;
  }

  if (user.role === 'sales_representative') {
    if (query.assignedTo !== undefined && query.assignedTo !== String(user._id)) {
      throw createHttpError(403, 'Sales representatives may only view their assigned leads');
    }
    filter.assignedTo = user._id;
  } else if (query.assignedTo !== undefined) {
    filter.assignedTo = await getAssignedUser(query.assignedTo);
  }

  return Lead.find(filter).sort({ createdAt: -1 });
};

const validateLeadFields = (body, allowedFields) => {
  if (!isPlainObject(body) || !Object.keys(body).length) {
    throw createHttpError(400, 'Request body must be a non-empty JSON object');
  }
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    throw createHttpError(400, 'Unsupported or protected lead field');
  }
};

const createLead = async (body, user) => {
  const allowedFields = [
    'companyId',
    'contactId',
    'status',
    'value',
    'followUpDate',
    'assignedTo',
  ];
  validateLeadFields(body, allowedFields);
  const company = await getCompany(body.companyId);
  if (user.role === 'sales_representative') {
    if (Object.prototype.hasOwnProperty.call(body, 'assignedTo')) {
      throw createHttpError(400, 'Sales representatives cannot choose lead ownership');
    }
    assertAssignedCompany(company, user);
  }

  const contactId = await getContact(company._id, body.contactId);
  if (body.status !== undefined) validateStatus(body.status);
  if (body.value !== undefined) validateValue(body.value);
  const followUpDate =
    body.followUpDate === undefined ? undefined : validateFollowUpDate(body.followUpDate);
  let assignedTo;
  if (user.role === 'sales_representative') {
    assignedTo = user._id;
  } else if (body.assignedTo !== undefined && body.assignedTo !== null) {
    assignedTo = await getAssignedUser(body.assignedTo);
  } else if (body.assignedTo === null) {
    assignedTo = null;
  }

  const lead = new Lead({
    companyId: company._id,
    ...(contactId !== undefined ? { contactId } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    ...(body.value !== undefined ? { value: body.value } : {}),
    ...(followUpDate !== undefined ? { followUpDate } : {}),
    ...(assignedTo !== undefined ? { assignedTo } : {}),
    createdBy: user._id,
  });
  const savedLead = await lead.save();
  await notifyLeadAssignee(
    savedLead,
    user._id,
    'lead_assigned',
    'Lead assigned',
    'A lead has been assigned to you.'
  );
  if (savedLead.status === 'converted') {
    await notifyCampaignGoalsReached(savedLead);
  }
  return savedLead;
};

const updateLead = async (id, body, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid lead ID is required');
  }
  const allowedFields = [
    'contactId',
    'status',
    'value',
    'followUpDate',
  ];
  validateLeadFields(body, allowedFields);
  const lead = await Lead.findById(id);
  if (!lead) {
    throw createHttpError(404, 'Lead not found');
  }
  assertLeadAccess(lead, user);

  const company = await getCompany(String(lead.companyId));
  const previousStatus = lead.status;
  const hasContactId = Object.prototype.hasOwnProperty.call(body, 'contactId');
  const nextContactId = hasContactId ? body.contactId : lead.contactId;
  if (nextContactId !== undefined && nextContactId !== null) {
    await getContact(company._id, String(nextContactId));
  }

  if (body.status !== undefined) validateStatus(body.status);
  if (body.value !== undefined) validateValue(body.value);
  if (body.followUpDate !== undefined) {
    lead.followUpDate = validateFollowUpDate(body.followUpDate);
  }
  if (hasContactId) {
    lead.contactId =
      nextContactId === null ? null : await getContact(company._id, String(nextContactId));
  }
  if (body.status !== undefined) lead.status = body.status;
  if (body.value !== undefined) lead.value = body.value;

  const savedLead = await lead.save();
  await handleLeadStatusChange(savedLead, previousStatus, user);
  return savedLead;
};

const updateLeadStatus = async (id, body, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid lead ID is required');
  }
  validateLeadFields(body, ['status']);
  if (Object.keys(body).length !== 1) {
    throw createHttpError(400, 'Only status may be updated');
  }
  validateStatus(body.status);

  const lead = await Lead.findById(id);
  if (!lead) {
    throw createHttpError(404, 'Lead not found');
  }
  assertLeadAccess(lead, user);
  const previousStatus = lead.status;
  lead.status = body.status;
  const savedLead = await lead.save();
  await handleLeadStatusChange(savedLead, previousStatus, user);
  return savedLead;
};

const addLeadNote = async (id, body, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid lead ID is required');
  }
  validateLeadFields(body, ['text']);
  if (typeof body.text !== 'string' || !body.text.trim() || body.text.trim().length > 2000) {
    throw createHttpError(400, 'Note text must contain 1 to 2000 characters');
  }

  const lead = await Lead.findById(id);
  if (!lead) {
    throw createHttpError(404, 'Lead not found');
  }
  assertLeadAccess(lead, user);
  lead.notes.push({
    text: body.text.trim(),
    author: user._id,
    createdAt: new Date(),
  });
  return lead.save();
};

module.exports = {
  LEAD_STATUSES,
  listLeads,
  createLead,
  updateLead,
  updateLeadStatus,
  addLeadNote,
  notifyLeadAssignee,
  notifyCampaignGoalsReached,
  handleLeadStatusChange,
};
