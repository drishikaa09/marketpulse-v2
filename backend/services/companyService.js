const mongoose = require('mongoose');
const { Company, COMPANY_SIZES, COMPANY_STATUSES } = require('../models/Company');
const { User } = require('../models/User');

const ALLOWED_MUTATION_FIELDS = Object.freeze([
  'name',
  'website',
  'industry',
  'location',
  'employeeCount',
  'annualRevenue',
  'status',
  'assignedTo',
]);
const ALLOWED_SORT_FIELDS = Object.freeze([
  'name',
  'intentScore',
  'annualRevenue',
  'createdAt',
]);
const ALLOWED_SORT_ORDERS = Object.freeze(['asc', 'desc']);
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

const deriveCompanySize = (employeeCount) => {
  if (employeeCount === undefined || employeeCount === null || employeeCount < 1) {
    return undefined;
  }
  if (employeeCount <= 50) {
    return 'small';
  }
  if (employeeCount <= 250) {
    return 'medium';
  }
  return 'large';
};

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

const validateCompanyPayload = (body, { isCreate }) => {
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
      throw createHttpError(400, 'Company name must be a non-empty string up to 200 characters');
    }
    normalized.name = body.name.trim();
  }

  if (Object.prototype.hasOwnProperty.call(body, 'website')) {
    if (typeof body.website !== 'string') {
      throw createHttpError(400, 'Website must be a string');
    }
    const trimmedWebsite = body.website.trim();
    if (trimmedWebsite.length > 255 || /\s/.test(trimmedWebsite)) {
      throw createHttpError(400, 'Website must not contain spaces or exceed 255 characters');
    }
    normalized.website = trimmedWebsite ? trimmedWebsite.toLowerCase() : undefined;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'industry')) {
    if (typeof body.industry !== 'string') {
      throw createHttpError(400, 'Industry must be a string');
    }
    const trimmedIndustry = body.industry.trim();
    if (trimmedIndustry.length > 100) {
      throw createHttpError(400, 'Industry cannot exceed 100 characters');
    }
    normalized.industry = trimmedIndustry || undefined;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'location')) {
    if (typeof body.location !== 'string') {
      throw createHttpError(400, 'Location must be a string');
    }
    const trimmedLocation = body.location.trim();
    if (trimmedLocation.length > 150) {
      throw createHttpError(400, 'Location cannot exceed 150 characters');
    }
    normalized.location = trimmedLocation || undefined;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'employeeCount')) {
    if (
      typeof body.employeeCount !== 'number' ||
      !Number.isInteger(body.employeeCount) ||
      body.employeeCount < 0
    ) {
      throw createHttpError(400, 'Employee count must be an integer greater than or equal to 0');
    }
    normalized.employeeCount = body.employeeCount;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'annualRevenue')) {
    if (
      typeof body.annualRevenue !== 'number' ||
      !Number.isFinite(body.annualRevenue) ||
      body.annualRevenue < 0
    ) {
      throw createHttpError(400, 'Annual revenue must be a number greater than or equal to 0');
    }
    normalized.annualRevenue = body.annualRevenue;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    if (typeof body.status !== 'string' || !COMPANY_STATUSES.includes(body.status)) {
      throw createHttpError(
        400,
        `Status must be one of: ${COMPANY_STATUSES.join(', ')}`
      );
    }
    normalized.status = body.status;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'assignedTo')) {
    if (body.assignedTo !== null && !isValidObjectId(body.assignedTo)) {
      throw createHttpError(400, 'assignedTo must be a valid user ID or null');
    }
    normalized.assignedTo = body.assignedTo;
  }

  return normalized;
};

const validateCompanyAssignee = async (data) => {
  if (!Object.prototype.hasOwnProperty.call(data, 'assignedTo') || data.assignedTo === null) {
    return;
  }

  const user = await User.findById(data.assignedTo);
  if (!user) {
    throw createHttpError(404, 'Assigned user not found');
  }
  if (user.role !== 'sales_representative' || !user.isActive) {
    throw createHttpError(400, 'Company must be assigned to an active sales representative');
  }
  data.assignedTo = user._id;
};

const saveCompany = async (company) => {
  try {
    return await company.save();
  } catch (error) {
    if (error && error.code === 11000) {
      throw createHttpError(409, 'Company with this website already exists');
    }
    throw error;
  }
};

const parseListQuery = (query = {}) => {
  const page = parsePositiveInt(query.page, DEFAULT_PAGE, 'Page');
  const limit = parsePositiveInt(query.limit, DEFAULT_LIMIT, 'Limit');
  if (limit > MAX_LIMIT) {
    throw createHttpError(400, `Limit cannot exceed ${MAX_LIMIT}`);
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw createHttpError(400, 'Page is out of range');
  }

  const filter = {};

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

  if (query.search !== undefined) {
    if (typeof query.search !== 'string') {
      throw createHttpError(400, 'Search must be a string');
    }
    const trimmedSearch = query.search.trim();
    if (trimmedSearch) {
      filter.name = new RegExp(escapeRegex(trimmedSearch), 'i');
    }
  }

  if (query.industry !== undefined) {
    if (typeof query.industry !== 'string') {
      throw createHttpError(400, 'Industry filter must be a string');
    }
    const trimmedIndustry = query.industry.trim();
    if (trimmedIndustry) {
      filter.industry = new RegExp(`^${escapeRegex(trimmedIndustry)}$`, 'i');
    }
  }

  if (query.location !== undefined) {
    if (typeof query.location !== 'string') {
      throw createHttpError(400, 'Location filter must be a string');
    }
    const trimmedLocation = query.location.trim();
    if (trimmedLocation) {
      filter.location = new RegExp(`^${escapeRegex(trimmedLocation)}$`, 'i');
    }
  }

  if (query.size !== undefined) {
    if (typeof query.size !== 'string' || !COMPANY_SIZES.includes(query.size)) {
      throw createHttpError(400, `Size filter must be one of: ${COMPANY_SIZES.join(', ')}`);
    }
    filter.size = query.size;
  }

  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !COMPANY_STATUSES.includes(query.status)) {
      throw createHttpError(400, `Status filter must be one of: ${COMPANY_STATUSES.join(', ')}`);
    }
    filter.status = query.status;
  }

  if (query.minIntentScore !== undefined) {
    if (
      typeof query.minIntentScore !== 'string' ||
      !/^(?:0|[1-9]\d?|100)$/.test(query.minIntentScore)
    ) {
      throw createHttpError(400, 'minIntentScore must be an integer from 0 to 100');
    }
    filter.intentScore = { $gte: Number(query.minIntentScore) };
  }

  const sortFieldInput = query.sortBy !== undefined ? query.sortBy : query.sort;
  const sortBy = sortFieldInput === undefined ? 'createdAt' : sortFieldInput;
  if (typeof sortBy !== 'string' || !ALLOWED_SORT_FIELDS.includes(sortBy)) {
    throw createHttpError(
      400,
      `Sort field must be one of: ${ALLOWED_SORT_FIELDS.join(', ')}`
    );
  }

  const order = query.order === undefined ? 'desc' : query.order;
  if (typeof order !== 'string' || !ALLOWED_SORT_ORDERS.includes(order)) {
    throw createHttpError(400, 'Sort order must be asc or desc');
  }

  return {
    filter,
    sort: { [sortBy]: order === 'asc' ? 1 : -1 },
    page,
    limit,
    skip,
  };
};

const listCompanies = async (query, options = {}) => {
  const { filter, sort, page, limit, skip } = parseListQuery(query);
  if (options.assignedTo) filter.assignedTo = options.assignedTo;
  const [companies, total] = await Promise.all([
    Company.find(filter).sort(sort).skip(skip).limit(limit),
    Company.countDocuments(filter),
  ]);

  return {
    companies,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
};

const getCompanyById = async (id, options = {}) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid company ID is required');
  }

  const company = await Company.findById(id);
  if (!company) {
    throw createHttpError(404, 'Company not found');
  }
  if (options.assignedTo && String(company.assignedTo) !== String(options.assignedTo)) {
    throw createHttpError(404, 'Company not found');
  }

  return company;
};

const createCompany = async (body) => {
  const data = validateCompanyPayload(body, { isCreate: true });
  await validateCompanyAssignee(data);
  const size = deriveCompanySize(data.employeeCount);

  const company = new Company({
    ...data,
    ...(size !== undefined ? { size } : {}),
  });

  return saveCompany(company);
};

const updateCompany = async (id, body) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid company ID is required');
  }

  const updates = validateCompanyPayload(body, { isCreate: false });
  await validateCompanyAssignee(updates);
  const company = await Company.findById(id);
  if (!company) {
    throw createHttpError(404, 'Company not found');
  }

  for (const field of ALLOWED_MUTATION_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      company[field] = updates[field];
    }
  }

  if (Object.prototype.hasOwnProperty.call(updates, 'employeeCount')) {
    company.size = deriveCompanySize(company.employeeCount);
  }

  return saveCompany(company);
};

const archiveCompany = async (id) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid company ID is required');
  }

  const company = await Company.findById(id);
  if (!company) {
    throw createHttpError(404, 'Company not found');
  }

  company.isArchived = true;
  return saveCompany(company);
};

module.exports = {
  ALLOWED_MUTATION_FIELDS,
  ALLOWED_SORT_FIELDS,
  deriveCompanySize,
  listCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  archiveCompany,
};
