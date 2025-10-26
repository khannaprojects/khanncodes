import express from 'express';
import { createAiRouter, AiRouteDependencies } from './routes/aiRoutes';

export function createApp(dependencies: AiRouteDependencies) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/ai', createAiRouter(dependencies));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
