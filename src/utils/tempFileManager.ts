import crypto from 'crypto';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';

function sanitizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-_.]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export class TempFileManager {
  constructor(private readonly tempDir: string, private readonly processedDir: string) {}

  async ensureDirectories(): Promise<void> {
    await fs.ensureDir(this.tempDir);
    await fs.ensureDir(this.processedDir);
  }

  getTempDir(): string {
    return this.tempDir;
  }

  getProcessedDir(): string {
    return this.processedDir;
  }

  generateUniqueName(originalName: string): string {
    const ext = path.extname(originalName) || '';
    const base = sanitizeName(path.basename(originalName, ext)) || 'file';
    const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '');
    const random = crypto.randomBytes(6).toString('hex');
    return `${base}-${timestamp}-${random}${ext}`;
  }

  getTempFilePath(filename: string): string {
    return path.join(this.tempDir, filename);
  }

  getProcessedFilePath(filename: string): string {
    return path.join(this.processedDir, filename);
  }

  async moveToProcessed(tempFilePath: string, filename: string): Promise<string> {
    const destination = this.getProcessedFilePath(filename);
    await fs.ensureDir(path.dirname(destination));
    await fs.move(tempFilePath, destination, { overwrite: true });
    return destination;
  }

  async removeFileIfExists(filePath: string): Promise<void> {
    try {
      await fs.remove(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  async cleanupTempOlderThan(cutoff: Date): Promise<void> {
    await this.cleanupDirectory(this.tempDir, cutoff);
  }

  async cleanupProcessedOlderThan(cutoff: Date): Promise<void> {
    await this.cleanupDirectory(this.processedDir, cutoff);
  }

  private async cleanupDirectory(dir: string, cutoff: Date): Promise<void> {
    await fs.ensureDir(dir);
    const entries = await fs.readdir(dir);

    await Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(dir, entry);
        try {
          const stats = await fs.stat(fullPath);
          if (stats.isDirectory()) {
            return;
          }
          if (stats.mtime < cutoff) {
            await fs.remove(fullPath);
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw error;
          }
        }
      })
    );
  }

  static async create(defaultTempDir?: string, defaultProcessedDir?: string): Promise<TempFileManager> {
    const tempDir = defaultTempDir ?? (await fs.mkdtemp(path.join(os.tmpdir(), 'uploads-temp-')));
    const processedDir = defaultProcessedDir ?? (await fs.mkdtemp(path.join(os.tmpdir(), 'uploads-processed-')));
    const manager = new TempFileManager(tempDir, processedDir);
    await manager.ensureDirectories();
    return manager;
  }
}
