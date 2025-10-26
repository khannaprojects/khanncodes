import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';

import { healthHandler } from '@/routes/health';

dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 4000);
const apiPrefix = process.env.API_PREFIX ?? '/api';

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL ?? '*',
  }),
);
app.use(express.json());

app.get('/health', healthHandler);

app.get(`${apiPrefix}/config`, (_req, res) => {
  res.json({
    mongoUri: process.env.MONGO_URI,
    redisUrl: process.env.REDIS_URL,
    rateLimit: {
      windowMs: process.env.RATE_LIMIT_WINDOW,
      max: process.env.RATE_LIMIT_MAX,
    },
  });
});

app.listen(port, () => {
  console.log(`🚀 Server ready on http://localhost:${port}`);
});
