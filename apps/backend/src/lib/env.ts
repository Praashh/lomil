import { parseEnv, backendEnvSchema } from "@repo/schemas";

export const env = parseEnv(backendEnvSchema);
