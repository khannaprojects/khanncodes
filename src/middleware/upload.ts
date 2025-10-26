import type { Request } from 'express';
import multer from 'multer';
import { AppConfig } from '../config/config';
import { TempFileManager } from '../utils/tempFileManager';

export interface UploadRequest extends Request {
  fileValidationError?: string;
}

export function createUploadMiddleware(config: AppConfig, tempFileManager: TempFileManager) {
  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, tempFileManager.getTempDir());
    },
    filename(_req, file, cb) {
      const uniqueName = tempFileManager.generateUniqueName(file.originalname);
      cb(null, uniqueName);
    }
  });

  const allowedMimeTypes = new Set(config.storage.allowedMimeTypes);

  return multer({
    storage,
    limits: {
      fileSize: config.storage.maxFileSizeBytes
    },
    fileFilter(req, file, cb) {
      if (!allowedMimeTypes.has(file.mimetype)) {
        (req as UploadRequest).fileValidationError = `Unsupported MIME type: ${file.mimetype}`;
        return cb(null, false);
      }
      cb(null, true);
    }
  });
}
