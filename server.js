import { registerPush } from './push.js';
import { registerMessages } from './messages.js';
import { registerListings } from './listings.js';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import express from 'express';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';

process.umask(0o077);
const db = new DatabaseSync(process.env.DAR_DATABASE || join(import.meta.dirname, 'dar-data.sqlite3'));
db.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, first TEXT, last TEXT, phone TEXT,
    email TEXT UNIQUE, salt BLOB, digest BLOB, avatar BLOB
  );
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
  CREATE TABLE IF NOT EXISTS attempts (email TEXT, at INTEGER);
  CREATE INDEX IF NOT EXISTS attempts_email ON attempts(email, at);
`);

const cookie = 'dar_session';
const week = 7 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);
const tokenKey = token => createHash('sha256').update(token).digest('hex');
const derive = promisify(scrypt);
// Match the previous server's hashlib.scrypt parameters and 64-byte output.
const digest = (password, salt) => derive(password, salt, 64, { N: 16384, r: 8, p: 1 });
const profile = db.prepare(`
  SELECT id, first, last, phone, email, avatar IS NOT NULL AS hasPhoto
  FROM users WHERE id = ?
`);

function getProfile(id) {
  const row = profile.get(id);
  return row ? { ...row, hasPhoto: Boolean(row.hasPhoto) } : null;
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use('/api', cookieParser(), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && req.get('X-Dar-Request') !== '1') {
    return res.status(403).json({ error: 'Requête invalide.' });
  }
  const token = req.cookies[cookie];
  req.sessionKey = tokenKey(typeof token === 'string' ? token : '');
  req.uid = db.prepare('SELECT uid FROM sessions WHERE token=? AND expires>?')
    .get(req.sessionKey, now())?.uid;
  next();
});

app.get('/api/me', (req, res) => res.json(req.uid ? getProfile(req.uid) : null));
app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.sessionKey);
  res.clearCookie(cookie, { path: '/' }).json({});
});

function signIn(req, res, uid) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(now(), req.sessionKey);
  db.prepare('INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)')
    .run(tokenKey(token), uid, now() + week);
  res.cookie(cookie, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: week * 1000,
    secure: !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)
  });
  res.json(getProfile(uid));
}

app.post(['/api/register', '/api/login'], express.json({ limit: '16kb' }), async (req, res) => {
  const data = req.body;
  if (!data || Array.isArray(data) || Object.values(data).some(v => typeof v !== 'string')) {
    return res.status(400).json({ error: 'Données invalides.' });
  }
  const email = (data.email || '').trim().toLowerCase();
  const password = data.password || '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || [...password].length > 256) {
    return res.status(400).json({ error: 'Adresse ou mot de passe invalide.' });
  }
  if (req.path === '/api/register') {
    const [first, last, phone] = ['first', 'last', 'phone'].map(k => (data[k] || '').trim());
    if (![first, last].every(n => n && [...n].length <= 80) ||
        !/^\+?[0-9]{8,15}$/.test(phone.replace(/[ ()-]/g, ''))) {
      return res.status(400).json({ error: 'Vérifiez votre nom et votre téléphone.' });
    }
    if ([...password].length < 10 || password !== data.confirm) {
      return res.status(400).json({ error: 'Les mots de passe doivent correspondre et contenir au moins 10 caractères.' });
    }
    const salt = randomBytes(16);
    const hash = await digest(password, salt);
    const result = db.prepare(`INSERT INTO users(first,last,phone,email,salt,digest)
      VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`).run(first,last,phone,email,salt,hash);
    if (!result.changes) return res.status(409).json({ error: 'Cette adresse est déjà utilisée.' });
    return signIn(req, res, result.lastInsertRowid);
  }

  db.prepare('DELETE FROM attempts WHERE at<?').run(now() - 600);
  if (db.prepare('SELECT count(*) AS count FROM attempts WHERE email=?').get(email).count >= 12) {
    return res.status(429).json({ error: 'Réessayez dans dix minutes.' });
  }
  db.prepare('INSERT INTO attempts(email,at) VALUES(?,?)').run(email, now());
  const user = db.prepare('SELECT id,salt,digest FROM users WHERE email=?').get(email);
  const hash = await digest(password, user?.salt || Buffer.alloc(16));
  if (!user || !timingSafeEqual(hash, user.digest)) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }
  db.prepare('DELETE FROM attempts WHERE email=?').run(email);
  signIn(req, res, user.id);
});

app.get('/api/photo', (req, res) => {
  const avatar = req.uid && db.prepare('SELECT avatar FROM users WHERE id=?').get(req.uid)?.avatar;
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
  db.prepare('UPDATE users SET avatar=? WHERE id=?').run(avatar, req.uid);
  res.json({ ok: true });
});

registerListings(app, db);
registerMessages(app, db);
const drain = registerPush(app,db);
setInterval(() => drain().catch(() => console.error("Notification queue unavailable")), 3000).unref();
app.use('/leaflet', express.static(join(import.meta.dirname,'node_modules/leaflet/dist')));
app.use(express.static(join(import.meta.dirname, 'dar')));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status >= 500) console.error(err.message);
  res.status(status).json({ error: status === 413 ? 'Fichier trop volumineux.' :
    status >= 500 ? 'Erreur du serveur.' : 'Données invalides.' });
});
app.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Dar server ready'));
