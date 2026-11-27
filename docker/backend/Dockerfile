FROM oven/bun:1.2.15 AS base
WORKDIR /app


FROM base AS deps
COPY package.json bun.lock ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/worker/package.json ./apps/worker/
COPY packages/db/package.json ./packages/db/
COPY packages/queue/package.json ./packages/queue/
COPY packages/storage/package.json ./packages/storage/
COPY packages/logger/package.json ./packages/logger/
COPY packages/schemas/package.json ./packages/schemas/
COPY tooling/typescript-config/package.json ./tooling/typescript-config/
COPY tooling/eslint-config/package.json ./tooling/eslint-config/
RUN bun install --frozen-lockfile


FROM base AS runner
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json bun.lock turbo.json ./
COPY apps/backend/ ./apps/backend/
COPY packages/db/ ./packages/db/
COPY packages/queue/ ./packages/queue/
COPY packages/storage/ ./packages/storage/
COPY packages/logger/ ./packages/logger/
COPY packages/schemas/ ./packages/schemas/
COPY tooling/ ./tooling/
COPY fixtures/ ./fixtures/

EXPOSE 3001
CMD ["bun", "run", "apps/backend/src/server.ts"]
