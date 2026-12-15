import React from 'react';
import MapView, {Marker} from 'react-native-maps';

export default function LocationPicker({center, point, change}) {
  return <MapView style={{height:260}} initialRegion={{...center, latitudeDelta:0.06, longitudeDelta:0.06}}
    onPress={event=>change(event.nativeEvent.coordinate)}>
    {point && <Marker coordinate={point} pinColor="#a64728"/>}
  </MapView>;
}
