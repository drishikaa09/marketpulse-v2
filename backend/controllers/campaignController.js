const campaignService = require('../services/campaignService');

const serializeCampaign = (campaign) => ({
  id: campaign.id,
  name: campaign.name,
  description: campaign.description,
  targetIndustry: campaign.targetIndustry,
  targetLocation: campaign.targetLocation,
  targetSizes: campaign.targetSizes,
  minIntentScore: campaign.minIntentScore,
  startDate: campaign.startDate,
  endDate: campaign.endDate,
  status: campaign.status,
  goalConvertedLeads: campaign.goalConvertedLeads,
  isArchived: campaign.isArchived,
  createdBy: String(campaign.createdBy),
  createdAt: campaign.createdAt,
  updatedAt: campaign.updatedAt,
});

const getCampaigns = async (req, res) => {
  const result = await campaignService.listCampaigns(req.query, req.user);
  return res.status(200).json({
    success: true,
    data: {
      campaigns: result.campaigns.map(serializeCampaign),
      pagination: result.pagination,
    },
  });
};

const createCampaign = async (req, res) => {
  const campaign = await campaignService.createCampaign(req.body, req.user);
  return res.status(201).json({
    success: true,
    data: { campaign: serializeCampaign(campaign) },
  });
};

const getCampaignById = async (req, res) => {
  const campaign = await campaignService.getCampaignById(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    data: { campaign: serializeCampaign(campaign) },
  });
};

const updateCampaign = async (req, res) => {
  const campaign = await campaignService.updateCampaign(
    req.params.id,
    req.body,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: { campaign: serializeCampaign(campaign) },
  });
};

const deleteCampaign = async (req, res) => {
  const campaign = await campaignService.archiveCampaign(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    data: { campaign: serializeCampaign(campaign) },
  });
};

const getCampaignMatches = async (req, res) => {
  const result = await campaignService.getCampaignMatches(
    req.params.id,
    req.query,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: result,
  });
};

const addCampaignCompanies = async (req, res) => {
  const result = await campaignService.addCompaniesToCampaign(
    req.params.id,
    req.body,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: result,
  });
};

const removeCampaignCompany = async (req, res) => {
  const result = await campaignService.removeCompanyFromCampaign(
    req.params.id,
    req.params.companyId,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: result,
  });
};

const getCampaignCompanies = async (req, res) => {
  const result = await campaignService.getCampaignCompanies(
    req.params.id,
    req.query,
    req.user
  );
  return res.status(200).json({
    success: true,
    data: result,
  });
};

const getCampaignAnalytics = async (req, res) => {
  const analytics = await campaignService.getCampaignAnalytics(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    data: analytics,
  });
};

module.exports = {
  getCampaigns,
  createCampaign,
  getCampaignById,
  updateCampaign,
  deleteCampaign,
  getCampaignMatches,
  addCampaignCompanies,
  removeCampaignCompany,
  getCampaignCompanies,
  getCampaignAnalytics,
};
