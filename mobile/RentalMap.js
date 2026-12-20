import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import MapView, {Marker} from 'react-native-maps';

export default function RentalMap({homes, onSelect, selected}) {
  const map = useRef(null);
  const [ready,setReady] = useState(false);
  const [size,setSize] = useState({width:360,height:400});
  const [region,setRegion] = useState({...homes[0].coordinate,latitudeDelta:0.035,longitudeDelta:0.035});
  const boundsKey = JSON.stringify(homes.map(home => home.coordinate));
  useEffect(() => {
    if (!ready) return;
    const points = JSON.parse(boundsKey);
    if (points.some(p=>p.latitude!==points[0].latitude || p.longitude!==points[0].longitude)) {
      map.current?.fitToCoordinates(points,{
        edgePadding:{top:42,right:62,bottom:42,left:62}, animated:false
      });
    } else if (points.length) {
      map.current?.animateToRegion({...points[0],latitudeDelta:0.035,longitudeDelta:0.035},0);
    }
  }, [boundsKey, ready]);

  const groups = [];
  // Keep close-by prices tappable even when homes share an approximate pin.
  for (const home of homes) {
    const group = groups.find(([first]) =>
      Math.abs(first.coordinate.latitude-home.coordinate.latitude)*size.height < 40*region.latitudeDelta &&
      Math.abs(first.coordinate.longitude-home.coordinate.longitude)*size.width < 110*region.longitudeDelta);
    if (group) group.push(home);
    else groups.push([home]);
  }
  return <MapView ref={map} style={{flex:1,minHeight:200}} initialRegion={region}
    onLayout={e => setSize(e.nativeEvent.layout)}
    onMapReady={() => setReady(true)} onRegionChangeComplete={setRegion}>
    {groups.map(group => {
      const i = group.findIndex(h => h.id===selected);
      const active = i >= 0;
      const home = group[active ? i : 0];
      const price = Number(home.price).toLocaleString('fr-FR')+' DH';
      const label = [home.title,home.area,home.city,price].join(' · ') +
        (group.length>1 ? ' · '+group.length+' logements, toucher pour parcourir' : '');
      return <Marker key={home.id} coordinate={home.coordinate} anchor={{x:0.5,y:0.5}}
        accessibilityLabel={label} zIndex={active?2:1}
        onPress={() => onSelect(group[(i + 1) % group.length].id)}>
        <View style={[s.pin,active&&{backgroundColor:'#175c4c'}]}>
          <Text style={s.text} numberOfLines={1}>{active?'✓ ':''}{price}{group.length>1?'  +'+(group.length-1):''}</Text>
        </View>
      </Marker>;
    })}
  </MapView>;
}
const s=StyleSheet.create({
  pin:{borderColor:'#fff',borderWidth:2,borderRadius:22,paddingHorizontal:10,paddingVertical:6,backgroundColor:'#a74220'},
  text:{fontFamily:'DMBold',color:'#fff',fontSize:13}
});
