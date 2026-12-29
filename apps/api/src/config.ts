import path from 'node:path'

const env = process.env
const production = env.NODE_ENV === 'production'
// This runs compiled, from apps/api/dist/src.
const root = path.resolve(import.meta.dirname, '../..')

export const config = {
  production,
  port: Number(env.PORT) || 4000,
  databaseUrl: env.DATABASE_URL || null,
  /** Folder for the embedded database; 'memory' keeps it in RAM (tests). */
  embeddedDir: env.PGLITE_DIR || path.join(root, '.data/pg'),
  demo: env.DEMO_MODE ? env.DEMO_MODE === 'true' : !production,
  /** The public origin, when it differs from the Host header the API sees. */
  origin: env.PUBLIC_ORIGIN || null,
  migrationsDir: path.join(root, 'src/db/migrations'),
  webDir: path.resolve(root, '../web/dist'),
  sessionDays: 30,
}
// The embedded database is only used in production when asked for by name, as scripts/share.sh does.
if (production && !config.databaseUrl && !env.PGLITE_DIR) throw new Error('DATABASE_URL is required in production')
