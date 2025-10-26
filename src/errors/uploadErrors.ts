export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadValidationError';
  }
}

export class AntivirusDetectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AntivirusDetectedError';
  }
}
