import React, {useEffect, useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function RentalMap({homes, onSelect}) {
  const container = useRef(null);
  useEffect(() => {
    const map = L.map(container.current);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const points = homes.map(({coordinate}) => [coordinate.latitude, coordinate.longitude]);
    map.fitBounds(points, {padding: [32, 32], maxZoom: 14});
    homes.forEach((home, i) => {
      const icon = L.divIcon({
        className: 'dar-pin', iconSize: [70, 28],
        html: '<div style="background:#a64728;color:white;border:2px solid white;border-radius:20px;text-align:center;line-height:24px;font-weight:bold">' + Number(home.price) + ' DH</div>'
      });
      L.marker(points[i], {icon, title: home.city + ' · ' + home.area})
        .on('click', () => onSelect(home.id)).addTo(map);
    });
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {observer.disconnect(); map.remove()};
  }, [homes, onSelect]);
  return <div ref={container} style={{flex:1, minHeight:240}} />;
}
