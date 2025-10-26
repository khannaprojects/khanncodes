import { AppConfig } from '../config/config';
import { StorageService } from '../storage/storageService';
import { TempFileManager } from '../utils/tempFileManager';

export interface CleanupContext {
  config: AppConfig;
  tempFileManager: TempFileManager;
  storageService: StorageService;
}

export async function performCleanup({ config, tempFileManager, storageService }: CleanupContext, now = new Date()): Promise<void> {
  const { cleanup } = config.storage;

  if (!cleanup.enabled) {
    return;
  }

  const tempCutoff = new Date(now.getTime() - cleanup.tempRetentionHours * 60 * 60 * 1000);
  const processedCutoff = new Date(now.getTime() - cleanup.processedRetentionHours * 60 * 60 * 1000);

  await tempFileManager.cleanupTempOlderThan(tempCutoff);
  await storageService.cleanupProcessed(processedCutoff);
}
