import fs from 'fs-extra';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { StorageAdapter, StoredFile } from './storageAdapter';

function buildKey(basePath: string | undefined, filename: string): string {
  const normalizedBase = basePath ? basePath.replace(/\\/g, '/').replace(/\/+$/g, '') : '';
  const sanitizedFilename = filename.replace(/\\/g, '/').replace(/^\/+/, '');
  return normalizedBase ? `${normalizedBase}/${sanitizedFilename}` : sanitizedFilename;
}

export class S3StorageAdapter implements StorageAdapter {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly basePath?: string
  ) {}

  async save(tempFilePath: string, finalFilename: string): Promise<StoredFile> {
    if (!this.bucket) {
      throw new Error('S3 bucket is not configured.');
    }

    const body = await fs.readFile(tempFilePath);
    const key = buildKey(this.basePath, finalFilename);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body
      })
    );

    await fs.remove(tempFilePath);

    return {
      location: `s3://${this.bucket}/${key}`,
      driver: 's3',
      key
    };
  }

  async delete(storedPath: string): Promise<void> {
    if (!this.bucket) {
      throw new Error('S3 bucket is not configured.');
    }

    const key = storedPath.startsWith('s3://')
      ? storedPath.replace(`s3://${this.bucket}/`, '')
      : storedPath;

    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key
      })
    );
  }

  async cleanup(olderThan: Date): Promise<void> {
    if (!this.bucket) {
      throw new Error('S3 bucket is not configured.');
    }

    let continuationToken: string | undefined;

    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: this.basePath,
          ContinuationToken: continuationToken
        })
      );

      const objects = response.Contents ?? [];
      const objectsToDelete = objects
        .filter((item) => item.LastModified && item.LastModified < olderThan)
        .map((item) => ({ Key: item.Key! }));

      if (objectsToDelete.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: {
              Objects: objectsToDelete
            }
          })
        );
      }

      continuationToken = response.IsTruncated ? response.NextContinuationToken : undefined;
    } while (continuationToken);
  }
}
