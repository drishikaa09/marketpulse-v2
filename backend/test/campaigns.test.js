const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { Activity } = require('../models/Activity');
const { Campaign, CAMPAIGN_STATUSES } = require('../models/Campaign');
const { CampaignAccount } = require('../models/CampaignAccount');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');
const { User } = require('../models/User');
const campaignService = require('../services/campaignService');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = async (role, email, name = role) => {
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

const makeCompany = (fields) => {
  const company = new Company(fields);
  company.$isNew = false;
  company.$__reset();
  return company;
};

const makeContact = (fields) => {
  const contact = new Contact(fields);
  contact.$isNew = false;
  contact.$__reset();
  return contact;
};

const makeLead = (fields) => {
  const lead = new Lead(fields);
  lead.$isNew = false;
  lead.$__reset();
  return lead;
};

const makeActivity = (fields) => {
  const activity = new Activity(fields);
  activity.$isNew = false;
  activity.$__reset();
  return activity;
};

const matchesFilter = (doc, filter = {}) =>
  Object.entries(filter).every(([field, expected]) => {
    const actual = doc[field];
    if (expected instanceof RegExp) {
      return typeof actual === 'string' && expected.test(actual);
    }
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if (expected.$in) {
        return expected.$in.some((item) => String(item) === String(actual));
      }
      if (expected.$gte !== undefined || expected.$lte !== undefined) {
        const value = actual instanceof Date ? actual.getTime() : actual;
        if (expected.$gte !== undefined) {
          const min = expected.$gte instanceof Date ? expected.$gte.getTime() : expected.$gte;
          if (value === undefined || value < min) return false;
        }
        if (expected.$lte !== undefined) {
          const max = expected.$lte instanceof Date ? expected.$lte.getTime() : expected.$lte;
          if (value === undefined || value > max) return false;
        }
        return true;
      }
    }
    return String(actual) === String(expected);
  });

const startApi = async (
  t,
  { users = [], companies = [], contacts = [], leads = [], activities = [] }
) => {
  const originals = {
    userFindById: User.findById,
    campaignFind: Campaign.find,
    campaignFindById: Campaign.findById,
    campaignCountDocuments: Campaign.countDocuments,
    campaignSave: Campaign.prototype.save,
    accountFind: CampaignAccount.find,
    accountFindOne: CampaignAccount.findOne,
    accountCountDocuments: CampaignAccount.countDocuments,
    accountSave: CampaignAccount.prototype.save,
    accountDeleteOne: CampaignAccount.prototype.deleteOne,
    accountAggregate: CampaignAccount.aggregate,
    companyFind: Company.find,
    companyCountDocuments: Company.countDocuments,
    contactAggregate: Contact.aggregate,
    activityAggregate: Activity.aggregate,
    leadAggregate: Lead.aggregate,
  };

  const userMap = new Map(users.map((u) => [String(u.id), u]));
  const campaignMap = new Map();
  const accountMap = new Map();
  const companyMap = new Map(companies.map((c) => [String(c.id), c]));
  let tick = 1;

  User.findById = (id) => Promise.resolve(userMap.get(String(id)) || null);

  const makeQuery = (rows) => {
    let result = [...rows];
    const query = {
      sort(sortSpec = {}) {
        const entries = Object.entries(sortSpec);
        if (entries.length > 0) {
          result.sort((left, right) => {
            for (const [field, dir] of entries) {
              const a = left[field] instanceof Date ? left[field].getTime() : left[field];
              const b = right[field] instanceof Date ? right[field].getTime() : right[field];
              if (a === b) continue;
              if (a === undefined || a === null) return 1;
              if (b === undefined || b === null) return -1;
              return (a < b ? -1 : 1) * dir;
            }
            return 0;
          });
        }
        return query;
      },
      skip(n) {
        result = result.slice(n);
        return query;
      },
      limit(n) {
        result = result.slice(0, n);
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  };

  Campaign.find = (filter = {}) =>
    makeQuery([...campaignMap.values()].filter((c) => matchesFilter(c, filter)));
  Campaign.findById = async (id) => campaignMap.get(String(id)) || null;
  Campaign.countDocuments = async (filter = {}) =>
    [...campaignMap.values()].filter((c) => matchesFilter(c, filter)).length;
  Campaign.prototype.save = async function save() {
    await this.validate();
    const now = new Date(Date.now() + tick++);
    if (!this.createdAt) this.createdAt = now;
    this.updatedAt = now;
    campaignMap.set(this.id, this);
    return this;
  };

  CampaignAccount.find = (filter = {}) =>
    makeQuery([...accountMap.values()].filter((a) => matchesFilter(a, filter)));
  CampaignAccount.findOne = async (filter = {}) =>
    [...accountMap.values()].find((a) => matchesFilter(a, filter)) || null;
  CampaignAccount.countDocuments = async (filter = {}) =>
    [...accountMap.values()].filter((a) => matchesFilter(a, filter)).length;
  CampaignAccount.prototype.save = async function save() {
    await this.validate();
    const duplicate = [...accountMap.values()].find(
      (existing) =>
        String(existing.campaignId) === String(this.campaignId) &&
        String(existing.companyId) === String(this.companyId) &&
        existing.id !== this.id
    );
    if (duplicate) {
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }
    const now = new Date(Date.now() + tick++);
    if (!this.createdAt) this.createdAt = now;
    this.updatedAt = now;
    accountMap.set(this.id, this);
    return this;
  };
  CampaignAccount.prototype.deleteOne = async function deleteOne() {
    accountMap.delete(this.id);
    return { deletedCount: 1 };
  };
  CampaignAccount.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const filtered = [...accountMap.values()].filter((link) => matchesFilter(link, match));
    if (filtered.length === 0) return [];
    return [
      {
        _id: null,
        companyIds: [...new Set(filtered.map((link) => link.companyId))],
      },
    ];
  };

  Company.find = (filter = {}) =>
    makeQuery([...companyMap.values()].filter((c) => matchesFilter(c, filter)));
  Company.countDocuments = async (filter = {}) =>
    [...companyMap.values()].filter((c) => matchesFilter(c, filter)).length;

  Contact.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const count = contacts.filter((c) => matchesFilter(c, match)).length;
    return count ? [{ total: count }] : [];
  };

  Activity.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const count = activities.filter((a) => matchesFilter(a, match)).length;
    return count ? [{ total: count }] : [];
  };

  Lead.aggregate = async (pipeline) => {
    const match = pipeline[0]?.$match || {};
    const matched = leads.filter((l) => matchesFilter(l, match));
    if (matched.length === 0) return [];
    const distinctCompanies = new Set(matched.map((l) => String(l.companyId)));
    return [
      {
        convertedLeads: matched.length,
        convertedCompanyCount: distinctCompanies.size,
      },
    ];
  };

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  t.after(async () => {
    User.findById = originals.userFindById;
    Campaign.find = originals.campaignFind;
    Campaign.findById = originals.campaignFindById;
    Campaign.countDocuments = originals.campaignCountDocuments;
    Campaign.prototype.save = originals.campaignSave;
    CampaignAccount.find = originals.accountFind;
    CampaignAccount.findOne = originals.accountFindOne;
    CampaignAccount.countDocuments = originals.accountCountDocuments;
    CampaignAccount.prototype.save = originals.accountSave;
    CampaignAccount.prototype.deleteOne = originals.accountDeleteOne;
    CampaignAccount.aggregate = originals.accountAggregate;
    Company.find = originals.companyFind;
    Company.countDocuments = originals.companyCountDocuments;
    Contact.aggregate = originals.contactAggregate;
    Activity.aggregate = originals.activityAggregate;
    Lead.aggregate = originals.leadAggregate;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    campaignMap,
    accountMap,
    tokens: Object.fromEntries(users.map((u) => [u.email, signToken(u.id)])),
    url: `http://127.0.0.1:${server.address().port}/api/campaigns`,
  };
};

const request = (url, { method = 'GET', token, body } = {}) =>
  fetch(url, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

test('Campaign and CampaignAccount schemas define fields, defaults, enums, and indexes', () => {
  assert.equal(Campaign.schema.path('name').isRequired, true);
  assert.equal(Campaign.schema.path('createdBy').isRequired, true);
  assert.deepEqual(CAMPAIGN_STATUSES, ['draft', 'active', 'completed']);
  assert.equal(Campaign.schema.path('status').defaultValue, 'draft');
  assert.equal(Campaign.schema.path('minIntentScore').defaultValue, 0);
  assert.equal(Campaign.schema.path('isArchived').defaultValue, false);
  assert.equal(Campaign.schema.options.timestamps, true);

  const campaignIndexes = Campaign.schema.indexes();
  assert.equal(
    campaignIndexes.some(([fields]) => Object.hasOwn(fields, 'status')),
    true
  );
  assert.equal(
    campaignIndexes.some(([fields]) => Object.hasOwn(fields, 'createdBy')),
    true
  );
  assert.equal(
    campaignIndexes.some(([fields]) => Object.hasOwn(fields, 'isArchived')),
    true
  );

  const accountIndexes = CampaignAccount.schema.indexes();
  assert.equal(
    accountIndexes.some(
      ([fields, options]) =>
        fields.campaignId === 1 && fields.companyId === 1 && options.unique === true
    ),
    true
  );
});

test('campaigns enforce validation, protected fields, role permissions, ownership, and soft archive', async (t) => {
  const admin = await createUser('admin', 'camp-admin@example.com');
  const mm1 = await createUser('marketing_manager', 'camp-mm1@example.com');
  const mm2 = await createUser('marketing_manager', 'camp-mm2@example.com');
  const sm = await createUser('sales_manager', 'camp-sm@example.com');
  const rep = await createUser('sales_representative', 'camp-rep@example.com');

  const api = await startApi(t, { users: [admin, mm1, mm2, sm, rep] });

  // Unauthenticated & role checks
  assert.equal((await request(api.url)).status, 401);
  assert.equal((await request(api.url, { token: api.tokens[rep.email] })).status, 403);
  assert.equal(
    (
      await request(api.url, {
        method: 'POST',
        token: api.tokens[rep.email],
        body: { name: 'Rep Blocked' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(api.url, {
        method: 'POST',
        token: api.tokens[sm.email],
        body: { name: 'SM Blocked' },
      })
    ).status,
    403
  );

  // Service-layer enforcement directly
  await assert.rejects(
    campaignService.createCampaign({ name: 'Direct SM' }, sm),
    (err) => err.statusCode === 403
  );
  await assert.rejects(
    campaignService.listCampaigns({}, rep),
    (err) => err.statusCode === 403
  );

  // Validation & protected field rejection -> 400
  const invalidBodies = [
    {},
    { name: '  ' },
    { name: 'Bad Score', minIntentScore: 101 },
    { name: 'Bad Score', minIntentScore: -1 },
    { name: 'Bad Size', targetSizes: ['huge'] },
    { name: 'Bad Goal', goalConvertedLeads: 1.5 },
    { name: 'Bad Dates', startDate: '2026-12-10', endDate: '2026-12-01' },
    { name: 'Protected', createdBy: mm2.id },
    { name: 'Protected', isArchived: true },
    { name: 'Protected', _id: mm2.id },
    { name: 'Protected', createdAt: new Date().toISOString() },
    { name: 'Protected', unknownField: 'nope' },
  ];
  for (const body of invalidBodies) {
    assert.equal(
      (
        await request(api.url, {
          method: 'POST',
          token: api.tokens[mm1.email],
          body,
        })
      ).status,
      400,
      `Expected 400 for ${JSON.stringify(body)}`
    );
  }

  // Create campaigns by mm1 and mm2
  const create1 = await request(api.url, {
    method: 'POST',
    token: api.tokens[mm1.email],
    body: {
      name: 'Q4 Jewellery (VIP)+',
      targetIndustry: 'Jewellery',
      targetLocation: 'Mumbai',
      targetSizes: ['medium', 'large'],
      minIntentScore: 40,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      status: 'active',
      goalConvertedLeads: 5,
    },
  });
  assert.equal(create1.status, 201);
  const campaign1 = (await create1.json()).data.campaign;
  assert.equal(campaign1.createdBy, mm1.id);
  assert.equal(campaign1.isArchived, false);

  const create2 = await request(api.url, {
    method: 'POST',
    token: api.tokens[mm2.email],
    body: { name: 'MM2 Draft Campaign', status: 'draft' },
  });
  assert.equal(create2.status, 201);
  const campaign2 = (await create2.json()).data.campaign;

  // Ownership: mm1 sees only campaign1; mm2 cannot read/edit/archive campaign1
  const mm1List = await request(api.url, { token: api.tokens[mm1.email] });
  assert.equal(mm1List.status, 200);
  const mm1ListBody = await mm1List.json();
  assert.equal(mm1ListBody.data.campaigns.length, 1);
  assert.equal(mm1ListBody.data.campaigns[0].id, campaign1.id);

  assert.equal(
    (await request(`${api.url}/${campaign1.id}`, { token: api.tokens[mm2.email] })).status,
    403
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'PUT',
        token: api.tokens[mm2.email],
        body: { name: 'Hijack' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'DELETE',
        token: api.tokens[mm2.email],
      })
    ).status,
    403
  );
  await assert.rejects(
    campaignService.getCampaignById(campaign1.id, mm2),
    (err) => err.statusCode === 403
  );

  // Sales manager has read-only access to all campaigns
  const smList = await request(api.url, { token: api.tokens[sm.email] });
  assert.equal(smList.status, 200);
  assert.equal((await smList.json()).data.campaigns.length, 2);
  assert.equal(
    (await request(`${api.url}/${campaign1.id}`, { token: api.tokens[sm.email] })).status,
    200
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'PUT',
        token: api.tokens[sm.email],
        body: { name: 'SM Edit' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'DELETE',
        token: api.tokens[sm.email],
      })
    ).status,
    403
  );

  // PUT protected fields & invalid date range -> 400; valid edit -> 200
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'PUT',
        token: api.tokens[mm1.email],
        body: { createdBy: admin.id },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign1.id}`, {
        method: 'PUT',
        token: api.tokens[mm1.email],
        body: { endDate: '2026-11-01' },
      })
    ).status,
    400
  );
  const searchActive = await request(
    `${api.url}?status=active&search=${encodeURIComponent('(vip)+')}`,
    { token: api.tokens[admin.email] }
  );
  assert.equal(searchActive.status, 200);
  assert.equal((await searchActive.json()).data.campaigns.length, 1);

  // Bad ObjectIds -> 400; missing -> 404
  assert.equal(
    (await request(`${api.url}/bad-id`, { token: api.tokens[admin.email] })).status,
    400
  );
  assert.equal(
    (
      await request(`${api.url}/65f000000000000000000001`, {
        token: api.tokens[admin.email],
      })
    ).status,
    404
  );

  // Archive instead of hard delete
  const archiveRes = await request(`${api.url}/${campaign2.id}`, {
    method: 'DELETE',
    token: api.tokens[admin.email],
  });
  assert.equal(archiveRes.status, 200);
  assert.equal((await archiveRes.json()).data.campaign.isArchived, true);
  assert.equal(api.campaignMap.has(campaign2.id), true);

  const afterArchive = await request(api.url, { token: api.tokens[admin.email] });
  assert.equal((await afterArchive.json()).data.campaigns.length, 1);
  const withArchived = await request(`${api.url}?includeArchived=true`, {
    token: api.tokens[admin.email],
  });
  assert.equal((await withArchived.json()).data.campaigns.length, 2);
});

test('campaigns match criteria, manage companies idempotently, and compute analytics pipelines', async (t) => {
  const admin = await createUser('admin', 'camp-m-admin@example.com');
  const mm = await createUser('marketing_manager', 'camp-m-mm@example.com');
  const sm = await createUser('sales_manager', 'camp-m-sm@example.com');
  const rep = await createUser('sales_representative', 'camp-m-rep@example.com');

  const match1 = makeCompany({
    name: 'Match One',
    industry: 'Jewellery',
    location: 'Mumbai',
    size: 'medium',
    intentScore: 70,
    isArchived: false,
  });
  const match2 = makeCompany({
    name: 'Match Two',
    industry: 'jewellery',
    location: 'mumbai',
    size: 'large',
    intentScore: 50,
    isArchived: false,
  });
  const lowScore = makeCompany({
    name: 'Low Score Co',
    industry: 'Jewellery',
    location: 'Mumbai',
    size: 'medium',
    intentScore: 20,
    isArchived: false,
  });
  const wrongSize = makeCompany({
    name: 'Small Co',
    industry: 'Jewellery',
    location: 'Mumbai',
    size: 'small',
    intentScore: 90,
    isArchived: false,
  });
  const wrongLocation = makeCompany({
    name: 'Delhi Co',
    industry: 'Jewellery',
    location: 'Delhi',
    size: 'medium',
    intentScore: 90,
    isArchived: false,
  });
  const archivedMatch = makeCompany({
    name: 'Archived Match',
    industry: 'Jewellery',
    location: 'Mumbai',
    size: 'medium',
    intentScore: 90,
    isArchived: true,
  });

  const contacts = [
    makeContact({ firstName: 'A', lastName: 'One', email: 'a@one.com', companyId: match1._id }),
    makeContact({ firstName: 'B', lastName: 'One', email: 'b@one.com', companyId: match1._id }),
    makeContact({ firstName: 'C', lastName: 'Two', email: 'c@two.com', companyId: match2._id }),
    makeContact({ firstName: 'Other', lastName: 'Co', email: 'o@other.com', companyId: lowScore._id }),
  ];

  const leads = [
    // Two converted leads on match1, none on match2 -> 2 convertedLeads, 1 distinct converted company
    makeLead({ companyId: match1._id, createdBy: admin._id, status: 'converted' }),
    makeLead({ companyId: match1._id, createdBy: admin._id, status: 'converted' }),
    makeLead({ companyId: match2._id, createdBy: admin._id, status: 'proposal' }),
    makeLead({ companyId: lowScore._id, createdBy: admin._id, status: 'converted' }),
  ];

  const activities = [
    // Inside window (endDate is Dec 10, end-of-day includes 23:00Z on Dec 10)
    makeActivity({
      companyId: match1._id,
      eventId: 'e1',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-12-05T10:00:00Z'),
    }),
    makeActivity({
      companyId: match2._id,
      eventId: 'e2',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-12-10T23:00:00Z'),
    }),
    // Outside window or wrong eventType
    makeActivity({
      companyId: match1._id,
      eventId: 'e-before',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-11-30T23:59:59Z'),
    }),
    makeActivity({
      companyId: match1._id,
      eventId: 'e-after',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-12-11T00:00:00Z'),
    }),
    makeActivity({
      companyId: match1._id,
      eventId: 'e-other-type',
      eventType: 'pricing_page_visit',
      occurredAt: new Date('2026-12-06T10:00:00Z'),
    }),
    makeActivity({
      companyId: lowScore._id,
      eventId: 'e-untargeted',
      eventType: 'contact_form_submission',
      occurredAt: new Date('2026-12-06T10:00:00Z'),
    }),
  ];

  const api = await startApi(t, {
    users: [admin, mm, sm, rep],
    companies: [match1, match2, lowScore, wrongSize, wrongLocation, archivedMatch],
    contacts,
    leads,
    activities,
  });

  const createRes = await request(api.url, {
    method: 'POST',
    token: api.tokens[mm.email],
    body: {
      name: 'Jewellery Push',
      targetIndustry: 'Jewellery',
      targetLocation: 'Mumbai',
      targetSizes: ['medium', 'large'],
      minIntentScore: 50,
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      status: 'active',
    },
  });
  assert.equal(createRes.status, 201);
  const campaign = (await createRes.json()).data.campaign;

  // Analytics when 0 companies targeted -> conversionRate 0
  const emptyAnalytics = await request(`${api.url}/${campaign.id}/analytics`, {
    token: api.tokens[sm.email],
  });
  assert.equal(emptyAnalytics.status, 200);
  assert.deepEqual((await emptyAnalytics.json()).data, {
    totalTargetedCompanies: 0,
    totalContactsTargeted: 0,
    enquiries: 0,
    convertedLeads: 0,
    conversionRate: 0,
  });

  // Matches filter by industry, location, size, minIntentScore, and non-archived
  const matchesBeforeAdd = await request(`${api.url}/${campaign.id}/matches`, {
    token: api.tokens[mm.email],
  });
  assert.equal(matchesBeforeAdd.status, 200);
  const matchesBody = (await matchesBeforeAdd.json()).data;
  assert.equal(matchesBody.pagination.total, 2);
  assert.deepEqual(
    matchesBody.matches.map((m) => ({ name: m.name, alreadyAdded: m.alreadyAdded })),
    [
      { name: 'Match One', alreadyAdded: false },
      { name: 'Match Two', alreadyAdded: false },
    ]
  );

  // Add one company via companyIds, reject archived company & sales_manager
  assert.equal(
    (
      await request(`${api.url}/${campaign.id}/companies`, {
        method: 'POST',
        token: api.tokens[sm.email],
        body: { companyIds: [match1.id] },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.url}/${campaign.id}/companies`, {
        method: 'POST',
        token: api.tokens[mm.email],
        body: { companyIds: [archivedMatch.id] },
      })
    ).status,
    400
  );
  const addOne = await request(`${api.url}/${campaign.id}/companies`, {
    method: 'POST',
    token: api.tokens[mm.email],
    body: { companyIds: [match1.id] },
  });
  assert.equal(addOne.status, 200);
  assert.deepEqual((await addOne.json()).data, { added: 1, skipped: 0 });

  // Matches now reflect alreadyAdded: true for Match One
  const matchesAfterOne = await request(`${api.url}/${campaign.id}/matches`, {
    token: api.tokens[sm.email],
  });
  assert.deepEqual(
    (await matchesAfterOne.json()).data.matches.map((m) => ({
      name: m.name,
      alreadyAdded: m.alreadyAdded,
    })),
    [
      { name: 'Match One', alreadyAdded: true },
      { name: 'Match Two', alreadyAdded: false },
    ]
  );

  // Idempotent addAllMatches skips Match One and adds Match Two
  const addAll = await request(`${api.url}/${campaign.id}/companies`, {
    method: 'POST',
    token: api.tokens[mm.email],
    body: { addAllMatches: true },
  });
  assert.equal(addAll.status, 200);
  assert.deepEqual((await addAll.json()).data, { added: 1, skipped: 1 });

  // Repeat companyIds skips both
  const addDup = await request(`${api.url}/${campaign.id}/companies`, {
    method: 'POST',
    token: api.tokens[mm.email],
    body: { companyIds: [match1.id, match2.id] },
  });
  assert.equal(addDup.status, 200);
  assert.deepEqual((await addDup.json()).data, { added: 0, skipped: 2 });

  // List targeted companies (paginated)
  const listCompanies = await request(`${api.url}/${campaign.id}/companies?limit=1&page=1`, {
    token: api.tokens[sm.email],
  });
  assert.equal(listCompanies.status, 200);
  const listCompaniesBody = (await listCompanies.json()).data;
  assert.equal(listCompaniesBody.companies.length, 1);
  assert.equal(listCompaniesBody.pagination.total, 2);
  assert.equal(listCompaniesBody.pagination.totalPages, 2);

  // Analytics numbers on fixture:
  // 2 targeted companies, 3 contacts, 2 enquiries (inside date range), 2 convertedLeads (on 1 of 2 companies => 50% conversionRate)
  const analyticsRes = await request(`${api.url}/${campaign.id}/analytics`, {
    token: api.tokens[mm.email],
  });
  assert.equal(analyticsRes.status, 200);
  assert.deepEqual((await analyticsRes.json()).data, {
    totalTargetedCompanies: 2,
    totalContactsTargeted: 3,
    enquiries: 2,
    convertedLeads: 2,
    conversionRate: 50,
  });

  // Remove a company from campaign
  const removeRes = await request(`${api.url}/${campaign.id}/companies/${match2.id}`, {
    method: 'DELETE',
    token: api.tokens[mm.email],
  });
  assert.equal(removeRes.status, 200);
  assert.equal(
    (
      await request(`${api.url}/${campaign.id}/companies/${match2.id}`, {
        method: 'DELETE',
        token: api.tokens[mm.email],
      })
    ).status,
    404
  );

  // Completed campaign rejects adding companies with 409
  await request(`${api.url}/${campaign.id}`, {
    method: 'PUT',
    token: api.tokens[mm.email],
    body: { status: 'completed' },
  });
  assert.equal(
    (
      await request(`${api.url}/${campaign.id}/companies`, {
        method: 'POST',
        token: api.tokens[mm.email],
        body: { companyIds: [match2.id] },
      })
    ).status,
    409
  );

  // Archived campaign rejects adding companies with 409
  await request(`${api.url}/${campaign.id}`, {
    method: 'PUT',
    token: api.tokens[mm.email],
    body: { status: 'active' },
  });
  await request(`${api.url}/${campaign.id}`, {
    method: 'DELETE',
    token: api.tokens[mm.email],
  });
  assert.equal(
    (
      await request(`${api.url}/${campaign.id}/companies`, {
        method: 'POST',
        token: api.tokens[mm.email],
        body: { addAllMatches: true },
      })
    ).status,
    409
  );
});
