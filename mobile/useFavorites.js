import {useCallback,useEffect,useRef,useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {Platform} from 'react-native';
import {request} from './request';
import {api} from './useListings';

const guestKey='dar.guest.saved.v1';

export function useFavorites(){
  const [userId,setUser]=useState(undefined);
  const [saved,setSaved]=useState([]);
  const [error,setError]=useState('');
  const [ready,setReady]=useState(false);
  const revision=useRef(0);
  const pending=useRef(new Set());
  const auth=useCallback(async user=>{
    const token=++revision.current;
    const id=user?.id??null;
    pending.current.clear();
    setReady(false);
    setUser(id);
    setSaved([]);
    setError('');
    try{
      const ids=id?await request('favorites'):JSON.parse(await AsyncStorage.getItem(guestKey)||'[]');
      if(revision.current===token){
        setSaved(ids);
        setReady(true);
      }
    }catch{
      if(revision.current===token) setError('Favoris indisponibles. Touchez pour réessayer.');
    }
  },[]);
  const reload=useCallback(async()=>{
    const token=++revision.current;
    try{
      const user=api===null?null:await request('me');
      if(revision.current===token) auth(user);
    }catch{
      if(revision.current===token) setError('Connexion impossible. Touchez pour réessayer.');
    }
  },[auth]);
  useEffect(()=>{reload()},[reload]);
  async function toggle(id){
    if(!ready){reload();return}
    if(pending.current.has(id))return;
    const token=revision.current;
    const add=!saved.includes(id);
    const next=add?[...saved,id]:saved.filter(n=>n!==id);
    setSaved(next);
    setError('');
    pending.current.add(id);
    if(Platform.OS!=='web') Haptics.selectionAsync().catch(()=>{});
    try{
      if(userId) await request('favorites',{id,saved:add});
      else await AsyncStorage.setItem(guestKey,JSON.stringify(next));
    }catch{
      if(token===revision.current){
        setSaved(current=>add?current.filter(n=>n!==id):[...current,id]);
        setError('Favoris non synchronisés. Touchez pour réessayer.');
      }
    }finally{if(token===revision.current) pending.current.delete(id)}
  }
  return {saved,toggle,userId,auth,error,reload,ready};
}
