import { AntivirusScanner } from '../antivirus/antivirusScanner';
import { UploadValidationError, AntivirusDetectedError } from '../errors/uploadErrors';
import { TempFileManager } from '../utils/tempFileManager';
import { FileValidator } from '../validation/fileValidator';
import { StorageService } from '../storage/storageService';
import { StoredFile } from '../storage/storageAdapter';
import fs from 'fs-extra';

export interface ProcessedFileResult extends StoredFile {
  originalName: string;
  mimeType: string;
}

export class FileProcessingService {
  constructor(
    private readonly validator: FileValidator,
    private readonly storageService: StorageService,
    private readonly tempFileManager: TempFileManager,
    private readonly scanner?: AntivirusScanner
  ) {}

  async process(file: Express.Multer.File | undefined): Promise<ProcessedFileResult> {
    const validation = this.validator.validate(file);
    if (!validation.valid) {
      await this.cleanupTemp(file);
      throw new UploadValidationError(validation.error ?? 'Invalid file upload.');
    }

    if (!file) {
      throw new UploadValidationError('No file received.');
    }

    if (this.scanner) {
      const result = await this.scanner.scan(file.path);
      if (!result.clean) {
        await this.cleanupTemp(file);
        throw new AntivirusDetectedError(result.reason ?? 'File did not pass antivirus scan.');
      }
    }

    const storedFile = await this.storageService.store(file.path, {
      tempFilename: file.filename
    });

    return {
      ...storedFile,
      originalName: file.originalname,
      mimeType: file.mimetype
    };
  }

  private async cleanupTemp(file: Express.Multer.File | undefined): Promise<void> {
    if (!file) {
      return;
    }

    try {
      await this.tempFileManager.removeFileIfExists(file.path);
    } catch (error) {
      // swallow cleanup errors to avoid hiding root cause
      if (process.env.NODE_ENV !== 'test') {
        console.error('Failed to clean up temp file', error);
      }
    }
  }
}
