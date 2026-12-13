const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const { Company } = require('../models/Company');
const activityService = require('../services/activityService');
const aiService = require('../services/aiService');
const llmService = require('../services/llmService');

test('AI fallbacks, search filter whitelist, and representative company scoping', async (t) => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const fallback = await llmService.generate('unused prompt', () => 'deterministic');
  assert.deepEqual(fallback, { value: 'deterministic', source: 'rule-based' });
  if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;

  assert.deepEqual(aiService.validateSearchFilters({
    industry: 'Jewellery', location: 'Mumbai', size: 'small', status: 'prospect',
    minIntentScore: 70, sort: 'revenue',
  }), {
    industry: 'Jewellery', location: 'Mumbai', size: 'small', status: 'prospect',
    minIntentScore: 70, sort: 'revenue',
  });
  for (const filters of [
    { assignedTo: 'attacker' }, { minIntentScore: 101 }, { size: 'tiny' },
    { status: 'archived' }, { sort: 'password' },
  ]) assert.throws(() => aiService.validateSearchFilters(filters));
  await assert.rejects(
    aiService.searchCompanies('', { _id: new mongoose.Types.ObjectId(), role: 'sales_representative' }),
    (error) => error.statusCode === 400
  );

  const originals = {
    distinct: Company.distinct,
    find: Company.find,
    count: Company.countDocuments,
  };
  t.after(() => {
    Company.distinct = originals.distinct;
    Company.find = originals.find;
    Company.countDocuments = originals.count;
  });
  let receivedFilter;
  Company.distinct = async () => [];
  Company.find = (filter) => {
    receivedFilter = filter;
    const query = {
      sort() { return query; },
      skip() { return query; },
      limit() { return query; },
      then(resolve, reject) { return Promise.resolve([]).then(resolve, reject); },
    };
    return query;
  };
  Company.countDocuments = async () => 0;
  const repId = new mongoose.Types.ObjectId();
  const result = await aiService.searchCompanies('small companies', {
    _id: repId,
    role: 'sales_representative',
  });
  assert.deepEqual(result.filters, { size: 'small' });
  assert.equal(String(receivedFilter.assignedTo), String(repId));
  assert.equal(receivedFilter.isArchived, false);
});

test('demo site is disabled by default and enabled tracking shares activityService', async (t) => {
  const originalEnabled = process.env.ENABLE_DEMO_SITE;
  const originalKey = process.env.TRACKING_KEY;
  process.env.ENABLE_DEMO_SITE = 'false';
  process.env.TRACKING_KEY = 'private-test-tracking-key';
  const appPath = require.resolve('../app');
  delete require.cache[appPath];
  const disabledApp = require('../app');
  const disabledServer = disabledApp.listen(0);
  await new Promise((resolve) => disabledServer.once('listening', resolve));
  const disabledResponse = await fetch(`http://127.0.0.1:${disabledServer.address().port}/demo/`);
  assert.equal(disabledResponse.status, 404);
  await new Promise((resolve) => disabledServer.close(resolve));

  process.env.ENABLE_DEMO_SITE = 'true';
  delete require.cache[appPath];
  const enabledApp = require('../app');
  const server = enabledApp.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const originalRecordActivity = activityService.recordActivity;
  let recorded;
  activityService.recordActivity = async (body) => {
    recorded = body;
    return {
      duplicate: false,
      activity: {
        id: 'activity-id', companyId: body.companyId, eventId: body.eventId,
        eventType: body.eventType, page: body.page, sessionId: body.sessionId,
        occurredAt: new Date(), points: 5, metadata: {}, createdAt: new Date(), updatedAt: new Date(),
      },
    };
  };
  t.after(async () => {
    activityService.recordActivity = originalRecordActivity;
    await new Promise((resolve) => server.close(resolve));
    if (originalEnabled === undefined) delete process.env.ENABLE_DEMO_SITE;
    else process.env.ENABLE_DEMO_SITE = originalEnabled;
    if (originalKey === undefined) delete process.env.TRACKING_KEY;
    else process.env.TRACKING_KEY = originalKey;
    delete require.cache[appPath];
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  const pageResponse = await fetch(`${base}/demo/`);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /JewelERP/);
  const body = {
    companyId: new mongoose.Types.ObjectId().toString(), eventType: 'homepage_visit',
    pageUrl: '/demo/?companyId=test', sessionId: 'session-1', eventId: 'event-1',
  };
  const invalidResponse = await fetch(`${base}/demo/track`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, eventType: 'invalid' }),
  });
  assert.equal(invalidResponse.status, 400);
  assert.equal(recorded, undefined);
  const trackedResponse = await fetch(`${base}/demo/track`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal(trackedResponse.status, 201);
  assert.deepEqual(recorded, {
    companyId: body.companyId, eventType: body.eventType, page: body.pageUrl,
    sessionId: body.sessionId, eventId: body.eventId,
  });
});
