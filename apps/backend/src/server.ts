import "dotenv/config";
import { app } from "./app";
import { logger } from "./lib/logger";
import { env } from "./lib/env";

app.listen(env.PORT, () => {
  logger.info(`Backend running on http://localhost:${env.PORT}`);
});
