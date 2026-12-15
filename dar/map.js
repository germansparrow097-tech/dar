let activeMap;
const centers = {casablanca:[33.589,-7.632],rabat:[33.995,-6.851],fes:[34.038,-5.004],
  marrakech:[31.634,-8.011],agadir:[30.425,-9.593],tanger:[35.779,-5.773]};
function locationMap() {
  const box=document.getElementById('location-map');
  if (!box) return;
  const map=activeMap=L.map(box,{attributionControl:true});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).on('tileerror',()=>{document.getElementById('tile-error')?.removeAttribute('hidden')}).addTo(map);
  if(page()==='create'){
    const city=document.querySelector('[name=city]');
    const marker=L.marker([0,0]);
    function place(point){
      marker.setLatLng(point).addTo(map);
      draft.coordinate={latitude:point.lat,longitude:point.lng};
    }
    function center(){
      const point=centers[normalizePlace(city.value.trim())];
      map.setView(point||[31.8,-7],point?13:5);
    }
    if(draft.coordinate){
      const {latitude,longitude}=draft.coordinate;
      place(L.latLng(latitude,longitude));
      map.setView(marker.getLatLng(),14);
    }else center();
    city.oninput=()=>{delete draft.coordinate;marker.remove();center()};
    map.on('click',e=>place(e.latlng));
    return;
  }
  const results=filtered().filter(h=>h.coordinate);
  const points=results.map(h=>[h.coordinate.latitude,h.coordinate.longitude]);
  if(!points.length){map.setView([31.8,-7],5);return}
  map.fitBounds(points,{padding:[42,36],maxZoom:14});
  const groups=new Map();
  results.forEach((home,i)=>{
    const key=points[i].join(',');
    if(!groups.has(key))groups.set(key,{point:points[i],items:[]});
    groups.get(key).items.push(home);
  });
  for(const {point,items} of groups.values()){
    const first=items[0];
    const label=items.length===1?Number(first.price)+' DH':items.length+t(' biens',' مساكن');
    const icon=L.divIcon({className:'dar-pin',iconSize:[78,30],html:label});
    const marker=L.marker(point,{icon,title:first.city+' · '+first.area}).addTo(map);
    function chooseHome(home){
      selected=home.id;
      map.closePopup();
      document.querySelector('.map-preview').innerHTML=previewHome(home);
      document.querySelector('.map-city').textContent=home.city+' · '+home.area;
    }
    if(items.length===1)marker.on('click',()=>chooseHome(first));
    else{
      const list=document.createElement('div');
      list.style.cssText='display:grid;gap:4px;max-height:160px;overflow:auto';
      for(const home of items){
        const button=document.createElement('button');
        button.textContent=home.title+' · '+rent(home);
        button.onclick=()=>chooseHome(home);
        list.append(button);
      }
      marker.bindPopup(list);
    }
  }
}
function previewHome(h){
  return card(h)+btn(t('Voir l’annonce','عرض الإعلان'),'detail('+h.id+')');
}
function mapBox(){
  return '<div id="location-map"></div><p id="tile-error" hidden>'+t('Carte indisponible. Consultez les annonces dans Accueil.','الخريطة غير متاحة. تصفح الإعلانات في الرئيسية.')+'</p>';
}
function mapPanel(list,h){
  return h?mapBox()+'<div class="map-preview">'+previewHome(h)+'</div>':'';
}
async function refreshHomes(){
  const response=await fetch('/api/listings');
  if(!response.ok)throw Error('Chargement impossible');
  const shared=await response.json();
  homes=shared.concat(homes.filter(h=>!h.shared));
}
async function publish(home){
  try{
    await requestAccount('listings',{...home,id:home.shared?home.id:undefined});
    await refreshHomes();
    if(home.mine&&!home.shared){
      homes=homes.filter(x=>x.id!==home.id);
      put(scoped('mine'),homes.filter(x=>x.mine&&!x.shared));
    }
    go('mine');render();
  }catch(error){alert(error.message)}
}
