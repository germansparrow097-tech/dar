import React, {useEffect,useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function LocationPicker({center, point, change}) {
  const container = useRef(null);
  const {latitude,longitude} = center || {};
  useEffect(()=>{
    const map = L.map(container.current,{scrollWheelZoom:false});
    if (point) map.setView([point.latitude,point.longitude],13);
    else if (center) map.setView([latitude,longitude],13);
    else map.setView([31.8,-7.4],5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const icon = L.divIcon({
      className:'dar-pin',iconSize:[32,40],iconAnchor:[16,40],
      html:'<svg viewBox="0 0 32 40"><path d="M16 39 Q1 25 1 16 A15 15 0 0 1 31 16 Q31 25 16 39" fill="#a74220" stroke="white" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="white"/></svg>'
    });
    let marker;
    function mark(latlng) {
      marker?.remove();
      marker=L.marker(latlng,{icon,interactive:false}).addTo(map);
    }
    if (point) mark([point.latitude,point.longitude]);
    map.on('click',({latlng})=>{
      const {lat,lng} = latlng.wrap();
      mark(latlng);
      change({latitude:lat,longitude:lng});
    });
    const observer = new ResizeObserver(()=>map.invalidateSize());
    observer.observe(container.current);
    return ()=>{observer.disconnect();map.remove()};
  },[latitude,longitude,change]);
  return <div ref={container} aria-label="Localisation de votre logement" style={{height:260}}/>;
}
