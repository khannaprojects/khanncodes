import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { performCleanup } from '../../src/jobs/cleanupJob';
import { AppConfig } from '../../src/config/config';
import { TempFileManager } from '../../src/utils/tempFileManager';
import { StorageService } from '../../src/storage/storageService';

describe('performCleanup', () => {
  it('removes temp and processed files older than retention thresholds', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanup-job-temp-'));
    const processedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanup-job-processed-'));

    const config: AppConfig = {
      storage: {
        driver: 'local',
        maxFileSizeBytes: 5 * 1024 * 1024,
        allowedMimeTypes: ['application/pdf'],
        tempDir,
        processedDir,
        antivirusEnabled: false,
        cleanup: {
          enabled: true,
          schedule: '* * * * *',
          tempRetentionHours: 1,
          processedRetentionHours: 1
        },
        s3: {
          bucket: '',
          region: 'us-east-1',
          forcePathStyle: false
        }
      }
    };

    const manager = new TempFileManager(tempDir, processedDir);
    await manager.ensureDirectories();

    const oldTempFile = manager.getTempFilePath('old-temp.txt');
    const oldProcessedFile = manager.getProcessedFilePath('old-processed.txt');
    await fs.writeFile(oldTempFile, 'temp');
    await fs.writeFile(oldProcessedFile, 'processed');

    const ancient = new Date('2000-01-01T00:00:00Z');
    await fs.utimes(oldTempFile, ancient, ancient);
    await fs.utimes(oldProcessedFile, ancient, ancient);

    const storageService: Pick<StorageService, 'cleanupProcessed'> = {
      cleanupProcessed: async (olderThan: Date) => manager.cleanupProcessedOlderThan(olderThan)
    };

    await performCleanup({ config, tempFileManager: manager, storageService } as unknown as {
      config: AppConfig;
      tempFileManager: TempFileManager;
      storageService: StorageService;
    });

    expect(await fs.pathExists(oldTempFile)).toBe(false);
    expect(await fs.pathExists(oldProcessedFile)).toBe(false);

    await fs.remove(tempDir);
    await fs.remove(processedDir);
  });
});
