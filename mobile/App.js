import Owner from './Owner';
import {useNotificationRoute} from './Push';
import Field from './Field';
import Messages from './Messages';
import {api,useListings} from './useListings';
import RentalMap from './RentalMap';
import React,{useState} from 'react';
import {SafeAreaView,StatusBar,View,ScrollView,Text,Pressable,Image,StyleSheet} from 'react-native';

const images=[require('./photos/salon.jpg'),require('./photos/studio.jpg'),require('./photos/tile-0.jpg')];
const samples=[
 ['Appartement lumineux','Casablanca','Gauthier',4500,2,'Yasmine',0,33.589,-7.632],
 ['Studio avec terrasse','Rabat','Agdal',3200,1,'Mehdi',1,33.995,-6.851],
 ['Maison avec patio','Marrakech','Guéliz',6400,3,'Salma',2,31.634,-8.011],
 ['Studio ensoleillé','Tanger','Malabata',3700,1,'Amine',1,35.779,-5.773],
 ['Appartement familial','Fès','Agdal',4100,3,'Nora',0,34.038,-5.004],
 ['Maison du quartier','Agadir','Talborjt',5300,2,'Idriss',2,30.425,-9.593]
].map(([title,city,area,price,rooms,owner,image,latitude,longitude],id)=>({coordinate:{latitude,longitude},id,title,city,area,price,rooms,owner,image}));
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function Button({children,label,onPress,active=false}){return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.button,active&&s.on]}><Text style={{color:active?'white':'#392e24',fontWeight:'600'}}>{children}</Text></Pressable>}
export default function App(){
 const [tab,setTab]=useState('Accueil'),[query,search]=useState(''),[budget,limit]=useState(''),[selected,select]=useState(null),[saved,save]=useState([1]),[threads,write]=useState({0:['Bonjour, samedi matin est disponible pour une visite.']}),[draft,type]=useState('');
 const {homes:listings,offline}=useListings(samples,tab);
 const [pin,setPin]=useState(null);
 const [previous,setPrevious]=useState('Accueil');
 const h=listings.find(item=>item.id===selected),rent=h=>h.price.toLocaleString('fr-FR')+' DH / mois';
 function open(t,id=null){if(t==='Détails')setPrevious(tab);setTab(t);select(id);type('')}
 useNotificationRoute(open);
 function heart(id){save(previous=>previous.includes(id)?previous.filter(x=>x!==id):[...previous,id])}
 const visible=React.useMemo(()=>listings.filter(h=>tab==='Favoris'?saved.includes(h.id):normalize(h.city+' '+h.area+' '+h.title).includes(normalize(query.trim()))&&(!budget||h.price<=Number(budget))),[query,budget,tab,saved,listings]);
 const chosen=visible.find(home=>home.id===pin)||visible[0];
 return <SafeAreaView style={s.screen}><StatusBar barStyle="dark-content"/><View style={s.page}><View style={s.header}><Text style={s.logo}>dar<Text style={s.accent}>.</Text></Text><Text style={s.label}>{offline?'Actualisation impossible':'Démo · annonces et exemples'}</Text></View>
 {tab==='Carte'?<View style={[s.body,{flex:1}]}>
   <Field accessibilityLabel="Ville ou quartier" style={s.input} placeholder="Ville ou quartier" value={query} onChangeText={search}/>
   <Field accessibilityLabel="Budget maximum" style={s.input} placeholder="Budget maximum (DH / mois)" keyboardType="numeric" value={budget} onChangeText={v=>limit(v.replace(/[^0-9]/g,''))}/>
   {chosen ? <>
     <RentalMap key={visible.map(home=>home.id).join('-')} homes={visible} onSelect={setPin}/>
     <Pressable accessibilityRole="button" style={[s.card,{flexDirection:'row',alignItems:'center'}]} onPress={()=>open('Détails',chosen.id)}>
       <Image source={chosen.source || images[chosen.image]} style={{width:90,height:105}}/>
       <View style={[s.info,{flex:1}]}>
         <Text style={{fontWeight:'bold'}}>{chosen.title} ›</Text>
         <Text>{chosen.area}, {chosen.city}</Text>
         <Text style={s.price}>{rent(chosen)}</Text>
       </View>
     </Pressable>
   </>:<Text>Aucun logement trouvé.</Text>}
 </View>:<ScrollView key={tab+selected} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
 {tab==='Profil'||tab==='Publier'?<Owner publish={tab==='Publier'} open={open} centers={samples}/>:
 tab==='Détails'&&h?<><Button onPress={()=>open(previous)}>‹ Retour</Button><ScrollView horizontal>{(h.pics||[null]).map((pic,i)=><Image key={i} source={pic?{uri:api+pic}:images[h.image]} style={[s.photo,{width:340,marginRight:8,borderRadius:16}]}/>)}</ScrollView><Text style={s.heading}>{h.title}</Text><Text>{h.area}, {h.city}</Text><Text style={s.price}>{rent(h)}</Text><Text>{h.rooms} chambre(s) · {h.owner}</Text>{!!h.desc&&<Text>{h.desc}</Text>}<Button onPress={()=>heart(h.id)}>{saved.includes(h.id)?'♥ Enregistré':'♡ Enregistrer'}</Button><Button active onPress={()=>open(h.mine?'Profil':'Conversation',h.id)}>{h.mine?'Mes annonces':'Contacter le propriétaire'}</Button></>:
 tab==='Conversation'&&h?.shared?<Messages home={h} back={()=>open('Messages')}/>:
 tab==='Conversation'&&h?<><Button onPress={()=>open('Messages')}>‹ Messages</Button><Text style={s.heading}>{h.owner}</Text><Text>{h.title} · {h.city}</Text>{(threads[h.id]||[]).map((m,i)=><Text key={i} style={s.bubble}>{m}</Text>)}<Field style={s.input} placeholder="Écrire un message de test" value={draft} onChangeText={type}/><Button active onPress={()=>{if(draft.trim()){write({...threads,[h.id]:[...(threads[h.id]||[]),draft.trim()]});type('')}}}>Envoyer</Button></>:
 tab==='Messages'?<><Text style={s.heading}>Messages</Text><Messages initialThread={selected}/><Text style={s.label}>Conversations de démonstration</Text>{listings.filter(item=>threads[item.id]).map(({id,owner,title})=><Button key={id} onPress={()=>open('Conversation',Number(id))}>{owner} · {title}</Button>)}</>:
 <><Text style={s.heading}>{tab==='Accueil'?'Trouver un logement':'Logements enregistrés'}</Text>{tab==='Accueil'&&<><Field accessibilityLabel="Ville ou quartier" style={s.input} placeholder="Ville ou quartier" value={query} onChangeText={search}/><Field accessibilityLabel="Budget maximum" style={s.input} placeholder="Budget maximum (DH / mois)" keyboardType="numeric" value={budget} onChangeText={v=>limit(v.replace(/[^0-9]/g,''))}/></>}
 {visible.map(h=><View key={h.id} style={s.card}><Pressable accessibilityRole="button" onPress={()=>open('Détails',h.id)}><Image source={h.source || images[h.image]} style={s.photo}/><View style={s.info}><Text style={s.title}>{h.title}</Text><Text>{h.area}, {h.city}</Text><Text style={s.price}>{rent(h)}</Text></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Favori" style={s.heart} onPress={()=>heart(h.id)}><Text style={s.price}>{saved.includes(h.id)?'♥':'♡'}</Text></Pressable></View>)}{!visible.length&&<Text>Aucun logement trouvé.</Text>}</>}
 </ScrollView>}<View style={s.nav}>{['Accueil','Carte','Publier','Messages','Profil'].map(t=><Button label={t} key={t} active={t===tab||t==='Publier'} onPress={()=>open(t)}>{t==='Publier'?'＋':t}</Button>)}</View></View></SafeAreaView>
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#fbf6ef',paddingTop:StatusBar.currentHeight||0},page:{flex:1,width:'100%',maxWidth:412,alignSelf:'center'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,paddingTop:12},logo:{fontFamily:'serif',fontWeight:'bold',fontSize:48,color:'#27221d'},accent:{color:'#a84628'},label:{color:'#716456',fontSize:12},body:{padding:16,gap:12},heading:{fontSize:28,fontWeight:'700',color:'#26211d'},input:{backgroundColor:'#fffaf5',padding:12,borderWidth:1,borderColor:'#ded4c8',borderRadius:14},card:{backgroundColor:'#fffaf3',borderRadius:16,borderWidth:1,borderColor:'#e4d9cb',overflow:'hidden'},photo:{width:'100%',height:200},info:{padding:12,gap:4},title:{fontSize:21,fontWeight:'bold'},price:{color:'#a63e21',fontSize:18,fontWeight:'bold'},heart:{position:'absolute',right:10,top:10,backgroundColor:'#fffaf4',padding:9,borderRadius:24},button:{backgroundColor:'#eee7dc',paddingVertical:12,paddingHorizontal:5,borderRadius:15,alignItems:'center'},on:{backgroundColor:'#a64728'},nav:{flexDirection:'row',justifyContent:'space-evenly',padding:5,borderTopWidth:1,borderColor:'#ddd2c5'},bubble:{backgroundColor:'#e7e7d7',padding:12,borderRadius:14}})
