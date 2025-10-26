import cron, { ScheduledTask } from 'node-cron';
import { AppConfig } from '../config/config';
import { StorageService } from '../storage/storageService';
import { TempFileManager } from '../utils/tempFileManager';
import { performCleanup } from './cleanupJob';

export interface CleanupSchedulerOptions {
  autoStart?: boolean;
}

export class CleanupScheduler {
  private task: ScheduledTask | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly tempFileManager: TempFileManager,
    private readonly storageService: StorageService
  ) {}

  start(options: CleanupSchedulerOptions = {}): void {
    if (this.task) {
      return;
    }

    if (!this.config.storage.cleanup.enabled) {
      return;
    }

    const schedule = this.config.storage.cleanup.schedule || '0 * * * *';

    this.task = cron.schedule(
      schedule,
      () => {
        void performCleanup({
          config: this.config,
          tempFileManager: this.tempFileManager,
          storageService: this.storageService
        });
      },
      { scheduled: options.autoStart ?? true }
    );
  }

  stop(): void {
    if (this.task) {
      this.task.stop();
      this.task = null;
    }
  }
}
