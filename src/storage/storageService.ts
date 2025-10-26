import { S3Client } from '@aws-sdk/client-s3';
import { AppConfig, StorageDriver } from '../config/config';
import { TempFileManager } from '../utils/tempFileManager';
import { LocalStorageAdapter } from './localStorageAdapter';
import { S3StorageAdapter } from './s3StorageAdapter';
import { StorageAdapter, StoredFile } from './storageAdapter';

interface StoreFileOptions {
  tempFilename: string;
}

export class StorageService {
  private readonly adapter: StorageAdapter;
  private readonly driver: StorageDriver;

  constructor(
    private readonly config: AppConfig,
    private readonly tempFileManager: TempFileManager,
    adapter?: StorageAdapter
  ) {
    this.driver = config.storage.driver;
    this.adapter = adapter ?? this.createAdapter();
  }

  private createAdapter(): StorageAdapter {
    if (this.config.storage.driver === 's3') {
      const hasCredentials = Boolean(
        this.config.storage.s3.accessKeyId && this.config.storage.s3.secretAccessKey
      );
      const credentials = hasCredentials
        ? {
            accessKeyId: this.config.storage.s3.accessKeyId!,
            secretAccessKey: this.config.storage.s3.secretAccessKey!
          }
        : undefined;

      const client = new S3Client({
        region: this.config.storage.s3.region,
        endpoint: this.config.storage.s3.endpoint,
        forcePathStyle: this.config.storage.s3.forcePathStyle,
        credentials
      });

      return new S3StorageAdapter(client, this.config.storage.s3.bucket, this.config.storage.s3.basePath);
    }

    return new LocalStorageAdapter(this.tempFileManager);
  }

  getAdapter(): StorageAdapter {
    return this.adapter;
  }

  getDriver(): StorageDriver {
    return this.driver;
  }

  async store(tempFilePath: string, options: StoreFileOptions): Promise<StoredFile> {
    const finalFilename = options.tempFilename;
    return this.adapter.save(tempFilePath, finalFilename);
  }

  async delete(storedPath: string): Promise<void> {
    await this.adapter.delete(storedPath);
  }

  async cleanupProcessed(olderThan: Date): Promise<void> {
    await this.adapter.cleanup(olderThan);
  }
}
