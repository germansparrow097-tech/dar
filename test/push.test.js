import {sqlite} from '../database.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {DatabaseSync} from 'node:sqlite';
import {once} from 'node:events';
import {registerMessages} from '../messages.js';
import {registerPush} from '../push.js';

test('push targets the recipient only, retries failures and stops on opt-out or logout', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY, first TEXT);
    CREATE TABLE listings(id INTEGER PRIMARY KEY, owner INTEGER, rented INTEGER, details TEXT);
    CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
    INSERT INTO users VALUES(1,'Owner'),(2,'Renter'),(3,'Other');
    INSERT INTO listings VALUES(1,1,0,'{"title":"Home"}');
    INSERT INTO sessions VALUES('1',1,unixepoch()+500),('2',2,unixepoch()+500),('3',3,unixepoch()+500);
  `);
  const app=express();
  app.use((req,res,next)=>{
    req.sessionKey=req.get('Test-User');
    req.uid=Number(req.sessionKey);
    next();
  });
  registerMessages(app,sqlite(db));
  const sent=[];
  const drain=registerPush(app,sqlite(db),async (path,payload)=>{
    if (path==='getReceipts') return {ticket:{status:'error',details:{error:'DeviceNotRegistered'}}};
    sent.push(payload[0]);
    if (sent.length===1) throw Error('temporary failure');
    return [{status:'ok',id:'ticket'}];
  });
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const post=(user,path,data)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
    method:'POST',headers:{'Test-User':String(user),'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  const token=i=>'ExpoPushToken[test-phone-'+i+']';
  assert.equal((await post(0,'push',{token:token(0)})).status,401);
  assert.equal((await post(1,'push',{token:'bad'})).status,400);
  for(const user of [1,2,3]) assert.ok((await post(user,'push',{token:token(user)})).ok);
  const body='Private text';
  const {id}=await (await post(2,'messages',{listing:101,body})).json();
  await drain();
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,token(1));
  assert.equal(sent[0].data.thread,id);
  assert.ok(!JSON.stringify(sent).includes(body));
  const advance=()=>db.exec('UPDATE push_jobs SET due=0');
  advance();
  await drain();
  assert.equal(sent.length,2);
  advance();
  await drain();
  assert.equal(db.prepare('SELECT count(*) AS n FROM push_devices WHERE session=?').get('1').n,0);
  await post(1,'messages',{thread:id,body});
  await drain();
  assert.equal(sent.at(-1).to,token(2));
  await post(2,'push',{token:null});
  await post(1,'messages',{thread:id,body});
  await drain();
  assert.equal(sent.length,3);
  await post(2,'push',{token:token(2)});
  await post(1,'messages',{thread:id,body});
  db.exec("DELETE FROM sessions WHERE token='2'");
  await drain();
  assert.equal(sent.length,3);
  assert.equal(db.prepare('SELECT count(*) AS n FROM push_jobs').get().n,0);
});
