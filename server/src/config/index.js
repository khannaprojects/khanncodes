const dotenv = require('dotenv');
const os = require('os');
const path = require('path');
const { z } = require('zod');

dotenv.config();

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
    CORS_ORIGIN_WHITELIST: z.string().optional().default(''),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
    REQUEST_BODY_LIMIT: z.string().optional().default('1mb'),
    JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    REFRESH_TOKEN_TTL_MS: z.coerce.number().int().positive().default(7 * 24 * 60 * 60 * 1000),
    REFRESH_TOKEN_COOKIE_NAME: z.string().default('refreshToken'),
    REFRESH_TOKEN_COOKIE_DOMAIN: z.string().optional().default(''),
    REFRESH_TOKEN_COOKIE_SECURE: z.string().optional().default(''),
    REFRESH_TOKEN_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    REFRESH_TOKEN_COOKIE_PATH: z.string().default('/'),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().positive().default(10),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),
    PASSWORD_RESET_TOKEN_TTL_MS: z.coerce.number().int().positive().default(60 * 60 * 1000),
    PDF_STORAGE_DIR: z.string().optional(),
    PDF_TEMP_DIR: z.string().optional(),
    LIBREOFFICE_BINARY_PATH: z.string().optional(),
    QPDF_BINARY_PATH: z.string().optional(),
    PDF_JOB_QUEUE_NAME: z.string().optional(),
    AI_JOB_QUEUE_NAME: z.string().optional()
  })
  .passthrough();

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

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();

    if (normalized === '') {
      return fallback;
    }

    if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) {
      return true;
    }

    if (['false', '0', 'no', 'n', 'off'].includes(normalized)) {
      return false;
    }
  }

  return fallback;
};

const refreshTokenCookieSecure = parseBoolean(env.REFRESH_TOKEN_COOKIE_SECURE, env.NODE_ENV === 'production');
const refreshTokenCookieDomain = env.REFRESH_TOKEN_COOKIE_DOMAIN
  ? env.REFRESH_TOKEN_COOKIE_DOMAIN.trim()
  : '';

const pdfStorageDir = env.PDF_STORAGE_DIR ? path.resolve(env.PDF_STORAGE_DIR) : path.join(os.tmpdir(), 'pdf-tools-storage');
const pdfTempDir = env.PDF_TEMP_DIR ? path.resolve(env.PDF_TEMP_DIR) : path.join(os.tmpdir(), 'pdf-tools-temp');
const libreOfficeBinaryPath = env.LIBREOFFICE_BINARY_PATH ? env.LIBREOFFICE_BINARY_PATH.trim() : '';
const qpdfBinaryPath = env.QPDF_BINARY_PATH ? env.QPDF_BINARY_PATH.trim() : '';
const pdfJobQueueName = env.PDF_JOB_QUEUE_NAME ? env.PDF_JOB_QUEUE_NAME.trim() : 'pdf-tools';
const aiJobQueueName = env.AI_JOB_QUEUE_NAME ? env.AI_JOB_QUEUE_NAME.trim() : 'ai-tasks';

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
  auth: {
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET,
      accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN
    },
    refreshToken: {
      ttlMs: env.REFRESH_TOKEN_TTL_MS,
      cookieName: env.REFRESH_TOKEN_COOKIE_NAME,
      cookieDomain: refreshTokenCookieDomain || undefined,
      cookieSecure: refreshTokenCookieSecure,
      cookieSameSite: env.REFRESH_TOKEN_COOKIE_SAME_SITE,
      cookiePath: env.REFRESH_TOKEN_COOKIE_PATH
    },
    rateLimit: {
      windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
      max: env.AUTH_RATE_LIMIT_MAX_REQUESTS
    },
    passwordReset: {
      tokenTtlMs: env.PASSWORD_RESET_TOKEN_TTL_MS
    }
  },
  pdfTools: {
    storage: {
      baseDir: pdfStorageDir,
      tempDir: pdfTempDir
    },
    libreOffice: {
      binaryPath: libreOfficeBinaryPath || undefined
    },
    qpdf: {
      binaryPath: qpdfBinaryPath || undefined
    },
    queue: {
      name: pdfJobQueueName
    }
  },
  jobs: {
    aiQueue: {
      name: aiJobQueueName
    }
  },
  requestBodyLimit: env.REQUEST_BODY_LIMIT,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test'
};
