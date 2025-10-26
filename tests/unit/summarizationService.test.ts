import { SummarizationService } from '../../src/services/summarizationService';
import { JobMetadataStore } from '../../src/models/jobMetadataStore';
import { OpenAIClient, ChatCompletionPayload, ChatCompletionResult } from '../../src/clients/openaiClient';

class FakeOpenAIClient implements OpenAIClient {
  embed(): Promise<number[][]> {
    throw new Error('Not implemented in FakeOpenAIClient for this test');
  }

  async chat(payload: ChatCompletionPayload): Promise<ChatCompletionResult> {
    return {
      text: `Summary generated for: ${payload.userPrompt.slice(0, 20)}`,
    };
  }
}

describe('SummarizationService', () => {
  it('generates and caches summaries per job', async () => {
    const openai = new FakeOpenAIClient();
    const store = new JobMetadataStore();
    store.setDocument(
      'job-1',
      'hash',
      [
        { pageNumber: 1, wordCount: 10, text: 'Page text' } as any,
      ],
      'Full document content for summarization testing.',
      []
    );

    const service = new SummarizationService(openai, store);

    const first = await service.generateSummary('job-1', 'short');
    const second = await service.generateSummary('job-1', 'short');

    expect(first).toBe(second);
    expect(first).toContain('Summary generated');
  });

  it('throws when document is missing', async () => {
    const openai = new FakeOpenAIClient();
    const store = new JobMetadataStore();
    const service = new SummarizationService(openai, store);

    await expect(service.generateSummary('job-unknown', 'short')).rejects.toThrow('Job document has not been processed');
  });
});
