import { PdfExtractor } from '../../src/services/pdfExtractor';

describe('PdfExtractor', () => {
  const fakeParse = jest.fn(async (_buffer: Buffer, options?: Record<string, any>) => {
    if (options && typeof options.pagerender === 'function') {
      await options.pagerender({
        pageIndex: 0,
        async getTextContent() {
          return { items: [{ str: 'First page contains information about testing strategies and architecture.' }] };
        },
      });
      await options.pagerender({
        pageIndex: 1,
        async getTextContent() {
          return { items: [{ str: 'Second page continues with additional insights and considerations for QA.' }] };
        },
      });
    }
    return { numpages: 2 };
  });

  afterEach(() => {
    fakeParse.mockClear();
  });

  it('extracts text with chunk metadata per page', async () => {
    const extractor = new PdfExtractor(fakeParse as any, { chunkSize: 8, chunkOverlap: 2 });
    const result = await extractor.extract(Buffer.from('fake pdf'));

    expect(result.pages).toHaveLength(2);
    expect(result.pages[0].wordCount).toBeGreaterThan(0);
    expect(result.chunks.length).toBeGreaterThan(2);
    expect(result.chunks[0].metadata.pageNumber).toBe(1);
    expect(result.chunks[0].metadata.chunkIndex).toBe(0);
    expect(result.chunks[0].metadata.tokenEstimate).toBeGreaterThan(0);
  });
});
