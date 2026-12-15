import express from 'express';
import sharp from 'sharp';

export function registerListings(app, db) {
  db.exec(`CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner INTEGER NOT NULL REFERENCES users(id),
    rented INTEGER NOT NULL DEFAULT 0,
    details TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS listing_photos (
    listing INTEGER NOT NULL REFERENCES listings(id), position INTEGER NOT NULL,
    jpeg BLOB NOT NULL, PRIMARY KEY(listing,position)
  );`);

  const select = db.prepare(`SELECT l.*, users.first, count(p.position) AS total
    FROM listings l JOIN users ON users.id=l.owner
    LEFT JOIN listing_photos p ON l.id=p.listing
    WHERE l.rented=0 OR l.owner=? GROUP BY l.id ORDER BY l.id DESC`);
  app.get('/api/listings', (req,res) => {
    res.json(select.all(req.uid ?? null).map(row => {
      const pics = Array.from({length:row.total}, (_,i)=>'/api/listings/'+row.id+'/photos/'+i);
      return {...JSON.parse(row.details), id:row.id+100, owner:row.first, mine:row.owner===req.uid,
        rented:Boolean(row.rented), shared:true, pic:pics[0], pics};
    }));
  });
  app.get('/api/listings/:id/photos/:position', (req,res) => {
    const row = db.prepare(`SELECT jpeg FROM listing_photos JOIN listings ON listings.id=listing
      WHERE listing=? AND position=? AND (rented=0 OR owner=?)`)
      .get(req.params.id,req.params.position,req.uid ?? null);
    if (!row) return res.sendStatus(404);
    res.type('jpeg').send(Buffer.from(row.jpeg));
  });

  app.post('/api/listings', express.json({limit:'10mb'}), async (req,res) => {
    if (!req.uid) return res.sendStatus(401);
    const data = req.body || {};
    const invalid = () => res.status(400).json({error:'Vérifiez les informations et les photos.'});
    const existing = data.id === undefined ? null : Number(data.id)-100;
    if (existing !== null && (!Number.isSafeInteger(existing) ||
        !db.prepare('SELECT 1 FROM listings WHERE id=? AND owner=?').get(existing,req.uid))) {
      return res.sendStatus(403);
    }
    const details = {};
    for (const key of ['title','city','area','desc','type']) {
      if (typeof data[key] !== 'string' || !data[key].trim() || data[key].length>(key==='desc'?3000:150)) return invalid();
      details[key]=data[key].trim();
    }
    for (const key of ['price','rooms']) {
      const value=Number(data[key]);
      if (!Number.isSafeInteger(value) || value<=0) return invalid();
      details[key]=value;
    }
    const {latitude,longitude}=data.coordinate || {};
    if (!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180) return invalid();
    details.coordinate={latitude,longitude};
    if (!Array.isArray(data.pics)||!data.pics.length||data.pics.length>10) return invalid();
    const photos=[];
    for (const src of data.pics) {
      if (typeof src!=='string') return invalid();
      let input;
      if (src==='assets/salon.jpg'||src==='assets/studio.jpg') input=import.meta.dirname+'/dar/'+src;
      else if (src.startsWith('data:image/jpeg;base64,')) input=Buffer.from(src.slice(23),'base64');
      else if (existing && src.startsWith('/api/listings/'+existing+'/photos/')) {
        const photo=db.prepare('SELECT jpeg FROM listing_photos WHERE listing=? AND position=?').get(existing,src.split('/').pop());
        if (!photo) return invalid();
        photos.push(photo.jpeg);
        continue;
      } else return invalid();
      try {
        const image=sharp(input,{limitInputPixels:12000000});
        if ((await image.metadata()).format!=='jpeg') return invalid();
        photos.push(await image.rotate().resize(1200,1200,{fit:'inside',withoutEnlargement:true}).jpeg().toBuffer());
      } catch {return invalid()}
    }
    const values=[JSON.stringify(details),Number(data.rented===true)];
    db.exec('BEGIN IMMEDIATE');
    try {
      const id=existing ?? db.prepare('INSERT INTO listings(details,rented,owner) VALUES(?,?,?)').run(...values,req.uid).lastInsertRowid;
      if (existing) {
        db.prepare('UPDATE listings SET details=?,rented=? WHERE id=? AND owner=?').run(...values,id,req.uid);
        db.prepare('DELETE FROM listing_photos WHERE listing=?').run(id);
      }
      const insert=db.prepare('INSERT INTO listing_photos VALUES(?,?,?)');
      photos.forEach((photo,i)=>insert.run(id,i,photo));
      db.exec('COMMIT');
      res.json({id:id+100});
    } catch(error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}
