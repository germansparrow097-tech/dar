import {useEffect, useState} from 'react';
import {AppState} from 'react-native';

import {example} from './samples';
import {client,request} from './request';
export const api='';

export function useListings(samples, tab) {
  const [homes, setHomes] = useState(samples);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rev,setRev]=useState(0);
  useEffect(() => {
    if (api === null) return;
    let controller;
    async function refresh() {
      controller?.abort();
      setRefreshing(true);
      controller = new AbortController();
      const {signal} = controller;
      try {
        const [rows,demos]=await Promise.all([
          request('listings',undefined,signal),
          process.env.EXPO_PUBLIC_DAR_EXAMPLES==='false'?null:
            client().then(c=>c.from('demo_homes').select('*').order('id').abortSignal(signal))
        ]);
        const examples=demos?.data?.map(example) || samples;
        const available = rows.filter(row => !row.rented).map(row => ({
          ...row, source: {uri: api + row.pic}
        }));
        if (!signal.aborted) {
          setHomes([...available, ...examples]);
          setOffline(false);
        }
      } catch {
        if (!signal.aborted) setOffline(true);
      } finally {
        if (!signal.aborted) setRefreshing(false);
      }
    }
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {controller?.abort(); subscription.remove()};
  }, [samples, tab, rev]);
  return {homes, offline, refreshing, refresh:()=>setRev(n=>n+1)};
}
