import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

export type StorageDriver = 'local' | 's3';

export interface CleanupConfig {
  enabled: boolean;
  schedule: string;
  tempRetentionHours: number;
  processedRetentionHours: number;
}

export interface S3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle: boolean;
  basePath?: string;
}

export interface StorageConfig {
  driver: StorageDriver;
  maxFileSizeBytes: number;
  allowedMimeTypes: string[];
  tempDir: string;
  processedDir: string;
  antivirusEnabled: boolean;
  cleanup: CleanupConfig;
  s3: S3Config;
}

export interface AppConfig {
  storage: StorageConfig;
}

export type ConfigOverrides = Partial<{
  storage: Partial<StorageConfig> & { s3?: Partial<S3Config>; cleanup?: Partial<CleanupConfig>; };
}>;

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) {
    return defaultValue;
  }
  const normalized = value.trim().toLowerCase();
  return ['true', '1', 'yes', 'on'].includes(normalized);
}

function parseNumber(value: string | undefined, defaultValue: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

function parseMimeTypes(value: string | undefined, defaults: string[]): string[] {
  if (!value) {
    return defaults;
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function loadConfig(overrides: ConfigOverrides = {}): AppConfig {
  const rootTempDir = process.env.TEMP_DIR ?? path.join(process.cwd(), 'storage', 'temp');
  const rootProcessedDir = process.env.PROCESSED_DIR ?? path.join(process.cwd(), 'storage', 'processed');
  const maxUploadSizeMb = parseNumber(process.env.MAX_UPLOAD_SIZE_MB, 10);

  const driverEnv = (process.env.STORAGE_DRIVER ?? '').toLowerCase();
  const driver: StorageDriver = driverEnv === 's3' ? 's3' : 'local';

  const defaults: AppConfig = {
    storage: {
      driver,
      maxFileSizeBytes: maxUploadSizeMb * 1024 * 1024,
      allowedMimeTypes: parseMimeTypes(process.env.ALLOWED_MIME_TYPES, [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp'
      ]),
      tempDir: rootTempDir,
      processedDir: rootProcessedDir,
      antivirusEnabled: parseBool(process.env.ENABLE_ANTIVIRUS, false),
      cleanup: {
        enabled: parseBool(process.env.CLEANUP_ENABLED, true),
        schedule: process.env.CLEANUP_SCHEDULE ?? '0 * * * *',
        tempRetentionHours: parseNumber(process.env.TEMP_RETENTION_HOURS, 24),
        processedRetentionHours: parseNumber(process.env.PROCESSED_RETENTION_HOURS, 24 * 7)
      },
      s3: {
        bucket: process.env.S3_BUCKET ?? '',
        region: process.env.S3_REGION ?? 'us-east-1',
        endpoint: process.env.S3_ENDPOINT ?? undefined,
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? undefined,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? undefined,
        forcePathStyle: parseBool(process.env.S3_FORCE_PATH_STYLE, false),
        basePath: process.env.S3_BASE_PATH ?? undefined
      }
    }
  };

  return mergeConfig(defaults, overrides);
}

function mergeConfig(base: AppConfig, overrides: ConfigOverrides): AppConfig {
  if (!overrides.storage) {
    return base;
  }

  const merged: AppConfig = {
    storage: {
      ...base.storage,
      ...overrides.storage,
      cleanup: {
        ...base.storage.cleanup,
        ...overrides.storage?.cleanup
      },
      s3: {
        ...base.storage.s3,
        ...overrides.storage?.s3
      }
    }
  };

  return merged;
}
