import {DatabaseSync} from 'node:sqlite';
import {openDatabase} from './database.js';

// Static allowlist. Signing in again creates new sessions and device registrations.
const tables = [
  ['users','id,first,last,phone,email,salt,digest,avatar'],
  ['listings','id,owner,rented,details'],
  ['listing_photos','listing,position,jpeg'],
  ['conversations','id,listing,renter'],
  ['messages','id,conversation,sender,body,sent'],
  ['favorites','uid,listing']
];

export async function importSQLite(source, target) {
  if (!target.postgres) throw Error('A PostgreSQL destination is required.');
  return target.transaction(async tx => {
    const names = tables.map(([table])=>table).join(',');
    await tx.run('LOCK TABLE '+names+',sessions,attempts IN ACCESS EXCLUSIVE MODE');
    for (const table of names.split(',').concat(['sessions','attempts'])) {
      if (await tx.get('SELECT 1 FROM '+table+' LIMIT 1')) throw Error('Destination must be empty.');
    }

    const counts = {};
    for (const [table, columns] of tables) {
      const exists = source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if (!exists && table==='favorites') continue; // Added after the first SQLite release.
      const identity = columns.startsWith('id,');
      const keys = columns.split(',');
      const sql = 'INSERT INTO '+table+'('+columns+') '+(identity?'OVERRIDING SYSTEM VALUE ':'')+
        'VALUES('+keys.map(()=>'?').join(',')+')';
      counts[table] = 0;
      for (const row of source.prepare('SELECT '+columns+' FROM '+table).iterate()) {
        await tx.run(sql,...keys.map(key=>row[key]));
        counts[table]++;
      }
      if (identity) {
        const {next} = await tx.get('SELECT coalesce(max(id),0)+1 AS next FROM '+table);
        await tx.run('ALTER TABLE '+table+' ALTER COLUMN id RESTART WITH '+next);
      }
    }
    return counts;
  });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const {DAR_DATABASE,DATABASE_URL} = process.env;
  if (!DAR_DATABASE || !DATABASE_URL) {
    console.error('Specify DAR_DATABASE (existing SQLite file) and DATABASE_URL (empty PostgreSQL destination).');
    process.exitCode = 1;
  } else {
    let source, target;
    try {
      source = new DatabaseSync(DAR_DATABASE,{readOnly:true});
      source.exec('BEGIN');
      target = await openDatabase();
      console.log('Imported rows',await importSQLite(source,target));
    } catch (error) {
      console.error('Import failed. Check the SQLite file, empty destination and database permissions.',error.code || '');
      process.exitCode = 1;
    } finally {
      source?.close();
      await target?.close();
    }
  }
}
