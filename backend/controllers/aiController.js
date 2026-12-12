const aiService = require('../services/aiService');
const { serializeCompany } = require('./companyController');

const hasOnlyFields = (body, fields) =>
  body && typeof body === 'object' && !Array.isArray(body) &&
  Object.keys(body).every((field) => fields.includes(field));

const companySummary = async (req, res) => {
  if (!hasOnlyFields(req.body, ['companyId'])) return res.status(400).json({ success: false, message: 'Only companyId is supported' });
  const result = await aiService.createCompanySummary(req.body?.companyId, req.user);
  return res.status(200).json({ success: true, data: result });
};

const assistant = async (req, res) => {
  if (!hasOnlyFields(req.body, ['question'])) return res.status(400).json({ success: false, message: 'Only question is supported' });
  const result = await aiService.answerAssistant(req.body?.question, req.user);
  return res.status(200).json({ success: true, data: result });
};

const search = async (req, res) => {
  if (!hasOnlyFields(req.body, ['query'])) return res.status(400).json({ success: false, message: 'Only query is supported' });
  const result = await aiService.searchCompanies(req.body?.query, req.user);
  return res.status(200).json({
    success: true,
    data: result.companies.map(serializeCompany),
    page: result.page,
    limit: result.limit,
    total: result.total,
    totalPages: result.totalPages,
    filters: result.filters,
    source: result.source,
    aiConfigured: result.aiConfigured,
  });
};

module.exports = { companySummary, assistant, search };
