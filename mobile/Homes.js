import React,{useEffect,useRef,useState} from 'react';
import {Image,Modal,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {Tap,Button,Icon,Reveal,ink,line,muted,olive,paper,rust} from './UI';
import {rent,bedrooms} from './samples';
import {api} from './useListings';

export function Heart({home,favorites,style}){
  const saved=favorites.saved.includes(home.id);
  return <Tap accessibilityLabel={saved?'Retirer des favoris':'Ajouter aux favoris'} accessibilityState={{selected:saved}}
    style={[s.circle,style]} scale={0.8} onPress={()=>favorites.toggle(home.id)}>
    <Icon name={saved?'heart':'heart-outline'} size={24} color={saved?rust:ink}/>
  </Tap>;
}
function Location({home}){
  return <View style={s.inline}><Icon name="location-outline" size={16} color={muted}/>
    <Text numberOfLines={1} style={s.small}>{home.area}, {home.city}</Text></View>;
}
function Price({home,small}){
  return <Text style={[s.price,small&&{fontSize:17}]}>{rent(home.price)}<Text style={[s.month,small&&{fontSize:13}]}> / mois</Text></Text>;
}
export function HomeCard({home,favorites,onOpen}){
  return <View style={s.card}>
    <Tap onPress={onOpen} accessibilityLabel={home.title+', '+home.city} scale={0.985}>
      <View style={{width:'100%',aspectRatio:1.54}}>
        <Image source={home.source} resizeMode="cover" style={{width:'100%',height:'100%',borderRadius:18}}/>
        <View style={s.badge}><Text numberOfLines={1} style={s.badgeLabel}>{home.type}{!home.shared?'  ·  Exemple':''}</Text></View>
      </View>
      <View style={s.info}>
        <Text numberOfLines={2} style={s.title}>{home.title}</Text>
        <Location home={home}/>
        <View style={[s.inline,{justifyContent:'space-between',marginTop:4,flexWrap:'wrap'}]}>
          <Price home={home}/>
          <View style={s.inline}><Icon name="bed-outline" size={18}/><Text style={s.meta}>{bedrooms(home.rooms)}</Text></View>
        </View>
      </View>
    </Tap>
    <Heart home={home} favorites={favorites} style={{position:'absolute',right:12,top:12}}/>
  </View>;
}
export function MapCard({home,onOpen}){
  return <Reveal key={home.id}>
    <Tap style={s.preview} onPress={onOpen}>
      <Image source={home.source} style={{width:'29%',height:96,borderRadius:13}}/>
      <View style={{flex:1,gap:5}}>
        <Text style={[s.title,{fontSize:17}]} numberOfLines={2}>{home.title}</Text>
        <Location home={home}/>
        <Price home={home} small/>
      </View>
      <Icon name="chevron-forward" size={18}/>
    </Tap>
  </Reveal>;
}

function Gallery({home,index,select,full,onPress}){
  const [{width,height},measure]=useState({width:0,height:0});
  const ref=useRef(null);
  const photos=home.photos||home.pics.map(pic=>({uri:api+pic}));
  useEffect(()=>{
    ref.current?.scrollTo({x:index*width,animated:false});
  },[width,full]);
  function advance(delta){
    ref.current?.scrollTo({x:(index+delta)*width,animated:true});
  }
  return <View style={full?{flex:1}:{width:'100%',aspectRatio:1.28,maxHeight:435}}
    onLayout={event=>measure(event.nativeEvent.layout)}>
    {!!width&&<ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
      scrollEventThrottle={55} onScroll={e=>select(Math.max(0,Math.min(photos.length-1,Math.round(e.nativeEvent.contentOffset.x/width))))}>
      {photos.map((photo,i)=><Tap key={i} scale={1} style={{width,height}} accessibilityLabel={full?'Fermer la photo':'Agrandir la photo'} onPress={onPress}>
        <Image source={photo} style={{width:'100%',height:'100%'}} resizeMode={full?'contain':'cover'}/>
      </Tap>)}
    </ScrollView>}
    {photos.length>1&&<>
      <View style={s.counter}>
        {index>0&&<Tap accessibilityLabel="Photo précédente" hitSlop={8} onPress={()=>advance(-1)}><Icon name="chevron-back" color="white" size={18}/></Tap>}
        <Text style={{color:'white',fontFamily:'DMBold'}}>{index+1} / {photos.length}</Text>
        {index<photos.length-1&&<Tap accessibilityLabel="Photo suivante" hitSlop={8} onPress={()=>advance(1)}><Icon name="chevron-forward" color="white" size={18}/></Tap>}
      </View>
    </>}
  </View>;
}
export function Details({home,back,open,favorites,showMap}){
  const [index,select]=useState(0);
  const [full,expand]=useState(false);
  const {height}=useWindowDimensions();
  return <>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:12}}>
      <View>
        <Gallery {...{home,index,select}} full={false} key={String(full)} onPress={()=>expand(true)}/>
        <Tap accessibilityLabel="Retour" onPress={back} style={[s.circle,{position:'absolute',left:16,top:16}]}><Icon name="arrow-back"/></Tap>
        <Heart home={home} favorites={favorites} style={{position:'absolute',right:16,top:16}}/>
      </View>
      <View style={{gap:11,paddingHorizontal:19,paddingTop:16}}>
        <Text style={[s.title,{fontSize:26}]}>{home.title}</Text>
        <Location home={home}/>
        <Price home={home}/>
        <View style={[s.inline,{flexWrap:'wrap'}]}>
          <View style={s.tag}><Icon name="business-outline" size={17}/><Text style={s.meta}>{home.type}</Text></View>
          <View style={s.tag}><Icon name="bed-outline" size={18}/><Text style={s.meta}>{bedrooms(home.rooms)}</Text></View>
        </View>
        <Text style={s.desc}>{home.desc}</Text>
        <Tap style={s.geo} onPress={showMap}>
          <Icon name="map-outline" color={olive} size={24}/>
          <Text style={{fontFamily:'DMBold',color:ink,flex:1}}>Voir sur la carte</Text>
          <Icon name="chevron-forward" size={18}/>
        </Tap>
        <View style={[s.inline,{gap:10,marginTop:3}]}>
          <View style={[s.circle,{backgroundColor:'#f6e3d8'}]}><Text style={{fontFamily:'DMHeavy',color:rust,fontSize:18}}>{home.owner[0]}</Text></View>
          <View style={{flex:1}}><Text style={s.meta}>{home.owner}</Text>
            <Text style={s.small}>{home.shared?'Propriétaire':'Exemple · conversation de test'}</Text></View>
        </View>
      </View>
    </ScrollView>
    <View style={{paddingHorizontal:18,paddingVertical:height>700?10:5}}>
      <Button primary icon={home.mine?'create-outline':'chatbubble-outline'} onPress={()=>home.mine?open('Profil'):open('Conversation',home.id)}>
        {home.mine?'Mes annonces':'Contacter le propriétaire'}
      </Button>
    </View>
    {full&&<Modal visible onRequestClose={()=>expand(false)} animationType="fade">
      <View style={{flex:1,backgroundColor:'#1c1815',paddingVertical:46}}>
        <Gallery {...{home,index,select}} full onPress={()=>expand(false)}/>
        <Tap accessibilityLabel="Fermer" onPress={()=>expand(false)} style={[s.circle,{position:'absolute',right:20,top:50}]}><Icon name="close"/></Tap>
      </View>
    </Modal>}
  </>;
}
export function Empty({saved,onReset}){
  return <View style={{paddingVertical:28,gap:16,alignItems:'center'}}>
    {saved?<Image source={require('./photos/tile-3.jpg')} style={{width:164,height:164,borderRadius:12}}/>:<Icon name="search-outline" size={40} color={olive}/>}
    <Text style={[s.title,{textAlign:'center'}]}>{saved?'Aucun logement enregistré':'Aucun logement trouvé'}</Text>
    <Text style={[s.small,{textAlign:'center'}]}>{saved?'Touchez le cœur sur une annonce pour la retrouver ici.':'Essayez un autre quartier ou modifiez vos filtres.'}</Text>
    <Button primary onPress={onReset}>{saved?'Explorer les logements':'Réinitialiser la recherche'}</Button>
  </View>;
}

const s=StyleSheet.create({
  inline:{flexDirection:'row',alignItems:'center',gap:5},
  circle:{backgroundColor:'#fffdf7',width:41,height:41,borderRadius:23,justifyContent:'center',alignItems:'center'},
  info:{paddingHorizontal:15,paddingVertical:12,gap:5},
  card:{borderRadius:19,backgroundColor:'#fffdf9',borderWidth:1,borderColor:'#eee4da',boxShadow:'0px 3px 9px rgba(69,44,18,0.045)'},
  preview:{flexDirection:'row',gap:12,alignItems:'center',padding:11,borderWidth:1,borderColor:line,borderRadius:19,backgroundColor:'#fffdf9'},
  price:{fontSize:21,color:rust,fontFamily:'DMHeavy',letterSpacing:-.45},
  month:{fontSize:16,fontFamily:'DMBold'},
  badge:{position:'absolute',left:12,top:13,backgroundColor:'rgba(255,253,247,.94)',borderRadius:22,paddingVertical:6,paddingHorizontal:11,maxWidth:'72%'},
  badgeLabel:{fontFamily:'DMBold',color:ink,fontSize:12.5},
  title:{fontFamily:'DMHeavy',fontSize:21,letterSpacing:-.65,color:ink},
  small:{fontFamily:'DM',color:muted,fontSize:15,flexShrink:1},
  meta:{fontFamily:'DMBold',color:ink,fontSize:14,flexShrink:1},
  tag:{flexDirection:'row',gap:6,paddingVertical:8,paddingHorizontal:13,borderRadius:22,backgroundColor:'#eeeae0',alignItems:'center',maxWidth:'100%'},
  desc:{fontFamily:'DM',fontSize:15,lineHeight:22,color:'#493f36'},
  geo:{flexDirection:'row',alignItems:'center',gap:12,padding:15,borderWidth:1,borderColor:line,borderRadius:15,backgroundColor:'#e9f1ea'},
  counter:{position:'absolute',bottom:14,right:16,paddingHorizontal:12,paddingVertical:9,borderRadius:23,backgroundColor:'rgba(25,20,15,.76)',flexDirection:'row',alignItems:'center',gap:10}
});
