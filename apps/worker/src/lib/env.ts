import { parseEnv, workerEnvSchema } from "@repo/schemas";

export const env = parseEnv(workerEnvSchema);
