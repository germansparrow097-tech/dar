// Production exports can exclude the illustrative listings without changing API data.
const salon=require('./photos/salon.jpg');
const terrasse=require('./photos/1600210492486-724fe5c67fb0.jpg');
const patio=require('./photos/tile-0.jpg');
const studio=require('./photos/studio.jpg');
const sejour=require('./photos/1616486338812-3dadae4b4ace.jpg');
const villa=require('./photos/1613977257363-707ba9348227.jpg');
const salle=require('./photos/1600607687920-4e2a09cf159d.jpg');
const lounge=require('./photos/1560448204-e02f11c3d0e2.jpg');

const library=[
 ['Appartement lumineux','Casablanca','Gauthier',4500,2,'Yasmine',33.589,-7.632,[salon,sejour],'Au cœur de Gauthier, un séjour ensoleillé avec balcon, deux chambres et une cuisine équipée. Les cafés, les commerces et le tramway sont à quelques minutes à pied.'],
 ['Studio avec terrasse','Rabat','Agdal',3200,1,'Mehdi',33.995,-6.851,[terrasse,salle],'Un studio meublé avec un coin salon et une terrasse au calme. À proximité de la gare Rabat-Agdal.'],
 ['Maison avec patio','Marrakech','Guéliz',6400,3,'Salma',31.634,-8.011,[patio,salon],'Trois chambres autour d’un patio ombragé par les orangers, dans une rue tranquille de Guéliz.'],
 ['Studio ensoleillé','Tanger','Malabata',3700,1,'Amine',35.779,-5.773,[studio,salle],'Pièce de vie ouverte sur une cuisine équipée et grandes fenêtres à deux pas de la corniche.'],
 ['Appartement familial','Fès','Agdal',4100,3,'Nora',34.038,-5.004,[sejour,lounge],'Trois chambres, un salon traversant et de nombreux rangements. Écoles et marché à proximité.'],
 ['Villa avec piscine','Agadir','Talborjt',8300,4,'Idriss',30.425,-9.593,[villa,lounge,salle],'Grande villa avec jardin, terrasse et piscine privée. Quatre chambres et un double séjour.']
].map(([title,city,area,price,rooms,owner,latitude,longitude,photos,desc],id)=>({
  id,title,city,area,price,rooms,owner,coordinate:{latitude,longitude},photos,desc,type:title.split(' ')[0],source:photos[0]
}));
export const centers=[...library,{city:'Kénitra',coordinate:{latitude:34.255,longitude:-6.581}},{city:'Salé',coordinate:{latitude:34.047,longitude:-6.811}}];
export const samples=[];
export const fallback=library.slice(0,3);
export function example(row){
  const {latitude,longitude,photo,description,...fields}=row;
  const {photos,source}=library[photo];
  return {...fields,coordinate:{latitude,longitude},type:row.title.split(' ')[0],photos,source,desc:description,shared:false};
}
export const rent=price=>Number(price).toLocaleString('fr-FR')+' DH';
export const bedrooms=n=>n+' chambre'+(n>1?'s':'');
