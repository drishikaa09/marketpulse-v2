const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { Activity } = require('../models/Activity');
const { Campaign } = require('../models/Campaign');
const { CampaignAccount } = require('../models/CampaignAccount');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');
const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = async (role, email, name) => {
  const user = new User({
    name,
    email,
    password: await bcrypt.hash('test-password', 4),
    role,
  });
  user.$isNew = false;
  user.$__reset();
  return user;
};

const makeCompany = ({ name, assignedTo, industry, intentScore = 0, isArchived = false }) => {
  const company = new Company({
    name,
    assignedTo,
    industry,
    intentScore,
    isArchived,
  });
  company.$isNew = false;
  company.$__reset();
  return company;
};

const makeContact = (companyId) => {
  const contact = new Contact({
    firstName: 'Test',
    lastName: 'Contact',
    email: `contact-${Math.random()}@example.com`,
    companyId,
  });
  contact.$isNew = false;
  contact.$__reset();
  return contact;
};

const makeLead = ({ companyId, assignedTo, status, value, createdAt }) => {
  const lead = new Lead({
    companyId,
    assignedTo,
    createdBy: assignedTo,
    status,
    value,
    createdAt,
  });
  lead.$isNew = false;
  lead.$__reset();
  return lead;
};

const makeCampaign = ({
  name,
  createdBy,
  status = 'draft',
  isArchived = false,
  startDate,
  endDate,
  createdAt = new Date(),
}) => {
  const campaign = new Campaign({
    name,
    createdBy,
    status,
    isArchived,
    startDate,
    endDate,
    createdAt,
  });
  campaign.$isNew = false;
  campaign.$__reset();
  return campaign;
};

const makeCampaignAccount = ({ campaignId, companyId, addedBy }) => {
  const link = new CampaignAccount({ campaignId, companyId, addedBy });
  link.$isNew = false;
  link.$__reset();
  return link;
};

const makeActivity = ({ companyId, eventId, eventType, occurredAt }) => {
  const activity = new Activity({ companyId, eventId, eventType, occurredAt, points: 0 });
  activity.$isNew = false;
  activity.$__reset();
  return activity;
};

const matchesCompany = (company, filter) =>
  (!filter.isArchived || company.isArchived === filter.isArchived) &&
  (!filter.assignedTo || String(company.assignedTo) === String(filter.assignedTo)) &&
  (!filter._id?.$in ||
    filter._id.$in.some((id) => String(id) === String(company._id)));

const startApi = async (
  t,
  {
    users,
    companies,
    contacts,
    leads,
    campaigns = [],
    campaignAccounts = [],
    activities = [],
  }
) => {
  const originals = {
    userFindById: User.findById,
    companyAggregate: Company.aggregate,
    contactAggregate: Contact.aggregate,
    leadAggregate: Lead.aggregate,
    userAggregate: User.aggregate,
    campaignAggregate: Campaign.aggregate,
    campaignAccountAggregate: CampaignAccount.aggregate,
    activityAggregate: Activity.aggregate,
  };

  const userMap = new Map(users.map((user) => [String(user.id), user]));
  User.findById = (id) => Promise.resolve(userMap.get(String(id)) || null);

  Company.aggregate = async (pipeline) => {
    const scopedMatch = pipeline[0]?.$match;
    if (pipeline.some((stage) => stage.$facet)) {
      const match = pipeline[0].$match || {};
      const rows = companies.filter((company) => matchesCompany(company, match));
      const industries = new Map();
      for (const company of rows) {
        if (company.industry) {
          industries.set(company.industry, (industries.get(company.industry) || 0) + 1);
        }
      }
      const industryRows = [...industries.entries()]
        .map(([industry, count]) => ({ _id: industry, count }))
        .sort((left, right) => right.count - left.count || left._id.localeCompare(right._id));
      return [{
        counts: [{
          totalCompanies: rows.length,
          highIntentAccounts: rows.filter((company) => company.intentScore >= 70).length,
        }],
        industries: industryRows,
        highIntent: rows
          .filter((company) => company.intentScore >= 70)
          .sort((left, right) => right.intentScore - left.intentScore)
          .slice(0, 10)
          .map((company) => ({
            _id: company._id,
            name: company.name,
            industry: company.industry,
            intentScore: company.intentScore,
          })),
      }];
    }
    return companies
      .filter((company) => matchesCompany(company, scopedMatch))
      .map((company) => ({ _id: company._id }));
  };

  Contact.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const scopedIds = match.companyId?.$in;
    const rows = scopedIds
      ? contacts.filter((contact) => scopedIds.some((id) => String(id) === String(contact.companyId)))
      : contacts;
    return rows.length ? [{ totalContacts: rows.length }] : [];
  };

  Lead.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    if (match.companyId?.$in) {
      const targetIds = match.companyId.$in.map(String);
      const matching = leads.filter(
        (lead) =>
          targetIds.includes(String(lead.companyId)) &&
          (!match.status || lead.status === match.status)
      );
      if (matching.length === 0) {
        return [];
      }
      const distinctCompanies = new Set(matching.map((lead) => String(lead.companyId)));
      return [
        {
          convertedLeads: matching.length,
          convertedCompanyCount: distinctCompanies.size,
        },
      ];
    }
    const rows = leads.filter((lead) =>
      (!match.assignedTo || String(lead.assignedTo) === String(match.assignedTo))
    );

    if (pipeline.some((stage) => stage.$facet)) {
      const statuses = new Map();
      const monthly = new Map();
      let convertedLeads = 0;
      let revenuePipeline = 0;
      for (const lead of rows) {
        statuses.set(lead.status, (statuses.get(lead.status) || 0) + 1);
        if (lead.status === 'converted') convertedLeads += 1;
        if (lead.status !== 'converted' && lead.status !== 'lost') {
          revenuePipeline += lead.value || 0;
        }
        if (lead.createdAt) {
          const date = new Date(lead.createdAt);
          const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
          monthly.set(month, (monthly.get(month) || 0) + 1);
        }
      }
      return [{
        counts: [{
          totalLeads: rows.length,
          convertedLeads,
          revenuePipeline,
        }],
        statuses: [...statuses.entries()].map(([_id, count]) => ({ _id, count })),
        monthly: [...monthly.entries()].map(([_id, count]) => ({ _id, count })),
      }];
    }

    const performance = new Map();
    for (const lead of rows) {
      const key = String(lead.assignedTo);
      const current = performance.get(key) || {
        _id: lead.assignedTo,
        totalLeads: 0,
        convertedLeads: 0,
        pipelineValue: 0,
      };
      current.totalLeads += 1;
      if (lead.status === 'converted') current.convertedLeads += 1;
      if (lead.status !== 'converted' && lead.status !== 'lost') {
        current.pipelineValue += lead.value || 0;
      }
      performance.set(key, current);
    }
    return [...performance.values()].map((row) => ({
      ...row,
      name: userMap.get(String(row._id))?.name || 'Unknown representative',
    }));
  };

  User.aggregate = async () =>
    users
      .filter((user) => user.role === 'sales_representative' && user.isActive)
      .map((user) => ({ _id: user._id, name: user.name }));

  Campaign.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const filtered = campaigns.filter(
      (campaign) =>
        (match.isArchived === undefined || campaign.isArchived === match.isArchived) &&
        (!match.createdBy || String(campaign.createdBy) === String(match.createdBy))
    );
    const activeTotal = filtered.filter((campaign) => campaign.status === 'active').length;
    const recent = [...filtered]
      .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
      .slice(0, 6);
    return [
      {
        activeCount: activeTotal ? [{ total: activeTotal }] : [],
        recent,
      },
    ];
  };

  CampaignAccount.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const filtered = campaignAccounts.filter(
      (link) => String(link.campaignId) === String(match.campaignId)
    );
    if (filtered.length === 0) {
      return [];
    }
    return [
      {
        _id: null,
        companyIds: [...new Set(filtered.map((link) => link.companyId))],
      },
    ];
  };

  Activity.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const targetIds = (match.companyId?.$in || []).map(String);
    const filtered = activities.filter((activity) => {
      if (!targetIds.includes(String(activity.companyId))) return false;
      if (match.eventType && activity.eventType !== match.eventType) return false;
      const occurredAt = new Date(activity.occurredAt);
      if (match.occurredAt?.$gte && occurredAt < new Date(match.occurredAt.$gte)) return false;
      if (match.occurredAt?.$lte && occurredAt > new Date(match.occurredAt.$lte)) return false;
      return true;
    });
    return filtered.length ? [{ total: filtered.length }] : [];
  };

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(async () => {
    User.findById = originals.userFindById;
    Company.aggregate = originals.companyAggregate;
    Contact.aggregate = originals.contactAggregate;
    Lead.aggregate = originals.leadAggregate;
    User.aggregate = originals.userAggregate;
    Campaign.aggregate = originals.campaignAggregate;
    CampaignAccount.aggregate = originals.campaignAccountAggregate;
    Activity.aggregate = originals.activityAggregate;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    tokens: Object.fromEntries(users.map((user) => [user.email, signToken(user.id)])),
    url: `http://127.0.0.1:${server.address().port}/api/analytics/dashboard`,
  };
};

const request = (url, token) =>
  fetch(url, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

test('dashboard returns counts, zero-filled statuses and monthly months', async (t) => {
  const admin = await createUser('admin', 'analytics-admin@example.com', 'Analytics Admin');
  const rep = await createUser('sales_representative', 'analytics-rep@example.com', 'Analytics Rep');
  const companyA = makeCompany({ name: 'A', assignedTo: rep._id, industry: 'Jewellery', intentScore: 80 });
  const companyB = makeCompany({ name: 'B', assignedTo: rep._id, industry: 'Retail', intentScore: 20 });
  makeCompany({ name: 'Archived', assignedTo: rep._id, industry: 'Retail', intentScore: 90, isArchived: true });
  const contact = makeContact(companyA._id);
  const now = new Date();
  const leadOne = makeLead({
    companyId: companyA._id,
    assignedTo: rep._id,
    status: 'converted',
    value: 100,
    createdAt: now,
  });
  const leadTwo = makeLead({
    companyId: companyB._id,
    assignedTo: rep._id,
    status: 'new',
    value: 250,
    createdAt: now,
  });
  const api = await startApi(t, {
    users: [admin, rep],
    companies: [companyA, companyB],
    contacts: [contact],
    leads: [leadOne, leadTwo],
  });

  const response = await request(api.url, api.tokens[admin.email]);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.metrics.totalCompanies, 2);
  assert.equal(body.data.metrics.totalContacts, 1);
  assert.equal(body.data.metrics.totalLeads, 2);
  assert.equal(body.data.metrics.convertedLeads, 1);
  assert.equal(body.data.metrics.conversionRate, 50);
  assert.equal(body.data.metrics.revenuePipeline, 250);
  assert.equal(body.data.metrics.highIntentAccounts, 1);
  assert.equal(body.data.metrics.activeCampaigns, 0);
  assert.equal(body.data.charts.leadsByStatus.length, 7);
  assert.deepEqual(
    body.data.charts.leadsByStatus.map((item) => item.status),
    ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'converted', 'lost']
  );
  assert.deepEqual(
    body.data.charts.leadsByStatus.map((item) => item.count),
    [1, 0, 0, 0, 0, 1, 0]
  );
  assert.equal(body.data.charts.monthlyLeadGeneration.length, 6);
  assert.equal(body.data.charts.monthlyLeadGeneration.at(-1).count, 2);
  assert.equal(body.data.charts.campaignPerformance.length, 0);
});

test('sales representative receives only assigned-company and assigned-lead data', async (t) => {
  const admin = await createUser('admin', 'rep-admin@example.com', 'Admin');
  const repA = await createUser('sales_representative', 'rep-a@example.com', 'Rep A');
  const repB = await createUser('sales_representative', 'rep-b@example.com', 'Rep B');
  const companyA = makeCompany({ name: 'A', assignedTo: repA._id, intentScore: 75 });
  const companyB = makeCompany({ name: 'B', assignedTo: repB._id, intentScore: 90 });
  const contactA = makeContact(companyA._id);
  const leadA = makeLead({
    companyId: companyA._id,
    assignedTo: repA._id,
    status: 'qualified',
    value: 500,
    createdAt: new Date(),
  });
  const leadB = makeLead({
    companyId: companyB._id,
    assignedTo: repB._id,
    status: 'converted',
    value: 900,
    createdAt: new Date(),
  });
  const api = await startApi(t, {
    users: [admin, repA, repB],
    companies: [companyA, companyB],
    contacts: [contactA],
    leads: [leadA, leadB],
  });

  const response = await request(api.url, api.tokens[repA.email]);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.metrics.totalCompanies, 1);
  assert.equal(body.data.metrics.totalContacts, 1);
  assert.equal(body.data.metrics.totalLeads, 1);
  assert.equal(body.data.metrics.revenuePipeline, 500);
  assert.equal(body.data.charts.highIntentCompanies.length, 1);
  assert.equal(body.data.charts.salesRepPerformance.length, 1);
  assert.equal(body.data.charts.salesRepPerformance[0].name, 'Rep A');
  assert.equal(Object.prototype.hasOwnProperty.call(body.data.metrics, 'activeCampaigns'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(body.data.charts, 'campaignPerformance'), false);
});

test('marketing manager omits lead-related metrics and charts', async (t) => {
  const marketing = await createUser(
    'marketing_manager',
    'analytics-marketing@example.com',
    'Marketing'
  );
  const company = makeCompany({ name: 'Marketing Co', industry: 'Retail', intentScore: 80 });
  const contact = makeContact(company._id);
  const api = await startApi(t, {
    users: [marketing],
    companies: [company],
    contacts: [contact],
    leads: [],
  });

  const response = await request(api.url, api.tokens[marketing.email]);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.metrics.totalCompanies, 1);
  assert.equal(body.data.metrics.totalContacts, 1);
  assert.equal(body.data.metrics.highIntentAccounts, 1);
  for (const field of ['totalLeads', 'convertedLeads', 'conversionRate', 'revenuePipeline']) {
    assert.equal(Object.prototype.hasOwnProperty.call(body.data.metrics, field), false);
  }
  for (const field of [
    'leadsByStatus',
    'monthlyLeadGeneration',
    'salesRepPerformance',
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(body.data.charts, field), false);
  }
});

test('dashboard rejects unauthenticated requests', async (t) => {
  const admin = await createUser('admin', 'analytics-no-auth@example.com', 'Admin');
  const api = await startApi(t, {
    users: [admin],
    companies: [],
    contacts: [],
    leads: [],
  });

  const response = await request(api.url);
  assert.equal(response.status, 401);
});


test('dashboard reports activeCampaigns and campaignPerformance within role scope', async (t) => {
  const admin = await createUser('admin', 'camp-dash-admin@example.com', 'Admin');
  const manager = await createUser('sales_manager', 'camp-dash-sm@example.com', 'SM');
  const mm1 = await createUser('marketing_manager', 'camp-dash-mm1@example.com', 'MM1');
  const mm2 = await createUser('marketing_manager', 'camp-dash-mm2@example.com', 'MM2');
  const rep = await createUser('sales_representative', 'camp-dash-rep@example.com', 'Rep');

  const company1 = makeCompany({ name: 'Jewel 1', assignedTo: rep._id, industry: 'Jewellery' });
  const company2 = makeCompany({ name: 'Jewel 2', assignedTo: rep._id, industry: 'Jewellery' });
  const lead1 = makeLead({
    companyId: company1._id,
    assignedTo: rep._id,
    status: 'converted',
    value: 1000,
    createdAt: new Date('2026-12-05T00:00:00Z'),
  });

  const campaigns = [];
  for (let idx = 1; idx <= 7; idx += 1) {
    campaigns.push(
      makeCampaign({
        name: `Campaign ${idx}`,
        createdBy: idx % 2 === 0 ? mm1._id : mm2._id,
        status: idx <= 4 ? 'active' : 'draft',
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-31T00:00:00Z'),
        createdAt: new Date(`2026-12-0${idx}T00:00:00Z`),
      })
    );
  }
  campaigns.push(
    makeCampaign({
      name: 'Archived Active',
      createdBy: mm1._id,
      status: 'active',
      isArchived: true,
      createdAt: new Date('2026-12-09T00:00:00Z'),
    })
  );

  // Campaign 7 is newest (created Dec 07, createdBy mm2); Campaign 6 is second newest (mm1)
  const campaign7 = campaigns[6];
  const campaign6 = campaigns[5];
  const campaignAccounts = [
    makeCampaignAccount({ campaignId: campaign7._id, companyId: company1._id, addedBy: mm2._id }),
    makeCampaignAccount({ campaignId: campaign7._id, companyId: company2._id, addedBy: mm2._id }),
    makeCampaignAccount({ campaignId: campaign6._id, companyId: company1._id, addedBy: mm1._id }),
  ];
  const activities = [
    makeActivity({
      companyId: company1._id,
      eventId: 'dash-enq-1',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-12-06T12:00:00Z'),
    }),
    makeActivity({
      companyId: company1._id,
      eventId: 'dash-visit-ignored',
      eventType: 'homepage_visit',
      occurredAt: new Date('2026-12-06T12:00:00Z'),
    }),
  ];

  const api = await startApi(t, {
    users: [admin, manager, mm1, mm2, rep],
    companies: [company1, company2],
    contacts: [],
    leads: [lead1],
    campaigns,
    campaignAccounts,
    activities,
  });

  // Admin and sales_manager see all 4 non-archived active campaigns & top 6 recent
  for (const user of [admin, manager]) {
    const res = await request(api.url, api.tokens[user.email]);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.metrics.activeCampaigns, 4);
    assert.equal(body.data.charts.campaignPerformance.length, 6);
    assert.deepEqual(body.data.charts.campaignPerformance[0], {
      name: 'Campaign 7',
      targetedCompanies: 2,
      enquiries: 1,
      convertedLeads: 1,
    });
  }

  // Marketing manager 1 sees only own campaigns (Campaign 2, 4 active -> 2; 3 total non-archived)
  const mm1Res = await request(api.url, api.tokens[mm1.email]);
  assert.equal(mm1Res.status, 200);
  const mm1Body = await mm1Res.json();
  assert.equal(mm1Body.data.metrics.activeCampaigns, 2);
  assert.equal(mm1Body.data.charts.campaignPerformance.length, 3);
  assert.deepEqual(mm1Body.data.charts.campaignPerformance[0], {
    name: 'Campaign 6',
    targetedCompanies: 1,
    enquiries: 1,
    convertedLeads: 1,
  });

  // Sales representative omits activeCampaigns and campaignPerformance
  const repRes = await request(api.url, api.tokens[rep.email]);
  assert.equal(repRes.status, 200);
  const repBody = await repRes.json();
  assert.equal(Object.prototype.hasOwnProperty.call(repBody.data.metrics, 'activeCampaigns'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(repBody.data.charts, 'campaignPerformance'), false);
});
