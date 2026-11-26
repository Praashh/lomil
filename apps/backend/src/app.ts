import express from "express";
import cors from "cors";
import { documentRoutes } from "./routes/documents";
import { valueRoutes } from "./routes/values";
import { errorHandler } from "./middleware/error-handler";
import { logger } from "./lib/logger";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/documents", documentRoutes);
app.use("/values", valueRoutes);
app.use(errorHandler);

logger.info("Express app initialized");

export { app };
