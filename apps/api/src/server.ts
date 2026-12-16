import 'dotenv/config';
import { loadEnv } from './infrastructure/config/env.js';
import { createDatabase } from './infrastructure/database/client.js';
import { buildApp } from './presentation/app.js';

async function start(): Promise<void> {
  const env = loadEnv();
  const dbHandle = createDatabase(env.DATABASE_URL, { ssl: env.DATABASE_SSL });
  const app = await buildApp({
    env,
    db: dbHandle.db,
    checkDbHealth: dbHandle.checkHealth,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down Hueso API');
    try {
      await app.close();
      await dbHandle.close();
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    host: env.HOST,
    port: env.PORT,
  });
}

start().catch((err) => {
  console.error('Failed to start Hueso API:', err);
  process.exit(1);
});
