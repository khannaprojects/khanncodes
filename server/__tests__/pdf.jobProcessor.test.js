const createPdfJobProcessor = require('../src/jobs/pdfJobProcessor');
const { OperationError } = require('../src/services/pdf/errors');

class FakeBullJob {
  constructor(data) {
    this.data = data;
    this.updates = [];
  }

  progress(update) {
    this.updates.push(update);
  }
}

describe('PDF job processor', () => {
  it('invokes the mapped PDF service operation and reports progress', async () => {
    const job = new FakeBullJob({ operation: 'merge', payload: { documents: ['a', 'b'] } });
    const service = {
      merge: jest.fn().mockResolvedValue({ id: 'result' })
    };

    const processor = createPdfJobProcessor(service);
    const output = await processor(job);

    expect(service.merge).toHaveBeenCalledWith({ documents: ['a', 'b'], job });
    expect(output).toEqual({ id: 'result' });
    expect(job.updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ operation: 'merge', status: 'started' }),
        expect.objectContaining({ operation: 'merge', status: 'completed' })
      ])
    );
  });

  it('throws an OperationError for unsupported operations', async () => {
    const job = new FakeBullJob({ operation: 'does-not-exist' });
    const processor = createPdfJobProcessor({});

    await expect(processor(job)).rejects.toThrow(OperationError);
  });

  it('throws an OperationError when the service method is missing', async () => {
    const job = new FakeBullJob({ operation: 'merge' });
    const processor = createPdfJobProcessor({});

    await expect(processor(job)).rejects.toThrow(OperationError);
  });
});
