import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {importSQLite} from '../import-sqlite.js';
import pg from 'pg';
import {openDatabase} from '../database.js';
import {createApp} from '../server.js';

test('storage must be explicit in production', async () => {
  await assert.rejects(openDatabase({NODE_ENV:'production'}), /DATABASE_URL/);
});

test('SQLite account, saved homes, listings, messages and alerts', async t => {
  const db = await openDatabase({DAR_DATABASE:':memory:'});
  try { await checkApi(t,db) } finally { db.close() }
});

// Use a disposable database on a local test cluster. Never use DATABASE_URL here.
if (process.env.DAR_TEST_POSTGRES_URL) {
  test('PostgreSQL account, saved homes, listings, messages and alerts', t => withPostgres(db=>checkApi(t,db)));

  test('SQLite import preserves IDs and photos, excludes sessions and requires an empty destination', async t => {
    const dir=await mkdtemp(join(tmpdir(),'dar-import-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const file=join(dir,'test.sqlite3');
    const db=await openDatabase({DAR_DATABASE:file});
    try {
      await checkApi(t,db);
      await db.run('INSERT INTO favorites(uid,listing) VALUES(2,0)');
    } finally {db.close()}
    const source=new DatabaseSync(file,{readOnly:true});
    t.after(()=>source.close());
    await withPostgres(async target=>{
      const counts=await importSQLite(source,target);
      assert.deepEqual(counts,{users:2,listings:1,listing_photos:1,conversations:1,messages:1,favorites:1});
      await assert.rejects(importSQLite(source,target),/empty/);
      assert.equal((await target.get('SELECT * FROM sessions LIMIT 1')),undefined);
      assert.ok((await target.get('SELECT avatar FROM users WHERE id=1')).avatar.length);
      assert.equal((await target.get('INSERT INTO listings(owner,details) VALUES(1,?) RETURNING id','{}')).id,2);
    });
  });
}

async function withPostgres(work) {
  const url = new URL(process.env.DAR_TEST_POSTGRES_URL);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
  const name = 'dar_test_'+randomUUID().replaceAll('-','');
  const admin = new pg.Client({connectionString:url.toString()});
  await admin.connect();
  try {
    await admin.query('CREATE DATABASE '+name);
    url.pathname = '/'+name;
    try {
      const db = await openDatabase({DATABASE_URL:url.toString()});
      try { await work(db) } finally { await db.close() }
    } finally { await admin.query('DROP DATABASE '+name) }
  } finally { await admin.end() }
}

async function checkApi(t,db) {
  const sent=[];
  const {app,drain}=createApp(db, async (_path,messages)=>{
    sent.push(...messages);
    return [{status:'ok',id:'fake-ticket'}];
  });
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  function client() {
    let cookie='';
    return async function request(path,data,expected=200) {
      const photo = Buffer.isBuffer(data);
      const response = await fetch(base+'/api/'+path, {
        method:data?'POST':'GET',
        headers:{cookie, 'X-Dar-Request':'1','Content-Type':photo?'image/jpeg':'application/json'},
        body:photo ? data : JSON.stringify(data)
      });
      assert.equal(response.status,expected,path);
      const updated=response.headers.get('set-cookie');
      if(updated) cookie=updated.split(';')[0];
      if(response.headers.get('content-type')?.startsWith('application/json')) return response.json();
      return response.bytes();
    };
  }
  const owner=client(), renter=client(), guest=client();
  assert.deepEqual(await guest('health'),{ok:true});
  await guest('favorites',undefined,401);
  const password=randomUUID();
  const user={first:'Test',last:'User',phone:'0600000000',email:'owner@example.org',password,confirm:password};
  await owner('register',{...user,confirm:''},400);
  assert.equal((await owner('register',user)).hasPhoto,false);
  await guest('register',user,409);
  const email='renter@example.org';
  await renter('register',{...user,email});
  const photo=await readFile(new URL('../dar/assets/salon.jpg',import.meta.url));
  await owner('photo',photo);
  assert.equal((await owner('me')).hasPhoto,true);
  assert.ok((await owner('photo')).length);
  await renter('photo',undefined,404);

  const home={title:'Studio',city:'Rabat',area:'Agdal',type:'Studio',desc:'Avec jardin',
    rooms:1,price:3000,coordinate:{latitude:34,longitude:-6.85},pics:['assets/salon.jpg']};
  const {id}=await owner('listings',home);
  const [row]=await renter('listings');
  assert.equal(row.id,id);
  assert.equal(row.mine,false);
  assert.ok((await renter(row.pic.slice(5))).length);
  await renter('listings',row,403);
  await renter('favorites',{id:10,saved:true},400);
  await renter('favorites',{id:id+1,saved:true},404);
  assert.deepEqual(await renter('favorites',{id:0,saved:true}),[0]);
  await renter('favorites',{id,saved:true});
  assert.deepEqual(await renter('favorites',{id,saved:true}),[0,id]);
  assert.deepEqual(await owner('favorites'),[]);
  await renter('logout',{});
  await renter('favorites',undefined,401);
  await renter('login',{email,password});
  assert.deepEqual(await renter('favorites'),[0,id]);
  assert.deepEqual(await renter('favorites',{id:0,saved:false}),[id]);
  await owner('push',{token:'ExpoPushToken[fake-test-phone]'});
  const {id:thread}=await renter('messages',{listing:id,body:'Bonjour'},201);
  const [chat]=await owner('messages');
  assert.equal(chat.title,home.title);
  assert.equal(chat.messages[0].outgoing,0);
  assert.equal(typeof chat.messages[0].sent,'number');
  await drain();
  assert.equal(sent.length,1);
  assert.equal(sent[0].data.thread,thread);
  await owner('listings',{...row,rented:true});
  assert.deepEqual(await renter('listings'),[]);
  await renter(row.pic.slice(5),undefined,404);
  await renter('favorites',{id,saved:true},404);
  assert.deepEqual(await renter('favorites',{id,saved:false}),[]);
  await owner('logout',{});
  assert.equal(Number((await db.get('SELECT count(*) AS n FROM push_jobs')).n),0);
}
