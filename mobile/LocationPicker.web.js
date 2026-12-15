import React, {useEffect,useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function LocationPicker({center, point, change}) {
  const container = useRef(null);
  const {latitude,longitude} = center;
  useEffect(()=>{
    const map = L.map(container.current).setView([latitude,longitude],13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    let marker;
    function mark(latlng) {
      marker?.remove();
      marker=L.circleMarker(latlng,{color:'#a64728',fillOpacity:0.8}).addTo(map);
    }
    if(point) mark([point.latitude,point.longitude]);
    map.on('click',({latlng})=>{
      mark(latlng);
      change({latitude:latlng.lat,longitude:latlng.lng});
    });
    return ()=>map.remove();
  },[latitude,longitude,change]);
  return <div ref={container} style={{height:260}}/>;
}
