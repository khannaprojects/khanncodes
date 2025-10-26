const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { hashPassword, comparePassword, generateAccessToken } = require('../src/services/authService');
const config = require('../src/config');

describe('authService', () => {
  it('hashes passwords securely and validates comparisons', async () => {
    const password = 'Password123!';

    const hashed = await hashPassword(password);

    expect(hashed).not.toEqual(password);

    const matches = await comparePassword(password, hashed);
    expect(matches).toBe(true);
  });

  it('generates access tokens with expected payload', () => {
    const userId = new mongoose.Types.ObjectId();
    const user = {
      _id: userId,
      email: 'auth-service@example.com',
      roles: ['user'],
      accountVerified: false
    };

    const token = generateAccessToken(user);
    const decoded = jwt.verify(token, config.auth.jwt.accessSecret);

    expect(decoded.sub).toEqual(userId.toString());
    expect(decoded.email).toEqual(user.email);
    expect(decoded.roles).toEqual(user.roles);
    expect(decoded.accountVerified).toBe(false);
    expect(decoded).toHaveProperty('exp');
  });
});
