import http from 'http';
import { createApp } from './app';

const PORT = Number(process.env.PORT ?? 3000);

async function bootstrap() {
  const { app, config } = await createApp();
  const server = http.createServer(app);

  server.listen(PORT, () => {
    console.log(`Storage service listening on port ${PORT} (driver: ${config.storage.driver})`);
  });
}

void bootstrap();
