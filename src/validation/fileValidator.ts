import { StorageConfig } from '../config/config';

export interface UploadedFileLike {
  mimetype: string;
  size: number;
  originalname: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export class FileValidator {
  constructor(private readonly config: StorageConfig) {}

  validate(file: UploadedFileLike | undefined): ValidationResult {
    if (!file) {
      return { valid: false, error: 'File is required.' };
    }

    if (!this.config.allowedMimeTypes.includes(file.mimetype)) {
      return { valid: false, error: `Unsupported MIME type: ${file.mimetype}` };
    }

    if (file.size > this.config.maxFileSizeBytes) {
      return { valid: false, error: 'File exceeds maximum allowed size.' };
    }

    return { valid: true };
  }
}
