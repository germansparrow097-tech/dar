import {useEffect, useState} from 'react';
import {AppState, Platform} from 'react-native';

export const api = process.env.EXPO_PUBLIC_DAR_API_URL?.replace(/\/$/, '') ??
  (Platform.OS === 'web' ? '' : null);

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
        const response = await fetch(api + '/api/listings', {signal, credentials:'include'});
        if (!response.ok) throw Error('Listings unavailable');
        const rows = await response.json();
        const available = rows.filter(row => !row.rented).map(row => ({
          ...row, source: {uri: api + row.pic}
        }));
        if (!signal.aborted) {
          setHomes([...available, ...samples]);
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
