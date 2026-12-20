import {sqlite} from '../database.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {once} from 'node:events';
import express from 'express';
import {registerMessages} from '../messages.js';

test('each renter has a private thread with the owner of the same home', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY, first TEXT);
    CREATE TABLE listings(id INTEGER PRIMARY KEY, owner INTEGER, rented INTEGER, details TEXT);
    INSERT INTO users VALUES(1,'Owner'),(2,'Renter'),(3,'Other renter');
    INSERT INTO listings VALUES(1,1,0,'{"title":"Agdal"}');
  `);
  const app = express();
  // Isolate the route's authorization logic from the session middleware.
  app.use((req,res,next) => {req.uid = Number(req.get('Test-User')); next()});
  registerMessages(app,sqlite(db));
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const send = (user,data) => fetch('http://127.0.0.1:'+server.address().port+'/api/messages',{
    method:data?'POST':'GET', headers:{'Content-Type':'application/json','Test-User':String(user)},
    body:JSON.stringify(data)
  });
  const inbox = async user => (await send(user)).json();
  assert.equal((await send(0)).status,401);
  assert.equal((await send(1,{listing:101,body:'self'})).status,403);
  const {id} = await (await send(2,{listing:101,body:'Visit?'})).json();
  assert.ok(id);
  assert.equal((await send(1,{thread:id,body:'Saturday'})).status,201);
  assert.equal((await send(3,{thread:id,body:'intrusion'})).status,404);
  await send(3,{listing:101,body:'Available?'});
  assert.equal((await inbox(1)).length,2);
  assert.deepEqual((await inbox(2))[0].messages.map(m=>m.body),['Visit?','Saturday']);
  assert.deepEqual((await inbox(3))[0].messages.map(m=>m.body),['Available?']);
  db.exec('UPDATE listings SET rented=1');
  assert.equal((await send(3,{listing:101,body:'New inquiry'})).status,403);
  assert.equal((await inbox(2))[0].messages.length,2);
});
