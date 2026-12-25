import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PushSettings} from './Push';
import {Button, Icon, Tap, Reveal, rust as accent, ink, olive, muted} from './UI';
import Field from './Field';
import {api} from './useListings';
import {client,request} from './request';

const time = sent => new Date(sent*1000).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const today = sent => new Date(sent*1000).toDateString() === new Date().toDateString();
function day(sent) {
  if (today(sent)) return 'Aujourd’hui';
  const date = new Date(sent*1000);
  const year = date.getFullYear()===new Date().getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString('fr-FR',{day:'numeric',month:'short',year});
}
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

// The API supplies ordered message histories. Only store counts, never private message text.
function useReadCounts(userId, active) {
  const key = userId ? 'dar:read:'+userId : null;
  const [state, setState] = useState({});
  useEffect(()=>{
    if (!key) return;
    let ignore = false;
    AsyncStorage.getItem(key).then(value=>JSON.parse(value)).catch(()=>null).then(counts=>{
      if (!ignore) setState({key,counts:counts || {}});
    });
    return ()=>{ignore=true};
  },[key]);
  const counts = key && key===state.key ? state.counts : null;
  const id = active?.id, count = active?.messages.length;
  useEffect(()=>{
    if (!counts || !id || count===counts[id]) return;
    const next = {...counts,[id]:count};
    setState({key,counts:next});
    AsyncStorage.setItem(key,JSON.stringify(next)).catch(()=>{});
  },[key,counts,id,count]);
  return row => counts && !row.demo && !row.messages.at(-1)?.outgoing && row.messages.length>(counts[row.id]||0);
}

function Thumbnail({home}) {
  return home?.source ? <Image source={home.source} style={s.thumb}/> :
    <View style={[s.thumb,s.center]}><Icon name="home-outline" size={26} color={olive}/></View>;
}

function Listing({home,title,open,rented}) {
  return <Tap style={[s.line,s.card]} disabled={!home} accessibilityLabel={title}
    onPress={()=>open('Détails',home.id)}>
    <Thumbnail home={home}/>
    <View style={s.copy}>
      <Text style={s.strong} numberOfLines={2}>{title}</Text>
      {home && <Text style={s.small} numberOfLines={1}>{home.area}, {home.city}</Text>}
      <Text style={[s.small,{color:accent,fontFamily:'DMBold'}]}>{home ?
        home.price.toLocaleString('fr-FR')+' DH / mois' : rented ? 'Loué' : 'Annonce indisponible'}</Text>
    </View>
    {home && <Icon name="chevron-forward" size={19} color={ink}/>}
  </Tap>;
}

function InboxRow({row,home,unread,select}) {
  const last = row.messages.at(-1);
  return <Tap style={[s.line,s.row]} onPress={select} accessibilityLabel={row.name+' · '+row.title}>
    <Thumbnail home={home}/>
    <View style={s.copy}>
      <View style={s.line}>
        <Text numberOfLines={1} style={[s.strong,{flex:1}]}>{row.name}</Text>
        <Text style={s.small}>{row.demo?'Démo':today(last.sent)?time(last.sent):day(last.sent)}</Text>
      </View>
      <Text style={s.small} numberOfLines={1}>{row.title}{home?' · '+home.area:''}</Text>
      <View style={s.line}>
        <Text numberOfLines={2} style={[s.text,{flex:1},unread && {fontFamily:'DMBold'}]}>
          {last.outgoing?'Vous : ':''}{last.body}
        </Text>
        {unread && <View accessibilityLabel="Non lu" style={s.dot}/>}
      </View>
    </View>
  </Tap>;
}

function Chat({row,home,open,back,busy,send,warning}) {
  const [body,setBody] = useState('');
  const scroll = useRef(null), follow = useRef(true);
  async function submit() {
    if (busy || !body.trim()) return;
    follow.current = true;
    if (await send(body.trim())) setBody('');
  }
  function bottom() {
    if (follow.current) scroll.current?.scrollToEnd({animated:false});
  }
  return <Reveal style={{flex:1}}>
    <View style={[s.line,{paddingHorizontal:12,paddingBottom:10}]}>
      <Tap accessibilityLabel="Messages" disabled={busy} onPress={back} style={s.circle}>
        <Icon name="chevron-back" size={24} color={ink}/>
      </Tap>
      <View style={[s.circle,{backgroundColor:'#e5e7d8'}]}>
        <Text style={[s.strong,{color:olive}]}>{row.name[0]?.toUpperCase()}</Text>
      </View>
      <View style={s.copy}>
        <Text style={s.strong} numberOfLines={1}>{row.name}</Text>
        <Text style={s.small}>{row.demo?'Démo · Messages sur cet appareil':'Conversation privée'}</Text>
      </View>
    </View>
    <View style={{paddingHorizontal:16}}><Listing {...{home,open}} title={row.title} rented={row.rented}/></View>
    <ScrollView ref={scroll} style={{flex:1}} contentContainerStyle={s.stack}
      onContentSizeChange={bottom} onLayout={bottom} keyboardShouldPersistTaps="handled"
      scrollEventThrottle={80} onScroll={({nativeEvent:e})=>{
        follow.current = e.contentSize.height-e.layoutMeasurement.height-e.contentOffset.y<90;
      }}>
      {!row.messages.length && <>
        <Text style={s.small}>Démarrer la discussion</Text>
        {['Bonjour, ce logement est-il toujours disponible ?','Bonjour, quand puis-je visiter ce logement ?'].map(prompt=>
          <Tap key={prompt} style={s.suggestion} disabled={busy} onPress={()=>setBody(prompt)}>
            <Text style={[s.text,{color:accent}]}>{prompt}</Text>
          </Tap>)}
      </>}
      {row.messages.map(({body,sent,outgoing},index)=><React.Fragment key={index}>
        {!row.demo && (index===0 || day(sent)!==day(row.messages[index-1].sent)) &&
          <Text style={[s.small,{alignSelf:'center'}]}>{day(sent)}</Text>}
        <View style={[s.bubble,outgoing?s.out:s.in]}>
          <Text selectable style={[s.text,{fontSize:16,lineHeight:22}]}>{body}</Text>
          {!row.demo && <Text style={s.stamp}>{time(sent)}</Text>}
        </View>
      </React.Fragment>)}
    </ScrollView>
    {warning}
    <View style={[s.line,s.composer]}>
      <Field style={{flex:1,maxHeight:104}} placeholder="Écrire un message" accessibilityLabel="Écrire un message"
        multiline maxLength={4000} editable={!busy} value={body} onChangeText={setBody}/>
      <Tap accessibilityLabel="Envoyer" disabled={busy||!body.trim()} onPress={submit}
        style={[s.circle,{backgroundColor:body.trim()?accent:'#d9cabb'}]}>
        {busy ? <ActivityIndicator color="#fff"/> : <Icon name="send-outline" size={21} color="#fff"/>}
      </Tap>
    </View>
  </Reveal>;
}

export default function Messages({home,back,initialThread=null,open,onAuth,homes=[],demoThreads={},onDemoSend,userId}) {
  const demo = home && !home.shared;
  const [rows,setRows] = useState();
  const [thread,setThread] = useState(initialThread);
  const [email,setEmail] = useState(''), [password,setPassword] = useState('');
  const [failure,setFailure] = useState(''), [offline,setOffline] = useState(false);
  const [busy,setBusy] = useState(false), [revision,refresh] = useState(0);
  const [query,search] = useState(''), [searching,toggle] = useState(false), [onlyUnread,filter] = useState(false);
  const inFlight = useRef(false);
  useEffect(()=>setThread(initialThread),[initialThread]);

  useEffect(()=>{
    if (demo || api===null || busy) return;
    let stopped=false, timer, loading=false;
    async function poll() {
      if (loading || stopped || AppState.currentState==='background') return;
      clearTimeout(timer);
      loading=true;
      try {
        const data = await request('messages');
        if (stopped || inFlight.current) return;
        setOffline(false);
        setRows(data);
        if (!data) {
          if (userId) onAuth(null);
          return;
        }
      } catch {
        if (!stopped) setOffline(true);
      } finally {loading=false}
      if (!stopped) timer=setTimeout(poll,60000);
    }
    poll();
    let channel,connection;
    if(userId)client().then(c=>{
      if(stopped)return;
      connection=c;
      channel=c.channel('private-inbox').on('postgres_changes',
        {event:'INSERT',schema:'public',table:'notes'},poll).subscribe(status=>{
          if(status==='SUBSCRIBED')poll();
        });
    }).catch(()=>setOffline(true));
    const sub = AppState.addEventListener('change',state=>{if (state==='active') poll()});
    return ()=>{stopped=true;if(channel)connection.removeChannel(channel);clearTimeout(timer);sub.remove()};
  },[revision,busy,demo,userId]);

  async function submit(path,data) {
    if (inFlight.current) return false;
    inFlight.current=true;
    setBusy(true);
    setFailure('');
    try {
      const result = await request(path,data);
      setOffline(false);
      if (path==='login') {
        setPassword('');
        setRows(undefined);
        onAuth(result);
      } else if (path==='logout' || !result) {
        setRows(null);
        setThread(null);
        onAuth(null);
        filter(false);
        search('');
        toggle(false);
        if (!result) setFailure('Session expirée. Reconnectez-vous.');
      } else {
        setThread(result.id);
        // The POST succeeded, so keep the sent text visible until the next poll.
        const item = {body:data.body,sent:Math.floor(Date.now()/1000),outgoing:true};
        const next = {...active,id:result.id,messages:[...active.messages,item]};
        setRows(previous=>[next,...previous.filter(r=>r.id!==next.id)]);
      }
      refresh(n=>n+1);
      return !!result;
    } catch (error) {
      setFailure(path==='messages'?'Envoi non confirmé. Vérifiez la discussion avant de réessayer.':error.message);
      return false;
    } finally {
      setBusy(false);
      inFlight.current=false;
    }
  }

  function sample(listing) {
    return {demo:true,title:listing.title,name:listing.owner,listing:listing.id,
      messages:(demoThreads[listing.id]||[]).map((body,index)=>({
        body,sent:Date.now()/1000,outgoing:listing.id!==0 || index!==0
      }))};
  }
  const active = demo ? sample(home) :
    rows?.find(r=>thread ? r.id===thread : r.listing===home?.id) ||
    (home && rows ? {title:home.title,name:home.owner,listing:home.id,messages:[]} : null);
  const unread = useReadCounts(userId,active);
  const samples = homes.filter(h=>!h.shared && demoThreads[h.id]?.length).map(sample);
  const inbox = [...(rows||[]),...samples];
  const filtered = inbox.filter(row=>(!onlyUnread || unread(row)) &&
    normalize(row.name+' '+row.title+' '+row.messages.at(-1).body).includes(normalize(query.trim())));
  const warning = !demo && <>
    {!!failure && <Text accessibilityRole="alert" style={s.warning}>{failure}</Text>}
    {(offline||api===null) && <Text accessibilityRole="alert" style={s.warning}>Messagerie indisponible hors connexion.</Text>}
  </>;

  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    {active ? <Chat row={active} home={home||homes.find(h=>h.id===active.listing)} {...{open,busy,warning}}
      back={()=>{setFailure('');if (home) back();else setThread(null)}}
      send={body=>{
        if (demo) {onDemoSend(home.id,body);return true}
        return submit('messages',{thread:active.id,listing:home?.id,body});
      }}/> :
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.stack}>
      <View style={s.line}>
        <Text style={s.heading}>Messages</Text>
        {(!!rows || !!samples.length) && !home &&
          <Tap style={[s.circle,{backgroundColor:'#f2eae2'}]} accessibilityLabel={searching?'Fermer la recherche':'Rechercher'}
            onPress={()=>{toggle(!searching);search('')}}>
            <Icon name={searching?'close':'search-outline'} size={22} color={ink}/>
          </Tap>}
      </View>
      {warning}
      {rows===undefined && !offline && api!==null && <ActivityIndicator color={accent}/>}
      {rows===null && <>
        {home && <Listing home={home} open={open} title={home.title}/>}
        <Text style={s.strong}>{home?'Contactez '+home.owner:'Retrouvez vos conversations'}</Text>
        <Field placeholder="Adresse e-mail" accessibilityLabel="Adresse e-mail" autoComplete="email"
          autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}/>
        <Field placeholder="Mot de passe" accessibilityLabel="Mot de passe" autoComplete="current-password"
          secureTextEntry value={password} onChangeText={setPassword}/>
        <Button primary disabled={busy||!email.trim()||!password} onPress={()=>submit('login',{email,password})}>Se connecter</Button>
        <Button disabled={busy} onPress={()=>open('Profil','register')}>Créer un compte</Button>
      </>}
      {searching && <Field placeholder="Nom, annonce ou dernier message" accessibilityLabel="Rechercher une conversation"
        autoFocus value={query} onChangeText={search}/>}
      {!!rows && <View style={s.line}>
        {['Tous','Non lus'].map((title,i)=>{
          const selected = !!i===onlyUnread;
          return <Tap key={title} onPress={()=>filter(!!i)} accessibilityState={{selected}}
            style={[s.chip,selected && {backgroundColor:accent}]}>
            <Text style={[s.text,selected && {color:'#fff'}]}>{title} ({i?inbox.filter(unread).length:inbox.length})</Text>
          </Tap>;
        })}
      </View>}
      {!home && <View>
        {filtered.map(row=><InboxRow key={row.demo?'demo'+row.listing:row.id} row={row} unread={unread(row)}
          home={homes.find(h=>h.id===row.listing)} select={()=>row.demo ? open('Conversation',row.listing) : setThread(row.id)}/>)}
        {!filtered.length && (!!rows||searching) && <View style={[s.center,{gap:12,paddingVertical:34}]}>
          <Icon name="chatbubbles-outline" size={38} color={olive}/>
          <Text style={s.strong}>{query?'Aucun résultat':onlyUnread?'Tout est lu':'Aucune conversation'}</Text>
          {!query && !onlyUnread && <Button primary onPress={()=>open('Accueil')}>Explorer les logements</Button>}
        </View>}
      </View>}
      {!!rows && <>
        <PushSettings request={request} Action={Button}/>
        <Tap style={s.center} disabled={busy} onPress={()=>submit('logout',{})}>
          <Text style={[s.small,{padding:12}]}>Se déconnecter</Text>
        </Tap>
      </>}
    </ScrollView>}
  </KeyboardAvoidingView>;
}

const s=StyleSheet.create({
  stack:{padding:18,gap:12},
  line:{flexDirection:'row',alignItems:'center',gap:10},
  center:{alignItems:'center',justifyContent:'center'},
  circle:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},
  heading:{fontFamily:'DMHeavy',fontSize:32,color:ink,flex:1},
  text:{fontFamily:'DM',fontSize:15,color:ink,lineHeight:20},
  strong:{fontFamily:'DMBold',fontSize:17,color:ink},
  small:{fontFamily:'DM',fontSize:13,color:muted},
  copy:{flex:1,gap:3,minWidth:0},
  thumb:{width:75,height:82,borderRadius:13,backgroundColor:'#edeade'},
  dot:{width:11,height:11,borderRadius:6,backgroundColor:accent},
  row:{borderBottomWidth:1,borderColor:'#eadfd5',paddingVertical:14,gap:14},
  chip:{backgroundColor:'#f2eae2',paddingVertical:11,paddingHorizontal:18,borderRadius:25},
  card:{backgroundColor:'#fffcf8',padding:10,borderRadius:18,borderWidth:1,borderColor:'#e6dcd2'},
  bubble:{maxWidth:'85%',borderRadius:17,paddingVertical:10,paddingHorizontal:14,gap:4},
  in:{alignSelf:'flex-start',backgroundColor:'#f1ebe4',borderBottomLeftRadius:4},
  out:{alignSelf:'flex-end',backgroundColor:'#e5e7d8',borderBottomRightRadius:4},
  stamp:{fontSize:11,fontFamily:'DM',alignSelf:'flex-end',color:'#625d52'},
  suggestion:{borderWidth:1,borderColor:'#e5d1c6',padding:14,borderRadius:18,backgroundColor:'#fffcf8'},
  warning:{fontFamily:'DM',color:accent,padding:10},
  composer:{padding:12,borderTopWidth:1,borderColor:'#eadfd5'}
});
