import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {
  ActivityIndicator,ImageBackground,BackHandler,FlatList,Keyboard,KeyboardAvoidingView,Platform,
  ScrollView,StatusBar,StyleSheet,Text,useWindowDimensions,View
} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import Owner from './Owner';
import {useNotificationRoute} from './Push';
import Messages from './Messages';
import {useListings} from './useListings';
import RentalMap from './RentalMap';
import {useFavorites} from './useFavorites';
import {centers,samples,fallback} from './samples';
import {Details,Empty,HomeCard,MapCard} from './Homes';
import {Search,initial,filterHomes} from './Search';
import {Button,Icon,Tap,MotionProvider,Reveal,Logo,useBrandFonts,ink,line,muted,paper,rust} from './UI';

const tabs=[['Accueil','home'],['Carte','location'],['Publier','add'],['Messages','chatbubble'],['Profil','person']];
function Nav({active,open,wide}){
  return <View style={wide?s.menu:s.nav}>
    {tabs.map(([tab,icon])=>{
      const selected=active===tab,plus=tab==='Publier';
      const color=plus?'white':selected?rust:muted;
      return <Tap key={tab} accessibilityLabel={tab} accessibilityState={{selected}} onPress={()=>open(tab)}
        style={[wide?s.link:plus?s.plus:s.tab,plus&&wide&&s.publish,selected&&!plus&&wide&&s.active]}>
        <Icon name={plus||selected?icon:icon+'-outline'} color={color} size={wide?20:plus?30:23}/>
        {(wide||!plus)&&<Text numberOfLines={1} maxFontSizeMultiplier={1.3}
          style={{fontFamily:selected||wide?'DMBold':'DM',fontSize:wide?15:12,color}}>{tab}</Text>}
      </Tap>;
    })}
  </View>;
}

function Dar(){
  const {width}=useWindowDimensions();
  const fontsReady=useBrandFonts();
  const [route,navigate]=useState({tab:'Accueil',id:null});
  const {tab,id}=route;
  const [filters,filter]=useState(initial);
  const [pin,setPin]=useState(null);
  const [demoThreads,write]=useState(samples.length?{0:['Bonjour, samedi matin est disponible pour une visite.']}:{});
  const favorites=useFavorites();
  const [examples,showExamples]=useState(samples.length>0);
  const {homes,offline,refresh,refreshing}=useListings(examples?fallback:samples,tab);
  const firstRun=!examples&&!homes.length&&!offline;
  const home=homes.find(h=>h.id===id);
  const feed=useRef(null),editor=useRef(null);
  // Keep the virtualized list mounted while its detail view is open.
  const detail=tab==='Détails';
  const underlay=detail&&['Accueil','Favoris'].includes(route.from?.tab);
  const saved=(underlay?route.from.tab:tab)==='Favoris';
  const cards=tab==='Accueil'||saved||underlay;
  const inbox=tab==='Messages'||tab==='Conversation';
  const map=tab==='Carte';
  const wide=width>=900;
  const columns=width>=1080?3:width>=680?2:1;
  const previous=route.from||{tab:'Accueil',id:null};
  const active=tab==='Détails'?previous.tab:inbox?'Messages':tab;
  const open=useCallback((tab,id=null)=>{
    Keyboard.dismiss();
    navigate(prev=>({tab,id,from:tab==='Détails'||tab==='Conversation'?prev:undefined}));
  },[]);
  useNotificationRoute(open);
  function back(){
    if(route.from) navigate(route.from);
    else if(saved) open('Profil');
    else open('Accueil');
  }
  useEffect(()=>{
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(tab==='Accueil') return false;
      back();
      return true;
    });
    return ()=>sub.remove();
  },[route]);
  const visible=useMemo(()=>saved?homes.filter(h=>favorites.saved.includes(h.id)):filterHomes(homes,filters),
    [homes,filters,saved,favorites.saved]);
  const chosen=visible.find(h=>h.id===pin)||visible[0];
  function change(value){
    filter(value);
    setPin(null);
    feed.current?.scrollToOffset({offset:0,animated:false});
  }
  function showMap(){
    if(!filterHomes([home],filters).length) change(initial);
    setPin(home.id);
    open('Carte');
  }
  function navTo(t){
    if(cards&&t===tab) feed.current?.scrollToOffset({offset:0,animated:true});
    else if(tab!==t||id!==null) open(t);
  }
  const search=<Search value={filters} homes={homes} change={change} wide={wide} compact={width<415}/>;
  const scrollTop=()=>requestAnimationFrame(()=>editor.current?.scrollTo({y:0,animated:false}));
  const owner=tab==='Profil'||tab==='Publier';
  const padded={paddingHorizontal:wide?28:16};
  const menu=<Nav {...{wide,active}} open={navTo}/>;
  if(!fontsReady) return <ActivityIndicator color={rust} style={{flex:1}}/>;
  return <SafeAreaView style={s.screen}>
    <StatusBar barStyle="dark-content"/>
    {(wide||tab!=='Détails')&&<View style={[s.header,padded]}>
      <Tap accessibilityLabel="Dar · Accueil" onPress={()=>navTo('Accueil')}><Logo/></Tap>
      {wide&&menu}
      <Tap accessibilityLabel="Logements enregistrés" onPress={()=>open('Favoris')} style={s.bookmarks}>
        <Icon name={saved?'heart':'heart-outline'} size={24} color={saved?rust:ink}/>
        {favorites.saved.length>0&&<View style={s.count}><Text style={{fontFamily:'DMBold',color:'white',fontSize:11}}>{favorites.saved.length}</Text></View>}
      </Tap>
    </View>}
    {(offline||!!favorites.error)&&<Tap style={s.warning} onPress={()=>{favorites.reload();refresh()}}>
      <Text style={{color:rust,fontFamily:'DM'}}>{offline?'Hors connexion · Réessayer':favorites.error}</Text>
    </Tap>}
    <Reveal key={underlay?route.from.tab+':'+route.from.id:tab+':'+id} style={[s.page,!cards&&!map&&{maxWidth:600}]}>
      {(cards&&!saved||map)&&firstRun?
        refreshing?<ActivityIndicator color={rust} style={{flex:1}}/>:
        <ScrollView contentContainerStyle={[s.welcome,padded]}>
          <ImageBackground source={require('./photos/tile-0.jpg')} resizeMode="cover" style={s.patio}>
            <View style={s.shade}>
              <Text style={s.greeting}>Bienvenue{String.fromCharCode(10)}chez vous.</Text>
              <Text style={s.invite}>Aucun logement en ligne pour le moment. Publiez la première annonce ou explorez les exemples.</Text>
              <Button primary onPress={()=>open('Publier')}>Publier une annonce</Button>
              <Button onPress={()=>{showExamples(true);write({0:['Bonjour, samedi matin est disponible pour une visite.']})}}>Explorer les exemples</Button>
            </View>
          </ImageBackground>
        </ScrollView>:cards?<FlatList ref={feed} key={columns} data={visible} keyExtractor={item=>String(item.id)}
        showsVerticalScrollIndicator={false} numColumns={columns} initialNumToRender={6} windowSize={7}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        refreshing={refreshing} onRefresh={()=>{refresh();favorites.reload()}}
        aria-hidden={!!underlay} importantForAccessibility={underlay?'no-hide-descendants':'auto'}
        style={underlay?{opacity:0}:undefined} pointerEvents={underlay?'none':'auto'}

        contentContainerStyle={[padded,{paddingBottom:12}]}
        ListHeaderComponent={<View style={{gap:15,marginBottom:18,paddingTop:9}}>
          <Text style={[s.title,{fontSize:wide?38:width<370?26:30}]}>{saved?'Logements enregistrés':'Trouver un logement'}</Text>
          {!saved&&search}
        </View>}
        renderItem={({item,index})=><View style={{width:(100/columns)+'%',paddingLeft:(index%columns)*18/columns,
          paddingRight:(columns-1-index%columns)*18/columns,marginBottom:17}}>
          <HomeCard home={item} favorites={favorites} onOpen={()=>open('Détails',item.id)}/>
        </View>}
        ListEmptyComponent={refreshing||saved&&!favorites.ready?<ActivityIndicator color={rust}/>:<Empty saved={saved} onReset={()=>{change(initial);open('Accueil')}}/>}
      />:map?<View style={[s.map,padded]}>
        {search}
        {chosen?<>
          <View style={s.mapFrame}>
            <RentalMap homes={visible} selected={chosen.id} onSelect={setPin}/>
          </View>
          <MapCard home={chosen} onOpen={()=>open('Détails',chosen.id)}/>
        </>:<Empty onReset={()=>change(initial)}/>}
      </View>:owner?<KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}>
        <ScrollView ref={editor} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={s.body}>
          <Owner publish={tab==='Publier'} open={open} centers={centers} onAuth={favorites.auth}
            registerInitially={id==='register'} published={id==='published'} scrollTop={scrollTop}/>
        </ScrollView>
      </KeyboardAvoidingView>:inbox?<Messages home={tab==='Conversation'?home:undefined} initialThread={tab==='Messages'?id:null}
        back={()=>open('Messages')} open={open} homes={homes} userId={favorites.userId} onAuth={favorites.auth}
        demoThreads={demoThreads} onDemoSend={(id,body)=>write(prev=>({...prev,[id]:[...(prev[id]||[]),body]}))}/>
      :home?<Details {...{home,back,open,favorites,showMap}}/>:<Empty onReset={()=>open('Accueil')}/>}
      {underlay&&<View style={[StyleSheet.absoluteFill,{backgroundColor:paper}]}>
        <Reveal style={[s.page,{maxWidth:600}]}>
          {home?<Details {...{home,back,open,favorites,showMap}}/>:<Empty onReset={()=>open('Accueil')}/>}
        </Reveal>
      </View>}
    </Reveal>
    {!wide&&menu}
  </SafeAreaView>;
}
export default function App(){
  return <SafeAreaProvider><MotionProvider><Dar/></MotionProvider></SafeAreaProvider>;
}
const s=StyleSheet.create({
  welcome:{flexGrow:1,width:'100%',maxWidth:720,alignSelf:'center',paddingBottom:18},
  patio:{flex:1,minHeight:480,borderRadius:26,overflow:'hidden',justifyContent:'flex-end'},
  shade:{padding:20,gap:12,backgroundColor:'rgba(31,21,11,.64)',borderTopLeftRadius:24,borderTopRightRadius:24},
  greeting:{fontFamily:'Display',fontSize:42,lineHeight:44,color:'#fffaf5',letterSpacing:-1.7},
  invite:{fontFamily:'DM',fontSize:16,lineHeight:23,color:'white',marginBottom:6},
  screen:{flex:1,backgroundColor:paper},
  page:{flex:1,width:'100%',alignSelf:'center',maxWidth:1280},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:8,width:'100%',maxWidth:1280,alignSelf:'center'},
  title:{fontFamily:'DMHeavy',letterSpacing:-1.1,color:ink},
  bookmarks:{height:44,width:44,backgroundColor:'#fffdfa',borderRadius:25,borderWidth:1,borderColor:line,alignItems:'center',justifyContent:'center'},
  count:{backgroundColor:rust,position:'absolute',top:-4,right:-3,borderRadius:12,minWidth:19,height:19,alignItems:'center',justifyContent:'center'},
  body:{padding:18,gap:14,paddingBottom:36},
  map:{flex:1,gap:12,paddingTop:8,paddingBottom:10},
  mapFrame:{flex:1,minHeight:140,borderRadius:18,overflow:'hidden',backgroundColor:'#f0e9da'},
  warning:{backgroundColor:'#f7e4da',padding:8,alignItems:'center'},
  nav:{backgroundColor:'#fffaf5',flexDirection:'row',alignItems:'center',paddingVertical:8,borderTopWidth:1,borderColor:line},
  tab:{flex:1,gap:3,minHeight:47,justifyContent:'center',alignItems:'center'},
  plus:{justifyContent:"center",alignItems:"center",width:52,height:52,borderRadius:26,backgroundColor:rust,boxShadow:'0px 4px 9px rgba(160,61,29,.2)'},
  menu:{flexDirection:'row',alignItems:'center',gap:5},
  link:{flexDirection:'row',gap:7,paddingHorizontal:16,paddingVertical:12,borderRadius:26,alignItems:'center'},
  publish:{backgroundColor:rust},
  active:{backgroundColor:'#f5e9df'}
});
