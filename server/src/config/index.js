const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  CORS_ORIGIN_WHITELIST: z.string().optional().default(''),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
  REQUEST_BODY_LIMIT: z.string().optional().default('1mb')
}).passthrough();

const validation = EnvSchema.safeParse(process.env);

if (!validation.success) {
  const formatted = validation.error.format();
  console.error('❌ Invalid environment configuration:', formatted);
  process.exit(1);
}

const env = validation.data;

const corsWhitelist = env.CORS_ORIGIN_WHITELIST
  ? env.CORS_ORIGIN_WHITELIST.split(',').map((origin) => origin.trim()).filter(Boolean)
  : [];

module.exports = {
  nodeEnv: env.NODE_ENV,
  host: env.HOST,
  port: env.PORT,
  logLevel: env.LOG_LEVEL,
  mongo: {
    uri: env.MONGODB_URI
  },
  redis: {
    url: env.REDIS_URL
  },
  cors: {
    whitelist: corsWhitelist
  },
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX_REQUESTS
  },
  requestBodyLimit: env.REQUEST_BODY_LIMIT,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test'
};
