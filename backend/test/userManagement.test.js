const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { User } = require('../models/User');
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

const startApi = async (t, initialUsers) => {
  const originals = {
    findById: User.findById,
    find: User.find,
    findOne: User.findOne,
    countDocuments: User.countDocuments,
    save: User.prototype.save,
  };
  const users = new Map(initialUsers.map((user) => [user.id, user]));
  const persistedEmails = new Map(initialUsers.map((user) => [user.id, user.email]));

  User.findById = (id) => {
    const user = users.get(String(id)) || null;
    const query = Promise.resolve(user);
    query.select = async () => user;
    return query;
  };
  User.find = () => {
    let result = [...users.values()];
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
  User.findOne = (filter) => {
    const user = [...users.values()].find((candidate) => candidate.email === filter.email) || null;
    return { select: async () => user };
  };
  User.countDocuments = async (filter = {}) =>
    [...users.values()].filter(
      (user) =>
        (!filter.role || user.role === filter.role) &&
        (filter.isActive === undefined || user.isActive === filter.isActive) &&
        (!filter._id || String(user.id) !== String(filter._id.$ne))
    ).length;
  User.prototype.save = async function save() {
    const duplicate = [...users.values()].find(
      (user) => user.email === this.email && user.id !== this.id
    );
    if (duplicate) {
      this.email = persistedEmails.get(this.id);
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }

    if (this.isModified('password')) {
      this.password = await bcrypt.hash(this.password, 4);
    }
    users.set(this.id, this);
    persistedEmails.set(this.id, this.email);
    return this;
  };

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  t.after(async () => {
    User.findById = originals.findById;
    User.find = originals.find;
    User.findOne = originals.findOne;
    User.countDocuments = originals.countDocuments;
    User.prototype.save = originals.save;
    await new Promise((resolve) => server.close(resolve));
  });

  return {
    users,
    url: `http://127.0.0.1:${server.address().port}/api/users`,
    setAdminCount: (count) => {
      User.countDocuments = async (filter = {}) =>
        filter.role === 'admin' && filter.isActive === true ? count : originals.countDocuments(filter);
    },
  };
};

const request = (url, { method = 'GET', token, body } = {}) =>
  fetch(url, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

test('user management and self-service endpoints enforce authorization and field boundaries', async (t) => {
  const admin = await createUser({
    name: 'Admin User',
    email: 'admin@example.com',
    password: 'admin-password',
    role: 'admin',
  });
  const secondAdmin = await createUser({
    name: 'Second Admin',
    email: 'second-admin@example.com',
    password: 'second-password',
    role: 'admin',
  });
  const representative = await createUser({
    name: 'Sales User',
    email: 'sales@example.com',
    password: 'current-password',
    role: 'sales_representative',
  });
  const api = await startApi(t, [admin, secondAdmin, representative]);
  const adminToken = signToken(admin.id);
  const repToken = signToken(representative.id);

  const noToken = await request(`${api.url}`);
  assert.equal(noToken.status, 401);
  const wrongRole = await request(api.url, { token: repToken });
  assert.equal(wrongRole.status, 403);

  const listResponse = await request(`${api.url}?page=1&limit=2`, { token: adminToken });
  assert.equal(listResponse.status, 200);
  const listBody = await listResponse.json();
  assert.equal(listBody.data.users.length, 2);
  assert.equal(listBody.data.pagination.limit, 2);
  assert.equal(Object.hasOwn(listBody.data.users[0], 'password'), false);
  assert.equal((await request(`${api.url}?limit=101`, { token: adminToken })).status, 400);
  assert.equal((await request(`${api.url}?page=0`, { token: adminToken })).status, 400);

  const meResponse = await request(`${api.url}/me`, { token: repToken });
  assert.equal(meResponse.status, 200);
  assert.equal((await meResponse.json()).data.user.id, representative.id);
  assert.equal((await request(`${api.url}/${representative.id}`, { token: adminToken })).status, 200);
  assert.equal(
    (await request(`${api.url}/not-an-object-id`, { token: adminToken })).status,
    400
  );
  assert.equal(
    (
      await request(`${api.url}/64b000000000000000000001`, {
        token: adminToken,
      })
    ).status,
    404
  );

  const createdResponse = await request(api.url, {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'New User',
      email: 'new@example.com',
      password: 'new-password',
      role: 'marketing_manager',
    },
  });
  assert.equal(createdResponse.status, 201);
  const createdBody = await createdResponse.json();
  assert.equal(createdBody.data.user.role, 'marketing_manager');
  assert.equal(Object.hasOwn(createdBody.data.user, 'password'), false);
  assert.equal(
    (
      await request(api.url, {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Duplicate User',
          email: 'sales@example.com',
          password: 'new-password',
          role: 'sales_representative',
        },
      })
    ).status,
    409
  );
  assert.equal(
    (
      await request(api.url, {
        method: 'POST',
        token: adminToken,
        body: {
          name: 'Invalid Role',
          email: 'invalid@example.com',
          password: 'new-password',
          role: 'Admin',
        },
      })
    ).status,
    400
  );
  const putDuplicateEmail = await request(`${api.url}/${representative.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { email: 'admin@example.com' },
  });
  assert.equal(putDuplicateEmail.status, 409);
  assert.equal((await putDuplicateEmail.json()).message, 'Email already exists');
  assert.equal(
    (
      await request(`${api.url}/${representative.id}`, {
        token: repToken,
      })
    ).status,
    403
  );

  const selfDemotion = await request(`${api.url}/${admin.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { role: 'sales_manager' },
  });
  assert.equal(selfDemotion.status, 400);
  const selfDeactivation = await request(`${api.url}/${admin.id}/deactivate`, {
    method: 'PATCH',
    token: adminToken,
  });
  assert.equal(selfDeactivation.status, 400);
  api.setAdminCount(0);
  assert.equal(
    (
      await request(`${api.url}/${secondAdmin.id}`, {
        method: 'PUT',
        token: adminToken,
        body: { role: 'sales_manager' },
      })
    ).status,
    400
  );

  assert.equal(
    (
      await request(`${api.url}/${representative.id}`, {
        method: 'PUT',
        token: adminToken,
        body: { password: 'forbidden-password' },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request(`${api.url}/${representative.id}`, {
        method: 'PUT',
        token: adminToken,
        body: { name: 'Updated Sales User', isActive: false },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await request(`${api.url}/${representative.id}`, {
        method: 'PUT',
        token: adminToken,
        body: { isActive: true },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await request(`${api.url}/me`, {
        method: 'PATCH',
        token: adminToken,
        body: { name: 'Renamed Admin', role: 'sales_manager' },
      })
    ).status,
    400
  );
  const renameResponse = await request(`${api.url}/me`, {
    method: 'PATCH',
    token: adminToken,
    body: { name: 'Renamed Admin' },
  });
  assert.equal(renameResponse.status, 200);
  assert.equal((await renameResponse.json()).data.user.name, 'Renamed Admin');

  assert.equal(
    (
      await request(`${api.url}/me/password`, {
        method: 'PATCH',
        token: adminToken,
        body: { currentPassword: 'wrong-password', newPassword: 'updated-password' },
      })
    ).status,
    401
  );
  const passwordResponse = await request(`${api.url}/me/password`, {
    method: 'PATCH',
    token: adminToken,
    body: { currentPassword: 'admin-password', newPassword: 'updated-password' },
  });
  assert.equal(passwordResponse.status, 200);
  assert.equal(Object.hasOwn((await passwordResponse.json()).data.user, 'password'), false);
  assert.equal(await admin.comparePassword('updated-password'), true);

  const deactivateResponse = await request(`${api.url}/${representative.id}/deactivate`, {
    method: 'PATCH',
    token: adminToken,
  });
  assert.equal(deactivateResponse.status, 200);
  const inactiveTokenResponse = await request(`${api.url}/me`, { token: repToken });
  assert.equal(inactiveTokenResponse.status, 401);
  const inactiveLogin = await request(`${api.url.replace('/api/users', '/api/auth/login')}`, {
    method: 'POST',
    body: { email: 'sales@example.com', password: 'current-password' },
  });
  assert.equal(inactiveLogin.status, 401);
  assert.equal((await inactiveLogin.json()).message, 'Invalid email or password');
});
