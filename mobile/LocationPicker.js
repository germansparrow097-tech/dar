import React from 'react';
import MapView, {Marker} from 'react-native-maps';

export default function LocationPicker({center, point, change}) {
  const location = center || {latitude:31.8,longitude:-7.4};
  const delta = point || center ? 0.06 : 10;
  return <MapView key={location.latitude+','+location.longitude} style={{height:260}}
    initialRegion={{...(point||location),latitudeDelta:delta,longitudeDelta:delta}}
    onPress={event=>change(event.nativeEvent.coordinate)}>
    {point && <Marker coordinate={point} pinColor="#a74220"/>}
  </MapView>;
}
