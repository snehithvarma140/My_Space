import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { initSchema, schemaSql } from './schema.ts';
import { seedTracksAndSyllabus } from './syllabusSeed.ts';
import { bootstrapNewUser } from '../services/userBootstrap.ts';

type SqlValue = string | number | boolean | null | undefined;

function normalizeParams(params: SqlValue[]): Array<string | number | null> {
  return params.map((value) => (typeof value === 'boolean' ? Number(value) : value ?? null));
}

export interface Database {
  prepare(sql: string): {
    get<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]): Promise<T | undefined>;
    all<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]): Promise<T[]>;
    run(...params: SqlValue[]): Promise<{ changes: number }>;
  };
  exec(sql: string): Promise<void>;
  transaction<T>(callback: (database: Database) => Promise<T>): Promise<T>;
}

export function toPostgresSql(sql: string): string {
  const ignoreConflicts = /^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql);
  let parameter = 0;
  let inSingleQuote = false;
  let converted = '';

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    if (character === "'" && sql[index + 1] === "'" && inSingleQuote) {
      converted += "''";
      index += 1;
    } else if (character === "'") {
      inSingleQuote = !inSingleQuote;
      converted += character;
    } else if (character === '?' && !inSingleQuote) {
      parameter += 1;
      converted += `$${parameter}`;
    } else {
      converted += character;
    }
  }

  converted = converted
    .replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO')
    .replace(/datetime\('now'\)/gi, 'NOW()::text');
  if (ignoreConflicts && !/\bON\s+CONFLICT\b/i.test(converted)) {
    converted = `${converted.trim().replace(/;\s*$/, '')} ON CONFLICT DO NOTHING`;
  }
  return converted;
}

type QueryExecutor = (sql: string, params?: SqlValue[]) => Promise<QueryResult<QueryResultRow>>;

function createPostgresDatabase(query: QueryExecutor, beginTransaction?: () => Promise<PoolClient>): Database {
  return {
    prepare(sql) {
      const statement = toPostgresSql(sql);
      return {
        async get<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]) {
          const result = await query(statement.replace(/;\s*$/, ''), normalizeParams(params));
          return result.rows[0] as T | undefined;
        },
        async all<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]) {
          const result = await query(statement.replace(/;\s*$/, ''), normalizeParams(params));
          return result.rows as T[];
        },
        async run(...params: SqlValue[]) {
          const result = await query(statement.replace(/;\s*$/, ''), normalizeParams(params));
          return { changes: result.rowCount ?? 0 };
        },
      };
    },
    async exec(sql) {
      await query(toPostgresSql(sql));
    },
    async transaction<T>(callback: (database: Database) => Promise<T>) {
      if (!beginTransaction) {
        throw new Error('Nested database transactions are not supported.');
      }
      const client = await beginTransaction();
      try {
        await client.query('BEGIN');
        const result = await callback(
          createPostgresDatabase((sql, params) => client.query(sql, params), async () => {
            throw new Error('Nested database transactions are not supported.');
          }),
        );
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function createSqliteDatabase(db: DatabaseSync): Database {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        async get<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]) {
          return await statement.get(...normalizeParams(params)) as T | undefined;
        },
        async all<T extends QueryResultRow = QueryResultRow>(...params: SqlValue[]) {
          return await statement.all(...normalizeParams(params)) as T[];
        },
        async run(...params: SqlValue[]) {
          const result = await statement.run(...normalizeParams(params));
          return { changes: Number(result.changes) };
        },
      };
    },
    async exec(sql) {
      await db.exec(sql);
    },
    async transaction<T>(callback: (database: Database) => Promise<T>) {
      await db.exec('BEGIN');
      try {
        const result = await callback(this);
        await db.exec('COMMIT');
        return result;
      } catch (error) {
        await db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

const postgresUrl = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
types.setTypeParser(20, Number);
let sqliteInstance: DatabaseSync | null = null;
let database: Database | null = null;
let postgresPool: Pool | null = null;
let initialization: Promise<void> | null = null;

export function getDbPath(): string {
  const sqlitePath = process.env.SQLITE_DB_PATH || './data/skillforge.db';
  return sqlitePath === ':memory:' ? ':memory:' : path.resolve(process.cwd(), sqlitePath);
}

export function getDb(): Database {
  if (database) return database;

  if (postgresUrl) {
    postgresPool = new Pool({
      connectionString: postgresUrl,
      max: 1,
      ssl: { rejectUnauthorized: true },
    });
    database = createPostgresDatabase(
      (sql, params) => postgresPool!.query(sql, params),
      async () => postgresPool!.connect(),
    );
  } else {
    const dbPath = getDbPath();
    if (process.env.VERCEL && dbPath !== ':memory:') {
      throw new Error('SUPABASE_DB_URL is required on Vercel so workspace data persists across function instances.');
    }
    if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    sqliteInstance = new DatabaseSync(dbPath);
    sqliteInstance.exec('PRAGMA journal_mode = WAL;');
    sqliteInstance.exec('PRAGMA foreign_keys = ON;');
    database = createSqliteDatabase(sqliteInstance);
  }

  return database;
}

export async function initializeDb(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      const db = getDb();
      if (postgresPool) {
        await postgresPool.query(schemaSql().replace(/datetime\('now'\)/gi, 'NOW()::text'));
      } else if (sqliteInstance) {
        initSchema(sqliteInstance);
      }
      const tracks = await db.prepare('SELECT COUNT(*) AS count FROM learning_tracks').get() as
        | { count: number }
        | undefined;
      if (Number(tracks?.count || 0) === 0) await seedTracksAndSyllabus(db);
      const profile = await db.prepare('SELECT id FROM profiles WHERE id = ?').get('skillforge-shared-workspace');
      if (!profile) {
        await db.transaction(async (transaction) => {
          await bootstrapNewUser(transaction, {
            userId: 'skillforge-shared-workspace',
            email: 'workspace@skillforge.local',
            passwordHash: 'disabled',
            fullName: 'Learner',
          });
        });
      }
    })().catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }
  await initialization;
}

export async function closeDb(): Promise<void> {
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
  }
  if (postgresPool) {
    await postgresPool.end();
    postgresPool = null;
  }
  database = null;
  initialization = null;
}
