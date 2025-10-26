import pdfParse from 'pdf-parse';
import crypto from 'crypto';
import { chunkText } from '../utils/chunk';
import { estimateTokens } from '../utils/tokenizer';
import { PdfChunk, PdfExtractionResult, PageMetadata } from '../types';

export interface PdfExtractorOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

type PdfParseFn = (dataBuffer: Buffer, options?: Record<string, unknown>) => Promise<unknown>;

export class PdfExtractor {
  constructor(private readonly parseFn: PdfParseFn = pdfParse, private readonly defaultOptions: PdfExtractorOptions = { chunkSize: 180, chunkOverlap: 30 }) {}

  async extract(buffer: Buffer, options: PdfExtractorOptions = {}): Promise<PdfExtractionResult> {
    const chunkSize = options.chunkSize ?? this.defaultOptions.chunkSize ?? 180;
    const chunkOverlap = options.chunkOverlap ?? this.defaultOptions.chunkOverlap ?? Math.floor(chunkSize * 0.15);

    const pdfHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const pageTexts: string[] = [];

    await this.parseFn(buffer, {
      pagerender: async (pageData: any) => {
        const textContent = await pageData.getTextContent();
        const text = textContent.items
          .map((item: any) => {
            if (typeof item === 'string') {
              return item;
            }
            if (item.str) {
              return item.str;
            }
            return '';
          })
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        const index = typeof pageData.pageIndex === 'number' ? pageData.pageIndex : pageTexts.length;
        pageTexts[index] = text;
        return text;
      },
    });

    const pages: PageMetadata[] = [];
    const chunks: PdfChunk[] = [];

    pageTexts.forEach((text, index) => {
      const cleanedText = text ?? '';
      pages.push({
        pageNumber: index + 1,
        text: cleanedText,
        wordCount: cleanedText ? cleanedText.split(/\s+/).filter(Boolean).length : 0,
      });

      if (!cleanedText) {
        return;
      }

      const pageChunks = chunkText(cleanedText, { chunkSize, overlap: chunkOverlap });
      pageChunks.forEach((chunk, chunkIndex) => {
        const chunkId = crypto.createHash('sha1').update(`${pdfHash}:${index + 1}:${chunkIndex}:${chunk.startWord}:${chunk.endWord}`).digest('hex');
        chunks.push({
          id: chunkId,
          text: chunk.text,
          pageNumber: index + 1,
          metadata: {
            chunkIndex,
            pageNumber: index + 1,
            startWordIndex: chunk.startWord,
            endWordIndex: chunk.endWord,
            tokenEstimate: estimateTokens(chunk.text),
          },
        });
      });
    });

    return {
      pdfHash,
      pages,
      chunks,
      fullText: pageTexts.filter(Boolean).join('\n'),
    };
  }
}
