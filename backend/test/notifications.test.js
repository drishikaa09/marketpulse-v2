const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { Activity } = require('../models/Activity');
const { Campaign } = require('../models/Campaign');
const { CampaignAccount } = require('../models/CampaignAccount');
const { Company } = require('../models/Company');
const { Lead } = require('../models/Lead');
const { Notification } = require('../models/Notification');
const { Task } = require('../models/Task');
const { User } = require('../models/User');
const activityService = require('../services/activityService');
const campaignService = require('../services/campaignService');
const leadService = require('../services/leadService');
const notificationService = require('../services/notificationService');
const notificationScheduler = require('../services/notificationScheduler');
const taskService = require('../services/taskService');
const socketService = require('../services/socketService');
const { signToken } = require('../utils/jwt');
const { getActiveUserFromToken } = require('../utils/socketAuth');
const { authenticateSocket } = require('../utils/socketServer');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';

const createUser = (role) => ({
  _id: new mongoose.Types.ObjectId(),
  id: null,
  role,
  isActive: true,
});

const makeQuery = (source) => {
  let rows = [...source];
  const query = {
    sort() {
      return query;
    },
    skip(count) {
      rows = rows.slice(count);
      return query;
    },
    limit(count) {
      rows = rows.slice(0, count);
      return query;
    },
    then(resolve, reject) {
      return Promise.resolve(rows).then(resolve, reject);
    },
  };
  return query;
};

test('notification API is authenticated and scoped to the current user', async (t) => {
  const firstUser = createUser('sales_representative');
  const secondUser = createUser('sales_representative');
  firstUser.id = String(firstUser._id);
  secondUser.id = String(secondUser._id);
  const rows = [
    {
      _id: new mongoose.Types.ObjectId(),
      userId: firstUser._id,
      type: 'task_assigned',
      title: 'First user',
      message: 'Task assigned',
      entityType: 'task',
      entityId: new mongoose.Types.ObjectId(),
      isRead: false,
      createdAt: new Date(),
      save: async function save() {
        return this;
      },
    },
    {
      _id: new mongoose.Types.ObjectId(),
      userId: secondUser._id,
      type: 'task_assigned',
      title: 'Second user',
      message: 'Task assigned',
      entityType: 'task',
      entityId: new mongoose.Types.ObjectId(),
      isRead: false,
      createdAt: new Date(),
      save: async function save() {
        return this;
      },
    },
  ];
  const originals = {
    userFindById: User.findById,
    notificationFind: Notification.find,
    notificationCountDocuments: Notification.countDocuments,
    notificationFindOne: Notification.findOne,
    notificationUpdateMany: Notification.updateMany,
  };
  User.findById = async (id) =>
    [firstUser, secondUser].find((user) => String(user._id) === String(id)) || null;
  Notification.find = (filter) =>
    makeQuery(
      rows.filter(
        (row) =>
          String(row.userId) === String(filter.userId) &&
          (filter.isRead === undefined || row.isRead === filter.isRead)
      )
    );
  Notification.countDocuments = async (filter) =>
    rows.filter(
      (row) =>
        String(row.userId) === String(filter.userId) &&
        (filter.isRead === undefined || row.isRead === filter.isRead)
    ).length;
  Notification.findOne = async (filter) =>
    rows.find(
      (row) =>
        String(row._id) === String(filter._id) &&
        String(row.userId) === String(filter.userId)
    ) || null;
  Notification.updateMany = async (filter) => {
    let modifiedCount = 0;
    for (const row of rows) {
      if (String(row.userId) === String(filter.userId) && !row.isRead) {
        row.isRead = true;
        row.readAt = new Date();
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  };

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    User.findById = originals.userFindById;
    Notification.find = originals.notificationFind;
    Notification.countDocuments = originals.notificationCountDocuments;
    Notification.findOne = originals.notificationFindOne;
    Notification.updateMany = originals.notificationUpdateMany;
    await new Promise((resolve) => server.close(resolve));
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, token, method = 'GET') => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return { status: response.status, body: await response.json() };
  };
  const firstToken = signToken(firstUser.id);
  assert.equal((await request('/api/notifications')).status, 401);

  const list = await request('/api/notifications?unread=true&page=1&limit=1', firstToken);
  assert.equal(list.status, 200);
  assert.equal(list.body.data.notifications.length, 1);
  assert.equal(list.body.data.notifications[0].title, 'First user');
  assert.equal(list.body.data.pagination.total, 1);
  assert.equal(
    (await request('/api/notifications/unread-count', firstToken)).body.data.unreadCount,
    1
  );
  assert.equal(
    (
      await request(
        `/api/notifications/${rows[1]._id}/read`,
        firstToken,
        'PATCH'
      )
    ).status,
    404
  );
  assert.equal(
    (
      await request(
        `/api/notifications/not-an-object-id/read`,
        firstToken,
        'PATCH'
      )
    ).status,
    400
  );
  const readAll = await request('/api/notifications/read-all', firstToken, 'PATCH');
  assert.equal(readAll.body.data.modifiedCount, 1);
  assert.equal(rows[0].isRead, true);
  assert.equal(rows[1].isRead, false);
  const ownRead = await request(
    `/api/notifications/${rows[0]._id}/read`,
    firstToken,
    'PATCH'
  );
  assert.equal(ownRead.status, 200, JSON.stringify(ownRead.body));
  assert.equal(rows[0].isRead, true);
});

test('activity, lead, task, and campaign hooks notify once for their qualifying events', async (t) => {
  const assignedRep = createUser('sales_representative');
  const secondRep = createUser('sales_representative');
  const manager = createUser('sales_manager');
  const actor = createUser('admin');
  const companyId = new mongoose.Types.ObjectId();
  const notifications = [];
  const originals = {
    readyState: mongoose.connection.readyState,
    activityFindOne: Activity.findOne,
    activityAggregate: Activity.aggregate,
    activitySave: Activity.prototype.save,
    companyFindById: Company.findById,
    companySave: Company.prototype.save,
    userFind: User.find,
    userFindById: User.findById,
    leadFindById: Lead.findById,
    leadSave: Lead.prototype.save,
    taskFindById: Task.findById,
    taskSave: Task.prototype.save,
    campaignAccountFind: CampaignAccount.find,
    campaignFind: Campaign.find,
    campaignSave: Campaign.prototype.save,
    createNotification: notificationService.createNotification,
    computeCampaignAnalytics: campaignService.computeCampaignAnalytics,
  };
  t.after(() => {
    mongoose.connection.readyState = originals.readyState;
    Activity.findOne = originals.activityFindOne;
    Activity.aggregate = originals.activityAggregate;
    Activity.prototype.save = originals.activitySave;
    Company.findById = originals.companyFindById;
    Company.prototype.save = originals.companySave;
    User.find = originals.userFind;
    User.findById = originals.userFindById;
    Lead.findById = originals.leadFindById;
    Lead.prototype.save = originals.leadSave;
    Task.findById = originals.taskFindById;
    Task.prototype.save = originals.taskSave;
    CampaignAccount.find = originals.campaignAccountFind;
    Campaign.find = originals.campaignFind;
    Campaign.prototype.save = originals.campaignSave;
    notificationService.createNotification = originals.createNotification;
    campaignService.computeCampaignAnalytics = originals.computeCampaignAnalytics;
  });
  mongoose.connection.readyState = 1;
  notificationService.createNotification = async (payload) => {
    notifications.push(payload);
    return payload;
  };
  User.find = () => ({ select: async () => [manager] });
  User.findById = async (id) =>
    [assignedRep, secondRep, manager, actor].find(
      (user) => String(user._id) === String(id)
    ) || null;

  const company = {
    _id: companyId,
    name: 'Intent Jewelers',
    assignedTo: assignedRep._id,
    intentScore: 65,
    save: async function save() {
      return this;
    },
  };
  Company.findById = async () => company;
  const activities = [];
  Activity.findOne = async () => null;
  Activity.prototype.save = async function save() {
    activities.push(this);
    return this;
  };
  Activity.aggregate = async () => [{ points: 70 + activities.length }];

  await activityService.recordActivity({
    companyId: String(companyId),
    eventId: 'intent-crossing',
    eventType: 'brochure_download',
  });
  await activityService.recordActivity({
    companyId: String(companyId),
    eventId: 'intent-repeat',
    eventType: 'homepage_visit',
  });
  assert.deepEqual(
    notifications
      .filter((item) => item.type === 'high_intent_company')
      .map((item) => String(item.userId))
      .sort(),
    [String(assignedRep._id), String(manager._id)].sort()
  );

  const lead = new Lead({
    companyId,
    assignedTo: assignedRep._id,
    createdBy: actor._id,
  });
  lead.$isNew = false;
  lead.$__reset();
  lead.status = 'new';
  lead.save = async function save() {
    return this;
  };
  Lead.prototype.save = async function save() {
    return this;
  };
  Lead.findById = async () => lead;
  Company.findById = async () => ({ _id: companyId, assignedTo: actor._id });
  const createdLead = await leadService.createLead(
    {
      companyId: String(companyId),
      assignedTo: String(assignedRep._id),
    },
    actor
  );
  assert.equal(String(createdLead.assignedTo), String(assignedRep._id));
  const initialAssignments = notifications.filter((item) => item.type === 'lead_assigned');
  assert.equal(initialAssignments.length, 1);
  assert.equal(String(initialAssignments[0].userId), String(assignedRep._id));

  await assert.rejects(
    leadService.updateLead(
      String(lead._id),
      { assignedTo: String(secondRep._id) },
      actor
    ),
    { statusCode: 400 }
  );
  assert.equal(
    notifications.filter((item) => item.type === 'lead_assigned').length,
    1
  );

  lead.assignedTo = assignedRep._id;
  await leadService.updateLeadStatus(
    String(lead._id),
    { status: 'contacted' },
    actor
  );
  await leadService.updateLeadStatus(
    String(lead._id),
    { status: 'contacted' },
    actor
  );
  assert.equal(
    notifications.filter((item) => item.type === 'lead_status_changed').length,
    1
  );

  const campaign = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Spring Sale',
    createdBy: manager._id,
    status: 'active',
    isArchived: false,
    goalConvertedLeads: 1,
    save: async function save() {
      return this;
    },
  };
  CampaignAccount.find = async () => [{ campaignId: campaign._id }];
  Campaign.find = async () => (campaign.targetReachedNotifiedAt ? [] : [campaign]);
  campaignService.computeCampaignAnalytics = async () => ({ convertedLeads: 1 });
  await leadService.updateLeadStatus(
    String(lead._id),
    { status: 'converted' },
    actor
  );
  await leadService.updateLeadStatus(
    String(lead._id),
    { status: 'converted' },
    actor
  );
  assert.equal(
    notifications.filter((item) => item.type === 'lead_status_changed').length,
    2
  );
  assert.equal(
    notifications.filter((item) => item.type === 'campaign_target_reached').length,
    1
  );

  const task = new Task({
    title: 'Call prospect',
    dueDate: new Date(Date.now() + 3600000),
    assignedTo: assignedRep._id,
    createdBy: actor._id,
  });
  task.id = String(task._id);
  task.$isNew = false;
  task.$__reset();
  task.save = async function save() {
    return this;
  };
  Task.prototype.save = async function save() {
    return this;
  };
  Task.findById = async () => task;
  await taskService.createTask(
    {
      title: 'Call prospect',
      dueDate: new Date(Date.now() + 3600000).toISOString(),
      assignedTo: String(assignedRep._id),
    },
    actor
  );
  assert.equal(
    notifications.filter((item) => item.type === 'task_assigned').length,
    1
  );
  await taskService.updateTask(
    String(task._id),
    { assignedTo: String(secondRep._id) },
    actor
  );
  await taskService.updateTask(
    String(task._id),
    { assignedTo: String(secondRep._id) },
    actor
  );
  assert.equal(
    notifications.filter((item) => item.type === 'task_assigned').length,
    2
  );

});

test('due-soon scan notifies eligible tasks once without starting a timer', async (t) => {
  const now = new Date('2026-12-12T12:00:00.000Z');
  const task = {
    _id: new mongoose.Types.ObjectId(),
    title: 'Send quote',
    assignedTo: new mongoose.Types.ObjectId(),
    status: 'pending',
    dueDate: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    save: async function save() {
      return this;
    },
  };
  const originalFind = Task.find;
  const originalCreateNotification = notificationService.createNotification;
  const notified = [];
  let filter;
  Task.find = async (query) => {
    filter = query;
    return task.dueSoonNotifiedAt ? [] : [task];
  };
  notificationService.createNotification = async (payload) => {
    notified.push(payload);
    return payload;
  };
  t.after(() => {
    Task.find = originalFind;
    notificationService.createNotification = originalCreateNotification;
  });

  assert.equal(await notificationScheduler.notifyDueSoonTasks(now), 1);
  assert.equal(await notificationScheduler.notifyDueSoonTasks(now), 0);
  assert.equal(notified.length, 1);
  assert.equal(notified[0].type, 'task_due_soon');
  assert.equal(task.dueSoonNotifiedAt.getTime(), now.getTime());
  assert.equal(filter.status.$ne, 'completed');
  assert.equal(filter.dueDate.$gt.getTime(), now.getTime());
  assert.equal(filter.dueDate.$lte.getTime(), now.getTime() + 24 * 60 * 60 * 1000);
  assert.equal(filter.dueSoonNotifiedAt.$exists, false);
});

test('socket token verification rejects invalid tokens and accepts active users', async (t) => {
  const activeUser = createUser('sales_representative');
  const inactiveUser = createUser('sales_representative');
  inactiveUser.isActive = false;
  const originalFindById = User.findById;
  User.findById = async (id) =>
    String(id) === String(activeUser._id) ? activeUser : null;
  t.after(() => {
    User.findById = originalFindById;
  });

  await assert.rejects(getActiveUserFromToken('invalid-token'));
  await assert.rejects(
    authenticateSocket({ handshake: { auth: {} }, data: {} }),
    /Authentication required/
  );
  await assert.rejects(
    authenticateSocket({
      handshake: { auth: { token: signToken(String(inactiveUser._id)) } },
      data: {},
    }),
    /Authentication required/
  );
  const user = await getActiveUserFromToken(signToken(String(activeUser._id)));
  assert.equal(String(user._id), String(activeUser._id));
});

test('notification is saved before emitting only to the recipient room', async (t) => {
  const originalReadyState = mongoose.connection.readyState;
  const originalSave = Notification.prototype.save;
  const emitted = [];
  t.after(() => {
    mongoose.connection.readyState = originalReadyState;
    Notification.prototype.save = originalSave;
    socketService.setSocketServer(null);
  });
  mongoose.connection.readyState = 1;
  Notification.prototype.save = async function save() {
    return this;
  };
  socketService.setSocketServer({
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload });
        },
      };
    },
  });

  const recipient = new mongoose.Types.ObjectId();
  const notification = await notificationService.createNotification({
    userId: recipient,
    type: 'task_assigned',
    title: 'Task assigned',
    message: 'A task was assigned.',
    entityType: 'task',
    entityId: new mongoose.Types.ObjectId(),
  });
  assert.ok(notification);
  assert.equal(notification.isRead, false);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].room, `user:${recipient}`);
  assert.equal(emitted[0].event, 'notification:new');
  assert.equal(emitted[0].payload.id, String(notification._id));
});
