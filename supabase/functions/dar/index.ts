import {createClient} from 'npm:@supabase/supabase-js@2'
import {decodeBase64} from 'jsr:@std/encoding@1/base64'
const url=Deno.env.get('SUPABASE_URL')!
const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
const files=db.storage.from('dar')
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Cache-Control':'no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{headers,status})
const bad=(status=400)=>reply({error:'Action impossible. Vérifiez vos informations.'},status)
function read({data,error}:any){if(error)throw error;return data}
async function photo(path:string,bytes:Uint8Array,upsert=false){
 if(bytes[0]!==255||bytes[1]!==216||bytes.length>5000000)throw Error()
 read(await files.upload(path,bytes,{contentType:'image/jpeg',upsert}))
 return path
}
async function notify(thread:number,sender:string){
 const chat=read(await db.from('chats').select('owner,renter').eq('id',thread).single())
 const recipient=sender===chat.owner?chat.renter:chat.owner
 const devices=read(await db.from('push_devices').select('token').eq('uid',recipient))
 const access=Deno.env.get('EXPO_ACCESS_TOKEN')
 await Promise.all(devices.map(async ({token}:any)=>{
   const response=await fetch('https://exp.host/--/api/v2/push/send',{
    method:'POST',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},
    body:JSON.stringify([{to:token,title:'Dar',body:'Vous avez un nouveau message.',sound:'default',channelId:'messages',data:{thread},ttl:3600}])
   })
   const ticket=(await response.json()).data?.[0]
   if(ticket?.details?.error==='DeviceNotRegistered'){
     await db.from('push_devices').delete().eq('uid',recipient).eq('token',token)
   }else if(ticket?.status!=='ok')console.warn('Push rejected')
 }))
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 try{
 const route=new URL(req.url).pathname.split('/').pop()
 if(route==='config')return reply({key:Deno.env.get('SUPABASE_ANON_KEY')})
 const token=req.headers.get('Authorization')?.slice(7)
 const user=token?(await db.auth.getUser(token)).data.user:null
 const uid=user?.id
 const post=req.method==='POST'
 const name=String(user?.user_metadata.first||'Membre').slice(0,80)
 if(route==='listings'&&!post){
   let q=db.from('homes').select('*').order('id',{ascending:false})
   q=uid?q.or('rented.eq.false,owner.eq.'+uid):q.eq('rented',false)
   const rows=read(await q)
   const paths=rows.flatMap((h:any)=>h.pics)
   const signed=paths.length?read(await files.createSignedUrls(paths,7200)):[]
   let i=0
   return reply(rows.map((h:any)=>{
     const pics=h.pics.map(()=>signed[i++].signedUrl)
     return {...h,pics,pic:pics[0],owner:h.name,mine:h.owner===uid,shared:true}
   }))
 }
 if(!user||!uid)return route==='me'?reply(null):bad(401)
 const avatar=uid+'/avatar.jpg'
 if(route==='me'){
   const a=await files.createSignedUrl(avatar,7200)
   const {first,last,phone}=user.user_metadata
   return reply({id:uid,email:user.email,first,last,phone,hasPhoto:!!a.data,avatar:a.data?.signedUrl})
 }
 if(route==='photo'&&post){
   await photo(avatar,new Uint8Array(await req.arrayBuffer()),true)
   return reply({avatar:read(await files.createSignedUrl(avatar,7200)).signedUrl})
 }
 const d=post?await req.json():{}
 if(route==='push'){
   // Only decode the session identifier after auth.getUser verified the bearer.
   const payload=token!.split('.')[1].replaceAll('-','+').replaceAll('_','/')
   const session_id=JSON.parse(atob(payload)).session_id
   if(!session_id)return bad(401)
   const devices=db.from('push_devices')
   if(post){
     if(d.token===null)read(await devices.delete().eq('session_id',session_id).eq('uid',uid))
     else{
       if(typeof d.token!=='string'||! /^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{8,200}\]$/.test(d.token))return bad()
       read(await devices.upsert({uid,session_id,token:d.token}))
     }
   }
   return reply({enabled:!!read(await devices.select('uid').eq('session_id',session_id).eq('uid',uid).maybeSingle())})
 }
 if(route==='favorites'){
   if(post){
    if(!Number.isSafeInteger(d.id)||typeof d.saved!=='boolean')return bad()
    const table=db.from('saved')
    read(await (d.saved?table.upsert({uid,listing:d.id}):table.delete().eq('uid',uid).eq('listing',d.id)))
   }
   return reply(read(await db.from('saved').select('listing').eq('uid',uid)).map((x:any)=>x.listing))
 }
 if(route==='listings'&&post){
   const {title,desc,area,city,type,coordinate}=d
   const price=Number(d.price),rooms=Number(d.rooms)
   if(![title,desc,area,city,type].every(x=>typeof x==='string'&&x.trim()&&x.length<=3000)||
     ![price,rooms].every(n=>Number.isSafeInteger(n)&&n>0&&n<2147483647)||
     !(Math.abs(coordinate.latitude)<=90&&Math.abs(coordinate.longitude)<=180)||
     !Array.isArray(d.pics)||!d.pics.length||d.pics.length>10)return bad()
   const old=d.id?read(await db.from('homes').select('pics').eq('owner',uid).eq('id',d.id).single()).pics:[]
   const pics=[]
   for(const src of d.pics){
    if(src.startsWith('data:image/jpeg;base64,')){
      pics.push(await photo(uid+'/'+crypto.randomUUID()+'.jpg',decodeBase64(src.slice(23))))
    }else{
      const path=old.find((p:string)=>new URL(src).pathname.endsWith('/dar/'+p))
      if(!path)return bad()
      pics.push(path)
    }
   }
   const row={title,desc,area,city,type,coordinate,price,rooms,pics,owner:uid,name,rented:d.rented===true}
   const q=db.from('homes')
   const saved=read(await (d.id?q.update(row).eq('id',d.id).eq('owner',uid):q.insert(row)).select('id').single())
   const removed=old.filter((p:string)=>!pics.includes(p))
   if(removed.length)await files.remove(removed)
   return reply(saved)
 }
 if(route==='messages'){
   const chats=db.from('chats')
   if(!post){
    const rows=read(await chats.select('*,notes(*)').or('owner.eq.'+uid+',renter.eq.'+uid).order('id',{referencedTable:'notes'}))
    return reply(rows.filter((c:any)=>c.notes.length).map((c:any)=>({
      id:c.id,listing:c.listing,title:c.title,name:c.owner===uid?c.renter_name:c.owner_name,
      messages:c.notes.map((m:any)=>({body:m.body,sent:Date.parse(m.sent)/1000,outgoing:m.sender===uid}))
    })).sort((a:any,b:any)=>b.messages.at(-1).sent-a.messages.at(-1).sent))
   }
   if(typeof d.body!=='string'||!d.body.trim()||d.body.length>4000)return bad()
   let id=d.thread
   if(id){
     const chat=read(await chats.select('*').eq('id',id).single())
     if(uid!==chat.owner&&uid!==chat.renter)return bad(403)
   }else{
     const h=read(await db.from('homes').select('*').eq('id',d.listing).eq('rented',false).single())
     if(h.owner===uid)return bad()
     id=read(await chats.upsert({listing:h.id,owner:h.owner,renter:uid,renter_name:name,owner_name:h.name,title:h.title},{onConflict:'listing,renter'}).select('id').single()).id
   }
   read(await db.from('notes').insert({thread:id,sender:uid,body:d.body.trim()}))
   EdgeRuntime.waitUntil(notify(id,uid).catch(()=>console.warn("Notification unavailable")))
   return reply({id})
 }
 return bad(404)
 }catch{return bad()}
})
