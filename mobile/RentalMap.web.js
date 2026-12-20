import React, {useEffect, useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function pricePin(group, selected, onSelect) {
  const i = group.findIndex(h => h.id === selected);
  const active = i >= 0;
  const home = group[active ? i : 0];
  const next = group[(i + 1) % group.length];
  const price = Number(home.price).toLocaleString('fr-FR') + ' DH';
  const multiple = group.length > 1;
  const label = [home.title, home.area, home.city, price].join(' · ') +
    (multiple ? ' · ' + group.length + ' logements, toucher pour parcourir' : '');
  const pill = document.createElement('div');
  pill.textContent = (active?'✓ ':'') + price + (multiple ? '  +' + (group.length - 1) : '');
  pill.style.cssText = 'width:max-content;margin:auto;color:white;border:2px solid white;border-radius:20px;padding:0 10px;font:700 13px/28px DM,sans-serif;box-shadow:0 2px 7px #34210f40';
  pill.style.backgroundColor = active ? '#175c4c' : '#a74220';
  const width = multiple ? 116 : 94;
  const icon = L.divIcon({className:'dar-pin', html:pill, iconSize:[width,32], iconAnchor:[width/2,16]});
  return L.marker([home.coordinate.latitude, home.coordinate.longitude], {
    icon, title:label, zIndexOffset:active ? 1000 : 0
  }).on('add', event => {
    const button = event.target.getElement();
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(active));
    L.DomEvent.on(button, 'keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        L.DomEvent.stop(e);
        onSelect(next.id);
      }
    });
  }).on('click', () => onSelect(next.id));
}

export default function RentalMap({homes, onSelect, selected}) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const boundsKey = JSON.stringify(homes.map(h => [h.coordinate.latitude, h.coordinate.longitude]));
  useEffect(() => {
    const map = mapRef.current = L.map(container.current, {zoomControl:false});
    L.control.zoom({position:'bottomright'}).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {observer.disconnect(); map.remove()};
  }, []);

  useEffect(() => {
    const points = JSON.parse(boundsKey);
    if (points.length) mapRef.current.fitBounds(points, {padding:[65,40], maxZoom:14});
  }, [boundsKey]);

  useEffect(() => {
    const map = mapRef.current;
    const pins = L.layerGroup().addTo(map);
    function paint() {
      pins.clearLayers();
      // Group nearby prices at this zoom. Tapping cycles even identical coordinates.
      const groups = [];
      for (const home of homes) {
        const {latitude,longitude} = home.coordinate;
        const p = map.latLngToLayerPoint([latitude,longitude]);
        const group = groups.find(g => Math.abs(g.p.x-p.x)<112 && Math.abs(g.p.y-p.y)<38);
        if (group) group.items.push(home);
        else groups.push({p,items:[home]});
      }
      for (const group of groups) pricePin(group.items, selected, onSelect).addTo(pins);
    }
    paint();
    map.on('zoomend',paint);
    const point = homes.find(h => h.id === selected)?.coordinate;
    if (point) map.panInside([point.latitude,point.longitude], {padding:[62,28],animate:false});
    return () => {map.off('zoomend',paint);pins.remove()};
  }, [homes,selected,onSelect]);

  return <div ref={container} aria-label="Carte des logements" style={{flex:1,minHeight:200,zIndex:0}} />;
}
