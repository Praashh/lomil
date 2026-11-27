# @repo/schemas

Shared Zod validation schemas and TypeScript types used across the monorepo.

## Exports

- **Enums**: `documentTypeSchema`, `extractionStatusSchema`, `reviewActionSchema`, `valueStatusSchema`
- **Documents & Values**: `uploadDocumentFormSchema`, `uploadVersionFormSchema`, `reviewValueBodySchema`, `correctionFormSchema`
- **Extraction**: `extractedFieldSchema`, `llmExtractionResponseSchema`, `extractionJobDataSchema`, `toGeminiResponseJsonSchema`
- **Fixtures & Env**: `fixtureManifestSchema`, `expectedFieldsManifestSchema`, `backendEnvSchema`, `workerEnvSchema`, `parseEnv`

## Scripts

```bash
bun run check-types
```
