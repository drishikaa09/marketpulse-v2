const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EDITABLE_CONTACT_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'designation'];

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isValidObjectId = (id) =>
  typeof id === 'string' && mongoose.isObjectIdOrHexString(id);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
  if (!company || !company.assignedTo || String(company.assignedTo) !== String(user._id)) {
    throw createHttpError(403, 'Company is not assigned to this sales representative');
  }
};

const assertRepContactAccess = async (contact, user) => {
  if (user.role !== 'sales_representative') {
    return;
  }
  const company = await Company.findById(contact.companyId);
  assertAssignedCompany(company, user);
};

const validateEditableContactFields = (body, { requireCore }) => {
  if (
    (requireCore || Object.prototype.hasOwnProperty.call(body, 'firstName')) &&
    (typeof body.firstName !== 'string' ||
      !body.firstName.trim() ||
      body.firstName.trim().length > 100)
  ) {
    throw createHttpError(400, 'Valid firstName, lastName, and email are required');
  }
  if (
    (requireCore || Object.prototype.hasOwnProperty.call(body, 'lastName')) &&
    (typeof body.lastName !== 'string' ||
      !body.lastName.trim() ||
      body.lastName.trim().length > 100)
  ) {
    throw createHttpError(400, 'Valid firstName, lastName, and email are required');
  }
  if (
    (requireCore || Object.prototype.hasOwnProperty.call(body, 'email')) &&
    (typeof body.email !== 'string' ||
      body.email.trim().length > 254 ||
      !EMAIL_PATTERN.test(body.email.trim()))
  ) {
    throw createHttpError(400, 'Valid firstName, lastName, and email are required');
  }

  for (const field of ['phone', 'designation']) {
    if (Object.prototype.hasOwnProperty.call(body, field) && typeof body[field] !== 'string') {
      throw createHttpError(400, `${field} must be a string`);
    }
  }
  if (
    (body.phone && body.phone.trim().length > 50) ||
    (body.designation && body.designation.trim().length > 100)
  ) {
    throw createHttpError(400, 'Phone or designation exceeds the allowed length');
  }
};

const listContacts = async (query, user) => {
  const allowedQueryParams = ['companyId', 'search'];
  if (Object.keys(query).some((field) => !allowedQueryParams.includes(field))) {
    throw createHttpError(400, 'Only companyId and search may be used to filter contacts');
  }

  let companyId;
  if (query.companyId !== undefined) {
    if (!isValidObjectId(query.companyId)) {
      throw createHttpError(400, 'A valid companyId is required');
    }
    companyId = query.companyId;
  }

  let searchRegex;
  if (query.search !== undefined) {
    if (typeof query.search !== 'string') {
      throw createHttpError(400, 'Search must be a string');
    }
    const trimmedSearch = query.search.trim();
    if (trimmedSearch) {
      searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
    }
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

  if (searchRegex) {
    filter.$or = [
      { firstName: searchRegex },
      { lastName: searchRegex },
      { email: searchRegex },
    ];
  }

  return Contact.find(filter).sort({ createdAt: -1 });
};

const getContactById = async (id, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid contact ID is required');
  }

  const contact = await Contact.findById(id);
  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  await assertRepContactAccess(contact, user);
  return contact;
};

const createContact = async (body, user) => {
  if (!isPlainObject(body)) {
    throw createHttpError(400, 'Request body must be a JSON object');
  }
  const allowedFields = [...EDITABLE_CONTACT_FIELDS, 'companyId'];
  if (Object.keys(body).some((field) => !allowedFields.includes(field))) {
    throw createHttpError(400, 'Unsupported or protected contact field');
  }
  validateEditableContactFields(body, { requireCore: true });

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

const updateContact = async (id, body, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid contact ID is required');
  }
  if (!isPlainObject(body) || !Object.keys(body).length) {
    throw createHttpError(400, 'Request body must be a non-empty JSON object');
  }
  if (Object.keys(body).some((field) => !EDITABLE_CONTACT_FIELDS.includes(field))) {
    throw createHttpError(400, 'Unsupported or protected contact field');
  }
  validateEditableContactFields(body, { requireCore: false });

  const contact = await Contact.findById(id);
  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  await assertRepContactAccess(contact, user);

  if (Object.prototype.hasOwnProperty.call(body, 'firstName')) {
    contact.firstName = body.firstName.trim();
  }
  if (Object.prototype.hasOwnProperty.call(body, 'lastName')) {
    contact.lastName = body.lastName.trim();
  }
  if (Object.prototype.hasOwnProperty.call(body, 'email')) {
    contact.email = body.email.trim().toLowerCase();
  }
  if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
    contact.phone = body.phone.trim();
  }
  if (Object.prototype.hasOwnProperty.call(body, 'designation')) {
    contact.designation = body.designation.trim();
  }

  return contact.save();
};

const deleteContact = async (id, user) => {
  if (!isValidObjectId(id)) {
    throw createHttpError(400, 'A valid contact ID is required');
  }

  const contact = await Contact.findById(id);
  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  await assertRepContactAccess(contact, user);

  const referencingLead = await Lead.findOne({ contactId: contact._id });
  if (referencingLead) {
    throw createHttpError(409, 'Cannot delete contact referenced by an existing lead');
  }

  await contact.deleteOne();
  return contact;
};

module.exports = {
  listContacts,
  getContactById,
  createContact,
  updateContact,
  deleteContact,
};
