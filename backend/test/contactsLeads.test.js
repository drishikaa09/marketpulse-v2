const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead, LEAD_STATUSES } = require('../models/Lead');
const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = async (role, email) => {
  const user = new User({
    name: `${role} user`,
    email,
    password: await bcrypt.hash('test-password', 4),
    role,
  });
  user.$isNew = false;
  user.$__reset();
  return user;
};

const makeCompany = ({ name, assignedTo }) => {
  const company = new Company({ name, assignedTo });
  company.$isNew = false;
  company.$__reset();
  return company;
};

const matches = (document, filter) =>
  Object.entries(filter).every(([field, expected]) => {
    if (field === '$or' && Array.isArray(expected)) {
      return expected.some((clause) => matches(document, clause));
    }
    const actual = document[field];
    if (expected instanceof RegExp) {
      return typeof actual === 'string' && expected.test(actual);
    }
    if (expected && expected.$in) {
      return expected.$in.some((value) => String(value) === String(actual));
    }
    return String(actual) === String(expected);
  });

const startApi = async (t, { users, companies = [] }) => {
  const originals = {
    userFindById: User.findById,
    companyFindById: Company.findById,
    companyFind: Company.find,
    companySave: Company.prototype.save,
    contactFindById: Contact.findById,
    contactFind: Contact.find,
    contactSave: Contact.prototype.save,
    contactDeleteOne: Contact.prototype.deleteOne,
    leadFindById: Lead.findById,
    leadFindOne: Lead.findOne,
    leadFind: Lead.find,
    leadSave: Lead.prototype.save,
  };
  const userMap = new Map(users.map((user) => [user.id, user]));
  const companyMap = new Map(companies.map((company) => [company.id, company]));
  const contactMap = new Map();
  const leadMap = new Map();

  User.findById = (id) => Promise.resolve(userMap.get(String(id)) || null);
  Company.findById = async (id) => companyMap.get(String(id)) || null;
  Company.find = (filter = {}) => {
    let result = [...companyMap.values()].filter((company) => matches(company, filter));
    const query = {
      select() {
        return query;
      },
      sort() {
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
  Company.prototype.save = async function save() {
    await this.validate();
    companyMap.set(this.id, this);
    return this;
  };

  Contact.findById = async (id) => contactMap.get(String(id)) || null;
  Contact.find = (filter = {}) => {
    let result = [...contactMap.values()].filter((contact) => matches(contact, filter));
    const query = {
      sort(sortSpec) {
        if (sortSpec.createdAt) {
          result.sort(
            (left, right) =>
              sortSpec.createdAt *
              (new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
          );
        }
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  };
  Contact.prototype.save = async function save() {
    await this.validate();
    contactMap.set(this.id, this);
    return this;
  };
  Contact.prototype.deleteOne = async function deleteOne() {
    contactMap.delete(this.id);
    return { deletedCount: 1 };
  };

  Lead.findById = async (id) => leadMap.get(String(id)) || null;
  Lead.findOne = async (filter = {}) =>
    [...leadMap.values()].find((lead) => matches(lead, filter)) || null;
  Lead.find = (filter = {}) => {
    let result = [...leadMap.values()].filter((lead) => matches(lead, filter));
    const query = {
      sort(sortSpec) {
        if (sortSpec.createdAt) {
          result.sort(
            (left, right) =>
              sortSpec.createdAt *
              (new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
          );
        }
        return query;
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  };
  Lead.prototype.save = async function save() {
    await this.validate();
    leadMap.set(this.id, this);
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
    Company.prototype.save = originals.companySave;
    Contact.findById = originals.contactFindById;
    Contact.find = originals.contactFind;
    Contact.prototype.save = originals.contactSave;
    Contact.prototype.deleteOne = originals.contactDeleteOne;
    Lead.findById = originals.leadFindById;
    Lead.findOne = originals.leadFindOne;
    Lead.find = originals.leadFind;
    Lead.prototype.save = originals.leadSave;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    companyMap,
    contactMap,
    leadMap,
    tokens: Object.fromEntries(users.map((user) => [user.email, signToken(user.id)])),
    urls: {
      companies: `http://127.0.0.1:${server.address().port}/api/companies`,
      contacts: `http://127.0.0.1:${server.address().port}/api/contacts`,
      leads: `http://127.0.0.1:${server.address().port}/api/leads`,
    },
    users,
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

test('contact and lead schemas define the required fields, roles, and status values', () => {
  assert.equal(Contact.schema.path('companyId').isRequired, true);
  assert.equal(Contact.schema.path('firstName').isRequired, true);
  assert.equal(Contact.schema.path('lastName').isRequired, true);
  assert.equal(Contact.schema.path('email').isRequired, true);
  assert.equal(Lead.schema.path('companyId').isRequired, true);
  assert.equal(Lead.schema.path('createdBy').isRequired, true);
  assert.equal(Lead.schema.path('status').defaultValue, 'new');
  assert.deepEqual(Lead.schema.path('status').enumValues, [
    'new',
    'contacted',
    'qualified',
    'proposal',
    'negotiation',
    'converted',
    'lost',
  ]);
  assert.deepEqual(LEAD_STATUSES, [
    'new',
    'contacted',
    'qualified',
    'proposal',
    'negotiation',
    'converted',
    'lost',
  ]);
});

test('contacts enforce role access and assigned-company scope', async (t) => {
  const admin = await createUser('admin', 'admin-contacts@example.com');
  const manager = await createUser('sales_manager', 'manager-contacts@example.com');
  const rep = await createUser('sales_representative', 'rep-contacts@example.com');
  const otherRep = await createUser('sales_representative', 'other-rep-contacts@example.com');
  const marketing = await createUser('marketing_manager', 'marketing-contacts@example.com');
  const assignedCompany = makeCompany({ name: 'Assigned Co', assignedTo: rep._id });
  const otherCompany = makeCompany({ name: 'Other Co', assignedTo: otherRep._id });
  const api = await startApi(t, {
    users: [admin, manager, rep, otherRep, marketing],
    companies: [assignedCompany, otherCompany],
  });

  assert.equal((await request(api.urls.contacts)).status, 401);
  for (const user of [admin, manager, rep, otherRep, marketing]) {
    assert.equal((await request(api.urls.contacts, { token: api.tokens[user.email] })).status, 200);
  }
  assert.equal(
    (
      await request(api.urls.contacts, {
        method: 'POST',
        token: api.tokens[marketing.email],
        body: {
          firstName: 'Blocked',
          lastName: 'Person',
          email: 'blocked@example.com',
          companyId: assignedCompany.id,
        },
      })
    ).status,
    403
  );

  const created = await request(api.urls.contacts, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: {
      firstName: '  Sam ',
      lastName: 'Example',
      email: ' SAM@EXAMPLE.COM ',
      companyId: assignedCompany.id,
      phone: '+1 555 0100',
    },
  });
  assert.equal(created.status, 201);
  const contact = (await created.json()).data.contact;
  assert.equal(contact.firstName, 'Sam');
  assert.equal(contact.email, 'sam@example.com');
  assert.equal(contact.companyId, assignedCompany.id);
  assert.equal(api.contactMap.size, 1);
  const otherContact = await request(api.urls.contacts, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: {
      firstName: 'Other',
      lastName: 'Company',
      email: 'other-contact@example.com',
      companyId: otherCompany.id,
    },
  });
  assert.equal(otherContact.status, 201);

  const repList = await request(api.urls.contacts, { token: api.tokens[rep.email] });
  assert.equal((await repList.json()).data.contacts.length, 1);
  assert.equal(
    (
      await request(`${api.urls.contacts}?companyId=invalid-id`, {
        token: api.tokens[admin.email],
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.contacts}?companyId=${otherCompany.id}`, {
        token: api.tokens[rep.email],
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(api.urls.contacts, {
        method: 'POST',
        token: api.tokens[rep.email],
        body: {
          firstName: 'Outside',
          lastName: 'Scope',
          email: 'outside@example.com',
          companyId: otherCompany.id,
        },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(api.urls.contacts, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: {
          firstName: 'Invalid',
          lastName: 'Company',
          email: 'invalid@example.com',
          companyId: 'not-an-object-id',
        },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(api.urls.contacts, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: {
          firstName: 'Unknown',
          lastName: 'Company',
          email: 'unknown@example.com',
          companyId: '65f000000000000000000001',
        },
      })
    ).status,
    404
  );
});

test('leads are assigned, scoped, and protected from ownership spoofing', async (t) => {
  const admin = await createUser('admin', 'admin-leads@example.com');
  const manager = await createUser('sales_manager', 'manager-leads@example.com');
  const rep = await createUser('sales_representative', 'rep-leads@example.com');
  const otherRep = await createUser('sales_representative', 'other-rep-leads@example.com');
  const marketing = await createUser('marketing_manager', 'marketing-leads@example.com');
  const company = makeCompany({ name: 'Assigned Lead Co', assignedTo: rep._id });
  const otherCompany = makeCompany({ name: 'Other Lead Co', assignedTo: otherRep._id });
  const api = await startApi(t, {
    users: [admin, manager, rep, otherRep, marketing],
    companies: [company, otherCompany],
  });

  const contactResponse = await request(api.urls.contacts, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: {
      firstName: 'Alex',
      lastName: 'Contact',
      email: 'alex@example.com',
      companyId: company.id,
    },
  });
  const contactId = (await contactResponse.json()).data.contact.id;
  const createResponse = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: {
      companyId: company.id,
      contactId,
      value: 1250,
      assignedTo: rep.id,
    },
  });
  assert.equal(createResponse.status, 201);
  const lead = (await createResponse.json()).data.lead;
  assert.equal(lead.status, 'new');
  assert.equal(lead.value, 1250);
  assert.equal(lead.assignedTo, rep.id);
  assert.equal(lead.createdBy, admin.id);

  assert.equal(
    (
      await request(api.urls.leads, {
        token: api.tokens[rep.email],
      })
    ).status,
    200
  );
  const repLeads = await request(api.urls.leads, { token: api.tokens[rep.email] });
  assert.equal((await repLeads.json()).data.leads.length, 1);
  const repCreatedLead = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: { companyId: company.id },
  });
  assert.equal(repCreatedLead.status, 201);
  const selfAssignedLead = (await repCreatedLead.json()).data.lead;
  assert.equal(selfAssignedLead.assignedTo, rep.id);
  assert.equal(selfAssignedLead.createdBy, rep.id);
  const otherAssignedLeadResponse = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: { companyId: otherCompany.id, assignedTo: otherRep.id },
  });
  assert.equal(otherAssignedLeadResponse.status, 201);
  const repLeadsAfterCreate = await request(api.urls.leads, { token: api.tokens[rep.email] });
  assert.equal((await repLeadsAfterCreate.json()).data.leads.length, 2);
  const filtered = await request(
    `${api.urls.leads}?companyId=${company.id}&status=new&assignedTo=${rep.id}`,
    { token: api.tokens[admin.email] }
  );
  assert.equal((await filtered.json()).data.leads.length, 2);
  assert.equal(
    (await request(`${api.urls.leads}?status=invalid`, { token: api.tokens[admin.email] })).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}?companyId=invalid-id`, {
        token: api.tokens[admin.email],
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}?assignedTo=${otherRep.id}`, {
        token: api.tokens[rep.email],
      })
    ).status,
    403
  );
  assert.equal((await request(api.urls.leads, { token: api.tokens[marketing.email] })).status, 403);

  const outsideCompany = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: { companyId: otherCompany.id },
  });
  assert.equal(outsideCompany.status, 403);
  const spoofedOwner = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: { companyId: company.id, assignedTo: otherRep.id },
  });
  assert.equal(spoofedOwner.status, 400);
  const spoofedCreator = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: { companyId: company.id, createdBy: otherRep.id },
  });
  assert.equal(spoofedCreator.status, 400);
  const mismatchedContact = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: { companyId: otherCompany.id, contactId },
  });
  assert.equal(mismatchedContact.status, 400);
  assert.equal(api.leadMap.size, 3);
  assert.equal((await request(api.urls.leads, { token: api.tokens[manager.email] })).status, 200);
});

test('assigned representatives update status and add authored notes; managers can list leads', async (t) => {
  const admin = await createUser('admin', 'admin-lead-update@example.com');
  const manager = await createUser('sales_manager', 'manager-lead-update@example.com');
  const rep = await createUser('sales_representative', 'rep-lead-update@example.com');
  const otherRep = await createUser('sales_representative', 'other-rep-lead-update@example.com');
  const company = makeCompany({ name: 'Lead Update Co', assignedTo: rep._id });
  const api = await startApi(t, {
    users: [admin, manager, rep, otherRep],
    companies: [company],
  });
  const created = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: { companyId: company.id, assignedTo: rep.id, followUpDate: '2030-01-02T00:00:00.000Z' },
  });
  const lead = (await created.json()).data.lead;

  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}`, {
        method: 'PUT',
        token: api.tokens[rep.email],
        body: { value: 250 },
      })
    ).status,
    200
  );
  const statusResponse = await request(`${api.urls.leads}/${lead.id}/status`, {
    method: 'PUT',
    token: api.tokens[rep.email],
    body: { status: 'qualified' },
  });
  assert.equal(statusResponse.status, 200);
  assert.equal((await statusResponse.json()).data.lead.status, 'qualified');

  const noteResponse = await request(`${api.urls.leads}/${lead.id}/notes`, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: { text: '  Followed up with customer.  ' },
  });
  assert.equal(noteResponse.status, 201);
  const notedLead = (await noteResponse.json()).data.lead;
  assert.equal(notedLead.notes.length, 1);
  assert.equal(notedLead.notes[0].text, 'Followed up with customer.');
  assert.equal(notedLead.notes[0].author, rep.id);

  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}/status`, {
        method: 'PUT',
        token: api.tokens[rep.email],
        body: { status: 'invalid' },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/invalid-id`, {
        method: 'PUT',
        token: api.tokens[admin.email],
        body: { value: 10 },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}/notes`, {
        method: 'POST',
        token: api.tokens[otherRep.email],
        body: { text: 'unauthorized' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}/status`, {
        method: 'PUT',
        token: api.tokens[otherRep.email],
        body: { status: 'lost' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}`, {
        method: 'PUT',
        token: api.tokens[manager.email],
        body: { status: 'closed' },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}`, {
        method: 'PUT',
        token: api.tokens[rep.email],
        body: { companyId: company.id },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}`, {
        method: 'PUT',
        token: api.tokens[admin.email],
        body: { companyId: company.id },
      })
    ).status,
    400
  );
  for (const user of [admin, manager, rep]) {
    const ownerUpdate = await request(`${api.urls.leads}/${lead.id}`, {
      method: 'PUT',
      token: api.tokens[user.email],
      body: { assignedTo: otherRep.id },
    });
    assert.equal(ownerUpdate.status, 400, `${user.role} cannot update lead ownership`);
  }
  assert.equal(
    (
      await request(`${api.urls.leads}/${lead.id}`, {
        method: 'PUT',
        token: api.tokens[admin.email],
        body: { createdBy: otherRep.id },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/65f000000000000000000001`, {
        method: 'PUT',
        token: api.tokens[admin.email],
        body: { value: 10 },
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/65f000000000000000000001/status`, {
        method: 'PUT',
        token: api.tokens[admin.email],
        body: { status: 'lost' },
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request(`${api.urls.leads}/65f000000000000000000001/notes`, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: { text: 'unknown lead' },
      })
    ).status,
    404
  );
});

test('company assignment writes accept only active sales representatives', async (t) => {
  const admin = await createUser('admin', 'admin-company-assignment@example.com');
  const manager = await createUser('sales_manager', 'manager-company-assignment@example.com');
  const rep = await createUser('sales_representative', 'rep-company-assignment@example.com');
  const inactiveRep = await createUser('sales_representative', 'inactive-rep-assignment@example.com');
  inactiveRep.isActive = false;
  const api = await startApi(t, {
    users: [admin, manager, rep, inactiveRep],
  });

  const created = await request(api.urls.companies, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: { name: 'Assignment Co', assignedTo: rep.id },
  });
  assert.equal(created.status, 201);
  const company = (await created.json()).data.company;
  assert.equal(company.assignedTo, rep.id);
  const updated = await request(`${api.urls.companies}/${company.id}`, {
    method: 'PUT',
    token: api.tokens[manager.email],
    body: { assignedTo: null },
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).data.company.assignedTo, null);
  assert.equal(
    (
      await request(api.urls.companies, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: { name: 'Invalid Role Co', assignedTo: manager.id },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(api.urls.companies, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: { name: 'Inactive Rep Co', assignedTo: inactiveRep.id },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(api.urls.companies, {
        method: 'POST',
        token: api.tokens[admin.email],
        body: { name: 'Unknown Rep Co', assignedTo: '65f000000000000000000001' },
      })
    ).status,
    404
  );
});


test('contacts support detail, search, editing with protected fields, and lead-guarded delete', async (t) => {
  const admin = await createUser('admin', 'admin-contact-crud@example.com');
  const manager = await createUser('sales_manager', 'manager-contact-crud@example.com');
  const rep = await createUser('sales_representative', 'rep-contact-crud@example.com');
  const otherRep = await createUser('sales_representative', 'other-rep-contact-crud@example.com');
  const marketing = await createUser('marketing_manager', 'marketing-contact-crud@example.com');
  const assignedCompany = makeCompany({ name: 'Rep Co', assignedTo: rep._id });
  const otherCompany = makeCompany({ name: 'Other Co', assignedTo: otherRep._id });

  const api = await startApi(t, {
    users: [admin, manager, rep, otherRep, marketing],
    companies: [assignedCompany, otherCompany],
  });

  const createAssigned = await request(api.urls.contacts, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: {
      firstName: 'Asha',
      lastName: 'Verma (Gold)',
      email: 'asha.verma@jewels.example.com',
      phone: '+91 99999',
      designation: 'Director',
      companyId: assignedCompany.id,
    },
  });
  assert.equal(createAssigned.status, 201);
  const contactA = (await createAssigned.json()).data.contact;

  const createOther = await request(api.urls.contacts, {
    method: 'POST',
    token: api.tokens[admin.email],
    body: {
      firstName: 'Rohan',
      lastName: 'Shah',
      email: 'rohan@other.example.com',
      companyId: otherCompany.id,
    },
  });
  assert.equal(createOther.status, 201);
  const contactB = (await createOther.json()).data.contact;

  // Search (case-insensitive & regex-escaped) + companyId filter
  const searchByLastName = await request(
    `${api.urls.contacts}?search=${encodeURIComponent('(gold)')}`,
    { token: api.tokens[marketing.email] }
  );
  assert.equal(searchByLastName.status, 200);
  const searchLastBody = await searchByLastName.json();
  assert.equal(searchLastBody.data.contacts.length, 1);
  assert.equal(searchLastBody.data.contacts[0].id, contactA.id);

  const searchByEmailAndCompany = await request(
    `${api.urls.contacts}?companyId=${otherCompany.id}&search=ROHAN@OTHER`,
    { token: api.tokens[admin.email] }
  );
  assert.equal(searchByEmailAndCompany.status, 200);
  assert.equal((await searchByEmailAndCompany.json()).data.contacts.length, 1);

  assert.equal(
    (await request(`${api.urls.contacts}?unknown=1`, { token: api.tokens[admin.email] })).status,
    400
  );

  // GET /api/contacts/:id scoping & validation
  assert.equal(
    (await request(`${api.urls.contacts}/invalid-id`, { token: api.tokens[admin.email] })).status,
    400
  );
  assert.equal(
    (
      await request(`${api.urls.contacts}/65f000000000000000000001`, {
        token: api.tokens[admin.email],
      })
    ).status,
    404
  );
  assert.equal(
    (await request(`${api.urls.contacts}/${contactA.id}`, { token: api.tokens[rep.email] })).status,
    200
  );
  assert.equal(
    (
      await request(`${api.urls.contacts}/${contactA.id}`, {
        token: api.tokens[marketing.email],
      })
    ).status,
    200
  );
  assert.equal(
    (await request(`${api.urls.contacts}/${contactB.id}`, { token: api.tokens[rep.email] })).status,
    403
  );

  // PUT /api/contacts/:id validation, protected fields, and roles
  assert.equal(
    (
      await request(`${api.urls.contacts}/${contactA.id}`, {
        method: 'PUT',
        token: api.tokens[marketing.email],
        body: { firstName: 'Blocked' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.urls.contacts}/${contactB.id}`, {
        method: 'PUT',
        token: api.tokens[rep.email],
        body: { firstName: 'CrossRep' },
      })
    ).status,
    403
  );
  for (const badBody of [
    {},
    { companyId: otherCompany.id },
    { assignedTo: rep.id },
    { createdBy: rep.id },
    { email: 'not-an-email' },
  ]) {
    assert.equal(
      (
        await request(`${api.urls.contacts}/${contactA.id}`, {
          method: 'PUT',
          token: api.tokens[admin.email],
          body: badBody,
        })
      ).status,
      400
    );
  }
  const updatedContact = await request(`${api.urls.contacts}/${contactA.id}`, {
    method: 'PUT',
    token: api.tokens[rep.email],
    body: { firstName: '  Asha Updated ', designation: ' VP Sales ' },
  });
  assert.equal(updatedContact.status, 200);
  const updatedContactBody = (await updatedContact.json()).data.contact;
  assert.equal(updatedContactBody.firstName, 'Asha Updated');
  assert.equal(updatedContactBody.designation, 'VP Sales');
  assert.equal(updatedContactBody.companyId, assignedCompany.id);

  // Create a lead referencing contactA using the new statuses (proposal, negotiation)
  const proposalLead = await request(api.urls.leads, {
    method: 'POST',
    token: api.tokens[rep.email],
    body: { companyId: assignedCompany.id, contactId: contactA.id, status: 'proposal' },
  });
  assert.equal(proposalLead.status, 201);
  const proposalLeadId = (await proposalLead.json()).data.lead.id;

  const negotiationStatus = await request(`${api.urls.leads}/${proposalLeadId}/status`, {
    method: 'PUT',
    token: api.tokens[rep.email],
    body: { status: 'negotiation' },
  });
  assert.equal(negotiationStatus.status, 200);
  assert.equal((await negotiationStatus.json()).data.lead.status, 'negotiation');

  // DELETE /api/contacts/:id -> 409 when referenced by a lead, 403 for marketing / cross-rep
  assert.equal(
    (
      await request(`${api.urls.contacts}/${contactA.id}`, {
        method: 'DELETE',
        token: api.tokens[marketing.email],
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request(`${api.urls.contacts}/${contactB.id}`, {
        method: 'DELETE',
        token: api.tokens[rep.email],
      })
    ).status,
    403
  );
  const blockedDelete = await request(`${api.urls.contacts}/${contactA.id}`, {
    method: 'DELETE',
    token: api.tokens[admin.email],
  });
  assert.equal(blockedDelete.status, 409);

  // Delete unreferenced contact succeeds
  const deleteUnreferenced = await request(`${api.urls.contacts}/${contactB.id}`, {
    method: 'DELETE',
    token: api.tokens[manager.email],
  });
  assert.equal(deleteUnreferenced.status, 200);
  assert.equal(api.contactMap.has(contactB.id), false);
});
