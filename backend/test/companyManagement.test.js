const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = async ({ name, email, password, role, isActive = true }) => {
  const user = new User({
    name,
    email,
    password: await bcrypt.hash(password, 4),
    role,
    isActive,
  });
  user.$isNew = false;
  user.$__reset();
  return user;
};

const makeCompanyDoc = (fields, createdAt = new Date()) => {
  const company = new Company({
    ...fields,
    createdAt,
    updatedAt: createdAt,
  });
  company.$isNew = false;
  company.$__reset();
  return company;
};

const matchesFilter = (company, filter = {}) => {
  if (filter.assignedTo && String(company.assignedTo) !== String(filter.assignedTo)) {
    return false;
  }
  if (filter.isArchived !== undefined && company.isArchived !== filter.isArchived) {
    return false;
  }
  if (filter.name instanceof RegExp && !filter.name.test(company.name)) {
    return false;
  }
  if (
    filter.industry instanceof RegExp &&
    (!company.industry || !filter.industry.test(company.industry))
  ) {
    return false;
  }
  if (
    filter.location instanceof RegExp &&
    (!company.location || !filter.location.test(company.location))
  ) {
    return false;
  }
  if (filter.size !== undefined && company.size !== filter.size) {
    return false;
  }
  if (filter.status !== undefined && company.status !== filter.status) {
    return false;
  }
  if (filter.intentScore && company.intentScore < filter.intentScore.$gte) {
    return false;
  }
  return true;
};

const compareValues = (a, b, direction) => {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  const result = a < b ? -1 : 1;
  return direction === 1 ? result : -result;
};

const startApi = async (t, initialUsers, initialCompanies = []) => {
  const originals = {
    userFindById: User.findById,
    companyFindById: Company.findById,
    companyFind: Company.find,
    companyCountDocuments: Company.countDocuments,
    companySave: Company.prototype.save,
  };

  const users = new Map(initialUsers.map((user) => [user.id, user]));
  const companies = new Map(initialCompanies.map((company) => [company.id, company]));
  const persistedWebsites = new Map(
    initialCompanies.map((company) => [company.id, company.website])
  );
  let timestampTick = initialCompanies.length;

  User.findById = (id) => {
    const user = users.get(String(id)) || null;
    const query = Promise.resolve(user);
    query.select = async () => user;
    return query;
  };

  Company.findById = async (id) => companies.get(String(id)) || null;

  Company.find = (filter = {}) => {
    let result = [...companies.values()].filter((company) => matchesFilter(company, filter));
    const query = {
      sort(sortSpec = {}) {
        const entries = Object.entries(sortSpec);
        if (entries.length > 0) {
          const [field, direction] = entries[0];
          result = [...result].sort((left, right) => {
            const leftVal =
              left[field] instanceof Date ? left[field].getTime() : left[field];
            const rightVal =
              right[field] instanceof Date ? right[field].getTime() : right[field];
            return compareValues(leftVal, rightVal, direction);
          });
        }
        return query;
      },
      skip(value) {
        result = result.slice(value);
        return query;
      },
      limit(value) {
        result = result.slice(0, value);
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  };

  Company.countDocuments = async (filter = {}) =>
    [...companies.values()].filter((company) => matchesFilter(company, filter)).length;

  Company.prototype.save = async function save() {
    await this.validate();

    if (this.website) {
      const duplicate = [...companies.values()].find(
        (existing) => existing.website === this.website && existing.id !== this.id
      );
      if (duplicate) {
        this.website = persistedWebsites.get(this.id);
        const error = new Error('duplicate key');
        error.code = 11000;
        throw error;
      }
    }

    const now = new Date(Date.now() + timestampTick++);
    if (!this.createdAt) {
      this.createdAt = now;
    }
    this.updatedAt = now;

    companies.set(this.id, this);
    persistedWebsites.set(this.id, this.website);
    return this;
  };

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  t.after(async () => {
    User.findById = originals.userFindById;
    Company.findById = originals.companyFindById;
    Company.find = originals.companyFind;
    Company.countDocuments = originals.companyCountDocuments;
    Company.prototype.save = originals.companySave;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    companies,
    url: `http://127.0.0.1:${server.address().port}/api/companies`,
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

test('Company schema defines expected enums, defaults, timestamps, and indexes', () => {
  assert.equal(Company.schema.path('name').isRequired, true);
  assert.deepEqual(Company.schema.path('size').enumValues, ['small', 'medium', 'large']);
  assert.deepEqual(Company.schema.path('status').enumValues, [
    'prospect',
    'customer',
    'inactive',
  ]);
  assert.equal(Company.schema.path('status').defaultValue, 'prospect');
  assert.equal(Company.schema.path('intentScore').defaultValue, 0);
  assert.equal(Company.schema.path('isArchived').defaultValue, false);
  assert.equal(Company.schema.options.timestamps, true);

  const indexes = Company.schema.indexes();
  const hasIndex = (field, opts = {}) =>
    indexes.some(
      ([fields, options]) =>
        Object.prototype.hasOwnProperty.call(fields, field) &&
        Object.entries(opts).every(([key, value]) => options[key] === value)
    );

  assert.equal(hasIndex('website', { unique: true, sparse: true }), true);
  assert.equal(hasIndex('industry'), true);
  assert.equal(hasIndex('location'), true);
  assert.equal(hasIndex('size'), true);
  assert.equal(hasIndex('status'), true);
  assert.equal(hasIndex('intentScore'), true);
  assert.equal(hasIndex('createdAt'), true);
});

test('company endpoints enforce role-based access control for all roles', async (t) => {
  const admin = await createUser({
    name: 'Admin',
    email: 'admin@example.com',
    password: 'password123',
    role: 'admin',
  });
  const salesManager = await createUser({
    name: 'Sales Manager',
    email: 'sm@example.com',
    password: 'password123',
    role: 'sales_manager',
  });
  const salesRep = await createUser({
    name: 'Sales Rep',
    email: 'sr@example.com',
    password: 'password123',
    role: 'sales_representative',
  });
  const marketingManager = await createUser({
    name: 'Marketing Manager',
    email: 'mm@example.com',
    password: 'password123',
    role: 'marketing_manager',
  });

  const existing = makeCompanyDoc({
    name: 'Kalyan Jewels',
    website: 'https://kalyan.example.com',
    industry: 'Jewellery',
    location: 'Mumbai',
    employeeCount: 120,
    size: 'medium',
    assignedTo: salesRep.id,
  });

  const api = await startApi(
    t,
    [admin, salesManager, salesRep, marketingManager],
    [existing]
  );

  const tokens = {
    admin: signToken(admin.id),
    sales_manager: signToken(salesManager.id),
    sales_representative: signToken(salesRep.id),
    marketing_manager: signToken(marketingManager.id),
  };

  // Unauthenticated -> 401
  assert.equal((await request(api.url)).status, 401);
  assert.equal((await request(`${api.url}/${existing.id}`)).status, 401);
  assert.equal(
    (await request(api.url, { method: 'POST', body: { name: 'Unauth Co' } })).status,
    401
  );
  assert.equal(
    (
      await request(`${api.url}/${existing.id}`, {
        method: 'PUT',
        body: { name: 'Unauth Update' },
      })
    ).status,
    401
  );
  assert.equal(
    (await request(`${api.url}/${existing.id}`, { method: 'DELETE' })).status,
    401
  );

  // Read access for all 4 authenticated roles
  for (const role of Object.keys(tokens)) {
    const listRes = await request(api.url, { token: tokens[role] });
    assert.equal(listRes.status, 200);
    const getRes = await request(`${api.url}/${existing.id}`, { token: tokens[role] });
    assert.equal(getRes.status, 200);
  }

  // POST & PUT: allowed for admin and sales_manager; 403 for sales_representative and marketing_manager
  for (const forbiddenRole of ['sales_representative', 'marketing_manager']) {
    assert.equal(
      (
        await request(api.url, {
          method: 'POST',
          token: tokens[forbiddenRole],
          body: { name: 'Blocked Co' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await request(`${api.url}/${existing.id}`, {
          method: 'PUT',
          token: tokens[forbiddenRole],
          body: { name: 'Blocked Update' },
        })
      ).status,
      403
    );
  }

  const smCreateRes = await request(api.url, {
    method: 'POST',
    token: tokens.sales_manager,
    body: { name: 'Manager Created Co' },
  });
  assert.equal(smCreateRes.status, 201);
  const smCreatedId = (await smCreateRes.json()).data.company.id;

  const smUpdateRes = await request(`${api.url}/${smCreatedId}`, {
    method: 'PUT',
    token: tokens.sales_manager,
    body: { location: 'Delhi' },
  });
  assert.equal(smUpdateRes.status, 200);

  // DELETE: admin only; 403 for all other roles
  for (const nonAdminRole of ['sales_manager', 'sales_representative', 'marketing_manager']) {
    assert.equal(
      (
        await request(`${api.url}/${smCreatedId}`, {
          method: 'DELETE',
          token: tokens[nonAdminRole],
        })
      ).status,
      403
    );
  }

  const adminDeleteRes = await request(`${api.url}/${smCreatedId}`, {
    method: 'DELETE',
    token: tokens.admin,
  });
  assert.equal(adminDeleteRes.status, 200);
  const deletedBody = await adminDeleteRes.json();
  assert.equal(deletedBody.data.company.isArchived, true);
  assert.equal(api.companies.has(smCreatedId), true);
});

test('representatives can list and view only assigned companies while managers retain full access', async (t) => {
  const repA = await createUser({
    name: 'Rep A',
    email: 'repa@example.com',
    password: 'password123',
    role: 'sales_representative',
  });
  const repB = await createUser({
    name: 'Rep B',
    email: 'repb@example.com',
    password: 'password123',
    role: 'sales_representative',
  });
  const admin = await createUser({
    name: 'Admin',
    email: 'admin-scope@example.com',
    password: 'password123',
    role: 'admin',
  });
  const manager = await createUser({
    name: 'Sales Manager',
    email: 'manager-scope@example.com',
    password: 'password123',
    role: 'sales_manager',
  });
  const repACompany = makeCompanyDoc({ name: 'Rep A Company', assignedTo: repA.id });
  const repBCompany = makeCompanyDoc({ name: 'Rep B Company', assignedTo: repB.id });
  const api = await startApi(t, [repA, repB, admin, manager], [repACompany, repBCompany]);
  const repAToken = signToken(repA.id);

  const repList = await request(api.url, { token: repAToken });
  assert.equal(repList.status, 200);
  const repListBody = await repList.json();
  assert.equal(repListBody.total, 1);
  assert.deepEqual(repListBody.data.map((company) => company.id), [repACompany.id]);

  const ownCompany = await request(`${api.url}/${repACompany.id}`, { token: repAToken });
  assert.equal(ownCompany.status, 200);
  const foreignCompany = await request(`${api.url}/${repBCompany.id}`, { token: repAToken });
  assert.equal(foreignCompany.status, 404);

  for (const user of [admin, manager]) {
    const token = signToken(user.id);
    const fullList = await request(api.url, { token });
    assert.equal((await fullList.json()).total, 2);
    const foreignCompanyForManager = await request(`${api.url}/${repBCompany.id}`, { token });
    assert.equal(foreignCompanyForManager.status, 200);
  }
});

test('company CRUD, validation, size derivation, duplicate website, bad ids, and mass assignment', async (t) => {
  const admin = await createUser({
    name: 'Admin',
    email: 'admin@example.com',
    password: 'password123',
    role: 'admin',
  });
  const api = await startApi(t, [admin]);
  const adminToken = signToken(admin.id);

  // Bad ObjectIds -> 400; missing ObjectId -> 404
  assert.equal((await request(`${api.url}/invalid-id`, { token: adminToken })).status, 400);
  assert.equal(
    (
      await request(`${api.url}/invalid-id`, {
        method: 'PUT',
        token: adminToken,
        body: { name: 'X' },
      })
    ).status,
    400
  );
  assert.equal(
    (await request(`${api.url}/invalid-id`, { method: 'DELETE', token: adminToken })).status,
    400
  );
  assert.equal(
    (await request(`${api.url}/64b000000000000000000001`, { token: adminToken })).status,
    404
  );
  assert.equal(
    (
      await request(`${api.url}/64b000000000000000000001`, {
        method: 'PUT',
        token: adminToken,
        body: { name: 'X' },
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request(`${api.url}/64b000000000000000000001`, {
        method: 'DELETE',
        token: adminToken,
      })
    ).status,
    404
  );

  // Validation errors -> 400
  const invalidPayloads = [
    {},
    { name: '   ' },
    { name: 'Valid', employeeCount: -1 },
    { name: 'Valid', employeeCount: 12.5 },
    { name: 'Valid', employeeCount: '50' },
    { name: 'Valid', annualRevenue: -10 },
    { name: 'Valid', annualRevenue: '1000' },
    { name: 'Valid', status: 'Prospect' },
    { name: 'Valid', status: 'active' },
    { name: 'Valid', website: 'has spaces.com' },
  ];
  for (const payload of invalidPayloads) {
    const res = await request(api.url, {
      method: 'POST',
      token: adminToken,
      body: payload,
    });
    assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
  }

  // Mass assignment blocked on create -> 400
  for (const protectedField of [
    { name: 'Co', size: 'large' },
    { name: 'Co', intentScore: 95 },
    { name: 'Co', isArchived: true },
    { name: 'Co', extraField: 'nope' },
  ]) {
    const res = await request(api.url, {
      method: 'POST',
      token: adminToken,
      body: protectedField,
    });
    assert.equal(res.status, 400);
  }

  // Size derivation on create: 0 -> undefined, 1-50 -> small, 51-250 -> medium, 251+ -> large
  const zeroRes = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Zero Emp Co', employeeCount: 0 },
  });
  assert.equal(zeroRes.status, 201);
  const zeroCompany = (await zeroRes.json()).data.company;
  assert.equal(zeroCompany.size, undefined);
  assert.equal(zeroCompany.status, 'prospect');
  assert.equal(zeroCompany.intentScore, 0);
  assert.equal(zeroCompany.isArchived, false);

  const smallRes = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Small Co', website: 'HTTPS://Small.Example.COM', employeeCount: 50 },
  });
  assert.equal(smallRes.status, 201);
  const smallCompany = (await smallRes.json()).data.company;
  assert.equal(smallCompany.size, 'small');
  assert.equal(smallCompany.website, 'https://small.example.com');

  const mediumRes = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Medium Co', employeeCount: 51 },
  });
  assert.equal(mediumRes.status, 201);
  assert.equal((await mediumRes.json()).data.company.size, 'medium');

  const largeRes = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Large Co', employeeCount: 251 },
  });
  assert.equal(largeRes.status, 201);
  assert.equal((await largeRes.json()).data.company.size, 'large');

  // Duplicate lowercased website -> 409 on create & update
  const dupCreateRes = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Dup Co', website: 'https://SMALL.example.com' },
  });
  assert.equal(dupCreateRes.status, 409);

  // Two companies without website do NOT conflict
  const noWeb1 = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'No Web 1' },
  });
  const noWeb2 = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: { name: 'No Web 2' },
  });
  assert.equal(noWeb1.status, 201);
  assert.equal(noWeb2.status, 201);
  const noWeb2Id = (await noWeb2.json()).data.company.id;

  const dupUpdateRes = await request(`${api.url}/${noWeb2Id}`, {
    method: 'PUT',
    token: adminToken,
    body: { website: 'https://small.example.com' },
  });
  assert.equal(dupUpdateRes.status, 409);

  // Mass assignment & empty body blocked on update -> 400
  assert.equal(
    (
      await request(`${api.url}/${smallCompany.id}`, {
        method: 'PUT',
        token: adminToken,
        body: {},
      })
    ).status,
    400
  );
  for (const protectedUpdate of [
    { size: 'large' },
    { intentScore: 80 },
    { isArchived: true },
    { unknown: 1 },
  ]) {
    assert.equal(
      (
        await request(`${api.url}/${smallCompany.id}`, {
          method: 'PUT',
          token: adminToken,
          body: protectedUpdate,
        })
      ).status,
      400
    );
  }

  // Size recomputation on update
  const toMedium = await request(`${api.url}/${smallCompany.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { employeeCount: 150 },
  });
  assert.equal(toMedium.status, 200);
  assert.equal((await toMedium.json()).data.company.size, 'medium');

  const toLarge = await request(`${api.url}/${smallCompany.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { employeeCount: 400 },
  });
  assert.equal(toLarge.status, 200);
  assert.equal((await toLarge.json()).data.company.size, 'large');

  const renameOnly = await request(`${api.url}/${smallCompany.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { name: 'Renamed Large Co', status: 'customer' },
  });
  assert.equal(renameOnly.status, 200);
  const renameBody = (await renameOnly.json()).data.company;
  assert.equal(renameBody.name, 'Renamed Large Co');
  assert.equal(renameBody.status, 'customer');
  assert.equal(renameBody.size, 'large');

  const toZero = await request(`${api.url}/${smallCompany.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { employeeCount: 0 },
  });
  assert.equal(toZero.status, 200);
  assert.equal((await toZero.json()).data.company.size, undefined);
});

test('company list supports pagination, regex-escaped search, filters, sorting, and archive exclusion', async (t) => {
  const user = await createUser({
    name: 'Sales Rep',
    email: 'rep@example.com',
    password: 'password123',
    role: 'admin',
  });

  const seeded = [
    makeCompanyDoc(
      {
        name: 'Alpha (Gold) + Co',
        industry: 'Jewellery',
        location: 'Mumbai',
        employeeCount: 20,
        size: 'small',
        status: 'prospect',
        annualRevenue: 500000,
        intentScore: 20,
        isArchived: false,
      },
      new Date('2026-01-01T00:00:00Z')
    ),
    makeCompanyDoc(
      {
        name: 'Beta Diamonds',
        industry: 'Jewellery',
        location: 'Surat',
        employeeCount: 100,
        size: 'medium',
        status: 'customer',
        annualRevenue: 2000000,
        intentScore: 85,
        isArchived: false,
      },
      new Date('2026-01-02T00:00:00Z')
    ),
    makeCompanyDoc(
      {
        name: 'Gamma ERP',
        industry: 'Software',
        location: 'Mumbai',
        employeeCount: 300,
        size: 'large',
        status: 'inactive',
        annualRevenue: 1200000,
        intentScore: 50,
        isArchived: false,
      },
      new Date('2026-01-03T00:00:00Z')
    ),
    makeCompanyDoc(
      {
        name: 'Archived Jewels',
        industry: 'Jewellery',
        location: 'Mumbai',
        employeeCount: 30,
        size: 'small',
        status: 'prospect',
        annualRevenue: 100000,
        intentScore: 10,
        isArchived: true,
      },
      new Date('2026-01-04T00:00:00Z')
    ),
  ];

  const api = await startApi(t, [user], seeded);
  const token = signToken(user.id);

  // Default list: excludes archived, sorted by createdAt desc, default page 1 limit 10
  const defaultRes = await request(api.url, { token });
  assert.equal(defaultRes.status, 200);
  const defaultBody = await defaultRes.json();
  assert.equal(defaultBody.page, 1);
  assert.equal(defaultBody.limit, 10);
  assert.equal(defaultBody.total, 3);
  assert.equal(defaultBody.totalPages, 1);
  assert.deepEqual(
    defaultBody.data.map((c) => c.name),
    ['Gamma ERP', 'Beta Diamonds', 'Alpha (Gold) + Co']
  );

  // includeArchived=true includes archived
  const withArchivedRes = await request(`${api.url}?includeArchived=true`, { token });
  assert.equal(withArchivedRes.status, 200);
  const withArchivedBody = await withArchivedRes.json();
  assert.equal(withArchivedBody.total, 4);
  assert.equal(withArchivedBody.data[0].name, 'Archived Jewels');

  // Pagination
  const page2Res = await request(`${api.url}?page=2&limit=2&sortBy=name&order=asc`, {
    token,
  });
  assert.equal(page2Res.status, 200);
  const page2Body = await page2Res.json();
  assert.equal(page2Body.page, 2);
  assert.equal(page2Body.limit, 2);
  assert.equal(page2Body.total, 3);
  assert.equal(page2Body.totalPages, 2);
  assert.deepEqual(
    page2Body.data.map((c) => c.name),
    ['Gamma ERP']
  );

  // Regex-escaped case-insensitive search
  const searchRes = await request(
    `${api.url}?search=${encodeURIComponent('(gold) +')}`,
    { token }
  );
  assert.equal(searchRes.status, 200);
  const searchBody = await searchRes.json();
  assert.deepEqual(
    searchBody.data.map((c) => c.name),
    ['Alpha (Gold) + Co']
  );

  // Filters: industry, location, size, status
  const filterRes = await request(
    `${api.url}?industry=jewellery&location=surat&size=medium&status=customer`,
    { token }
  );
  assert.equal(filterRes.status, 200);
  const filterBody = await filterRes.json();
  assert.deepEqual(
    filterBody.data.map((c) => c.name),
    ['Beta Diamonds']
  );

  const minIntentRes = await request(`${api.url}?minIntentScore=70`, { token });
  assert.equal(minIntentRes.status, 200);
  assert.deepEqual((await minIntentRes.json()).data.map((c) => c.name), ['Beta Diamonds']);
  for (const invalidScore of ['-1', '101', '1.5', 'high']) {
    assert.equal((await request(`${api.url}?minIntentScore=${invalidScore}`, { token })).status, 400);
  }

  // Sorting: intentScore desc, annualRevenue asc
  const sortIntentRes = await request(`${api.url}?sortBy=intentScore&order=desc`, { token });
  assert.equal(sortIntentRes.status, 200);
  assert.deepEqual(
    (await sortIntentRes.json()).data.map((c) => c.name),
    ['Beta Diamonds', 'Gamma ERP', 'Alpha (Gold) + Co']
  );

  const sortRevenueRes = await request(`${api.url}?sortBy=annualRevenue&order=asc`, { token });
  assert.equal(sortRevenueRes.status, 200);
  assert.deepEqual(
    (await sortRevenueRes.json()).data.map((c) => c.name),
    ['Alpha (Gold) + Co', 'Gamma ERP', 'Beta Diamonds']
  );

  // Invalid query parameters -> 400
  for (const invalidQuery of [
    'page=0',
    'limit=0',
    'limit=101',
    'size=huge',
    'status=unknown',
    'sortBy=password',
    'order=sideways',
    'includeArchived=yes',
  ]) {
    const res = await request(`${api.url}?${invalidQuery}`, { token });
    assert.equal(res.status, 400, `Expected 400 for query ?${invalidQuery}`);
  }
});
