const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const config = require('../src/config');

const createUserPayload = (overrides = {}) => {
  const uniqueId = Math.random().toString(16).slice(2);

  return {
    email: `user-${uniqueId}@example.com`,
    password: 'Password123!',
    name: 'Test User',
    ...overrides
  };
};

const getCookieFromResponse = (cookies, name) => {
  if (!Array.isArray(cookies)) {
    return undefined;
  }

  return cookies.find((cookie) => cookie.startsWith(`${name}=`));
};

const extractCookieValue = (cookie) => {
  if (!cookie) {
    return undefined;
  }

  const [value] = cookie.split(';');
  const [, token] = value.split('=');
  return token;
};

describe('Auth integration flows', () => {
  let mongoServer;
  const refreshCookieName = config.auth.refreshToken.cookieName;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
  });

  it('allows a user to sign up and receives tokens', async () => {
    const payload = createUserPayload();

    const response = await request(app).post('/api/auth/signup').send(payload);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Signup successful');
    expect(response.body.data.user).toEqual(
      expect.objectContaining({
        email: payload.email.toLowerCase(),
        name: payload.name
      })
    );
    expect(response.body.data.user).not.toHaveProperty('password');
    expect(response.body.data.accessToken).toEqual(expect.any(String));

    const cookies = response.headers['set-cookie'];
    const refreshCookie = getCookieFromResponse(cookies, refreshCookieName);
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain('HttpOnly');
  });

  it('allows an existing user to log in', async () => {
    const payload = createUserPayload();
    await request(app).post('/api/auth/signup').send(payload);

    const response = await request(app).post('/api/auth/login').send({
      email: payload.email,
      password: payload.password
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toEqual(expect.any(String));

    const refreshCookie = getCookieFromResponse(response.headers['set-cookie'], refreshCookieName);
    expect(refreshCookie).toBeDefined();
  });

  it('rejects invalid login attempts', async () => {
    const payload = createUserPayload();
    await request(app).post('/api/auth/signup').send(payload);

    const response = await request(app).post('/api/auth/login').send({
      email: payload.email,
      password: 'WrongPassword123'
    });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe('Invalid credentials');
  });

  it('rotates refresh tokens on refresh requests', async () => {
    const payload = createUserPayload();
    const signupResponse = await request(app).post('/api/auth/signup').send(payload);

    const cookies = signupResponse.headers['set-cookie'];
    const refreshCookie = getCookieFromResponse(cookies, refreshCookieName);
    const originalToken = extractCookieValue(refreshCookie);

    const refreshResponse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', refreshCookie)
      .send();

    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body.success).toBe(true);
    expect(refreshResponse.body.data.accessToken).toEqual(expect.any(String));

    const rotatedCookie = getCookieFromResponse(refreshResponse.headers['set-cookie'], refreshCookieName);
    expect(rotatedCookie).toBeDefined();

    const rotatedToken = extractCookieValue(rotatedCookie);
    expect(rotatedToken).toBeDefined();
    expect(rotatedToken).not.toEqual(originalToken);
  });

  it('clears refresh token cookies on logout', async () => {
    const payload = createUserPayload();
    const signupResponse = await request(app).post('/api/auth/signup').send(payload);
    const refreshCookie = getCookieFromResponse(signupResponse.headers['set-cookie'], refreshCookieName);

    const logoutResponse = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', refreshCookie)
      .send();

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body.success).toBe(true);

    const clearedCookie = getCookieFromResponse(logoutResponse.headers['set-cookie'], refreshCookieName);
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toContain('Max-Age=0');
  });

  it('protects routes using access tokens', async () => {
    const payload = createUserPayload();

    await request(app).post('/api/auth/signup').send(payload);
    const loginResponse = await request(app).post('/api/auth/login').send({
      email: payload.email,
      password: payload.password
    });

    const accessToken = loginResponse.body.data.accessToken;

    const protectedResponse = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(protectedResponse.status).toBe(200);
    expect(protectedResponse.body.success).toBe(true);
    expect(protectedResponse.body.data.user.email).toBe(payload.email.toLowerCase());

    const unauthorizedResponse = await request(app).get('/api/protected');
    expect(unauthorizedResponse.status).toBe(401);
    expect(unauthorizedResponse.body.success).toBe(false);
  });
});
