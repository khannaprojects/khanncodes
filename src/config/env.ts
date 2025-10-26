import dotenv from 'dotenv';

dotenv.config();

export const config = {
  openAIApiKey: process.env.OPENAI_API_KEY ?? '',
  chatModel: process.env.OPENAI_CHAT_MODEL ?? 'gpt-3.5-turbo',
  embeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
  maxPromptTokens: parseInt(process.env.MAX_PROMPT_TOKENS ?? '3000', 10),
  maxCompletionTokens: parseInt(process.env.MAX_COMPLETION_TOKENS ?? '500', 10),
  redisUrl: process.env.REDIS_URL,
  mongoUri: process.env.MONGO_URI,
};
