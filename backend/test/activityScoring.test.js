const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { Activity, ACTIVITY_EVENT_TYPES } = require('../models/Activity');
const { Company } = require('../models/Company');
const { User } = require('../models/User');
const { signToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
process.env.TRACKING_KEY = 'test-tracking-key';

const createUser = async () => {
  const user = new User({
    name: 'Test Admin',
    email: 'tracking-admin@example.com',
    password: await bcrypt.hash('test-password', 4),
    role: 'admin',
  });
  user.$isNew = false;
  user.$__reset();
  return user;
};

const createCompany = (name, isArchived = false) => {
  const company = new Company({ name, isArchived, intentScore: 0 });
  company.$isNew = false;
  company.$__reset();
  return company;
};

const startApi = async (t, user, initialCompanies) => {
  const originals = {
    userFindById: User.findById,
    companyFindById: Company.findById,
    companySave: Company.prototype.save,
    activityFindOne: Activity.findOne,
    activityFind: Activity.find,
    activityCountDocuments: Activity.countDocuments,
    activityAggregate: Activity.aggregate,
    activitySave: Activity.prototype.save,
  };
  const companies = new Map(initialCompanies.map((company) => [company.id, company]));
  const activities = new Map();
  let raceEventId;
  let raceCompanyId;

  User.findById = (id) => {
    const foundUser = String(id) === user.id ? user : null;
    const query = Promise.resolve(foundUser);
    query.select = async () => foundUser;
    return query;
  };
  Company.findById = async (id) => companies.get(String(id)) || null;
  Company.prototype.save = async function save() {
    companies.set(this.id, this);
    return this;
  };

  const matches = (activity, filter) => {
    if (filter.eventId !== undefined && activity.eventId !== filter.eventId) return false;
    if (
      filter.companyId !== undefined &&
      String(activity.companyId) !== String(filter.companyId)
    ) {
      return false;
    }
    if (filter.eventType !== undefined && activity.eventType !== filter.eventType) return false;
    if (filter.occurredAt) {
      const occurredAt = new Date(activity.occurredAt);
      if (occurredAt < filter.occurredAt.$gte || occurredAt >= filter.occurredAt.$lt) {
        return false;
      }
    }
    return true;
  };

  Activity.findOne = async (filter) =>
    [...activities.values()].find((activity) => matches(activity, filter)) || null;
  Activity.find = (filter) => {
    let result = [...activities.values()].filter((activity) => matches(activity, filter));
    const query = {
      sort(sortSpec) {
        const direction = sortSpec.occurredAt;
        result.sort(
          (left, right) =>
            direction * (new Date(left.occurredAt).getTime() - new Date(right.occurredAt).getTime())
        );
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
  Activity.countDocuments = async (filter) =>
    [...activities.values()].filter((activity) => matches(activity, filter)).length;
  Activity.aggregate = async (pipeline) => {
    const filter = pipeline[0].$match;
    const matching = [...activities.values()].filter((activity) => matches(activity, filter));
    const group = pipeline[1].$group;
    if (group._id === null) {
      return matching.length
        ? [{ _id: null, points: matching.reduce((sum, activity) => sum + activity.points, 0) }]
        : [];
    }

    const groups = new Map();
    for (const activity of matching) {
      const current = groups.get(activity.eventType) || {
        _id: activity.eventType,
        count: 0,
        points: 0,
      };
      current.count += 1;
      current.points += activity.points;
      groups.set(activity.eventType, current);
    }
    return [...groups.values()];
  };
  Activity.prototype.save = async function save() {
    await this.validate();
    if (this.eventId === raceEventId) {
      raceEventId = undefined;
      const racedActivity = new Activity({
        companyId: raceCompanyId,
        eventId: this.eventId,
        eventType: 'homepage_visit',
        occurredAt: new Date(),
        points: 5,
      });
      racedActivity.$isNew = false;
      racedActivity.$__reset();
      activities.set(racedActivity.id, racedActivity);
      const company = companies.get(String(raceCompanyId));
      company.intentScore = Math.min(100, company.intentScore + 5);
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }

    const duplicate = [...activities.values()].find(
      (activity) => activity.eventId === this.eventId
    );
    if (duplicate) {
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }
    activities.set(this.id, this);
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
    Company.prototype.save = originals.companySave;
    Activity.findOne = originals.activityFindOne;
    Activity.find = originals.activityFind;
    Activity.countDocuments = originals.activityCountDocuments;
    Activity.aggregate = originals.activityAggregate;
    Activity.prototype.save = originals.activitySave;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    companies,
    activities,
    url: `http://127.0.0.1:${server.address().port}`,
    token: signToken(user.id),
    simulateUniqueRace(eventId, companyId) {
      raceEventId = eventId;
      raceCompanyId = companyId;
    },
  };
};

const request = (url, { method = 'GET', token, trackingKey, body } = {}) =>
  fetch(url, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(trackingKey ? { 'x-tracking-key': trackingKey } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

test('Activity schema defines required fields, defaults, timestamps, and indexes', () => {
  assert.deepEqual(Activity.schema.path('eventType').enumValues, ACTIVITY_EVENT_TYPES);
  assert.equal(Activity.schema.path('companyId').options.ref, 'Company');
  assert.equal(Activity.schema.path('companyId').isRequired, true);
  assert.equal(Activity.schema.path('eventId').isRequired, true);
  assert.equal(Activity.schema.path('eventId').options.unique, true);
  assert.equal(Activity.schema.path('metadata').defaultValue().constructor, Object);
  assert.equal(Activity.schema.path('points').defaultValue, 0);
  assert.equal(Activity.schema.path('occurredAt').defaultValue instanceof Function, true);
  assert.equal(Activity.schema.options.timestamps, true);
  assert.ok(
    Activity.schema.indexes().some(
      ([fields]) => fields.companyId === 1 && fields.occurredAt === -1
    )
  );
});

test('activity tracking, scoring, deduplication, filters, and intent report work', async (t) => {
  const user = await createUser();
  const company = createCompany('Scoring Company');
  const archivedCompany = createCompany('Archived Company', true);
  const clientPointsCompany = createCompany('Client Points Company');
  const api = await startApi(t, user, [company, archivedCompany, clientPointsCompany]);
  const trackingUrl = `${api.url}/api/activities`;
  const companyId = company.id;

  assert.equal((await request(trackingUrl, { method: 'POST' })).status, 401);
  assert.equal(
    (
      await request(trackingUrl, {
        method: 'POST',
        trackingKey: 'incorrect-key',
        body: {},
      })
    ).status,
    401
  );
  const originalTrackingKey = process.env.TRACKING_KEY;
  delete process.env.TRACKING_KEY;
  assert.equal(
    (
      await request(trackingUrl, {
        method: 'POST',
        trackingKey: originalTrackingKey,
        body: {},
      })
    ).status,
    401
  );
  process.env.TRACKING_KEY = originalTrackingKey;

  const validTrackingRequest = (body) =>
    request(trackingUrl, {
      method: 'POST',
      trackingKey: process.env.TRACKING_KEY,
      body,
    });

  const clientPointsResponse = await validTrackingRequest({
    companyId: clientPointsCompany.id,
    eventId: 'client-points',
    eventType: 'pricing_page_visit',
    points: 999,
  });
  assert.equal(clientPointsResponse.status, 201);
  assert.equal((await clientPointsResponse.json()).data.activity.points, 20);
  assert.equal(
    [...api.activities.values()].find((activity) => activity.eventId === 'client-points').points,
    20
  );
  assert.equal(api.companies.get(clientPointsCompany.id).intentScore, 20);
  assert.equal(
    (
      await validTrackingRequest({
        companyId: '64b000000000000000000001',
        eventId: 'unknown-company',
        eventType: 'homepage_visit',
      })
    ).status,
    404
  );
  assert.equal(
    (
      await validTrackingRequest({
        companyId: archivedCompany.id,
        eventId: 'archived-company',
        eventType: 'homepage_visit',
      })
    ).status,
    400
  );

  const baseEvents = [
    ['homepage_visit', 5],
    ['product_page_visit', 10],
    ['pricing_page_visit', 20],
    ['brochure_download', 15],
    ['contact_form_submission', 30],
  ];
  for (const [eventType, points] of baseEvents) {
    const response = await validTrackingRequest({
      companyId,
      eventId: `event-${eventType}`,
      eventType,
      page: '/pricing',
      sessionId: 'session-1',
      metadata: { source: 'test' },
      points: undefined,
    });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.duplicate, false);
    assert.equal(body.data.activity.points, points);
  }
  assert.equal(api.companies.get(companyId).intentScore, 80);

  const duplicateResponse = await validTrackingRequest({
    companyId,
    eventId: 'event-homepage_visit',
    eventType: 'homepage_visit',
  });
  assert.equal(duplicateResponse.status, 200);
  assert.equal((await duplicateResponse.json()).duplicate, true);
  assert.equal(api.companies.get(companyId).intentScore, 80);

  api.simulateUniqueRace('raced-event', companyId);
  const raceResponse = await validTrackingRequest({
    companyId,
    eventId: 'raced-event',
    eventType: 'homepage_visit',
  });
  assert.equal(raceResponse.status, 200);
  assert.equal((await raceResponse.json()).duplicate, true);
  assert.equal(api.companies.get(companyId).intentScore, 85);

  const repeated = async (eventId, occurredAt) => {
    const response = await validTrackingRequest({
      companyId,
      eventId,
      eventType: 'repeated_visit',
      occurredAt,
    });
    assert.equal(response.status, 201);
    return (await response.json()).data.activity.points;
  };
  assert.equal(await repeated('repeat-first', '2026-12-10T23:59:00.000Z'), 10);
  assert.equal(await repeated('repeat-second', '2026-12-10T00:01:00.000Z'), 0);
  assert.equal(await repeated('repeat-next-day', '2026-12-11T00:00:00.000Z'), 10);
  assert.equal(api.companies.get(companyId).intentScore, 100);

  const capResponse = await validTrackingRequest({
    companyId,
    eventId: 'score-cap',
    eventType: 'homepage_visit',
  });
  assert.equal(capResponse.status, 201);
  assert.equal(api.companies.get(companyId).intentScore, 100);

  assert.equal((await request(trackingUrl)).status, 401);
  assert.equal(
    (
      await request(`${trackingUrl}?limit=101`, {
        token: api.token,
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${trackingUrl}?companyId=bad-id`, {
        token: api.token,
      })
    ).status,
    400
  );
  const filteredResponse = await request(
    `${trackingUrl}?companyId=${companyId}&eventType=repeated_visit&limit=2`,
    { token: api.token }
  );
  assert.equal(filteredResponse.status, 200);
  const filteredBody = await filteredResponse.json();
  assert.equal(filteredBody.data.pagination.total, 3);
  assert.equal(filteredBody.data.activities.length, 2);
  assert.equal(filteredBody.data.activities[0].eventId, 'repeat-next-day');

  const intentResponse = await request(`${api.url}/api/companies/${companyId}/intent`, {
    token: api.token,
  });
  assert.equal(intentResponse.status, 200);
  const intentBody = (await intentResponse.json()).data;
  assert.equal(intentBody.intentScore, 100);
  assert.equal(intentBody.classification, 'high');
  assert.deepEqual(
    intentBody.breakdown.find((entry) => entry.eventType === 'repeated_visit'),
    { eventType: 'repeated_visit', count: 3, points: 20 }
  );
  for (const [eventType, points] of baseEvents) {
    assert.deepEqual(
      intentBody.breakdown.find((entry) => entry.eventType === eventType),
      {
        eventType,
        count: eventType === 'homepage_visit' ? 3 : 1,
        points: eventType === 'homepage_visit' ? 15 : points,
      }
    );
  }
  const archivedIntentResponse = await request(
    `${api.url}/api/companies/${archivedCompany.id}/intent`,
    { token: api.token }
  );
  assert.equal(archivedIntentResponse.status, 200);
  assert.equal((await archivedIntentResponse.json()).data.classification, 'low');
  assert.equal(
    (await request(`${api.url}/api/companies/${companyId}/intent`)).status,
    401
  );
  assert.equal(
    (await request(`${api.url}/api/companies/invalid-id/intent`, { token: api.token })).status,
    400
  );
});
