import express from 'express';

const endpoint = 'https://exp.host/--/api/v2/push/';

async function expoRequest(path, body) {
  const headers = {'Content-Type':'application/json'};
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = 'Bearer ' + process.env.EXPO_ACCESS_TOKEN;
  const response = await fetch(endpoint + path, {
    method:'POST', headers, body:JSON.stringify(body), signal:AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error('Expo request failed');
  return (await response.json()).data;
}

export function registerPush(app, db, send = expoRequest) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_devices (
      session TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_jobs (
      id INTEGER PRIMARY KEY, session TEXT REFERENCES push_devices(session) ON DELETE CASCADE,
      message INTEGER REFERENCES messages(id), due INTEGER DEFAULT (unixepoch()),
      ticket TEXT, attempts INTEGER DEFAULT 0, UNIQUE(session,message)
    );
    CREATE INDEX IF NOT EXISTS push_due ON push_jobs(due);
    CREATE TRIGGER IF NOT EXISTS notify_recipient AFTER INSERT ON messages BEGIN
      INSERT INTO push_jobs(session,message)
      SELECT d.session,NEW.id FROM conversations c
      JOIN listings l ON l.id=c.listing
      JOIN sessions s ON s.uid=CASE WHEN NEW.sender=l.owner THEN c.renter ELSE l.owner END
      JOIN push_devices d ON d.session=s.token
      WHERE c.id=NEW.conversation AND s.expires>unixepoch();
    END;
  `);
  const remove = db.prepare('DELETE FROM push_devices WHERE session=?');
  app.use('/api/push', (req,res,next) => {
    if (!req.uid) return res.status(401).json({error:'Connexion requise.'});
    next();
  });
  app.get('/api/push', (req,res) => {
    res.json({enabled:!!db.prepare('SELECT 1 FROM push_devices WHERE session=?').get(req.sessionKey)});
  });
  app.post('/api/push', express.json({limit:'1kb'}), (req,res) => {
    const token = req.body?.token;
    if (token === null) remove.run(req.sessionKey);
    else {
      if (typeof token !== 'string' || !/^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{8,200}\]$/.test(token)) {
        return res.status(400).json({error:'Jeton invalide.'});
      }
      // Reassigning the phone cancels any queued alerts from its previous session.
      db.prepare('INSERT OR REPLACE INTO push_devices(session,token) VALUES(?,?)').run(req.sessionKey,token);
    }
    res.json({enabled:token !== null});
  });

  const claim = db.prepare(`UPDATE push_jobs SET due=unixepoch()+60,attempts=attempts+1
    WHERE id=(SELECT id FROM push_jobs WHERE due<=unixepoch() ORDER BY due,id LIMIT 1)
    RETURNING *`);
  const finish = db.prepare('DELETE FROM push_jobs WHERE id=?');
  const reschedule = db.prepare('UPDATE push_jobs SET due=unixepoch()+? WHERE id=?');

  async function deliver(job) {
    const device = db.prepare(`SELECT d.token,m.conversation FROM push_devices d
      JOIN sessions s ON s.token=d.session JOIN messages m ON m.id=?
      WHERE d.session=? AND s.expires>unixepoch() AND m.sent>unixepoch()-86400`)
      .get(job.message,job.session);
    if (!device) return finish.run(job.id);
    let result;
    try {
      if (job.ticket) {
        const receipts = await send('getReceipts',{ids:[job.ticket]});
        result = receipts[job.ticket];
      } else {
        [result] = await send('send',[{
          to:device.token, title:'Dar', body:'Vous avez un nouveau message.',
          channelId:'messages', sound:'default', ttl:3600,
          data:{thread:device.conversation}
        }]);
      }
    } catch {
      // A failed push must never interrupt the saved conversation.
      result = null;
    }
    if (result?.details?.error === 'DeviceNotRegistered') {
      db.prepare('DELETE FROM push_devices WHERE session=? AND token=?').run(job.session,device.token);
      return;
    }
    if (result?.status === 'ok') {
      if (job.ticket) return finish.run(job.id);
      if (result.id) {
        db.prepare('UPDATE push_jobs SET ticket=?,attempts=0,due=unixepoch()+900 WHERE id=?')
          .run(result.id,job.id);
        return;
      }
    }
    if (job.attempts >= 5) {
      console.warn('Dar notification failed after retries');
      finish.run(job.id);
    } else reschedule.run(30 * 2 ** job.attempts, job.id);
  }

  let running = false;
  return async function drain() {
    if (running) return;
    running = true;
    try {
      db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()').run();
      for (let i=0;i<50;i++) {
        const job = claim.get();
        if (!job) break;
        await deliver(job);
      }
    } finally { running=false }
  };
}
