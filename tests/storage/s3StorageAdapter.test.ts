import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { S3StorageAdapter } from '../../src/storage/s3StorageAdapter';

class MockS3Client extends S3Client {
  public sent: any[] = [];
  public listResponse: Record<string, unknown> | undefined;

  constructor() {
    super({ region: 'us-east-1' });
  }

  async send(command: any): Promise<any> {
    this.sent.push(command);
    if (command instanceof ListObjectsV2Command) {
      return this.listResponse ?? { Contents: [] };
    }
    return {};
  }
}

describe('S3StorageAdapter', () => {
  it('uploads file to S3 and removes the temp file', async () => {
    const client = new MockS3Client();
    const adapter = new S3StorageAdapter(client, 'test-bucket', 'uploads');

    const filename = 'file.pdf';
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 's3-adapter-'));
    const tempPath = path.join(tempDir, filename);
    await fs.writeFile(tempPath, 's3-content');

    const stored = await adapter.save(tempPath, filename);

    expect(stored.driver).toBe('s3');
    expect(stored.key).toBe('uploads/file.pdf');
    expect(stored.location).toBe('s3://test-bucket/uploads/file.pdf');
    expect(await fs.pathExists(tempPath)).toBe(false);

    const putCommand = client.sent[0] as PutObjectCommand;
    expect(putCommand.input.Bucket).toBe('test-bucket');
    expect(putCommand.input.Key).toBe('uploads/file.pdf');

    await fs.remove(tempDir);
  });

  it('deletes objects older than the retention threshold', async () => {
    const client = new MockS3Client();
    client.listResponse = {
      Contents: [
        { Key: 'uploads/keep.pdf', LastModified: new Date() },
        { Key: 'uploads/remove.pdf', LastModified: new Date('2000-01-01T00:00:00Z') }
      ],
      IsTruncated: false
    };

    const adapter = new S3StorageAdapter(client, 'test-bucket', 'uploads');

    await adapter.cleanup(new Date());

    const deleteCommand = client.sent.find((cmd) => cmd instanceof DeleteObjectsCommand) as DeleteObjectsCommand;
    expect(deleteCommand).toBeDefined();
    expect(deleteCommand.input.Delete?.Objects).toEqual([{ Key: 'uploads/remove.pdf' }]);
  });
});
