const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const { Lead } = require('../models/Lead');
const { Task, TASK_STATUSES } = require('../models/Task');
const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = async (role, email, name = role, isActive = true) => {
  const user = new User({
    name,
    email,
    password: await bcrypt.hash('test-password', 4),
    role,
    isActive,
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

const makeLead = (fields) => {
  const lead = new Lead(fields);
  lead.$isNew = false;
  lead.$__reset();
  return lead;
};

const matchesFilter = (doc, filter = {}) =>
  Object.entries(filter).every(([field, expected]) => {
    const actual = doc[field];
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if (expected.$in) {
        return expected.$in.some((item) => String(item) === String(actual));
      }
      if (expected.$gte !== undefined || expected.$lt !== undefined) {
        const value = actual instanceof Date ? actual.getTime() : actual;
        if (expected.$gte !== undefined) {
          const min =
            expected.$gte instanceof Date ? expected.$gte.getTime() : expected.$gte;
          if (value === undefined || value < min) return false;
        }
        if (expected.$lt !== undefined) {
          const max =
            expected.$lt instanceof Date ? expected.$lt.getTime() : expected.$lt;
          if (value === undefined || value >= max) return false;
        }
        return true;
      }
    }
    return String(actual) === String(expected);
  });

const startApi = async (t, { users = [], companies = [], leads = [] }) => {
  const originals = {
    userFindById: User.findById,
    companyFindById: Company.findById,
    leadFindById: Lead.findById,
    taskFind: Task.find,
    taskFindById: Task.findById,
    taskCountDocuments: Task.countDocuments,
    taskSave: Task.prototype.save,
    taskDeleteOne: Task.prototype.deleteOne,
  };

  const userMap = new Map(users.map((u) => [String(u.id), u]));
  const companyMap = new Map(companies.map((c) => [String(c.id), c]));
  const leadMap = new Map(leads.map((l) => [String(l.id), l]));
  const taskMap = new Map();
  let tick = 1;

  User.findById = (id) => Promise.resolve(userMap.get(String(id)) || null);
  Company.findById = async (id) => companyMap.get(String(id)) || null;
  Lead.findById = async (id) => leadMap.get(String(id)) || null;

  const makeQuery = (rows) => {
    let result = [...rows];
    const query = {
      sort(sortSpec = {}) {
        const entries = Object.entries(sortSpec);
        if (entries.length > 0) {
          result.sort((left, right) => {
            for (const [field, dir] of entries) {
              const a =
                left[field] instanceof Date ? left[field].getTime() : left[field];
              const b =
                right[field] instanceof Date ? right[field].getTime() : right[field];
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

  Task.find = (filter = {}) =>
    makeQuery([...taskMap.values()].filter((task) => matchesFilter(task, filter)));
  Task.findById = async (id) => taskMap.get(String(id)) || null;
  Task.countDocuments = async (filter = {}) =>
    [...taskMap.values()].filter((task) => matchesFilter(task, filter)).length;
  Task.prototype.save = async function save() {
    await this.validate();
    const now = new Date(Date.now() + tick++);
    if (!this.createdAt) this.createdAt = now;
    this.updatedAt = now;
    taskMap.set(this.id, this);
    return this;
  };
  Task.prototype.deleteOne = async function deleteOne() {
    taskMap.delete(this.id);
    return { deletedCount: 1 };
  };

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  t.after(async () => {
    User.findById = originals.userFindById;
    Company.findById = originals.companyFindById;
    Lead.findById = originals.leadFindById;
    Task.find = originals.taskFind;
    Task.findById = originals.taskFindById;
    Task.countDocuments = originals.taskCountDocuments;
    Task.prototype.save = originals.taskSave;
    Task.prototype.deleteOne = originals.taskDeleteOne;
    await new Promise((resolve) => server.close(resolve));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const request = async (method, path, token, body) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json();
    return { status: response.status, payload };
  };

  return { request, taskMap };
};

test('Task schema defines required fields, defaults, enum, timestamps, and indexes', () => {
  assert.deepEqual(TASK_STATUSES, ['pending', 'in_progress', 'completed']);
  assert.equal(Task.schema.path('title').isRequired, true);
  assert.equal(Task.schema.path('dueDate').isRequired, true);
  assert.equal(Task.schema.path('assignedTo').isRequired, true);
  assert.equal(Task.schema.path('createdBy').isRequired, true);
  assert.equal(Task.schema.path('status').options.default, 'pending');
  assert.deepEqual(Task.schema.path('status').options.enum, TASK_STATUSES);
  assert.equal(Task.schema.path('assignedTo').options.index, true);
  assert.equal(Task.schema.path('status').options.index, true);
  assert.equal(Task.schema.path('dueDate').options.index, true);
  assert.equal(Task.schema.options.timestamps, true);
});

test('tasks enforce role scoping, validation, protected fields, and CRUD', async (t) => {
  const admin = await createUser('admin', 'admin@example.com', 'Admin');
  const manager = await createUser('sales_manager', 'sm@example.com', 'Sales Mgr');
  const marketing = await createUser(
    'marketing_manager',
    'mm@example.com',
    'Marketing'
  );
  const repA = await createUser('sales_representative', 'repa@example.com', 'Rep A');
  const repB = await createUser('sales_representative', 'repb@example.com', 'Rep B');
  const inactiveRep = await createUser(
    'sales_representative',
    'inactive@example.com',
    'Inactive Rep',
    false
  );

  const companyA = makeCompany({ name: 'Jewel A', assignedTo: repA._id });
  const companyB = makeCompany({ name: 'Jewel B', assignedTo: repB._id });
  const leadA = makeLead({
    companyId: companyA._id,
    assignedTo: repA._id,
    createdBy: manager._id,
  });
  const leadB = makeLead({
    companyId: companyB._id,
    assignedTo: repB._id,
    createdBy: manager._id,
  });

  const adminToken = signToken(admin.id);
  const managerToken = signToken(manager.id);
  const marketingToken = signToken(marketing.id);
  const repAToken = signToken(repA.id);
  const repBToken = signToken(repB.id);

  const { request } = await startApi(t, {
    users: [admin, manager, marketing, repA, repB, inactiveRep],
    companies: [companyA, companyB],
    leads: [leadA, leadB],
  });

  // Marketing manager has no access (403)
  const mmList = await request('GET', '/api/tasks', marketingToken);
  assert.equal(mmList.status, 403);
  const mmCreate = await request('POST', '/api/tasks', marketingToken, {
    title: 'Blocked',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: repA.id,
  });
  assert.equal(mmCreate.status, 403);

  // Reject protected and unknown fields (400)
  const protectedCreate = await request('POST', '/api/tasks', adminToken, {
    title: 'Follow up',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: repA.id,
    createdBy: repA.id,
  });
  assert.equal(protectedCreate.status, 400);

  const unknownCreate = await request('POST', '/api/tasks', adminToken, {
    title: 'Follow up',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: repA.id,
    extraField: true,
  });
  assert.equal(unknownCreate.status, 400);

  // assignedTo must be an active sales_representative
  const assignManager = await request('POST', '/api/tasks', adminToken, {
    title: 'Bad assignee role',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: manager.id,
  });
  assert.equal(assignManager.status, 400);

  const assignInactive = await request('POST', '/api/tasks', managerToken, {
    title: 'Inactive assignee',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: inactiveRep.id,
  });
  assert.equal(assignInactive.status, 400);

  const missingUserId = new mongoose.Types.ObjectId().toString();
  const assignMissing = await request('POST', '/api/tasks', managerToken, {
    title: 'Missing assignee',
    dueDate: new Date(Date.now() + 86400000).toISOString(),
    assignedTo: missingUserId,
  });
  assert.equal(assignMissing.status, 404);

  // Invalid ObjectIds (400) and missing records (404)
  assert.equal((await request('GET', '/api/tasks/not-an-id', adminToken)).status, 400);
  assert.equal(
    (await request('GET', `/api/tasks/${new mongoose.Types.ObjectId()}`, adminToken))
      .status,
    404
  );
  assert.equal(
    (
      await request('POST', '/api/tasks', adminToken, {
        title: 'Bad company',
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        assignedTo: repA.id,
        companyId: 'bad-id',
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request('POST', '/api/tasks', adminToken, {
        title: 'Missing company',
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        assignedTo: repA.id,
        companyId: new mongoose.Types.ObjectId().toString(),
      })
    ).status,
    404
  );

  // Sales manager creates task for repA linked to companyA and leadA
  const futureDue = new Date(Date.now() + 7200000).toISOString();
  const createdByMgr = await request('POST', '/api/tasks', managerToken, {
    title: 'Call Jewel A',
    description: 'Discuss ERP demo',
    dueDate: futureDue,
    assignedTo: repA.id,
    companyId: companyA.id,
    leadId: leadA.id,
  });
  assert.equal(createdByMgr.status, 201);
  const task1 = createdByMgr.payload.data.task;
  assert.equal(task1.createdBy, manager.id);
  assert.equal(task1.assignedTo, repA.id);
  assert.equal(task1.companyId, companyA.id);
  assert.equal(task1.leadId, leadA.id);
  assert.equal(task1.status, 'pending');

  // Sales rep can create task for self on assigned company/lead, not others
  const repOwnCreate = await request('POST', '/api/tasks', repAToken, {
    title: 'Send proposal',
    dueDate: new Date(Date.now() + 3600000).toISOString(),
    companyId: companyA.id,
    leadId: leadA.id,
  });
  assert.equal(repOwnCreate.status, 201);
  assert.equal(repOwnCreate.payload.data.task.assignedTo, repA.id);
  assert.equal(repOwnCreate.payload.data.task.createdBy, repA.id);

  // Rep cannot create for another user or unassigned company/lead
  const repAssignOther = await request('POST', '/api/tasks', repAToken, {
    title: 'For Rep B',
    dueDate: futureDue,
    assignedTo: repB.id,
  });
  assert.equal(repAssignOther.status, 403);

  const repUnassignedCompany = await request('POST', '/api/tasks', repAToken, {
    title: 'Company B',
    dueDate: futureDue,
    companyId: companyB.id,
  });
  assert.equal(repUnassignedCompany.status, 403);

  const repUnassignedLead = await request('POST', '/api/tasks', repAToken, {
    title: 'Lead B',
    dueDate: futureDue,
    leadId: leadB.id,
  });
  assert.equal(repUnassignedLead.status, 403);

  // Create task for repB
  const repBCreate = await request('POST', '/api/tasks', repBToken, {
    title: 'Rep B task',
    dueDate: futureDue,
    companyId: companyB.id,
  });
  assert.equal(repBCreate.status, 201);
  const repBTaskId = repBCreate.payload.data.task.id;

  // Rep A cannot view/update/delete Rep B task or filter by Rep B
  assert.equal((await request('GET', `/api/tasks/${repBTaskId}`, repAToken)).status, 403);
  assert.equal(
    (await request('GET', `/api/tasks?assignedTo=${repB.id}`, repAToken)).status,
    403
  );
  assert.equal(
    (
      await request('PATCH', `/api/tasks/${repBTaskId}/status`, repAToken, {
        status: 'completed',
      })
    ).status,
    403
  );
  assert.equal((await request('DELETE', `/api/tasks/${repBTaskId}`, repAToken)).status, 403);

  // Rep A list sees only own tasks sorted by dueDate ascending
  const repAList = await request('GET', '/api/tasks', repAToken);
  assert.equal(repAList.status, 200);
  assert.equal(repAList.payload.data.tasks.length, 2);
  assert.equal(repAList.payload.data.tasks[0].title, 'Send proposal');
  assert.equal(repAList.payload.data.tasks[1].title, 'Call Jewel A');

  // Update task protected field rejected (400)
  const badPut = await request('PUT', `/api/tasks/${task1.id}`, adminToken, {
    createdBy: repA.id,
  });
  assert.equal(badPut.status, 400);

  // Update task & PATCH status sets/clears completedAt
  const validPut = await request('PUT', `/api/tasks/${task1.id}`, managerToken, {
    title: 'Call Jewel A Updated',
    status: 'in_progress',
  });
  assert.equal(validPut.status, 200);
  assert.equal(validPut.payload.data.task.title, 'Call Jewel A Updated');
  assert.equal(validPut.payload.data.task.status, 'in_progress');
  assert.equal(validPut.payload.data.task.completedAt, undefined);

  const patchComplete = await request(
    'PATCH',
    `/api/tasks/${task1.id}/status`,
    repAToken,
    { status: 'completed' }
  );
  assert.equal(patchComplete.status, 200);
  assert.equal(patchComplete.payload.data.task.status, 'completed');
  assert.ok(patchComplete.payload.data.task.completedAt);

  const patchReopen = await request('PATCH', `/api/tasks/${task1.id}/status`, repAToken, {
    status: 'pending',
  });
  assert.equal(patchReopen.status, 200);
  assert.equal(patchReopen.payload.data.task.status, 'pending');
  assert.equal(patchReopen.payload.data.task.completedAt, undefined);

  // Delete task
  const deleted = await request('DELETE', `/api/tasks/${repBTaskId}`, adminToken);
  assert.equal(deleted.status, 200);
  assert.equal((await request('GET', `/api/tasks/${repBTaskId}`, adminToken)).status, 404);
});

test('tasks compute overdue status and support status, relation, and pagination filters', async (t) => {
  const admin = await createUser('admin', 'admin2@example.com', 'Admin');
  const rep = await createUser('sales_representative', 'rep2@example.com', 'Rep');
  const company = makeCompany({ name: 'Jewel Co', assignedTo: rep._id });
  const lead = makeLead({
    companyId: company._id,
    assignedTo: rep._id,
    createdBy: admin._id,
  });

  const adminToken = signToken(admin.id);
  const { request } = await startApi(t, {
    users: [admin, rep],
    companies: [company],
    leads: [lead],
  });

  const pastDue1 = new Date(Date.now() - 7200000).toISOString();
  const pastDue2 = new Date(Date.now() - 3600000).toISOString();
  const futureDue1 = new Date(Date.now() + 3600000).toISOString();
  const futureDue2 = new Date(Date.now() + 7200000).toISOString();

  // Overdue pending task
  const overduePending = await request('POST', '/api/tasks', adminToken, {
    title: 'Overdue pending',
    dueDate: pastDue1,
    status: 'pending',
    assignedTo: rep.id,
    companyId: company.id,
  });
  assert.equal(overduePending.status, 201);
  assert.equal(overduePending.payload.data.task.status, 'overdue');

  // Overdue in_progress task
  const overdueInProgress = await request('POST', '/api/tasks', adminToken, {
    title: 'Overdue in progress',
    dueDate: pastDue2,
    status: 'in_progress',
    assignedTo: rep.id,
    leadId: lead.id,
  });
  assert.equal(overdueInProgress.status, 201);
  assert.equal(overdueInProgress.payload.data.task.status, 'overdue');

  // Past due but completed -> stays completed (not overdue)
  const completedPast = await request('POST', '/api/tasks', adminToken, {
    title: 'Completed past',
    dueDate: pastDue1,
    status: 'completed',
    assignedTo: rep.id,
  });
  assert.equal(completedPast.status, 201);
  assert.equal(completedPast.payload.data.task.status, 'completed');
  assert.ok(completedPast.payload.data.task.completedAt);

  // Future pending and in_progress tasks
  await request('POST', '/api/tasks', adminToken, {
    title: 'Future pending',
    dueDate: futureDue1,
    status: 'pending',
    assignedTo: rep.id,
  });
  await request('POST', '/api/tasks', adminToken, {
    title: 'Future in progress',
    dueDate: futureDue2,
    status: 'in_progress',
    assignedTo: rep.id,
  });

  const overdueRes = await request('GET', '/api/tasks?status=overdue', adminToken);
  assert.equal(overdueRes.status, 200);
  assert.deepEqual(
    overdueRes.payload.data.tasks.map((item) => item.title),
    ['Overdue pending', 'Overdue in progress']
  );

  const pendingRes = await request('GET', '/api/tasks?status=pending', adminToken);
  assert.equal(pendingRes.status, 200);
  assert.deepEqual(
    pendingRes.payload.data.tasks.map((item) => item.title),
    ['Future pending']
  );

  const inProgressRes = await request('GET', '/api/tasks?status=in_progress', adminToken);
  assert.equal(inProgressRes.status, 200);
  assert.deepEqual(
    inProgressRes.payload.data.tasks.map((item) => item.title),
    ['Future in progress']
  );

  const completedRes = await request('GET', '/api/tasks?status=completed', adminToken);
  assert.equal(completedRes.status, 200);
  assert.deepEqual(
    completedRes.payload.data.tasks.map((item) => item.title),
    ['Completed past']
  );

  // Relation & pagination filters
  const byCompany = await request(
    'GET',
    `/api/tasks?companyId=${company.id}`,
    adminToken
  );
  assert.equal(byCompany.payload.data.tasks.length, 1);
  assert.equal(byCompany.payload.data.tasks[0].title, 'Overdue pending');

  const byLead = await request('GET', `/api/tasks?leadId=${lead.id}`, adminToken);
  assert.equal(byLead.payload.data.tasks.length, 1);
  assert.equal(byLead.payload.data.tasks[0].title, 'Overdue in progress');

  const page2 = await request('GET', '/api/tasks?page=2&limit=2', adminToken);
  assert.equal(page2.status, 200);
  assert.equal(page2.payload.data.tasks.length, 2);
  assert.equal(page2.payload.data.pagination.total, 5);
  assert.equal(page2.payload.data.pagination.totalPages, 3);

  // Invalid status filter rejected (400)
  assert.equal(
    (await request('GET', '/api/tasks?status=invalid', adminToken)).status,
    400
  );
});
