import express from 'express';

export function registerMessages(app, db) {
  db.exec(`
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
  const threads = db.prepare(`
    SELECT c.id, c.listing+100 AS listing, l.rented, json_extract(l.details,'$.title') AS title,
           u.first AS name, m.body, m.sender=? AS outgoing, m.sent
    FROM conversations c JOIN listings l ON l.id=c.listing
    JOIN users u ON u.id=CASE WHEN c.renter=? THEN l.owner ELSE c.renter END
    JOIN messages m ON m.conversation=c.id
    WHERE c.renter=? OR l.owner=? ORDER BY m.id DESC
  `);
  app.get('/api/messages', (req,res) => {
    const uid=req.uid;
    const result=new Map();
    for (const {id,listing,title,name,rented,body,outgoing,sent} of threads.iterate(uid,uid,uid,uid)) {
      if (!result.has(id)) result.set(id,{id,listing,title,name,rented,messages:[]});
      result.get(id).messages.push({body,outgoing,sent});
    }
    for (const thread of result.values()) thread.messages.reverse();
    res.json([...result.values()]);
  });
  app.post('/api/messages', express.json({limit:'24kb'}), (req,res) => {
    const {listing,thread,body}=req.body || {};
    if (typeof body!=='string' || !body.trim() || body.length>4000) {
      return res.status(400).json({error:'Message invalide.'});
    }
    const uid=req.uid;
    let id=thread;
    if (Number.isSafeInteger(thread)) {
      const allowed=db.prepare(`SELECT 1 FROM conversations c JOIN listings l ON l.id=c.listing
        WHERE c.id=? AND (c.renter=? OR l.owner=?)`).get(thread,uid,uid);
      if (!allowed) return res.sendStatus(404);
    } else if (Number.isSafeInteger(listing)) {
      // Only a renter can initiate contact. Derive the recipient from the listing.
      const home=db.prepare('SELECT owner FROM listings WHERE id=? AND rented=0').get(listing-100);
      if (!home || home.owner===uid) return res.sendStatus(403);
      db.prepare('INSERT OR IGNORE INTO conversations(listing,renter) VALUES(?,?)').run(listing-100,uid);
      id=db.prepare('SELECT id FROM conversations WHERE listing=? AND renter=?').get(listing-100,uid).id;
    } else return res.sendStatus(400);
    db.prepare('INSERT INTO messages(conversation,sender,body) VALUES(?,?,?)').run(id,uid,body.trim());
    res.status(201).json({id});
  });
}
