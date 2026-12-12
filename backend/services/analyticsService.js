const mongoose = require('mongoose');
const { Campaign } = require('../models/Campaign');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead, LEAD_STATUSES } = require('../models/Lead');
const { User } = require('../models/User');
const { computeCampaignAnalytics } = require('./campaignService');

const HIGH_INTENT_THRESHOLD = 70;

const toObjectIds = (ids) =>
  ids.map((id) => new mongoose.Types.ObjectId(String(id)));

const getMonthKeys = (now = new Date()) => {
  const months = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push({
      key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
      start: date,
    });
  }
  return months;
};

const getSalesRepPerformance = async (leadFilter, role, user) => {
  const match = { ...leadFilter };
  if (role === 'sales_representative') {
    match.assignedTo = user._id;
  }

  const rows = await Lead.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$assignedTo',
        totalLeads: { $sum: 1 },
        convertedLeads: {
          $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] },
        },
        pipelineValue: {
          $sum: {
            $cond: [
              { $and: [{ $ne: ['$status', 'converted'] }, { $ne: ['$status', 'lost'] }] },
              '$value',
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'representative',
      },
    },
    { $unwind: { path: '$representative', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        name: { $ifNull: ['$representative.name', 'Unknown representative'] },
        totalLeads: 1,
        convertedLeads: 1,
        pipelineValue: 1,
      },
    },
    { $sort: { name: 1 } },
  ]);

  if (role === 'sales_representative' && rows.length === 0) {
    return [{
      name: user.name,
      totalLeads: 0,
      convertedLeads: 0,
      pipelineValue: 0,
    }];
  }

  if (role === 'sales_representative') {
    return rows;
  }

  const representatives = await User.aggregate([
    { $match: { role: 'sales_representative', isActive: true } },
    { $project: { _id: 1, name: 1 } },
  ]);
  const performanceById = new Map(
    rows.map((row) => [row._id ? String(row._id) : '', row])
  );

  return representatives.map((representative) => {
    const performance = performanceById.get(String(representative._id));
    return {
      name: representative.name,
      totalLeads: performance?.totalLeads || 0,
      convertedLeads: performance?.convertedLeads || 0,
      pipelineValue: performance?.pipelineValue || 0,
    };
  });
};

const getDashboard = async (user, now = new Date()) => {
  const role = user.role;
  let companyFilter = { isArchived: false };
  let leadFilter = {};
  let salesRepFilter = null;

  if (role === 'sales_representative') {
    const scopedCompanies = await Company.aggregate([
      {
        $match: {
          isArchived: false,
          assignedTo: user._id,
        },
      },
      { $project: { _id: 1 } },
    ]);
    const companyIds = toObjectIds(scopedCompanies.map((company) => company._id));
    companyFilter = {
      isArchived: false,
      _id: { $in: companyIds },
    };
    leadFilter = { assignedTo: user._id };
    salesRepFilter = { role: 'sales_representative', _id: user._id };
  }

  const companySummary = await Company.aggregate([
    { $match: companyFilter },
    {
      $facet: {
        counts: [
          {
            $group: {
              _id: null,
              totalCompanies: { $sum: 1 },
              highIntentAccounts: {
                $sum: { $cond: [{ $gte: ['$intentScore', HIGH_INTENT_THRESHOLD] }, 1, 0] },
              },
            },
          },
        ],
        industries: [
          { $match: { industry: { $nin: [null, ''] } } },
          { $group: { _id: '$industry', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        highIntent: [
          { $match: { intentScore: { $gte: HIGH_INTENT_THRESHOLD } } },
          { $sort: { intentScore: -1, name: 1 } },
          { $limit: 10 },
          {
            $project: {
              _id: 1,
              name: 1,
              industry: 1,
              intentScore: 1,
            },
          },
        ],
      },
    },
  ]);

  const companyFacet = companySummary[0] || {};
  const companyCounts = companyFacet.counts?.[0] || {
    totalCompanies: 0,
    highIntentAccounts: 0,
  };

  const industries = companyFacet.industries || [];
  const topIndustries = industries.slice(0, 8).map((item) => ({
    industry: item._id,
    count: item.count,
  }));
  if (industries.length > 8) {
    topIndustries.push({
      industry: 'Other',
      count: industries.slice(8).reduce((sum, item) => sum + item.count, 0),
    });
  }

  const highIntentCompanies = (companyFacet.highIntent || []).map((company) => ({
    id: String(company._id),
    name: company.name,
    industry: company.industry || null,
    intentScore: company.intentScore,
  }));

  const contactFilter = role === 'sales_representative'
    ? { companyId: { $in: companyFilter._id.$in } }
    : {};
  const contactSummary = await Contact.aggregate([
    { $match: contactFilter },
    { $count: 'totalContacts' },
  ]);

  const baseResponse = {
    metrics: {
      totalCompanies: companyCounts.totalCompanies,
      totalContacts: contactSummary[0]?.totalContacts || 0,
      highIntentAccounts: companyCounts.highIntentAccounts,
    },
    charts: {
      companiesByIndustry: topIndustries,
      highIntentCompanies,
    },
  };

  if (role !== 'sales_representative') {
    const campaignMatch = { isArchived: false };
    if (role === 'marketing_manager') {
      campaignMatch.createdBy = user._id;
    }

    const [campaignSummary] = await Campaign.aggregate([
      { $match: campaignMatch },
      {
        $facet: {
          activeCount: [
            { $match: { status: 'active' } },
            { $count: 'total' },
          ],
          recent: [
            { $sort: { createdAt: -1 } },
            { $limit: 6 },
          ],
        },
      },
    ]);

    const activeCampaigns = campaignSummary?.activeCount?.[0]?.total || 0;
    const recentCampaigns = campaignSummary?.recent || [];
    const campaignPerformance = await Promise.all(
      recentCampaigns.map(async (campaign) => {
        const stats = await computeCampaignAnalytics(campaign, now);
        return {
          name: campaign.name,
          targetedCompanies: stats.totalTargetedCompanies,
          enquiries: stats.enquiries,
          convertedLeads: stats.convertedLeads,
        };
      })
    );

    baseResponse.metrics.activeCampaigns = activeCampaigns;
    baseResponse.charts.campaignPerformance = campaignPerformance;
  }

  if (role === 'marketing_manager') {
    return baseResponse;
  }

  const monthKeys = getMonthKeys(now);
  const leadMatch = {};
  if (role === 'sales_representative') {
    leadMatch.assignedTo = user._id;
  }

  const leadSummary = await Lead.aggregate([
    { $match: leadMatch },
    {
      $facet: {
        counts: [
          {
            $group: {
              _id: null,
              totalLeads: { $sum: 1 },
              convertedLeads: {
                $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] },
              },
              revenuePipeline: {
                $sum: {
                  $cond: [
                    { $and: [{ $ne: ['$status', 'converted'] }, { $ne: ['$status', 'lost'] }] },
                    '$value',
                    0,
                  ],
                },
              },
            },
          },
        ],
        statuses: [
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        monthly: [
          { $match: { createdAt: { $gte: monthKeys[0].start } } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const leadFacet = leadSummary[0] || {};
  const leadCounts = leadFacet.counts?.[0] || {
    totalLeads: 0,
    convertedLeads: 0,
    revenuePipeline: 0,
  };
  const totalLeads = leadCounts.totalLeads || 0;
  const convertedLeads = leadCounts.convertedLeads || 0;

  const statusCounts = Object.fromEntries(
    (leadFacet.statuses || []).map((item) => [item._id, item.count])
  );
  const leadsByStatus = LEAD_STATUSES.map((status) => ({
    status,
    count: statusCounts[status] || 0,
  }));

  const monthlyCounts = Object.fromEntries(
    (leadFacet.monthly || []).map((item) => [item._id, item.count])
  );
  const monthlyLeadGeneration = monthKeys.map((month) => ({
    month: month.key,
    count: monthlyCounts[month.key] || 0,
  }));

  baseResponse.metrics.totalLeads = totalLeads;
  baseResponse.metrics.convertedLeads = convertedLeads;
  baseResponse.metrics.conversionRate = totalLeads
    ? Number(((convertedLeads / totalLeads) * 100).toFixed(2))
    : 0;
  baseResponse.metrics.revenuePipeline = leadCounts.revenuePipeline || 0;

  baseResponse.charts.leadsByStatus = leadsByStatus;
  baseResponse.charts.monthlyLeadGeneration = monthlyLeadGeneration;
  baseResponse.charts.salesRepPerformance = await getSalesRepPerformance(
    leadFilter,
    role,
    user
  );

  return baseResponse;
};

module.exports = {
  HIGH_INTENT_THRESHOLD,
  getDashboard,
};
