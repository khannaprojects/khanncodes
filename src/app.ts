import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ClamAVScanner } from './antivirus/clamAVScanner';
import { ConfigOverrides, AppConfig, loadConfig } from './config/config';
import { UploadValidationError, AntivirusDetectedError } from './errors/uploadErrors';
import { createUploadMiddleware, UploadRequest } from './middleware/upload';
import { CleanupScheduler } from './jobs/cleanupScheduler';
import { performCleanup } from './jobs/cleanupJob';
import { StorageService } from './storage/storageService';
import { FileProcessingService } from './services/fileProcessingService';
import { TempFileManager } from './utils/tempFileManager';
import { FileValidator } from './validation/fileValidator';

export interface AppOptions {
  configOverrides?: ConfigOverrides;
  autoStartCleanup?: boolean;
}

export interface AppContext {
  app: express.Express;
  config: AppConfig;
  storageService: StorageService;
  tempFileManager: TempFileManager;
  cleanupScheduler: CleanupScheduler;
}

export async function createApp(options: AppOptions = {}): Promise<AppContext> {
  const config = loadConfig(options.configOverrides);
  const tempFileManager = new TempFileManager(config.storage.tempDir, config.storage.processedDir);
  await tempFileManager.ensureDirectories();

  const storageService = new StorageService(config, tempFileManager);
  const upload = createUploadMiddleware(config, tempFileManager);
  const fileValidator = new FileValidator(config.storage);
  const scanner = config.storage.antivirusEnabled ? new ClamAVScanner() : undefined;
  const fileProcessingService = new FileProcessingService(
    fileValidator,
    storageService,
    tempFileManager,
    scanner
  );

  const app = express();

  app.post('/upload', upload.single('document'), async (req: Request, res: Response, next: NextFunction) => {
    const uploadReq = req as UploadRequest;

    if (uploadReq.fileValidationError) {
      return res.status(400).json({ error: uploadReq.fileValidationError });
    }

    try {
      const result = await fileProcessingService.process(uploadReq.file);
      res.status(201).json({
        driver: result.driver,
        location: result.location,
        key: result.key,
        originalName: result.originalName,
        mimeType: result.mimeType
      });
    } catch (error) {
      if (error instanceof UploadValidationError || error instanceof AntivirusDetectedError) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (error instanceof multer.MulterError) {
        const message = error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds maximum allowed size.' : error.message;
        return res.status(400).json({ error: message });
      }

      console.error('Unexpected error handling upload', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  const cleanupScheduler = new CleanupScheduler(config, tempFileManager, storageService);
  if (options.autoStartCleanup ?? true) {
    cleanupScheduler.start();
  }

  return {
    app,
    config,
    storageService,
    tempFileManager,
    cleanupScheduler
  };
}

export async function runInitialCleanup(context: AppContext): Promise<void> {
  await performCleanup({
    config: context.config,
    tempFileManager: context.tempFileManager,
    storageService: context.storageService
  });
}
