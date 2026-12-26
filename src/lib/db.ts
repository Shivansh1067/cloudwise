import { randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import type { EstimateResponse, SavedScenarioRecord, WorkloadInput } from '@/lib/types';

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Database is not configured. Set DATABASE_URL to your Neon Postgres connection string in environment variables.'
    );
    this.name = 'DatabaseNotConfiguredError';
  }
}

let schemaReadyPromise: Promise<void> | null = null;

function getSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new DatabaseNotConfiguredError();
  }
  return neon(url);
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

async function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS scenarios (
          id VARCHAR(32) PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          input_json JSONB NOT NULL,
          estimate_json JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_scenarios_created_at
        ON scenarios (created_at DESC)
      `;
    })().catch((err) => {
      // Reset cached promise so a subsequent request can retry after transient errors
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function generateScenarioId(): string {
  return randomBytes(6).toString('base64url');
}

interface ScenarioRow {
  id: string;
  name: string;
  input_json: Required<WorkloadInput>;
  estimate_json: EstimateResponse;
  created_at: string | Date;
}

function mapRow(row: ScenarioRow): SavedScenarioRecord {
  return {
    id: row.id,
    name: row.name,
    input: row.input_json,
    estimate: row.estimate_json,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export async function createScenario(
  name: string,
  input: Required<WorkloadInput>,
  estimate: EstimateResponse
): Promise<SavedScenarioRecord> {
  await ensureSchema();
  const sql = getSql();
  const id = generateScenarioId();

  const rows = (await sql`
    INSERT INTO scenarios (id, name, input_json, estimate_json)
    VALUES (${id}, ${name}, ${JSON.stringify(input)}::jsonb, ${JSON.stringify(estimate)}::jsonb)
    RETURNING id, name, input_json, estimate_json, created_at
  `) as ScenarioRow[];

  return mapRow(rows[0]);
}

export async function listScenarios(limit = 50): Promise<SavedScenarioRecord[]> {
  await ensureSchema();
  const sql = getSql();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);

  const rows = (await sql`
    SELECT id, name, input_json, estimate_json, created_at
    FROM scenarios
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `) as ScenarioRow[];

  return rows.map(mapRow);
}

export async function getScenarioById(id: string): Promise<SavedScenarioRecord | null> {
  if (!id || id.length > 32) return null;
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    SELECT id, name, input_json, estimate_json, created_at
    FROM scenarios
    WHERE id = ${id}
    LIMIT 1
  `) as ScenarioRow[];

  return rows.length > 0 ? mapRow(rows[0]) : null;
}

export async function deleteScenarioById(id: string): Promise<boolean> {
  if (!id || id.length > 32) return false;
  await ensureSchema();
  const sql = getSql();

  const rows = (await sql`
    DELETE FROM scenarios
    WHERE id = ${id}
    RETURNING id
  `) as { id: string }[];

  return rows.length > 0;
}
