import { MongoClient, Collection } from 'mongodb';
import { VectorRecord } from '../types';
import { ConfigurationError } from '../utils/errors';

export interface VectorStore {
  saveVectors(records: VectorRecord[]): Promise<void>;
  getVectors(jobId: string): Promise<VectorRecord[]>;
  hasVector(jobId: string, chunkId: string): Promise<boolean>;
  getVector(jobId: string, chunkId: string): Promise<VectorRecord | undefined>;
  clear(jobId: string): Promise<void>;
}

export class InMemoryVectorStore implements VectorStore {
  private store = new Map<string, Map<string, VectorRecord>>();

  private getJobMap(jobId: string): Map<string, VectorRecord> {
    if (!this.store.has(jobId)) {
      this.store.set(jobId, new Map());
    }
    return this.store.get(jobId)!;
  }

  async saveVectors(records: VectorRecord[]): Promise<void> {
    for (const record of records) {
      const jobMap = this.getJobMap(record.jobId);
      jobMap.set(record.chunkId, record);
    }
  }

  async getVectors(jobId: string): Promise<VectorRecord[]> {
    return Array.from(this.getJobMap(jobId).values());
  }

  async hasVector(jobId: string, chunkId: string): Promise<boolean> {
    return this.getJobMap(jobId).has(chunkId);
  }

  async getVector(jobId: string, chunkId: string): Promise<VectorRecord | undefined> {
    return this.getJobMap(jobId).get(chunkId);
  }

  async clear(jobId: string): Promise<void> {
    this.store.delete(jobId);
  }
}

export class MongoVectorStore implements VectorStore {
  private client: MongoClient | null = null;
  private collection: Collection<VectorRecord> | null = null;

  constructor(
    private readonly uri: string,
    private readonly dbName = 'ai_platform',
    private readonly collectionName = 'pdf_vectors'
  ) {}

  private async ensureCollection(): Promise<Collection<VectorRecord>> {
    if (!this.uri) {
      throw new ConfigurationError('Mongo URI missing. Set MONGO_URI environment variable.');
    }

    if (!this.client) {
      this.client = new MongoClient(this.uri);
      await this.client.connect();
      const collection = this.client.db(this.dbName).collection<VectorRecord>(this.collectionName);
      await collection.createIndex({ jobId: 1, chunkId: 1 }, { unique: true });
      this.collection = collection;
    }

    if (!this.collection) {
      throw new ConfigurationError('Mongo collection is not initialized.');
    }

    return this.collection;
  }

  async saveVectors(records: VectorRecord[]): Promise<void> {
    if (!records.length) {
      return;
    }
    const collection = await this.ensureCollection();
    const operations = records.map((record) => ({
      updateOne: {
        filter: { jobId: record.jobId, chunkId: record.chunkId },
        update: { $set: record },
        upsert: true,
      },
    }));
    await collection.bulkWrite(operations, { ordered: false });
  }

  async getVectors(jobId: string): Promise<VectorRecord[]> {
    const collection = await this.ensureCollection();
    return collection.find({ jobId }).toArray();
  }

  async hasVector(jobId: string, chunkId: string): Promise<boolean> {
    const collection = await this.ensureCollection();
    const count = await collection.countDocuments({ jobId, chunkId }, { limit: 1 });
    return count > 0;
  }

  async getVector(jobId: string, chunkId: string): Promise<VectorRecord | undefined> {
    const collection = await this.ensureCollection();
    return collection.findOne({ jobId, chunkId }) ?? undefined;
  }

  async clear(jobId: string): Promise<void> {
    const collection = await this.ensureCollection();
    await collection.deleteMany({ jobId });
  }

  async disconnect(): Promise<void> {
    await this.client?.close();
    this.client = null;
    this.collection = null;
  }
}
