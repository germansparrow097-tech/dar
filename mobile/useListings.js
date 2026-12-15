import {useEffect, useState} from 'react';
import {AppState, Platform} from 'react-native';

export const api = process.env.EXPO_PUBLIC_DAR_API_URL?.replace(/\/$/, '') ??
  (Platform.OS === 'web' ? '' : null);

export function useListings(samples, tab) {
  const [homes, setHomes] = useState(samples);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (api === null) return;
    let controller;
    async function refresh() {
      controller?.abort();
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
      }
    }
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {controller?.abort(); subscription.remove()};
  }, [samples, tab]);
  return {homes, offline};
}
