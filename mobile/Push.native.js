import React, {useEffect, useState} from 'react';
import {Platform, Text} from 'react-native';
import Constants from 'expo-constants';

const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
const notifications = projectId && Constants.executionEnvironment !== 'storeClient'
  ? require('expo-notifications') : null;

notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner:true, shouldShowList:true, shouldPlaySound:false, shouldSetBadge:false
  })
});

export function useNotificationRoute(open) {
  useEffect(() => {
    if (!notifications) return;
    function route(response) {
      const thread = response?.notification.request.content.data.thread;
      if (!Number.isSafeInteger(thread)) return;
      notifications.clearLastNotificationResponse();
      open('Messages', thread);
    }
    const subscription = notifications.addNotificationResponseReceivedListener(route);
    route(notifications.getLastNotificationResponse());
    return () => subscription.remove();
  }, []);
}

export function PushSettings({request, Action}) {
  const [enabled,setEnabled] = useState(false);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  useEffect(() => {
    if (!notifications) return;
    request('push').then(status => setEnabled(status.enabled))
      .catch(() => setError('État des notifications indisponible.'))
      .finally(() => setBusy(false));
  }, []);
  if (!notifications) return null;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      let token = null;
      if (!enabled) {
        if (Platform.OS === 'android') {
          await notifications.setNotificationChannelAsync('messages',{
            name:'Messages', importance:notifications.AndroidImportance.HIGH
          });
        }
        const permission = await notifications.requestPermissionsAsync();
        if (!permission.granted) {
          setError('Autorisez les notifications dans les réglages du téléphone.');
          return;
        }
        token = (await notifications.getExpoPushTokenAsync({projectId})).data;
      }
      const status = await request('push',{token});
      setEnabled(status.enabled);
    } catch {
      setError('Modification impossible. Réessayez.');
    } finally { setBusy(false) }
  }
  return <>
    <Action disabled={busy} onPress={toggle}>
      {enabled?'Désactiver les notifications':'Activer les notifications'}
    </Action>
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
  </>;
}
