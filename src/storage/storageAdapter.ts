export interface StoredFile {
  location: string;
  driver: 'local' | 's3';
  key?: string;
}

export interface StorageAdapter {
  save(tempFilePath: string, finalFilename: string): Promise<StoredFile>;
  delete(storedPath: string): Promise<void>;
  cleanup(olderThan: Date): Promise<void>;
}
