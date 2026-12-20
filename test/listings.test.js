import {sqlite} from '../database.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {once} from 'node:events';
import express from 'express';
import {registerListings} from '../listings.js';

test('only the owner can edit, rent and relist a home and view rented photos', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, first TEXT); INSERT INTO users VALUES(1,'Owner'),(2,'Renter')");
  const app = express();
  app.use((req,res,next) => {req.uid = Number(req.get('Test-User')); next()});
  registerListings(app,sqlite(db));
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const call = (user,data,path='/api/listings') => fetch('http://127.0.0.1:'+server.address().port+path,{
    method:data?'POST':'GET', headers:{'Content-Type':'application/json','Test-User':String(user)},
    body:data ? JSON.stringify(data) : undefined
  });
  const list = async user => (await call(user)).json();
  const home = {title:'Maison',city:'Rabat',area:'Agdal',type:'Maison',desc:'Avec jardin',
    rooms:2,price:3000,coordinate:{latitude:34,longitude:-6.85},pics:['assets/salon.jpg']};
  assert.equal((await call(0,home)).status,401);
  assert.equal((await call(1,{...home,coordinate:null})).status,400);
  assert.equal((await call(1,home)).status,200);
  const [row] = await list(1);
  assert.ok(row.mine);
  assert.equal((await call(2,{...row,rented:true})).status,403);
  assert.equal((await call(1,{...row,rented:true})).status,200);
  assert.deepEqual(await list(2),[]);
  assert.equal((await call(2,null,row.pic)).status,404);
  assert.equal((await call(1,null,row.pic)).status,200);
  assert.equal((await call(1,{...row,rented:false,price:3200})).status,200);
  assert.equal((await list(2))[0].price,3200);
  assert.equal((await call(2,null,row.pic)).status,200);
});
