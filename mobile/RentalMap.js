import React from 'react';
import MapView, {Marker} from 'react-native-maps';

export default function RentalMap({homes, onSelect}) {
  const map = React.useRef(null);
  const points = homes.map(home => home.coordinate);
  return (
    <MapView
      style={{flex: 1}}
      initialRegion={{...points[0], latitudeDelta: 0.035, longitudeDelta: 0.035}}
      onMapReady={() => {
        if (points.length > 1) map.current?.fitToCoordinates(points, {
          edgePadding: {top: 48, right: 36, bottom: 36, left: 36}, animated: false
        });
      }}
      ref={map}
    >
      {homes.map(home => (
        <Marker
          key={home.id}
          coordinate={home.coordinate}
          title={home.city}
          description={home.price + ' DH / mois'}
          pinColor="#a64728"
          onPress={() => onSelect(home.id)}
        />
      ))}
    </MapView>
  );
}
