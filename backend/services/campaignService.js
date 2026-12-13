const mongoose = require('mongoose');
const { ACTIVITY_EVENT_TYPES, Activity } = require('../models/Activity');
const { Campaign, CAMPAIGN_STATUSES } = require('../models/Campaign');
const { CampaignAccount } = require('../models/CampaignAccount');
const { COMPANY_SIZES, Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');

const ALLOWED_MUTATION_FIELDS = Object.freeze([
  'name',
  'description',
  'targetIndustry',
  'targetLocation',
  'targetSizes',
  'minIntentScore',
  'startDate',
  'endDate',
  'status',
  'goalConvertedLeads',
]);
const ALLOWED_LIST_QUERY_FIELDS = Object.freeze([
  'page',
  'limit',
  'status',
  'search',
  'includeArchived',
]);
const READ_CAMPAIGN_ROLES = Object.freeze([
  'admin',
  'marketing_manager',
  'sales_manager',
]);
const WRITE_CAMPAIGN_ROLES = Object.freeze(['admin', 'marketing_manager']);
const CONTACT_FORM_SUBMISSION_EVENT = ACTIVITY_EVENT_TYPES.find(
  (type) => type === 'contact_form_submission'
);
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
  typeof id === 'string' && OBJECT_ID_PATTERN.test(id) && mongoose.isObjectIdOrHexString(id);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

const assertCampaignRole = (user, { write = false } = {}) => {
  if (!user || !READ_CAMPAIGN_ROLES.includes(user.role)) {
    throw createHttpError(403, 'You do not have permission to access campaigns');
  }
  if (write && !WRITE_CAMPAIGN_ROLES.includes(user.role)) {
    throw createHttpError(403, 'You do not have permission to modify campaigns');
  }
};

const assertCampaignOwnership = (campaign, user) => {
  if (
    user.role === 'marketing_manager' &&
    String(campaign.createdBy) !== String(user._id)
  ) {
    throw createHttpError(403, 'You do not have permission to access this campaign');
  }
};

const parseDateField = (value, fieldName) => {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw createHttpError(400, `${fieldName} must be a valid date`);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw createHttpError(400, `${fieldName} must be a valid date`);
  }
  return parsed;
};

const validateCampaignPayload = (body, { isCreate, existingCampaign } = {}) => {
  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const keys = Object.keys(body);
  if (!isCreate && keys.length === 0) {
    throw createHttpError(400, 'At least one updatable field is required');
  }
  const disallowedFields = keys.filter((field) => !ALLOWED_MUTATION_FIELDS.includes(field));
  if (disallowedFields.length > 0) {
    throw createHttpError(
      400,
      `Unsupported or protected fields: ${disallowedFields.join(', ')}`
    );
  }

  const normalized = {};

  if (isCreate || Object.prototype.hasOwnProperty.call(body, 'name')) {
    if (
      typeof body.name !== 'string' ||
      body.name.trim().length < 1 ||
      body.name.trim().length > 200
    ) {
      throw createHttpError(400, 'Campaign name must be a non-empty string up to 200 characters');
    }
    normalized.name = body.name.trim();
  }

  const stringFields = [
    ['description', 2000],
    ['targetIndustry', 100],
    ['targetLocation', 150],
  ];
  for (const [field, maxLen] of stringFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      if (typeof body[field] !== 'string') {
        throw createHttpError(400, `${field} must be a string`);
      }
      const trimmed = body[field].trim();
      if (trimmed.length > maxLen) {
        throw createHttpError(400, `${field} cannot exceed ${maxLen} characters`);
      }
      normalized[field] = trimmed || undefined;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'targetSizes')) {
    if (
      !Array.isArray(body.targetSizes) ||
      body.targetSizes.some(
        (size) => typeof size !== 'string' || !COMPANY_SIZES.includes(size)
      )
    ) {
      throw createHttpError(
        400,
        `targetSizes must be an array of: ${COMPANY_SIZES.join(', ')}`
      );
    }
    const uniqueSizes = [...new Set(body.targetSizes)];
    normalized.targetSizes = uniqueSizes.length > 0 ? uniqueSizes : undefined;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'minIntentScore')) {
    if (
      typeof body.minIntentScore !== 'number' ||
      !Number.isFinite(body.minIntentScore) ||
      body.minIntentScore < 0 ||
      body.minIntentScore > 100
    ) {
      throw createHttpError(400, 'minIntentScore must be a number between 0 and 100');
    }
    normalized.minIntentScore = body.minIntentScore;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'goalConvertedLeads')) {
    if (
      typeof body.goalConvertedLeads !== 'number' ||
      !Number.isInteger(body.goalConvertedLeads) ||
      body.goalConvertedLeads < 0
    ) {
      throw createHttpError(400, 'goalConvertedLeads must be a non-negative integer');
    }
    normalized.goalConvertedLeads = body.goalConvertedLeads;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    if (typeof body.status !== 'string' || !CAMPAIGN_STATUSES.includes(body.status)) {
      throw createHttpError(
        400,
        `Status must be one of: ${CAMPAIGN_STATUSES.join(', ')}`
      );
    }
    normalized.status = body.status;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'startDate')) {
    const parsed = parseDateField(body.startDate, 'startDate');
    normalized.startDate = parsed === null ? undefined : parsed;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'endDate')) {
    const parsed = parseDateField(body.endDate, 'endDate');
    normalized.endDate = parsed === null ? undefined : parsed;
  }

  const effectiveStart = Object.prototype.hasOwnProperty.call(normalized, 'startDate')
    ? normalized.startDate
    : existingCampaign?.startDate;
  const effectiveEnd = Object.prototype.hasOwnProperty.call(normalized, 'endDate')
    ? normalized.endDate
    : existingCampaign?.endDate;
  if (
    effectiveStart &&
    effectiveEnd &&
    new Date(effectiveEnd).getTime() < new Date(effectiveStart).getTime()
  ) {
    throw createHttpError(400, 'End date must be on or after start date');
  }

  return normalized;
};

const loadAccessibleCampaign = async (id, user, { write = false } = {}) => {
  assertCampaignRole(user, { write });
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid campaign ID is required');
  }
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    throw createHttpError(404, 'Campaign not found');
  }
  assertCampaignOwnership(campaign, user);
  return campaign;
};

const summarizeCompany = (company) => ({
  id: company.id || String(company._id),
  name: company.name,
  industry: company.industry,
  location: company.location,
  size: company.size,
  intentScore: company.intentScore,
});

const buildMatchFilter = (campaign) => {
  const filter = {
    isArchived: false,
    intentScore: { $gte: campaign.minIntentScore ?? 0 },
  };
  if (campaign.targetIndustry) {
    filter.industry = new RegExp(`^${escapeRegex(campaign.targetIndustry)}$`, 'i');
  }
  if (campaign.targetLocation) {
    filter.location = new RegExp(`^${escapeRegex(campaign.targetLocation)}$`, 'i');
  }
  if (Array.isArray(campaign.targetSizes) && campaign.targetSizes.length > 0) {
    filter.size = { $in: campaign.targetSizes };
  }
  return filter;
};

const listCampaigns = async (query = {}, user) => {
  assertCampaignRole(user, { write: false });
  if (Object.keys(query).some((field) => !ALLOWED_LIST_QUERY_FIELDS.includes(field))) {
    throw createHttpError(400, 'Unsupported campaign query parameter');
  }

  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (user.role === 'marketing_manager') {
    filter.createdBy = user._id;
  }

  if (query.includeArchived !== undefined) {
    if (
      typeof query.includeArchived !== 'string' ||
      !['true', 'false'].includes(query.includeArchived)
    ) {
      throw createHttpError(400, 'includeArchived must be true or false');
    }
    if (query.includeArchived !== 'true') {
      filter.isArchived = false;
    }
  } else {
    filter.isArchived = false;
  }

  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !CAMPAIGN_STATUSES.includes(query.status)) {
      throw createHttpError(
        400,
        `Status filter must be one of: ${CAMPAIGN_STATUSES.join(', ')}`
      );
    }
    filter.status = query.status;
  }

  if (query.search !== undefined) {
    if (typeof query.search !== 'string') {
      throw createHttpError(400, 'Search must be a string');
    }
    const trimmedSearch = query.search.trim();
    if (trimmedSearch) {
      filter.name = new RegExp(escapeRegex(trimmedSearch), 'i');
    }
  }

  const [campaigns, total] = await Promise.all([
    Campaign.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Campaign.countDocuments(filter),
  ]);

  return {
    campaigns,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const createCampaign = async (body, user) => {
  assertCampaignRole(user, { write: true });
  const data = validateCampaignPayload(body, { isCreate: true });
  const campaign = new Campaign({
    ...data,
    createdBy: user._id,
  });
  return campaign.save();
};

const getCampaignById = async (id, user) =>
  loadAccessibleCampaign(id, user, { write: false });

const updateCampaign = async (id, body, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: true });
  const updates = validateCampaignPayload(body, {
    isCreate: false,
    existingCampaign: campaign,
  });

  for (const field of ALLOWED_MUTATION_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      campaign[field] = updates[field];
    }
  }

  return campaign.save();
};

const archiveCampaign = async (id, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: true });
  campaign.isArchived = true;
  return campaign.save();
};

const getCampaignMatches = async (id, query = {}, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: false });
  if (Object.keys(query).some((field) => !['page', 'limit'].includes(field))) {
    throw createHttpError(400, 'Only page and limit are supported');
  }
  const { page, limit, skip } = parsePagination(query);
  const filter = buildMatchFilter(campaign);

  const [companies, total, existingLinks] = await Promise.all([
    Company.find(filter).sort({ intentScore: -1, name: 1 }).skip(skip).limit(limit),
    Company.countDocuments(filter),
    CampaignAccount.find({ campaignId: campaign._id }),
  ]);

  const existingIds = new Set(existingLinks.map((link) => String(link.companyId)));
  const matches = companies.map((company) => ({
    ...summarizeCompany(company),
    alreadyAdded: existingIds.has(String(company._id)),
  }));

  return {
    matches,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const addCompaniesToCampaign = async (id, body, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: true });
  if (campaign.isArchived || campaign.status === 'completed') {
    throw createHttpError(
      409,
      'Companies cannot be added to a completed or archived campaign'
    );
  }

  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const keys = Object.keys(body);
  if (
    keys.length === 0 ||
    keys.some((field) => !['companyIds', 'addAllMatches'].includes(field)) ||
    (Object.prototype.hasOwnProperty.call(body, 'companyIds') &&
      Object.prototype.hasOwnProperty.call(body, 'addAllMatches'))
  ) {
    throw createHttpError(
      400,
      'Provide either companyIds or addAllMatches: true'
    );
  }

  let targetCompanies = [];
  if (Object.prototype.hasOwnProperty.call(body, 'addAllMatches')) {
    if (body.addAllMatches !== true) {
      throw createHttpError(400, 'addAllMatches must be true');
    }
    targetCompanies = await Company.find(buildMatchFilter(campaign));
  } else {
    if (
      !Array.isArray(body.companyIds) ||
      body.companyIds.length === 0 ||
      body.companyIds.some((companyId) => !isValidObjectId(companyId))
    ) {
      throw createHttpError(400, 'companyIds must be a non-empty array of valid company IDs');
    }

    const uniqueIds = [...new Set(body.companyIds)];
    const foundCompanies = await Company.find({
      _id: { $in: uniqueIds.map((companyId) => new mongoose.Types.ObjectId(companyId)) },
    });
    if (foundCompanies.length !== uniqueIds.length) {
      throw createHttpError(404, 'One or more companies not found');
    }
    if (foundCompanies.some((company) => company.isArchived)) {
      throw createHttpError(400, 'Archived companies cannot be added to a campaign');
    }
    targetCompanies = foundCompanies;
  }

  const existingLinks = await CampaignAccount.find({ campaignId: campaign._id });
  const existingIds = new Set(existingLinks.map((link) => String(link.companyId)));

  let added = 0;
  let skipped = 0;

  for (const company of targetCompanies) {
    const companyIdStr = String(company._id);
    if (existingIds.has(companyIdStr)) {
      skipped += 1;
      continue;
    }

    const link = new CampaignAccount({
      campaignId: campaign._id,
      companyId: company._id,
      addedBy: user._id,
    });
    try {
      await link.save();
      existingIds.add(companyIdStr);
      added += 1;
    } catch (error) {
      if (error && error.code === 11000) {
        skipped += 1;
      } else {
        throw error;
      }
    }
  }

  return { added, skipped };
};

const removeCompanyFromCampaign = async (id, companyId, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: true });
  if (!isValidObjectId(companyId)) {
    throw createHttpError(400, 'A valid company ID is required');
  }

  const link = await CampaignAccount.findOne({
    campaignId: campaign._id,
    companyId: new mongoose.Types.ObjectId(companyId),
  });
  if (!link) {
    throw createHttpError(404, 'Company is not associated with this campaign');
  }

  await link.deleteOne();
  return {
    removed: true,
    companyId: String(link.companyId),
  };
};

const getCampaignCompanies = async (id, query = {}, user) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: false });
  if (Object.keys(query).some((field) => !['page', 'limit'].includes(field))) {
    throw createHttpError(400, 'Only page and limit are supported');
  }
  const { page, limit, skip } = parsePagination(query);

  const [links, total] = await Promise.all([
    CampaignAccount.find({ campaignId: campaign._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    CampaignAccount.countDocuments({ campaignId: campaign._id }),
  ]);

  const companyIds = links.map((link) => link.companyId);
  const companies = companyIds.length
    ? await Company.find({ _id: { $in: companyIds } })
    : [];
  const companiesById = new Map(
    companies.map((company) => [String(company._id), company])
  );

  const orderedSummaries = links
    .map((link) => companiesById.get(String(link.companyId)))
    .filter(Boolean)
    .map(summarizeCompany);

  return {
    companies: orderedSummaries,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const computeCampaignAnalytics = async (campaign, now = new Date()) => {
  const [accountGroup] = await CampaignAccount.aggregate([
    { $match: { campaignId: campaign._id } },
    {
      $group: {
        _id: null,
        companyIds: { $addToSet: '$companyId' },
      },
    },
  ]);

  const companyIds = accountGroup?.companyIds || [];
  const totalTargetedCompanies = companyIds.length;
  if (totalTargetedCompanies === 0) {
    return {
      totalTargetedCompanies: 0,
      totalContactsTargeted: 0,
      enquiries: 0,
      convertedLeads: 0,
      conversionRate: 0,
    };
  }

  let upperBound = now;
  if (campaign.endDate) {
    const endOfDay = new Date(campaign.endDate);
    endOfDay.setUTCHours(23, 59, 59, 999);
    if (endOfDay.getTime() < upperBound.getTime()) {
      upperBound = endOfDay;
    }
  }

  const occurredAtFilter = { $lte: upperBound };
  if (campaign.startDate) {
    occurredAtFilter.$gte = new Date(campaign.startDate);
  }

  const [contactRows, activityRows, leadRows] = await Promise.all([
    Contact.aggregate([
      { $match: { companyId: { $in: companyIds } } },
      { $count: 'total' },
    ]),
    Activity.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          eventType: CONTACT_FORM_SUBMISSION_EVENT,
          occurredAt: occurredAtFilter,
        },
      },
      { $count: 'total' },
    ]),
    Lead.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          status: 'converted',
        },
      },
      {
        $group: {
          _id: null,
          convertedLeads: { $sum: 1 },
          convertedCompanies: { $addToSet: '$companyId' },
        },
      },
      {
        $project: {
          _id: 0,
          convertedLeads: 1,
          convertedCompanyCount: { $size: '$convertedCompanies' },
        },
      },
    ]),
  ]);

  const totalContactsTargeted = contactRows[0]?.total || 0;
  const enquiries = activityRows[0]?.total || 0;
  const convertedLeads = leadRows[0]?.convertedLeads || 0;
  const convertedCompanyCount = leadRows[0]?.convertedCompanyCount || 0;
  const conversionRate = Number(
    ((convertedCompanyCount / totalTargetedCompanies) * 100).toFixed(2)
  );

  return {
    totalTargetedCompanies,
    totalContactsTargeted,
    enquiries,
    convertedLeads,
    conversionRate,
  };
};

const getCampaignAnalytics = async (id, user, now = new Date()) => {
  const campaign = await loadAccessibleCampaign(id, user, { write: false });
  return computeCampaignAnalytics(campaign, now);
};

module.exports = {
  ALLOWED_MUTATION_FIELDS,
  CONTACT_FORM_SUBMISSION_EVENT,
  listCampaigns,
  createCampaign,
  getCampaignById,
  updateCampaign,
  archiveCampaign,
  getCampaignMatches,
  addCompaniesToCampaign,
  removeCompanyFromCampaign,
  getCampaignCompanies,
  getCampaignAnalytics,
  computeCampaignAnalytics,
};
