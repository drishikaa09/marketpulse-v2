const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');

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

const getAssignedCompanies = async (user) =>
  Company.find({ assignedTo: user._id }).select('_id');

const assertAssignedCompany = (company, user) => {
  if (!company.assignedTo || String(company.assignedTo) !== String(user._id)) {
    throw createHttpError(403, 'Company is not assigned to this sales representative');
  }
};

const listContacts = async (query, user) => {
  if (Object.keys(query).some((field) => field !== 'companyId')) {
    throw createHttpError(400, 'Only companyId may be used to filter contacts');
  }

  let companyId;
  if (query.companyId !== undefined) {
    if (!isValidObjectId(query.companyId)) {
      throw createHttpError(400, 'A valid companyId is required');
    }
    companyId = query.companyId;
  }

  const filter = {};
  if (user.role === 'sales_representative') {
    const assignedCompanies = await getAssignedCompanies(user);
    const assignedIds = assignedCompanies.map((company) => String(company._id));
    if (companyId && !assignedIds.includes(companyId)) {
      throw createHttpError(403, 'Company is not assigned to this sales representative');
    }
    filter.companyId = companyId || { $in: assignedCompanies.map((company) => company._id) };
  } else if (companyId) {
    filter.companyId = new mongoose.Types.ObjectId(companyId);
  }

  return Contact.find(filter).sort({ createdAt: -1 });
};

const createContact = async (body, user) => {
  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const allowedFields = ['firstName', 'lastName', 'email', 'phone', 'designation', 'companyId'];
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    throw createHttpError(400, 'Unsupported or protected contact field');
  }
  if (
    typeof body.firstName !== 'string' ||
    !body.firstName.trim() ||
    body.firstName.trim().length > 100 ||
    typeof body.lastName !== 'string' ||
    !body.lastName.trim() ||
    body.lastName.trim().length > 100 ||
    typeof body.email !== 'string' ||
    body.email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  ) {
    throw createHttpError(400, 'Valid firstName, lastName, and email are required');
  }
  for (const field of ['phone', 'designation']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      throw createHttpError(400, `${field} must be a string`);
    }
  }
  if (
    (body.phone && body.phone.trim().length > 50) ||
    (body.designation && body.designation.trim().length > 100)
  ) {
    throw createHttpError(400, 'Phone or designation exceeds the allowed length');
  }

  const company = await getCompany(body.companyId);
  if (user.role === 'sales_representative') {
    assertAssignedCompany(company, user);
  }

  const contact = new Contact({
    firstName: body.firstName.trim(),
    lastName: body.lastName.trim(),
    email: body.email.trim().toLowerCase(),
    ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
    ...(body.designation !== undefined ? { designation: body.designation.trim() } : {}),
    companyId: company._id,
  });
  return contact.save();
};

module.exports = {
  listContacts,
  createContact,
};
