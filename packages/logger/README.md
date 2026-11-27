# @repo/logger

Shared Winston structured logger for apps and packages.

## Exports

- `createLogger(service, options?)` — creates a service-scoped logger (JSON in production or when `LOG_FORMAT=json`, colorized console output in development; level controlled via `LOG_LEVEL`)
- `serializeError` — converts unknown error values into plain loggable objects
- `resolveLogLevel` / `LOG_LEVELS` — log level normalization

## Scripts

```bash
bun run check-types
```
