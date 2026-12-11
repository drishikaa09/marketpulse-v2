const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { User } = require('../models/User');
const { register, login } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { errorHandler } = require('../middleware/errorMiddleware');
const { signToken, verifyToken } = require('../utils/jwt');
const app = require('../app');

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
process.env.JWT_EXPIRES_IN = '1h';

const makeResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('registration validates input, assigns the standard role, and omits the password', async (t) => {
  const originalSave = User.prototype.save;
  let savedUser;
  User.prototype.save = async function save() {
    savedUser = this;
    return this;
  };
  t.after(() => {
    User.prototype.save = originalSave;
  });

  const res = makeResponse();
  await register(
    {
      body: {
        name: '  Test User  ',
        email: '  USER@example.com ',
        password: 'valid-password',
      },
    },
    res
  );

  assert.equal(res.statusCode, 201);
  assert.equal(savedUser.name, 'Test User');
  assert.equal(savedUser.email, 'user@example.com');
  assert.equal(savedUser.role, 'sales_representative');
  assert.equal(res.body.data.user.role, 'sales_representative');
  assert.equal(Object.hasOwn(res.body.data.user, 'password'), false);
  const tokenPayload = verifyToken(res.body.data.token);
  assert.equal(tokenPayload.sub, savedUser.id);
  assert.equal(tokenPayload.exp - tokenPayload.iat, 60 * 60);
});

test('registration rejects an assigned role and malformed requests', async () => {
  const assignedRoleResponse = makeResponse();
  await register(
    {
      body: {
        name: 'Test User',
        email: 'user@example.com',
        password: 'valid-password',
        role: 'admin',
      },
    },
    assignedRoleResponse
  );
  assert.equal(assignedRoleResponse.statusCode, 400);

  const invalidResponse = makeResponse();
  await register({ body: null }, invalidResponse);
  assert.equal(invalidResponse.statusCode, 400);
});

test('login normalizes email, verifies bcrypt passwords, and rejects invalid credentials', async (t) => {
  const originalFindOne = User.findOne;
  const password = 'valid-password';
  const user = new User({
    name: 'Test User',
    email: 'user@example.com',
  });
  user.password = await bcrypt.hash(password, 4);

  let lookup;
  User.findOne = (query) => {
    lookup = query;
    return { select: async () => user };
  };
  t.after(() => {
    User.findOne = originalFindOne;
  });

  const successResponse = makeResponse();
  await login({ body: { email: ' USER@example.com ', password } }, successResponse);
  assert.equal(successResponse.statusCode, 200);
  assert.deepEqual(lookup, { email: 'user@example.com' });
  assert.equal(Object.hasOwn(successResponse.body.data.user, 'password'), false);

  const failureResponse = makeResponse();
  await login({ body: { email: 'user@example.com', password: 'wrong-password' } }, failureResponse);
  assert.equal(failureResponse.statusCode, 401);
  assert.equal(failureResponse.body.message, 'Invalid email or password');
});

test('authentication rejects missing and invalid tokens and attaches the current user', async (t) => {
  const originalFindById = User.findById;
  const user = { id: 'user-id', role: 'sales_representative', isActive: true };
  User.findById = async (id) => (id === 'deleted-id' ? null : user);
  t.after(() => {
    User.findById = originalFindById;
  });

  const missingResponse = makeResponse();
  await authenticateToken({ headers: {} }, missingResponse, () => {
    assert.fail('Missing token must not authenticate');
  });
  assert.equal(missingResponse.statusCode, 401);

  const invalidResponse = makeResponse();
  await authenticateToken(
    { headers: { authorization: 'Bearer invalid-token' } },
    invalidResponse,
    () => assert.fail('Invalid token must not authenticate')
  );
  assert.equal(invalidResponse.statusCode, 401);

  const req = { headers: { authorization: `Bearer ${signToken(user.id)}` } };
  let nextCalled = false;
  await authenticateToken(req, makeResponse(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(req.user, user);

  const deletedUserResponse = makeResponse();
  await authenticateToken(
    { headers: { authorization: `Bearer ${signToken('deleted-id')}` } },
    deletedUserResponse,
    () => assert.fail('Deleted users must not authenticate')
  );
  assert.equal(deletedUserResponse.statusCode, 401);
});

test('GET /api/auth/me rejects missing and malformed tokens and returns the authenticated user', async (t) => {
  const originalFindById = User.findById;
  const user = new User({
    name: 'Authenticated User',
    email: 'authenticated@example.com',
    password: 'stored-password-hash',
  });
  User.findById = async (id) => (id === user.id ? user : null);

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(async () => {
    User.findById = originalFindById;
    await new Promise((resolve) => server.close(resolve));
  });

  const endpoint = `http://127.0.0.1:${server.address().port}/api/auth/me`;
  const missingTokenResponse = await fetch(endpoint);
  assert.equal(missingTokenResponse.status, 401);

  const malformedTokenResponse = await fetch(endpoint, {
    headers: { authorization: 'Bearer malformed-token' },
  });
  assert.equal(malformedTokenResponse.status, 401);

  const validTokenResponse = await fetch(endpoint, {
    headers: { authorization: `Bearer ${signToken(user.id)}` },
  });
  assert.equal(validTokenResponse.status, 200);
  const responseBody = await validTokenResponse.json();
  assert.equal(responseBody.data.user.id, user.id);
  assert.equal(responseBody.data.user.email, user.email);
  assert.equal(Object.hasOwn(responseBody.data.user, 'password'), false);
});

test('role middleware allows matching roles and denies other roles', async () => {
  assert.deepEqual(User.schema.path('role').enumValues, [
    'admin',
    'sales_manager',
    'sales_representative',
    'marketing_manager',
  ]);
  assert.equal(User.schema.path('password').options.select, false);
  assert.equal(User.schema.path('isActive').defaultValue, true);
  const overlongPassword = new User({
    name: 'Test User',
    email: 'user@example.com',
    password: 'a'.repeat(73),
  });
  await assert.rejects(
    overlongPassword.validate(),
    (error) => Boolean(error.errors.password)
  );
  assert.throws(() => authorizeRoles('Admin'), TypeError);

  let nextCalled = false;
  authorizeRoles('admin')(
    { user: { role: 'admin' } },
    makeResponse(),
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, true);

  const res = makeResponse();
  authorizeRoles('admin')({ user: { role: 'sales_representative' } }, res, () =>
    assert.fail('Role mismatch must be denied')
  );
  assert.equal(res.statusCode, 403);
});

test('duplicate-key errors return conflict without exposing server error details', () => {
  const duplicateError = new Error('duplicate key');
  duplicateError.code = 11000;
  const duplicateResponse = makeResponse();
  errorHandler(duplicateError, {}, duplicateResponse, () => {});
  assert.equal(duplicateResponse.statusCode, 409);

  const internalError = new Error('private database details');
  const internalResponse = makeResponse();
  errorHandler(internalError, {}, internalResponse, () => {});
  assert.equal(internalResponse.statusCode, 500);
  assert.equal(internalResponse.body.message, 'Internal Server Error');
});


test('CORS allows configured origins and defaults to http://localhost:5173', async (t) => {
  const originalCorsOrigins = process.env.CORS_ORIGINS;
  delete process.env.CORS_ORIGINS;

  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(async () => {
    if (originalCorsOrigins === undefined) {
      delete process.env.CORS_ORIGINS;
    } else {
      process.env.CORS_ORIGINS = originalCorsOrigins;
    }
    await new Promise((resolve) => server.close(resolve));
  });

  const healthUrl = `http://127.0.0.1:${server.address().port}/api/health`;

  const defaultAllowed = await fetch(healthUrl, {
    headers: { origin: 'http://localhost:5173' },
  });
  assert.equal(defaultAllowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const defaultBlocked = await fetch(healthUrl, {
    headers: { origin: 'https://evil.example.com' },
  });
  assert.equal(defaultBlocked.headers.get('access-control-allow-origin'), null);

  process.env.CORS_ORIGINS = 'https://app.example.com, https://admin.example.com';

  const customAllowed = await fetch(healthUrl, {
    headers: { origin: 'https://admin.example.com' },
  });
  assert.equal(customAllowed.headers.get('access-control-allow-origin'), 'https://admin.example.com');

  const customBlocked = await fetch(healthUrl, {
    headers: { origin: 'http://localhost:5173' },
  });
  assert.equal(customBlocked.headers.get('access-control-allow-origin'), null);
});
