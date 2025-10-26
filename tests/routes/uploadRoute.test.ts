import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { createApp } from '../../src/app';
import { ConfigOverrides } from '../../src/config/config';

async function setupApp(overrides?: ConfigOverrides) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'upload-route-temp-'));
  const processedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'upload-route-processed-'));

  const configOverrides: ConfigOverrides = {
    storage: {
      tempDir,
      processedDir,
      maxFileSizeBytes: 5 * 1024 * 1024,
      allowedMimeTypes: ['application/pdf', 'image/png'],
      antivirusEnabled: overrides?.storage?.antivirusEnabled ?? false,
      cleanup: {
        enabled: false,
        schedule: '* * * * *',
        tempRetentionHours: 1,
        processedRetentionHours: 1
      },
      ...overrides?.storage
    }
  };

  const context = await createApp({ configOverrides, autoStartCleanup: false });

  return { ...context, tempDir, processedDir };
}

describe('POST /upload', () => {
  it('accepts a valid PDF upload and stores it locally', async () => {
    const context = await setupApp();

    const response = await request(context.app)
      .post('/upload')
      .attach('document', Buffer.from('%PDF-1.4 example content'), { filename: 'document.pdf' });

    expect(response.status).toBe(201);
    expect(response.body.driver).toBe('local');
    expect(typeof response.body.location).toBe('string');

    const storedPath = response.body.location as string;
    expect(await fs.pathExists(storedPath)).toBe(true);
    expect(storedPath.startsWith(context.config.storage.processedDir)).toBe(true);

    context.cleanupScheduler.stop();
    await fs.remove(context.config.storage.tempDir);
    await fs.remove(context.config.storage.processedDir);
  });

  it('rejects files with unsupported MIME types', async () => {
    const context = await setupApp({
      storage: {
        allowedMimeTypes: ['application/pdf'],
        antivirusEnabled: false
      }
    });

    const response = await request(context.app)
      .post('/upload')
      .attach('document', Buffer.from('plain text content'), { filename: 'notes.txt' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/Unsupported MIME type/);

    context.cleanupScheduler.stop();
    await fs.remove(context.config.storage.tempDir);
    await fs.remove(context.config.storage.processedDir);
  });

  it('rejects files flagged by the antivirus scanner', async () => {
    const context = await setupApp({
      storage: {
        antivirusEnabled: true
      }
    });

    const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

    const response = await request(context.app)
      .post('/upload')
      .attach('document', Buffer.from(eicar, 'utf8'), { filename: 'virus.pdf' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/antivirus/i);

    context.cleanupScheduler.stop();
    await fs.remove(context.config.storage.tempDir);
    await fs.remove(context.config.storage.processedDir);
  });
});
