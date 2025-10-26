const request = require('supertest');

let app;

describe('Health check endpoint', () => {
  beforeAll(() => {
    app = require('../src/app');
  });

  it('returns service status', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        success: true,
        message: 'Service is healthy',
        data: expect.objectContaining({
          status: 'ok'
        })
      })
    );
  });
});
