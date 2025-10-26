import { SummarySize } from '../types/index.js';

export const SUMMARY_SYSTEM_PROMPT = 'You are an expert analyst creating clear summaries of technical PDF documents.';

export const SUMMARY_USER_PROMPTS: Record<SummarySize, string> = {
  short: 'Provide a concise summary (maximum three sentences) of the following document content:',
  medium: 'Produce a medium-length summary (up to six sentences) highlighting the primary insights and supporting details for the following document content:',
  long: 'Craft an in-depth summary covering the main themes, supporting evidence, and actionable insights for the following document content:',
};

export const CHAT_SYSTEM_PROMPT = 'You are a helpful assistant answering questions about a specific PDF document. Use only the provided context when answering.';

export function buildChatUserPrompt(question: string, context: string): string {
  return `Context:\n${context}\n\nQuestion: ${question}\n\nAnswer with grounded, factual responses.`;
}

export const QA_SYSTEM_PROMPT = 'You are an assistant that creates question and answer pairs from a PDF document to help users understand the content.';

export function buildAutoQaPrompt(content: string, count: number): string {
  return `Generate ${count} insightful question and answer pairs from the following document content. Ensure that answers are specific and grounded in the text. Present them as JSON with an array under the key \"pairs\", where each entry has \"question\" and \"answer\" fields.\n\nDocument Content:\n${content}`;
}
EOF}
cd /home/engine/project && cat <<'EOF' > src/utils/prompts.ts
import { SummarySize } from '../types';

export const SUMMARY_SYSTEM_PROMPT = 'You are an expert analyst creating clear summaries of technical PDF documents.';

export const SUMMARY_USER_PROMPTS: Record<SummarySize, string> = {
  short: 'Provide a concise summary (maximum three sentences) of the following document content:',
  medium: 'Produce a medium-length summary (up to six sentences) highlighting the primary insights and supporting details for the following document content:',
  long: 'Craft an in-depth summary covering the main themes, supporting evidence, and actionable insights for the following document content:',
};

export const CHAT_SYSTEM_PROMPT = 'You are a helpful assistant answering questions about a specific PDF document. Use only the provided context when answering.';

export function buildChatUserPrompt(question: string, context: string): string {
  return `Context:\n${context}\n\nQuestion: ${question}\n\nAnswer with grounded, factual responses.`;
}

export const QA_SYSTEM_PROMPT = 'You are an assistant that creates question and answer pairs from a PDF document to help users understand the content.';

export function buildAutoQaPrompt(content: string, count: number): string {
  return `Generate ${count} insightful question and answer pairs from the following document content. Ensure that answers are specific and grounded in the text. Present them as JSON with an array under the key "pairs", where each entry has "question" and "answer" fields.\n\nDocument Content:\n${content}`;
}
