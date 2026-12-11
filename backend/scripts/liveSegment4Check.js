const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5000';

const required = [
  'REP_A_TOKEN',
  'REP_B_TOKEN',
  'ADMIN_TOKEN',
  'MANAGER_TOKEN',
  'MARKETING_TOKEN',
  'REP_A_COMPANY_ID',
  'REP_B_COMPANY_ID',
  'REP_B_USER_ID',
  'REP_A_LEAD_ID',
  'REP_B_LEAD_ID',
];

const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing live-test environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const request = async (path, token, options = {}) =>
  fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...options.headers,
    },
  });

const jsonRequest = (path, token, method, body) =>
  request(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });

const check = async (name, expected, operation) => {
  const response = await operation();
  const actual = response.status;
  if (actual !== expected) {
    throw new Error(`${name}: expected ${expected}, received ${actual}`);
  }
  console.log(`PASS ${name}`);
};

const run = async () => {
  const env = process.env;
  await check('cross-rep read', 403, () =>
    jsonRequest(`/api/leads?assignedTo=${env.REP_B_USER_ID}`, env.REP_A_TOKEN, 'GET'));
  await check('cross-rep update', 403, () =>
    jsonRequest(`/api/leads/${env.REP_B_LEAD_ID}`, env.REP_A_TOKEN, 'PUT', { value: 999 }));
  await check('cross-rep status', 403, () =>
    jsonRequest(`/api/leads/${env.REP_B_LEAD_ID}/status`, env.REP_A_TOKEN, 'PUT', { status: 'lost' }));
  await check('cross-rep note', 403, () =>
    jsonRequest(`/api/leads/${env.REP_B_LEAD_ID}/notes`, env.REP_A_TOKEN, 'POST', { text: 'blocked' }));

  await check('protected company update', 400, () =>
    jsonRequest(`/api/leads/${env.REP_A_LEAD_ID}`, env.ADMIN_TOKEN, 'PUT', { companyId: env.REP_B_COMPANY_ID }));
  await check('protected owner update', 400, () =>
    jsonRequest(`/api/leads/${env.REP_A_LEAD_ID}`, env.ADMIN_TOKEN, 'PUT', { assignedTo: env.REP_B_USER_ID }));
  await check('protected creator update', 400, () =>
    jsonRequest(`/api/leads/${env.REP_A_LEAD_ID}`, env.ADMIN_TOKEN, 'PUT', { createdBy: env.REP_B_USER_ID }));

  await check('rep scoped contact', 403, () =>
    jsonRequest('/api/contacts', env.REP_A_TOKEN, 'POST', {
      firstName: 'Blocked',
      lastName: 'Contact',
      email: `blocked-${Date.now()}@example.com`,
      companyId: env.REP_B_COMPANY_ID,
    }));
  await check('rep scoped lead', 403, () =>
    jsonRequest('/api/leads', env.REP_A_TOKEN, 'POST', { companyId: env.REP_B_COMPANY_ID }));

  await check('admin access', 200, () => request('/api/leads', env.ADMIN_TOKEN));
  await check('sales-manager access', 200, () => request('/api/contacts', env.MANAGER_TOKEN));
  await check('marketing contact read', 200, () => request('/api/contacts', env.MARKETING_TOKEN));
  await check('marketing contact create denied', 403, () =>
    jsonRequest('/api/contacts', env.MARKETING_TOKEN, 'POST', {
      firstName: 'Blocked',
      lastName: 'Contact',
      email: `blocked-${Date.now()}@example.com`,
      companyId: env.REP_A_COMPANY_ID,
    }));
  await check('marketing lead denied', 403, () => request('/api/leads', env.MARKETING_TOKEN));

  await check('invalid lead status', 400, () =>
    jsonRequest(`/api/leads/${env.REP_A_LEAD_ID}/status`, env.ADMIN_TOKEN, 'PUT', { status: 'closed' }));
  await check('malformed lead id', 400, () =>
    jsonRequest('/api/leads/not-an-id', env.ADMIN_TOKEN, 'PUT', { value: 1 }));
  await check('nonexistent company', 404, () =>
    jsonRequest('/api/contacts', env.ADMIN_TOKEN, 'POST', {
      firstName: 'Missing',
      lastName: 'Company',
      email: `missing-${Date.now()}@example.com`,
      companyId: '65f000000000000000000001',
    }));
  await check('nonexistent contact', 404, () =>
    jsonRequest('/api/leads', env.ADMIN_TOKEN, 'POST', {
      companyId: env.REP_A_COMPANY_ID,
      contactId: '65f000000000000000000001',
    }));
  await check('nonexistent lead', 404, () =>
    jsonRequest('/api/leads/65f000000000000000000001/status', env.ADMIN_TOKEN, 'PUT', { status: 'lost' }));
};

run().catch((error) => {
  console.error(`FAIL ${error.message}`);
  process.exit(1);
});
