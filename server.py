"""Run with python server.py. DAR_DATABASE overrides the private SQLite path."""
import asyncio
import hashlib
import hmac
import io
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from pathlib import Path

from aiohttp import web
from PIL import Image, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / 'dar'
DB = os.environ.get('DAR_DATABASE', ROOT / 'dar-data.sqlite3')
os.umask(0o077)
COOKIE = 'dar_session'
WEEK = 604800

def connection():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    return db

def initialize():
    with closing(connection()) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, first TEXT, last TEXT,
          phone TEXT, email TEXT UNIQUE, salt BLOB, digest BLOB, avatar BLOB);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
        CREATE TABLE IF NOT EXISTS attempts(email TEXT, at INTEGER);
        CREATE INDEX IF NOT EXISTS attempts_email ON attempts(email, at);
        """)

def token_key(value):
    return hashlib.sha256(value.encode()).hexdigest()

def user(db, request):
    return db.execute("SELECT users.* FROM sessions JOIN users ON users.id=sessions.uid WHERE token=? AND expires>?", (token_key(request.cookies.get(COOKIE,'')),time.time())).fetchone()

def profile(row):
    return {k:row[k] for k in ('id','first','last','phone','email')} | {'hasPhoto':bool(row['avatar'])}

def fail(message, status=400):
    return web.json_response({'error':message}, status=status)

def digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt,n=16384,r=8,p=1)

@web.middleware
async def guard(request, handler):
    if request.method=='POST' and request.headers.get('X-Dar-Request')!='1':
        return fail('Requête invalide.',403)
    response=await handler(request)
    if request.path.startswith('/api/'):
        response.headers['Cache-Control']='no-store'
    response.headers['X-Content-Type-Options']='nosniff'
    return response

async def api(request):
    action=request.match_info['action']
    with closing(connection()) as db:
        me=user(db,request)
        if request.method=='GET':
            if action=='me':
                return web.json_response(profile(me) if me else None)
            if action=='photo' and me and me['avatar']:
                return web.Response(body=me['avatar'],content_type='image/jpeg')
            raise web.HTTPNotFound()
        if action=='logout':
            db.execute('DELETE FROM sessions WHERE token=?',(token_key(request.cookies.get(COOKIE,'')),))
            db.commit()
            response=web.json_response({})
            response.del_cookie(COOKIE,path='/')
            return response
        if action=='photo':
            if not me:return fail('Connexion requise.',401)
            try:
                with Image.open(io.BytesIO(await request.read())) as image:
                    if image.format not in ('JPEG','PNG','WEBP') or image.width*image.height>12000000:
                        return fail('Image trop grande ou format incompatible.')
                    image.thumbnail((480,480))
                    output=io.BytesIO()
                    ImageOps.exif_transpose(image).convert('RGB').save(output,'JPEG',quality=85)
            except (OSError,ValueError,UnidentifiedImageError,Image.DecompressionBombError):
                return fail('Photo invalide.')
            db.execute('UPDATE users SET avatar=? WHERE id=?',(output.getvalue(),me['id']))
            db.commit()
            return web.json_response({'ok':True})
        if action not in ('register','login'):raise web.HTTPNotFound()
        try:data=await request.json()
        except ValueError:return fail('Données invalides.')
        if not isinstance(data,dict) or any(not isinstance(v,str) for v in data.values()):return fail('Données invalides.')
        email=data.get('email','').strip().lower()
        password=data.get('password','')
        if len(email)>254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email) or len(password)>256:return fail('Adresse ou mot de passe invalide.')
        now=int(time.time())
        if action=='register':
            first,last,phone=(data.get(k,'').strip() for k in ('first','last','phone'))
            if not all(0<len(n)<=80 for n in (first,last)) or not re.fullmatch(r'\+?[0-9]{8,15}',re.sub(r'[ ()-]','',phone)):return fail('Vérifiez votre nom et votre téléphone.')
            if len(password)<10 or password!=data.get('confirm'):return fail('Les mots de passe doivent correspondre et contenir au moins 10 caractères.')
            salt=secrets.token_bytes(16)
            hashed=await asyncio.to_thread(digest,password,salt)
            try:uid=db.execute('INSERT INTO users(first,last,phone,email,salt,digest) VALUES(?,?,?,?,?,?)',(first,last,phone,email,salt,hashed)).lastrowid
            except sqlite3.IntegrityError:return fail('Cette adresse est déjà utilisée.',409)
        else:
            db.execute('DELETE FROM attempts WHERE at<?',(now-600,))
            if db.execute('SELECT count(*) FROM attempts WHERE email=?',(email,)).fetchone()[0]>=12:
                db.commit()
                return fail('Réessayez dans dix minutes.',429)
            db.execute('INSERT INTO attempts VALUES(?,?)',(email,now))
            db.commit()
            row=db.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
            hashed=await asyncio.to_thread(digest,password,row['salt'] if row else bytes(16))
            if not row or not hmac.compare_digest(hashed,row['digest']):return fail('Identifiants incorrects.',401)
            uid=row['id']
            db.execute('DELETE FROM attempts WHERE email=?',(email,))
        token=secrets.token_urlsafe(32)
        db.execute('DELETE FROM sessions WHERE expires<=? OR token=?',(now,token_key(request.cookies.get(COOKIE,''))))
        db.execute('INSERT INTO sessions VALUES(?,?,?)',(token_key(token),uid,now+WEEK))
        db.commit()
        response=web.json_response(profile(db.execute('SELECT * FROM users WHERE id=?',(uid,)).fetchone()))
        response.set_cookie(COOKIE,token,httponly=True,samesite='Lax',secure=request.host.split(':')[0] not in ('localhost','127.0.0.1'),max_age=WEEK,path='/')
        return response

async def static(request):
    return web.FileResponse(PUBLIC/(request.match_info.get('file') or 'index.html'))

if __name__=='__main__':
    initialize()
    app=web.Application(middlewares=[guard],client_max_size=5*1024*1024)
    for method in ('GET','POST'):app.router.add_route(method,'/api/{action}',api)
    app.router.add_get('/',static)
    app.router.add_get('/{file:index.html|app.js|account.js|style.css|review.jpg}',static)
    for folder in ('assets','review'):app.router.add_static('/'+folder+'/',PUBLIC/folder)
    web.run_app(app,port=int(os.environ.get('PORT','3000')))
