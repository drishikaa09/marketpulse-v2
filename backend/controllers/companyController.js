const companyService = require('../services/companyService');

const COMPANY_RESPONSE_FIELDS = [
  'id',
  'name',
  'website',
  'industry',
  'location',
  'employeeCount',
  'annualRevenue',
  'size',
  'status',
  'intentScore',
  'isArchived',
  'assignedTo',
  'createdAt',
  'updatedAt',
];

const serializeCompany = (company) =>
  Object.fromEntries(
    COMPANY_RESPONSE_FIELDS.map((field) => [
      field,
      field === 'id'
        ? company.id
        : field === 'assignedTo' && company.assignedTo
          ? String(company.assignedTo)
          : company[field],
    ])
  );

const getCompanies = async (req, res) => {
  const options =
    req.user.role === 'sales_representative' ? { assignedTo: req.user._id } : {};
  const result = await companyService.listCompanies(req.query, options);

  return res.status(200).json({
    success: true,
    data: result.companies.map(serializeCompany),
    page: result.page,
    limit: result.limit,
    total: result.total,
    totalPages: result.totalPages,
  });
};

const getCompanyById = async (req, res) => {
  const options =
    req.user.role === 'sales_representative' ? { assignedTo: req.user._id } : {};
  const company = await companyService.getCompanyById(req.params.id, options);
  return res.status(200).json({
    success: true,
    data: { company: serializeCompany(company) },
  });
};

const createCompany = async (req, res) => {
  const company = await companyService.createCompany(req.body);
  return res.status(201).json({
    success: true,
    data: { company: serializeCompany(company) },
  });
};

const updateCompany = async (req, res) => {
  const company = await companyService.updateCompany(req.params.id, req.body);
  return res.status(200).json({
    success: true,
    data: { company: serializeCompany(company) },
  });
};

const deleteCompany = async (req, res) => {
  const company = await companyService.archiveCompany(req.params.id);
  return res.status(200).json({
    success: true,
    data: { company: serializeCompany(company) },
  });
};

module.exports = {
  serializeCompany,
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
};
