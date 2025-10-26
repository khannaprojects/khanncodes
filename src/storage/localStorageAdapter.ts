import { TempFileManager } from '../utils/tempFileManager';
import { StorageAdapter, StoredFile } from './storageAdapter';

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly tempFileManager: TempFileManager) {}

  async save(tempFilePath: string, finalFilename: string): Promise<StoredFile> {
    const destination = await this.tempFileManager.moveToProcessed(tempFilePath, finalFilename);
    return {
      location: destination,
      driver: 'local'
    };
  }

  async delete(storedPath: string): Promise<void> {
    await this.tempFileManager.removeFileIfExists(storedPath);
  }

  async cleanup(olderThan: Date): Promise<void> {
    await this.tempFileManager.cleanupProcessedOlderThan(olderThan);
  }
}
