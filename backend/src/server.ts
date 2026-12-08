import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';

const server = http.createServer(app);

server.listen(env.port, () => {
  console.log(
    `[FindIt AI] Backend server listening on port ${env.port} (${env.nodeEnv} mode)`
  );
});

function shutdown(signal: string): void {
  console.log(`[FindIt AI] Received ${signal}. Shutting down gracefully...`);
  server.close((err) => {
    if (err) {
      console.error('[FindIt AI] Error during server shutdown:', err);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
