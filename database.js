import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import pg from 'pg';

// All SQL is static and uses ? exclusively for bound parameters.
function postgresQueries(connection) {
  function query(sql, values) {
    let index = 0;
    return connection.query(sql.replaceAll('?', () => '$'+(++index)), values);
  }
  return {
    postgres:true,
    get:async (sql,...params) => (await query(sql,params)).rows[0],
    all:async (sql,...params) => (await query(sql,params)).rows,
    run:(sql,...params) => query(sql,params)
  };
}

async function transaction(connection, queries, work) {
  await connection('BEGIN');
  try {
    const result = await work(queries);
    await connection('COMMIT');
    return result;
  } catch (error) {
    await connection('ROLLBACK');
    throw error;
  }
}

async function openPostgres(connectionString, ca, managed) {
  const url = new URL(connectionString);
  // TLS options in a URL override pg's ssl object, including its CA check.
  for (const key of ['ssl','sslmode','sslcert','sslkey','sslrootcert','uselibpqcompat']) {
    url.searchParams.delete(key);
  }
  if (!['postgres:','postgresql:'].includes(url.protocol) || !url.hostname || url.searchParams.has('host')) {
    throw Error('Use a PostgreSQL URI with an explicit hostname.');
  }
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const pool = new pg.Pool({
    connectionString:url.toString(), max:5, connectionTimeoutMillis:10000,
    ssl:local ? false : {rejectUnauthorized:true, ca:ca || undefined},
    onConnect:client => client.query('SET search_path TO dar_app; SET statement_timeout TO 30000')
  });
  pool.on('error', () => console.error('Database connection interrupted'));
  const db = {
    ...postgresQueries(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        return await transaction(sql=>client.query(sql), postgresQueries(client), work);
      } finally {client.release()}
    },
    close:() => pool.end()
  };
  try {
    if (managed) {
      await db.get('SELECT 1 FROM users LIMIT 1');
      return db;
    }
    const schema = await readFile(new URL('./postgres.sql', import.meta.url),'utf8');
    await db.transaction(async tx => {
      // Serialize schema setup during rolling restarts.
      await tx.run('SELECT pg_advisory_xact_lock(1842159101)');
      await tx.run(schema);
    });
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

export function sqlite(raw) {
  const queries = {
    get:(sql,...params) => raw.prepare(sql).get(...params),
    all:(sql,...params) => raw.prepare(sql).all(...params),
    run:(sql,...params) => raw.prepare(sql).run(...params)
  };
  // SQLite has just one connection. Keep other requests outside a transaction
  // while the owner awaits its own statements.
  let tail = Promise.resolve();
  function queue(work) {
    const result = tail.then(work);
    tail = result.catch(()=>{});
    return result;
  }
  return {
    exec:sql => raw.exec(sql),
    get:(...args) => queue(()=>queries.get(...args)),
    all:(...args) => queue(()=>queries.all(...args)),
    run:(...args) => queue(()=>queries.run(...args)),
    transaction:work => queue(()=>transaction(sql => raw.exec(sql),queries,work)),
    close:() => raw.close()
  };
}

export async function openDatabase(env=process.env) {
  if (env.DATABASE_URL) return openPostgres(env.DATABASE_URL, env.DAR_DATABASE_CA, env.DAR_SCHEMA_MANAGED === '1');
  if (env.NODE_ENV === 'production' && !env.DAR_DATABASE) {
    throw Error('Set DATABASE_URL or DAR_DATABASE for production.');
  }
  const db = sqlite(new DatabaseSync(env.DAR_DATABASE || join(import.meta.dirname, 'dar-data.sqlite3')));
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, first TEXT, last TEXT, phone TEXT,
      email TEXT UNIQUE, salt BLOB, digest BLOB, avatar BLOB
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS attempts (email TEXT, at INTEGER);
    CREATE INDEX IF NOT EXISTS attempts_email ON attempts(email, at);
    CREATE TABLE IF NOT EXISTS favorites (
      uid INTEGER REFERENCES users(id) ON DELETE CASCADE, listing INTEGER NOT NULL,
      PRIMARY KEY (uid, listing)
    );
  `);
  return db;
}
