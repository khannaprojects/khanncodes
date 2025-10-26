import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { LocalStorageAdapter } from '../../src/storage/localStorageAdapter';
import { TempFileManager } from '../../src/utils/tempFileManager';

async function createTempDirectories(prefix: string) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `${prefix}-temp-`));
  const processedDir = await fs.mkdtemp(path.join(os.tmpdir(), `${prefix}-processed-`));
  const manager = new TempFileManager(tempDir, processedDir);
  await manager.ensureDirectories();
  return { manager, tempDir, processedDir };
}

describe('LocalStorageAdapter', () => {
  it('moves files from temp to processed storage', async () => {
    const { manager, tempDir, processedDir } = await createTempDirectories('adapter');
    const adapter = new LocalStorageAdapter(manager);

    const filename = manager.generateUniqueName('example.pdf');
    const tempFilePath = manager.getTempFilePath(filename);

    await fs.writeFile(tempFilePath, 'test-content');

    const stored = await adapter.save(tempFilePath, filename);

    const processedPath = manager.getProcessedFilePath(filename);
    expect(await fs.pathExists(tempFilePath)).toBe(false);
    expect(await fs.pathExists(processedPath)).toBe(true);
    expect(stored.location).toBe(processedPath);
    expect(stored.driver).toBe('local');

    await fs.remove(tempDir);
    await fs.remove(processedDir);
  });

  it('cleans up processed files older than threshold', async () => {
    const { manager, tempDir, processedDir } = await createTempDirectories('cleanup');
    const adapter = new LocalStorageAdapter(manager);

    const filename = 'old-file.txt';
    const processedPath = manager.getProcessedFilePath(filename);
    await fs.writeFile(processedPath, 'old-file');

    const ancient = new Date('2000-01-01T00:00:00Z');
    await fs.utimes(processedPath, ancient, ancient);

    await adapter.cleanup(new Date());

    expect(await fs.pathExists(processedPath)).toBe(false);

    await fs.remove(tempDir);
    await fs.remove(processedDir);
  });
});
