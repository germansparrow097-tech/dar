import {PushSettings} from './Push';
import React, {useEffect, useState} from 'react';
import {View, Text, Pressable} from 'react-native';
import Field from './Field';
import {api} from './useListings';

async function request(path, data) {
  const response = await fetch(api + '/api/' + path, {
    credentials:'include',
    method:data ? 'POST' : 'GET',
    headers:data ? {'Content-Type':'application/json','X-Dar-Request':'1'} : {},
    body:data ? JSON.stringify(data) : undefined
  });
  if (response.status === 401 && path === 'messages') return null;
  if (!response.ok) throw Error(path === 'login' ? 'Vérifiez vos identifiants.' : 'Action impossible. Réessayez.');
  return response.json();
}

function Action({children, onPress, disabled}) {
  return <Pressable disabled={disabled} accessibilityRole="button" onPress={onPress}
    style={{padding:12, borderRadius:12, backgroundColor:'#eee7dc'}}>
    <Text style={{fontWeight:'600'}}>{children}</Text>
  </Pressable>;
}

export default function Messages({home, back, initialThread=null}) {
  const [rows, setRows] = useState();
  const [thread, setThread] = useState(initialThread);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (api === null || busy) return;
    let stopped = false;
    let timer;
    async function load() {
      try {
        const data = await request('messages');
        if (stopped) return;
        setRows(data);
        if (!data) return;
      } catch {
        if (!stopped) setError('Messages indisponibles.');
      }
      if (!stopped) timer = setTimeout(load,3000);
    }
    load();
    return () => {stopped = true; clearTimeout(timer)};
  }, [revision,busy]);

  async function submit(path,data) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request(path,data);
      if (path === 'messages' && result) {
        setThread(result.id);
        setBody('');
      }
      if (path === 'logout' || !result) {
        setRows(null);
        setThread(null);
        setBody('');
      }
      setPassword('');
      refresh(n => n+1);
    } catch (e) {setError(e.message)}
    finally {setBusy(false)}
  }

  if (api === null) return <Text>Messagerie indisponible hors connexion.</Text>;
  const active = rows?.find(row => thread ? row.id===thread : row.listing===home?.id);
  return <View style={{gap:10}}>
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
    {rows === undefined ? <Text>Chargement…</Text> : rows === null ? <>
      <Text>Connectez-vous pour accéder à vos messages.</Text>
      <Field placeholder="Adresse e-mail" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}/>
      <Field placeholder="Mot de passe" secureTextEntry value={password} onChangeText={setPassword}/>
      <Action disabled={busy} onPress={()=>submit('login',{email,password})}>Se connecter</Action>
    </> : home || active ? <>
      <Action onPress={()=>home ? back() : (setThread(null),setBody(''))}>‹ Messages</Action>
      <Text>{active?.name || home?.owner} · {active?.title || home?.title}</Text>
      {active?.messages.map((item,i)=><Text key={i} style={{padding:12,borderRadius:15,
        alignSelf:item.outgoing?'flex-end':'flex-start',backgroundColor:item.outgoing?'#e4e5d4':'#eee7dc'}}>{item.body}</Text>)}
      <Field placeholder="Écrire un message" editable={!busy} maxLength={4000} value={body} onChangeText={setBody}/>
      <Action disabled={busy || !body.trim()} onPress={()=>submit('messages',{thread:active?.id,listing:home?.id,body})}>Envoyer</Action>
    </> : <>
      <PushSettings request={request} Action={Action}/>
      {rows.map(row=><Action key={row.id} onPress={()=>setThread(row.id)}>{row.name} · {row.title}</Action>)}
      <Action disabled={busy} onPress={()=>submit('logout',{})}>Se déconnecter</Action>
    </>}
  </View>;
}
