const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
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

const matchesCompany = (company, filter) =>
  (!filter.isArchived || company.isArchived === filter.isArchived) &&
  (!filter.assignedTo || String(company.assignedTo) === String(filter.assignedTo)) &&
  (!filter._id?.$in ||
    filter._id.$in.some((id) => String(id) === String(company._id)));

const startApi = async (t, { users, companies, contacts, leads }) => {
  const originals = {
    userFindById: User.findById,
    companyAggregate: Company.aggregate,
    contactAggregate: Contact.aggregate,
    leadAggregate: Lead.aggregate,
    userAggregate: User.aggregate,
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
