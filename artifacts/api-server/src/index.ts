import app from "./app";
import { logger } from "./lib/logger";
import { startWsEngine } from "./lib/wsEngine";
import { startMempoolMonitor } from "./lib/mempoolMonitor";
import { startNewListingDetector } from "./lib/newListingDetector";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Start background engines (non-blocking)
  try {
    startWsEngine();
    logger.info("WebSocket price engine started");
  } catch (e) {
    logger.warn({ e }, "WebSocket engine failed to start");
  }

  try {
    startMempoolMonitor();
    logger.info("Mempool monitor started");
  } catch (e) {
    logger.warn({ e }, "Mempool monitor failed to start");
  }

  try {
    startNewListingDetector();
    logger.info("New listing detector started");
  } catch (e) {
    logger.warn({ e }, "New listing detector failed to start");
  }
});
