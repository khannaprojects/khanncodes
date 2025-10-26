interface ChunkOptions {
  chunkSize?: number;
  overlap?: number;
}

export function chunkText(text: string, options: ChunkOptions = {}): { text: string; startWord: number; endWord: number }[] {
  const chunkSize = options.chunkSize ?? 180;
  const overlap = options.overlap ?? Math.floor(chunkSize * 0.1);
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: { text: string; startWord: number; endWord: number }[] = [];

  if (words.length === 0) {
    return chunks;
  }

  let index = 0;
  while (index < words.length) {
    const start = index;
    const end = Math.min(words.length, index + chunkSize);
    const chunkWords = words.slice(start, end);
    chunks.push({
      text: chunkWords.join(' '),
      startWord: start,
      endWord: end,
    });
    if (end === words.length) {
      break;
    }
    index += chunkSize - overlap;
  }

  return chunks;
}
