import { createApp } from './app.js';
import { config } from './config.js';
import { closePool } from './db.js';
import { logger } from './lib/logger.js';

const server = createApp().listen(config.port, config.host, () => {
  logger.info(`CoffeePOS API chạy tại http://localhost:${config.port}`);
});

async function shutdown() {
  server.close();
  await closePool();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
