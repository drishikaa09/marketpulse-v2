const assert = require('node:assert/strict');
const test = require('node:test');
const { User } = require('../models/User');
const { ensureDemoUser } = require('../scripts/seedDemoData');

test('demo user seeding reuses an existing email without creating duplicates', async (t) => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  let createCalls = 0;
  let saveCalls = 0;

  const existing = {
    role: 'sales_representative',
    isActive: true,
    save: async () => {
      saveCalls += 1;
    },
  };
  User.findOne = async () => existing;
  User.create = async () => {
    createCalls += 1;
    return {};
  };
  t.after(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
  });

  const result = await ensureDemoUser(
    {
      name: 'Demo Rep',
      email: 'demo.rep@marketpulse.local',
      role: 'sales_representative',
    },
    'test-only-password'
  );

  assert.equal(result.created, false);
  assert.equal(createCalls, 0);
  assert.equal(saveCalls, 0);
});
