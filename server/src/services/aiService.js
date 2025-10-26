class AIService {
  async summarize({ text, maxSentences = 3, job } = {}) {
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Text is required for summarization');
    }

    const normalized = text.replace(/\s+/g, ' ').trim();
    const sentences = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);

    const safeMaxSentences = Number.isInteger(maxSentences) && maxSentences > 0 ? maxSentences : 3;
    const limit = Math.min(Math.max(safeMaxSentences, 1), sentences.length || 1);

    const selected = sentences.slice(0, limit);
    const summary = selected.join(' ');

    if (job && typeof job.progress === 'function') {
      await job.progress({
        stage: 'summarizing',
        processed: selected.length,
        total: sentences.length || selected.length,
        status: 'in-progress'
      });
    }

    return {
      summary,
      totalSentences: sentences.length,
      usedSentences: selected.length
    };
  }
}

module.exports = new AIService();
module.exports.AIService = AIService;
