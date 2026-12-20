import express from 'express';

export function registerMessages(app, db) {
  if (!db.postgres) db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY, listing INTEGER NOT NULL REFERENCES listings(id),
      renter INTEGER NOT NULL REFERENCES users(id), UNIQUE(listing, renter)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY, conversation INTEGER NOT NULL REFERENCES conversations(id),
      sender INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
      sent INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS messages_thread ON messages(conversation, id);
    CREATE INDEX IF NOT EXISTS conversations_renter ON conversations(renter);
  `);
  app.use('/api/messages', (req, res, next) => {
    if (!req.uid) return res.status(401).json({error:'Connexion requise.'});
    next();
  });
  const title = db.postgres ? "l.details::jsonb->>'title'" : "json_extract(l.details,'$.title')";
  const threads = `
    SELECT c.id, c.listing+100 AS listing, l.rented, ${title} AS title,
           u.first AS name, m.body, m.sender=? AS outgoing, m.sent
    FROM conversations c JOIN listings l ON l.id=c.listing
    JOIN users u ON u.id=CASE WHEN c.renter=? THEN l.owner ELSE c.renter END
    JOIN messages m ON m.conversation=c.id
    WHERE c.renter=? OR l.owner=? ORDER BY m.id DESC
  `;
  app.get('/api/messages', async (req,res) => {
    const uid=req.uid;
    const result=new Map();
    for (const {id,listing,title,name,rented,body,outgoing,sent} of await db.all(threads,uid,uid,uid,uid)) {
      if (!result.has(id)) result.set(id,{id,listing,title,name,rented,messages:[]});
      result.get(id).messages.push({body,outgoing:Number(outgoing),sent:Number(sent)});
    }
    for (const thread of result.values()) thread.messages.reverse();
    res.json([...result.values()]);
  });
  app.post('/api/messages', express.json({limit:'24kb'}), async (req,res) => {
    const {listing,thread,body}=req.body || {};
    if (typeof body!=='string' || !body.trim() || body.includes('\0') || body.length>4000) {
      return res.status(400).json({error:'Message invalide.'});
    }
    const uid=req.uid;
    let id=thread;
    if (Number.isSafeInteger(thread) && thread>0 && thread<=2147483647) {
      const allowed=await db.get(`SELECT 1 FROM conversations c JOIN listings l ON l.id=c.listing
        WHERE c.id=? AND (c.renter=? OR l.owner=?)`,thread,uid,uid);
      if (!allowed) return res.sendStatus(404);
    } else if (Number.isSafeInteger(listing) && listing>100 && listing-100<=2147483647) {
      // Only a renter can initiate contact. Derive the recipient from the listing.
      const home=await db.get('SELECT owner FROM listings WHERE id=? AND rented=0',listing-100);
      if (!home || home.owner===uid) return res.sendStatus(403);
      await db.run('INSERT INTO conversations(listing,renter) VALUES(?,?) ON CONFLICT DO NOTHING',listing-100,uid);
      id=(await db.get('SELECT id FROM conversations WHERE listing=? AND renter=?',listing-100,uid)).id;
    } else return res.sendStatus(400);
    await db.run('INSERT INTO messages(conversation,sender,body) VALUES(?,?,?)',id,uid,body.trim());
    res.status(201).json({id});
  });
}
