import { registerPush } from './push.js';
import { registerMessages } from './messages.js';
import { registerListings } from './listings.js';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { openDatabase } from './database.js';
import { promisify } from 'node:util';
import express from 'express';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';

const cookie = 'dar_session';
const week = 7 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);
const tokenKey = token => createHash('sha256').update(token).digest('hex');
const derive = promisify(scrypt);
// Match the previous server's hashlib.scrypt parameters and 64-byte output.
const digest = (password, salt) => derive(password, salt, 64, { N: 16384, r: 8, p: 1 });

export function createApp(db, sendPush) {
  async function getProfile(id) {
    const row = await db.get(`SELECT id, first, last, phone, email, avatar IS NOT NULL AS "hasPhoto"
      FROM users WHERE id=?`, id);
    return row ? { ...row, hasPhoto: Boolean(row.hasPhoto) } : null;
  }

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.get('/api/health', async (req,res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await db.get('SELECT 1 FROM users LIMIT 1');
      res.json({ok:true});
    } catch {
      res.status(503).json({ok:false});
    }
  });
  app.use('/api', cookieParser(), async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && req.get('X-Dar-Request') !== '1') {
      return res.status(403).json({ error: 'Requête invalide.' });
    }
    const token = req.cookies[cookie];
    req.sessionKey = tokenKey(typeof token === 'string' ? token : '');
    if (token) req.uid = (await db.get('SELECT uid FROM sessions WHERE token=? AND expires>?', req.sessionKey, now()))?.uid;
    next();
  });

  // Refuse unsigned uploads before Express buffers the request body.
  app.post(['/api/listings','/api/photo'], (req,res,next) =>
    req.uid ? next() : res.status(401).json({error:'Connexion requise.'}));

  app.get('/api/me', async (req, res) => res.json(req.uid ? await getProfile(req.uid) : null));
  app.post('/api/logout', async (req, res) => {
    await db.run('DELETE FROM sessions WHERE token=?',req.sessionKey);
    res.clearCookie(cookie, { path: '/' }).json({});
  });

  async function signIn(req, res, uid) {
    const token = randomBytes(32).toString('base64url');
    await db.transaction(async tx => {
      await tx.run('DELETE FROM sessions WHERE expires<=? OR token=?',now(),req.sessionKey);
      await tx.run('INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)',tokenKey(token),uid,now()+week);
    });
    res.cookie(cookie, token, {
      httpOnly: true, sameSite: 'lax', path: '/', maxAge: week * 1000,
      secure: !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)
    });
    res.json(await getProfile(uid));
  }

  app.post(['/api/register', '/api/login'], express.json({ limit: '16kb' }), async (req, res) => {
    const data = req.body;
    if (!data || Array.isArray(data) || Object.values(data).some(v => typeof v !== 'string')) {
      return res.status(400).json({ error: 'Données invalides.' });
    }
    const email = (data.email || '').trim().toLowerCase();
    const password = data.password || '';
    if (email.length > 254 || email.includes('\0') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || [...password].length > 256) {
      return res.status(400).json({ error: 'Adresse ou mot de passe invalide.' });
    }
    if (req.path === '/api/register') {
      const [first, last, phone] = ['first', 'last', 'phone'].map(k => (data[k] || '').trim());
      if (![first, last].every(n => n && !n.includes('\0') && [...n].length <= 80) ||
          !/^\+?[0-9]{8,15}$/.test(phone.replace(/[ ()-]/g, ''))) {
        return res.status(400).json({ error: 'Vérifiez votre nom et votre téléphone.' });
      }
      if ([...password].length < 10 || password !== data.confirm) {
        return res.status(400).json({ error: 'Les mots de passe doivent correspondre et contenir au moins 10 caractères.' });
      }
      const salt = randomBytes(16);
      const hash = await digest(password, salt);
      const result = await db.get(`INSERT INTO users(first,last,phone,email,salt,digest)
        VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id`,first,last,phone,email,salt,hash);
      if (!result) return res.status(409).json({ error: 'Cette adresse est déjà utilisée.' });
      return signIn(req, res, result.id);
    }

    await db.run('DELETE FROM attempts WHERE at<?',now() - 600);
    if ((await db.get('SELECT count(*) AS count FROM attempts WHERE email=?',email)).count >= 12) {
      return res.status(429).json({ error: 'Réessayez dans dix minutes.' });
    }
    await db.run('INSERT INTO attempts(email,at) VALUES(?,?)',email, now());
    const user = await db.get('SELECT id,salt,digest FROM users WHERE email=?',email);
    const hash = await digest(password, user?.salt || Buffer.alloc(16));
    if (!user || !timingSafeEqual(hash, user.digest)) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }
    await db.run('DELETE FROM attempts WHERE email=?',email);
    return signIn(req, res, user.id);
  });

  app.get('/api/photo', async (req, res) => {
    const avatar = req.uid && (await db.get('SELECT avatar FROM users WHERE id=?',req.uid))?.avatar;
    if (!avatar) return res.sendStatus(404);
    res.type('jpeg').send(Buffer.from(avatar));
  });

  app.post('/api/photo', express.raw({ type: () => true, limit: '5mb' }), async (req, res) => {
    if (!req.uid) return res.status(401).json({ error: 'Connexion requise.' });
    let avatar;
    try {
      const image = sharp(req.body, { limitInputPixels: 12000000 });
      const { format } = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(format)) throw Error('Unsupported format');
      avatar = await image.rotate().resize(480, 480, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 }).toBuffer();
    } catch {
      return res.status(400).json({ error: 'Photo invalide.' });
    }
    await db.run('UPDATE users SET avatar=? WHERE id=?',avatar, req.uid);
    res.json({ ok: true });
  });

  async function favorites(req,res) {
    const rows = await db.all('SELECT listing FROM favorites WHERE uid=? ORDER BY listing',req.uid);
    res.json(rows.map(row=>row.listing));
  }
  app.route('/api/favorites')
    .all((req,res,next) => req.uid ? next() : res.sendStatus(401))
    .get(favorites)
    .post(express.json({limit:'1kb'}),async (req,res) => {
      const {id,saved} = req.body || {};
      if (!Number.isSafeInteger(id) || id < 0 || (id > 5 && id <= 100) || id > 2147483647 || typeof saved !== 'boolean') {
        return res.sendStatus(400);
      }
      if (saved) {
        if (id > 100 && !await db.get('SELECT 1 FROM listings WHERE id=? AND rented=0',id-100)) {
          return res.sendStatus(404);
        }
        await db.run('INSERT INTO favorites(uid,listing) VALUES(?,?) ON CONFLICT DO NOTHING',req.uid,id);
      } else {
        await db.run('DELETE FROM favorites WHERE uid=? AND listing=?',req.uid,id);
      }
      return favorites(req,res);
    });

  registerListings(app, db);
  registerMessages(app, db);
  const drain = registerPush(app,db,sendPush);
  app.use('/leaflet', express.static(join(import.meta.dirname,'node_modules/leaflet/dist')));
  app.use(express.static(join(import.meta.dirname, 'dar')));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) console.error('Server request failed', err.code || 'unknown');
    res.status(status).json({ error: status === 413 ? 'Fichier trop volumineux.' :
      status >= 500 ? 'Erreur du serveur.' : 'Données invalides.' });
  });
  return {app,drain};
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  process.umask(0o077);
  const db = await openDatabase().catch(() => {
    // Connection errors can contain the database URI or credentials.
    console.error('Unable to initialize Dar storage. Check database connectivity, TLS and schema permissions.');
    process.exit(1);
  });
  const {app,drain} = createApp(db);
  // Avoid waking the database every three seconds on an idle web-only host.
  if (process.env.DAR_PUSH_WORKER !== 'off') {
    setInterval(() => drain().catch(() => console.error("Notification queue unavailable")), 3000).unref();
  }
  app.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Dar server ready'));
}
