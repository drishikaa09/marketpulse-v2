const mongoose = require('mongoose');
const { Activity } = require('../models/Activity');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');
const { Task } = require('../models/Task');
const companyService = require('./companyService');
const llmService = require('./llmService');

const SEARCH_FILTER_KEYS = Object.freeze([
  'industry', 'location', 'size', 'status', 'minIntentScore', 'sort',
]);
const SEARCH_ENUMS = Object.freeze({
  size: ['small', 'medium', 'large'],
  status: ['prospect', 'customer', 'inactive'],
  sort: ['intentScore', 'revenue'],
});

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};
const isObjectId = (value) => typeof value === 'string' && mongoose.isObjectIdOrHexString(value);
const companyScope = (user) => ({
  isArchived: false,
  ...(user.role === 'sales_representative' ? { assignedTo: user._id } : {}),
});

const createCompanySummary = async (companyId, user) => {
  if (!isObjectId(companyId)) throw createHttpError(400, 'A valid companyId is required');
  const filter = { _id: companyId, isArchived: false };
  if (user.role === 'sales_representative') filter.assignedTo = user._id;
  const company = await Company.findOne(filter);
  if (!company) throw createHttpError(404, 'Company not found');
  const [breakdown, contactsCount, leads] = await Promise.all([
    Activity.aggregate([
      { $match: { companyId: company._id } },
      { $group: { _id: '$eventType', count: { $sum: 1 }, points: { $sum: '$points' } } },
    ]),
    Contact.countDocuments({ companyId: company._id }),
    Lead.find({ companyId: company._id }).select('status value followUpDate'),
  ]);
  const data = {
    company: { name: company.name, industry: company.industry, location: company.location, status: company.status },
    intentScore: company.intentScore,
    activityBreakdown: breakdown.map(({ _id, count, points }) => ({ eventType: _id, count, points })),
    contactsCount,
    leads: leads.map(({ status, value, followUpDate }) => ({ status, value, followUpDate })),
  };
  const prompt = `Write a concise business summary using only this JSON data. Do not infer facts or include personal contact details. JSON: ${JSON.stringify(data)}`;
  const result = await llmService.generate(prompt, () => {
    const eventCount = data.activityBreakdown.reduce((sum, item) => sum + item.count, 0);
    const leadCount = data.leads.length;
    return `${company.name} is a ${company.status} ${company.industry || 'company'} with intent score ${company.intentScore}, ${eventCount} recorded activities, ${contactsCount} contacts, and ${leadCount} leads.`;
  });
  return { summary: result.value, source: result.source, aiConfigured: Boolean(process.env.GEMINI_API_KEY) };
};

const getAssistantData = async (user) => {
  const companies = await Company.find(companyScope(user)).sort({ intentScore: -1, updatedAt: -1 }).limit(30);
  const ids = companies.map((company) => company._id);
  if (!ids.length) return { companies: [], overdueTasks: 0, dueLeads: 0, recentActivity: [] };
  const now = new Date();
  const [activityGroups, overdueTasks, dueLeads] = await Promise.all([
    Activity.aggregate([
      { $match: { companyId: { $in: ids }, occurredAt: { $gte: new Date(now.getTime() - 7 * 86400000) } } },
      { $group: { _id: '$companyId', count: { $sum: 1 }, lastActivity: { $max: '$occurredAt' } } },
    ]),
    Task.countDocuments({ companyId: { $in: ids }, ...(user.role === 'sales_representative' ? { assignedTo: user._id } : {}), status: { $in: ['pending', 'in_progress'] }, dueDate: { $lt: now } }),
    Lead.countDocuments({ companyId: { $in: ids }, ...(user.role === 'sales_representative' ? { assignedTo: user._id } : {}), followUpDate: { $lte: now }, status: { $nin: ['converted', 'lost'] } }),
  ]);
  const activityById = new Map(activityGroups.map((item) => [String(item._id), item]));
  return {
    companies: companies.map((company) => {
      const activity = activityById.get(String(company._id));
      return { id: String(company._id), name: company.name, intentScore: company.intentScore, recentActivityCount: activity?.count || 0, lastActivity: activity?.lastActivity || null };
    }),
    overdueTasks,
    dueLeads,
  };
};

const answerAssistant = async (question, user) => {
  if (typeof question !== 'string' || !question.trim() || question.trim().length > 1000) {
    throw createHttpError(400, 'question must contain 1 to 1000 characters');
  }
  const data = await getAssistantData(user);
  const ranked = [...data.companies]
    .filter((company) => company.intentScore >= 70 && company.recentActivityCount > 0)
    .sort((a, b) => b.intentScore - a.intentScore || b.recentActivityCount - a.recentActivityCount)
    .slice(0, 5);
  const prompt = `Answer the user's sales question using only this in-scope data. Do not invent company facts. Keep it concise. Data: ${JSON.stringify(data)} Question: ${question.trim()}`;
  const result = await llmService.generate(prompt, () => ranked.length
    ? `Prioritize ${ranked.map((company) => `${company.name} (intent ${company.intentScore}, ${company.recentActivityCount} recent activities)`).join('; ')}. There are ${data.overdueTasks} overdue tasks and ${data.dueLeads} leads due for follow-up.`
    : 'There are no in-scope companies to recommend right now.');
  return {
    answer: result.value,
    companies: ranked.map(({ id, name }) => ({ id, name })),
    source: result.source,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
  };
};

const validateSearchFilters = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Expected a JSON object');
  if (Object.keys(raw).some((key) => !SEARCH_FILTER_KEYS.includes(key))) throw new Error('Unsupported filter');
  const filters = {};
  for (const key of ['industry', 'location']) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || !raw[key].trim() || raw[key].trim().length > 100) throw new Error('Invalid text filter');
      filters[key] = raw[key].trim();
    }
  }
  for (const key of Object.keys(SEARCH_ENUMS)) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || !SEARCH_ENUMS[key].includes(raw[key])) throw new Error('Invalid enum filter');
      filters[key] = raw[key];
    }
  }
  if (raw.minIntentScore !== undefined) {
    if (!Number.isInteger(raw.minIntentScore) || raw.minIntentScore < 0 || raw.minIntentScore > 100) throw new Error('Invalid minIntentScore');
    filters.minIntentScore = raw.minIntentScore;
  }
  return filters;
};

const ruleBasedSearchFilters = async (query) => {
  const text = query.toLowerCase();
  const filters = {};
  const industries = await Company.distinct('industry', { isArchived: false });
  const locations = await Company.distinct('location', { isArchived: false });
  const industry = industries.find((item) => item && text.includes(item.toLowerCase()));
  const location = locations.find((item) => item && text.includes(item.toLowerCase()));
  if (industry) filters.industry = industry;
  if (location) filters.location = location;
  for (const size of SEARCH_ENUMS.size) if (new RegExp(`\\b${size}\\b`).test(text)) filters.size = size;
  for (const status of SEARCH_ENUMS.status) if (new RegExp(`\\b${status}\\b`).test(text)) filters.status = status;
  if (/high intent|high-intent/.test(text)) filters.minIntentScore = 70;
  else if (/medium intent|medium-intent/.test(text)) filters.minIntentScore = 40;
  else if (/low intent|low-intent/.test(text)) filters.minIntentScore = 0;
  if (/revenue/.test(text)) filters.sort = 'revenue';
  else if (/intent|score/.test(text)) filters.sort = 'intentScore';
  return filters;
};

const searchCompanies = async (query, user) => {
  if (typeof query !== 'string' || !query.trim() || query.trim().length > 500) {
    throw createHttpError(400, 'query must contain 1 to 500 characters');
  }
  const prompt = `Convert this natural-language company search into one JSON object with only these optional fields: industry (string), location (string), size (small|medium|large), status (prospect|customer|inactive), minIntentScore (integer 0-100), sort (intentScore|revenue). Return JSON only. Query: ${query.trim()}`;
  const generated = await llmService.generate(prompt, () => ruleBasedSearchFilters(query), (text) => {
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return validateSearchFilters(JSON.parse(cleaned));
  });
  let filters;
  try {
    filters = validateSearchFilters(generated.value);
  } catch {
    filters = await ruleBasedSearchFilters(query);
    generated.source = 'rule-based';
  }
  const listQuery = {
    page: '1', limit: '10',
    ...(filters.industry ? { industry: filters.industry } : {}),
    ...(filters.location ? { location: filters.location } : {}),
    ...(filters.size ? { size: filters.size } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.minIntentScore !== undefined ? { minIntentScore: String(filters.minIntentScore) } : {}),
    ...(filters.sort ? { sortBy: filters.sort === 'revenue' ? 'annualRevenue' : filters.sort, order: 'desc' } : {}),
  };
  const result = await companyService.listCompanies(listQuery, user.role === 'sales_representative' ? { assignedTo: user._id } : {});
  return { ...result, filters, source: generated.source, aiConfigured: Boolean(process.env.GEMINI_API_KEY) };
};

module.exports = { SEARCH_FILTER_KEYS, SEARCH_ENUMS, createCompanySummary, answerAssistant, validateSearchFilters, ruleBasedSearchFilters, searchCompanies, getAssistantData };
