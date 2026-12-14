import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

const backendDir = fileURLToPath(new URL('.', import.meta.url));

loadDotenv({
  path: [path.join(backendDir, '.env.migrations'), path.join(backendDir, '.env')],
  quiet: true,
});

const databaseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL is required to run drizzle-kit. Copy backend/.env.example to backend/.env.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
  strict: true,
  verbose: true,
});
