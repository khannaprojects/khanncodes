const AVERAGE_CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  if (!text.trim()) {
    return 0;
  }
  return Math.ceil(text.length / AVERAGE_CHARS_PER_TOKEN);
}

export function truncateToTokenLimit(text: string, maxTokens: number): string {
  if (estimateTokens(text) <= maxTokens) {
    return text;
  }
  const approxChars = maxTokens * AVERAGE_CHARS_PER_TOKEN;
  return text.slice(0, approxChars);
}
