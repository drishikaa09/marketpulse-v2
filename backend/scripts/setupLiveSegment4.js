const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const BASE_URL = (process.env.BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const TEST_PASSWORD = process.env.ADMIN_PASSWORD;

const TEST_USERS = [
  { key: 'manager', name: 'Live Sales Manager', email: 'manager.live@test.local', role: 'sales_manager' },
  { key: 'marketing', name: 'Live Marketing Manager', email: 'marketing.live@test.local', role: 'marketing_manager' },
  { key: 'repA', name: 'Live Rep A', email: 'repa.live@test.local', role: 'sales_representative' },
  { key: 'repB', name: 'Live Rep B', email: 'repb.live@test.local', role: 'sales_representative' },
];

const request = async (urlPath, { token, method = 'GET', body } = {}) => {
  const response = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const message = payload?.message || `HTTP ${response.status}`;
    throw new Error(`${method} ${urlPath} failed: ${message}`);
  }
  return payload;
};

const login = async (email, password) => {
  const payload = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return payload.data;
};

const listUsers = async (token) => {
  const payload = await request('/api/users?limit=100', { token });
  return payload.data.users;
};

const ensureUser = async (token, spec) => {
  const users = await listUsers(token);
  let user = users.find((candidate) => candidate.email === spec.email);

  if (!user) {
    const payload = await request('/api/users', {
      token,
      method: 'POST',
      body: {
        name: spec.name,
        email: spec.email,
        password: TEST_PASSWORD,
        role: spec.role,
      },
    });
    user = payload.data.user;
  } else if (user.role !== spec.role || user.isActive !== true) {
    const payload = await request(`/api/users/${user.id}`, {
      token,
      method: 'PUT',
      body: { role: spec.role, isActive: true },
    });
    user = payload.data.user;
  }

  return user;
};

const findCompanyByName = async (token, name) => {
  const payload = await request(
    `/api/companies?search=${encodeURIComponent(name)}&limit=100`,
    { token }
  );
  return payload.data.find((company) => company.name === name);
};

const ensureCompany = async (token, name, assignedTo) => {
  let company = await findCompanyByName(token, name);
  if (!company) {
    const payload = await request('/api/companies', {
      token,
      method: 'POST',
      body: { name, assignedTo, status: 'prospect' },
    });
    company = payload.data.company;
  } else if (company.assignedTo !== assignedTo) {
    const payload = await request(`/api/companies/${company.id}`, {
      token,
      method: 'PUT',
      body: { assignedTo },
    });
    company = payload.data.company;
  }
  return company;
};

const ensureLead = async (token, companyId, assignedTo) => {
  const payload = await request(
    `/api/leads?companyId=${encodeURIComponent(companyId)}&assignedTo=${encodeURIComponent(assignedTo)}&status=new`,
    { token }
  );
  let lead = payload.data.leads.find(
    (candidate) =>
      candidate.companyId === companyId &&
      candidate.assignedTo === assignedTo &&
      candidate.status === 'new'
  );
  if (!lead) {
    const created = await request('/api/leads', {
      token,
      method: 'POST',
      body: { companyId, assignedTo, status: 'new' },
    });
    lead = created.data.lead;
  }
  return lead;
};

const quotePowerShell = (value) => `'${String(value).replace(/'/g, "''")}'`;

const run = async () => {
  if (!process.env.ADMIN_EMAIL || !TEST_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured in backend/.env');
  }
  if (TEST_PASSWORD.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  }

  const adminLogin = await login(process.env.ADMIN_EMAIL.trim().toLowerCase(), TEST_PASSWORD);
  const adminToken = adminLogin.token;

  const users = {};
  for (const spec of TEST_USERS) {
    users[spec.key] = await ensureUser(adminToken, spec);
  }

  const repACompany = await ensureCompany(
    adminToken,
    'Live Segment 4 - Rep A Company',
    users.repA.id
  );
  const repBCompany = await ensureCompany(
    adminToken,
    'Live Segment 4 - Rep B Company',
    users.repB.id
  );

  const repALead = await ensureLead(adminToken, repACompany.id, users.repA.id);
  const repBLead = await ensureLead(adminToken, repBCompany.id, users.repB.id);

  const repALogin = await login(users.repA.email, TEST_PASSWORD);
  const repBLogin = await login(users.repB.email, TEST_PASSWORD);
  const managerLogin = await login(users.manager.email, TEST_PASSWORD);
  const marketingLogin = await login(users.marketing.email, TEST_PASSWORD);

  console.log('Set these variables in your PowerShell session:');
  console.log('');
  console.log(`$env:BASE_URL=${quotePowerShell(BASE_URL)}`);
  console.log(`$env:REP_A_TOKEN=${quotePowerShell(repALogin.token)}`);
  console.log(`$env:REP_B_TOKEN=${quotePowerShell(repBLogin.token)}`);
  console.log(`$env:ADMIN_TOKEN=${quotePowerShell(adminToken)}`);
  console.log(`$env:MANAGER_TOKEN=${quotePowerShell(managerLogin.token)}`);
  console.log(`$env:MARKETING_TOKEN=${quotePowerShell(marketingLogin.token)}`);
  console.log(`$env:REP_A_COMPANY_ID=${quotePowerShell(repACompany.id)}`);
  console.log(`$env:REP_B_COMPANY_ID=${quotePowerShell(repBCompany.id)}`);
  console.log(`$env:REP_B_USER_ID=${quotePowerShell(users.repB.id)}`);
  console.log(`$env:REP_A_LEAD_ID=${quotePowerShell(repALead.id)}`);
  console.log(`$env:REP_B_LEAD_ID=${quotePowerShell(repBLead.id)}`);
};

run().catch((error) => {
  console.error(`Live Segment 4 setup failed: ${error.message}`);
  process.exitCode = 1;
});
