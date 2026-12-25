import 'react-native-url-polyfill/auto';
import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {createClient} from '@supabase/supabase-js';

const origin='https://dpfmhbravgoqxybkemyn.supabase.co';
const endpoint=origin+'/functions/v1/dar/';
const storage=Platform.OS==='web'?undefined:{
  getItem:key=>SecureStore.getItemAsync(key),
  setItem:(key,value)=>SecureStore.setItemAsync(key,value),
  removeItem:key=>SecureStore.deleteItemAsync(key)
};
let pending;
export function client(){
  if(!pending) pending=fetch(endpoint+'config').then(r=>r.json()).then(({key})=>
    createClient(origin,key,{auth:{storage,detectSessionInUrl:false}})).catch(e=>{pending=null;throw e});
  return pending;
}
export async function request(path,data,signal){
  const {auth}=await client();
  if(path==='confirm'||path==='resend'){
    const {error}=path==='confirm'
      ? await auth.verifyOtp({email:data.email,token:data.code.trim(),type:'email'})
      : await auth.resend({email:data.email,type:'signup'});
    if(error)throw Error(error.message);
    return path==='confirm'?request('me'):{};
  }
  if(path==='login'||path==='register'){
    const {email,password,first,last,phone,confirm}=data;
    if(path==='register'&&(password!==confirm||!/^\+?[0-9]{8,15}$/.test(phone.replace(/[ ()-]/g,''))))
      throw Error('Vérifiez votre téléphone et votre mot de passe.');
    const result=path==='login'?await auth.signInWithPassword({email:email.trim(),password}):
      await auth.signUp({email:email.trim(),password,options:{data:{first,last,phone}}});
    if(result.error)throw Error(result.error.message);
    if(!result.data.session)return {pending:true};
    return request('me');
  }
  if(path==='logout'){
    const {error}=await auth.signOut({scope:'local'});
    if(error)throw error;
    return {};
  }
  const {data:{session}}=await auth.getSession();
  if(!session&&['messages','me'].includes(path))return null;
  const photo=path==='photo';
  const response=await fetch(endpoint+path,{
    method:data?'POST':'GET',signal,
    headers:{...(session?{Authorization:'Bearer '+session.access_token}:{}),
      'Content-Type':photo?'image/jpeg':'application/json'},
    body:photo?data:data?JSON.stringify(data):undefined
  });
  if(response.status===401&&path==='messages')return null;
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Action impossible.');
  return result;
}
