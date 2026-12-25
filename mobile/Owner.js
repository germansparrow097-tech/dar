import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Image, Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import * as Picker from 'expo-image-picker';
import {manipulateAsync, SaveFormat} from 'expo-image-manipulator';
import {Button, Icon, Tap, Reveal, ink, olive, muted, rust as clay, line} from './UI';
import Field from './Field';
import LocationPicker from './LocationPicker';
import {api} from './useListings';
import {request} from './request';

const rent = price => Number(price).toLocaleString('fr-FR') + ' DH / mois';
const normalize = value => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

async function choosePhoto(avatar = false) {
  const selection = await Picker.launchImageLibraryAsync({mediaTypes:['images']});
  if (selection.canceled) return;
  const {uri,width,height} = selection.assets[0];
  const limit = avatar ? 480 : 1200;
  const actions = Math.max(width,height)>limit ? [{resize:{[width>height?'width':'height']:limit}}] : [];
  const photo = await manipulateAsync(uri,actions,{format:SaveFormat.JPEG,compress:0.8,base64:!avatar});
  return avatar ? (await fetch(photo.uri)).blob() : 'data:image/jpeg;base64,' + photo.base64;
}

function Notice({error, success}) {
  if (!error && !success) return null;
  return <View accessibilityRole="alert" style={[s.row,s.notice,error && {backgroundColor:'#f9e8df'}]}>
    <Icon name={error?'alert-circle-outline':'checkmark-circle'} size={20} color={error?clay:olive}/>
    <Text style={[s.body,s.fill,{color:error?'#94361b':olive}]}>{error || success}</Text>
  </View>;
}

function Input({data, update, name, label, hint, ...props}) {
  const [visible, show] = useState(false);
  const password = name==='password' || name==='confirm';
  return <View style={{gap:6}}>
    <View style={s.row}>
      <Text style={[s.label,s.fill]}>{label}</Text>
      {!!hint && <Text style={s.caption}>{hint}</Text>}
    </View>
    <View style={[s.row,{gap:6}]}>
      <Field accessibilityLabel={label} placeholder={label} placeholderTextColor="#75695f"
        value={String(data[name]??'')} onChangeText={value=>update(name,value)}
        secureTextEntry={password&&!visible} autoCapitalize={password?'none':'sentences'}
        style={[s.input,props.multiline&&{minHeight:100,textAlignVertical:'top'}]} {...props}/>
      {password && <Tap accessibilityRole="button" style={s.round}
        accessibilityLabel={(visible?'Masquer':'Afficher')+' le mot de passe'} onPress={()=>show(!visible)}>
        <Icon name={visible?'eye-off-outline':'eye-outline'} size={21} color={ink}/>
      </Tap>}
    </View>
  </View>;
}

function Account({registerInitially,publish,busy,run,error,clear,scrollTop,signIn}) {
  const [pending,confirm]=useState(false);
  const [register,toggle] = useState(registerInitially);
  const [data,set] = useState({});
  const field = {data,update:(name,value)=>set(prev=>({...prev,[name]:value})),editable:!busy};
  function submit() {
    Keyboard.dismiss();
    run(async()=>{
      if (register && data.password!==data.confirm) throw Error('Les mots de passe ne correspondent pas.');
      if (register && [...(data.password||'')].length<10) throw Error('Choisissez un mot de passe de 10 caractères minimum.');
      if (!data.email?.trim() || !data.password) throw Error('Saisissez votre adresse e-mail et votre mot de passe.');
      if (register && !(data.first?.trim() && data.last?.trim() && data.phone?.trim())) throw Error('Complétez votre nom et votre téléphone.');
      const user = await request(register?'register':'login',data);
      if(user.pending){
        set({email:data.email.trim(),code:''});
        confirm(true);
        scrollTop();
        return;
      }
      await signIn(user);
    });
  }
  if(pending)return <>
    <Text style={s.heading}>Confirmez votre e-mail</Text>
    <Text style={s.body}>Consultez {data.email}. Entrez le code reçu ou utilisez le lien de confirmation puis connectez-vous.</Text>
    <Input {...field} name="code" label="Code de confirmation" keyboardType="numeric" autoComplete="one-time-code"/>
    <Notice error={error}/>
    <Button primary disabled={busy||!data.code.trim()} onPress={()=>run(async()=>signIn(await request('confirm',data)))}>Confirmer</Button>
    <Button disabled={busy} onPress={()=>run(()=>request('resend',data))}>Renvoyer l’e-mail</Button>
    <Button disabled={busy} onPress={()=>{clear();confirm(false);toggle(false);set({email:data.email})}}>Se connecter</Button>
  </>;
  return <>
    <View style={{gap:4}}>
      <Text accessibilityRole="header" style={s.heading}>{register?'Créer un compte':'Se connecter'}</Text>
      <Text style={s.body}>{publish?'Accédez à votre espace pour publier une annonce.':'Retrouvez vos favoris, vos annonces et vos messages.'}</Text>
    </View>
    {register && <>
      <Input {...field} name="first" label="Prénom" autoComplete="given-name" maxLength={80}/>
      <Input {...field} name="last" label="Nom" autoComplete="family-name" maxLength={80}/>
      <Input {...field} name="phone" label="Téléphone" keyboardType="phone-pad" autoComplete="tel"/>
    </>}
    <Input {...field} name="email" label="Adresse e-mail" keyboardType="email-address" autoCapitalize="none"
      autoComplete="email" autoCorrect={false} maxLength={254}/>
    <Input {...field} name="password" label="Mot de passe" hint={register?'10 caractères minimum':null}
      autoComplete={register?'new-password':'current-password'} autoCorrect={false} onSubmitEditing={register?undefined:submit}/>
    {register && <Input {...field} name="confirm" label="Confirmer le mot de passe" autoComplete="new-password"
      autoCorrect={false} onSubmitEditing={submit}/>}
    <Notice error={error}/>
    <Button primary disabled={busy} onPress={submit}>{busy?'Connexion…':register?'Créer mon compte':'Connexion'}</Button>
    <Button disabled={busy} onPress={()=>{
      set(data.email?{email:data.email}:{});
      clear();
      toggle(!register);
      scrollTop();
    }}>{register?'Déjà inscrit ?':'Créer un compte'}</Button>
  </>;
}

const steps = ['Photos','Les détails','Localisation'];
function Progress({step}) {
  return <View style={s.track} accessible accessibilityLabel={'Étape '+(step+1)+' sur 4'}>
    {steps.map((title,i)=><View key={title} style={[s.fill,s.center,{gap:6}]}>
      <View style={s.track}>
        <View style={[s.line,i<=step&&s.reached,i===0&&s.noLine]}/>
        <View style={[s.dot,i<=step&&s.reached]}>
          {i<step ? <Icon name="checkmark" size={15} color="white"/> :
            <Text style={[s.caption,i===step&&{color:'white'}]}>{i+1}</Text>}
        </View>
        <View style={[s.line,i<step&&s.reached,i===2&&s.noLine]}/>
      </View>
      <Text style={[s.caption,i===step&&{fontFamily:'DMBold',color:clay}]}>{title}</Text>
    </View>)}
  </View>;
}

function PhotoGallery({pics,replace,busy,run}) {
  const [selected,select] = useState(0);
  const preview = !replace;
  const source = pic => ({uri:pic.startsWith('/') ? api+pic : pic});
  function add() {
    run(async()=>{
      const photo = await choosePhoto();
      if (!photo) return;
      if (pics.reduce((sum,pic)=>sum+pic.length,photo.length)>10*1024*1024-20000)
        throw Error('Ces images dépassent 10 Mo. Retirez une photo ou choisissez une image plus légère.');
      replace([...pics,photo]);
      select(pics.length);
    });
  }
  return <>
    {pics.length===0 ? <Tap accessibilityRole="button" onPress={add} disabled={busy} style={s.drop}>
      <View style={[s.round,{backgroundColor:'#f8e6d8',width:58,height:58,borderRadius:30}]}>
        <Icon name="images-outline" size={28} color={clay}/>
      </View>
      <Text style={[s.label,{color:clay}]}>{busy?'Préparation…':'Ajouter une photo'}</Text>
      <Text style={s.caption}>Jusqu’à 10 photos</Text>
    </Tap> : <>
      <View>
        <Image source={source(pics[selected])} accessibilityLabel={'Photo '+(selected+1)} style={s.photo}/>
        <View style={[s.row,s.badge]}>
          <Icon name={selected?'images-outline':'star'} size={14} color="white"/>
          <Text style={s.badgeLabel}>{selected===0?'Couverture':(selected+1)+' / '+pics.length}</Text>
        </View>
      </View>
      {pics.length>1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
        {pics.map((pic,i)=><Tap key={i} accessibilityRole="button" accessibilityState={{selected:i===selected}}
          accessibilityLabel={'Voir la photo '+(i+1)} disabled={busy} onPress={()=>select(i)}
          style={[s.thumb,i===selected&&{borderColor:clay}]}>
          <Image source={source(pic)} style={{width:84,height:62,borderRadius:10}}/>
        </Tap>)}
      </ScrollView>}
      {!preview && <>
        {selected!==0 && <Button icon="star-outline" disabled={busy} onPress={()=>{
          replace([pics[selected],...pics.filter((_,i)=>i!==selected)]);
          select(0);
        }}>Choisir comme couverture</Button>}
        <View style={s.row}>
          {pics.length<10 && <View style={s.fill}>
            <Button icon="add-outline" disabled={busy} onPress={add}>{busy?'Préparation…':'Ajouter une photo'}</Button>
          </View>}
          <Tap style={[s.row,{padding:8,minHeight:44}]} accessibilityRole="button" disabled={busy}
            onPress={()=>{replace(pics.filter((_,i)=>i!==selected)); select(0)}}>
            <Icon name="trash-outline" color={clay} size={18}/><Text style={[s.caption,{color:clay}]}>Retirer</Text>
          </Tap>
        </View>
      </>}
    </>}
  </>;
}

function ListingSummary({home}) {
  return <View style={{gap:5}}>
    <Text style={s.title}>{home.title}</Text>
    <View style={s.row}>
      <Icon name="location-outline" size={17} color={muted}/>
      <Text style={[s.body,s.fill]}>{home.area}, {home.city}</Text>
    </View>
    <Text style={s.price}>{rent(home.price)}</Text>
    <View style={s.row}>
      <Icon name="bed-outline" size={18}/>
      <Text style={[s.body,s.fill]}>{home.rooms} chambre{Number(home.rooms)>1?'s':''} · {home.type}</Text>
    </View>
  </View>;
}

function Editor({initial,centers,save,cancel,busy,run,error,clear,scrollTop}) {
  const [data,set] = useState(initial);
  const [step,go] = useState(0);
  const [point,change] = useState(initial.coordinate);
  const {pics,city,area,title,price,rooms,type,desc} = data;
  const cityCenter = centers.find(h=>normalize(h.city)===normalize(city))?.coordinate;
  const center = (normalize(city)===normalize(initial.city) && initial.coordinate) || cityCenter;
  const field = {data,update:(name,value)=>{
    if (name==='city' && normalize(value)!==normalize(city)) change(null);
    set(prev=>({...prev,[name]:value}));
  },editable:!busy,maxLength:150};
  function transition(next) {
    Keyboard.dismiss();
    clear();
    go(next);
    scrollTop();
  }
  function proceed() {
    if (step===3) return save({...data,coordinate:point});
    run(async()=>{
      if (step===0 && !pics.length) throw Error('Ajoutez au moins une photo pour continuer.');
      if (step===1) {
        if (![title,desc,type].every(x=>x?.trim())) throw Error('Complétez le titre, la description et le type de logement.');
        if (![rooms,price].every(x=>/^[1-9]\d*$/.test(x)&&Number.isSafeInteger(Number(x))))
          throw Error('Indiquez le loyer et le nombre de chambres en chiffres entiers supérieurs à zéro.');
      }
      if (step===2) {
        if (!city?.trim() || !area?.trim()) throw Error('Indiquez la ville et le quartier.');
        if (!point) throw Error('Sélectionnez une position sur la carte.');
      }
      transition(step+1);
    });
  }
  return <>
    <View style={s.row}>
      <Tap accessibilityLabel={step?'Retour':'Annuler'} style={s.round} disabled={busy}
        onPress={()=>step?transition(step-1):cancel()}>
        <Icon name="chevron-back" size={23}/>
      </Tap>
      <Text accessibilityRole="header" style={[s.title,s.fill]}>{step===3?'Aperçu de l’annonce':data.id?'Modifier l’annonce':'Publier une annonce'}</Text>
    </View>
    <Progress step={step}/>
    <Reveal key={step} style={s.stack}>
      {step<3 && <View style={{gap:4}}>
        <Text style={s.title}>{steps[step]}</Text>
        <Text style={s.body}>{[
          'La première photo sera la couverture de votre annonce.',
          'Présentez votre logement aux futurs locataires.',
          'Indiquez une position approximative, visible par tous.'
        ][step]}</Text>
      </View>}
      {step===0 && <PhotoGallery pics={pics} replace={newPics=>field.update('pics',newPics)} busy={busy} run={run}/>}
      {step===1 && <>
        <Input {...field} name="title" label="Titre"/>
        <Input {...field} name="desc" label="Description" multiline maxLength={3000} hint={(desc||'').length+' / 3000'}/>
        <Input {...field} name="price" label="Loyer mensuel (DH)" keyboardType="numeric"/>
        <Input {...field} name="type" label="Type de logement"/>
        <View style={[s.row,{flexWrap:'wrap'}]}>
          {['Appartement','Studio','Maison','Villa'].map(label=>
            <Tap key={label} style={[s.chip,type===label&&{backgroundColor:olive}]} accessibilityState={{selected:type===label}}
              onPress={()=>field.update('type',label)}>
              <Text style={[s.caption,{color:type===label?'white':ink}]}>{label}</Text>
            </Tap>)}
        </View>
        <Input {...field} name="rooms" label="Chambres" keyboardType="numeric"/>
      </>}
      {step===2 && <>
        <Input {...field} name="city" label="Ville"/>
        <Input {...field} name="area" label="Quartier"/>
        <View style={s.row}>
          <Icon name="location-outline" color={clay} size={19}/>
          <Text style={[s.label,s.fill]}>{point?'Position sélectionnée':'Touchez la carte pour placer le repère'}</Text>
        </View>
        <View style={{overflow:'hidden',borderRadius:16}}>
          <LocationPicker center={center} point={point} change={change}/>
        </View>
      </>}
      {step===3 && <View style={s.card}>
        <PhotoGallery pics={pics}/>
        <ListingSummary home={data}/>
        <Text style={[s.body,{color:ink}]}>{desc}</Text>
      </View>}
      <Notice error={error}/>
      <Button primary disabled={busy} icon={step===3?'checkmark-outline':step===2?'eye-outline':'arrow-forward-outline'} onPress={proceed}>
        {step===3?(busy?'Enregistrement…':data.id?'Enregistrer les modifications':'Publier l’annonce'):step===2?'Prévisualiser':'Continuer'}
      </Button>
    </Reveal>
  </>;
}

function Profile({user,version,rows,open,changePhoto,logout,edit,save,busy,error,success}) {
  const {width,fontScale} = useWindowDimensions();
  const stackActions = width < 380 || fontScale > 1.1;
  return <>
    <View style={[s.row,{gap:14}]}>
      {user.hasPhoto ? <Image source={{uri:user.avatar}} style={s.avatar}/> :
        <View style={[s.avatar,s.center]}><Text style={[s.heading,{color:clay}]}>{(user.first[0]+user.last[0]).toUpperCase()}</Text></View>}
      <View style={s.fill}>
        <Text accessibilityRole="header" style={s.title}>{user.first} {user.last}</Text>
        <Text style={s.caption} numberOfLines={1}>{user.email}</Text>
        <Tap disabled={busy} onPress={changePhoto} style={[s.row,{minHeight:40}]}>
          <Icon name="camera-outline" size={18} color={clay}/>
          <Text style={[s.label,{color:clay,flexShrink:1}]}>{user.hasPhoto?'Changer ma photo':'Ajouter ma photo'}</Text>
        </Tap>
      </View>
    </View>
    <Favorites open={open}/>
    <Notice error={error} success={success}/>
    <Text style={s.title}>Mes annonces</Text>
    {rows.length===0 && <View style={[s.center,{gap:6}]}>
      <Image source={require('./photos/tile-2.jpg')} style={{width:142,height:142,borderRadius:24}}/>
      <Text style={s.title}>Votre première annonce</Text>
      <Text style={[s.body,{textAlign:'center'}]}>Ajoutez quelques photos et présentez votre logement.</Text>
    </View>}
    <Button primary icon="add-outline" onPress={()=>open('Publier')}>Publier une annonce</Button>
    {rows.map(home=><View key={home.id} style={s.card}>
      <View>
        <Image source={{uri:home.pic}} style={s.photo}/>
        <View style={[s.row,s.badge,home.rented&&{backgroundColor:ink}]}>
          <Icon name={home.rented?'key-outline':'checkmark'} color="white" size={17}/>
          <Text style={s.badgeLabel}>{home.rented?'Loué':'Annonce publiée'}</Text>
        </View>
      </View>
      <ListingSummary home={home}/>
      <View style={stackActions?{gap:8}:s.row}>
        <Button style={!stackActions&&{flex:1,paddingHorizontal:6}} icon="create-outline" disabled={busy} onPress={()=>edit(home)}>Modifier</Button>
        <Button primary style={[{backgroundColor:olive,borderColor:olive},!stackActions&&{flex:2,paddingHorizontal:6}]}
          disabled={busy} onPress={()=>save({...home,rented:!home.rented})}>
          {home.rented?'Remettre en location':'Marquer comme loué'}
        </Button>
      </View>
    </View>)}
    <Button disabled={busy} icon="log-out-outline" onPress={logout}>Se déconnecter</Button>
  </>;
}

function Favorites({open}) {
  return <Tap style={[s.row,s.card]} onPress={()=>open('Favoris')}>
    <Icon name="heart-outline" color={clay}/>
    <Text style={[s.label,s.fill]}>Logements enregistrés</Text>
    <Icon name="chevron-forward" color={muted} size={18}/>
  </Tap>;
}

export default function Owner({publish,open,centers,onAuth=()=>{},scrollTop=()=>{},registerInitially=false,published=false}) {
  const [user,setUser] = useState();
  const [rows,setRows] = useState([]);
  const [editor,edit] = useState(publish?{pics:[]}:null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [success,notify] = useState(published?'Votre annonce est en ligne.':'');
  const [version,refresh] = useState(Date.now);
  function clear() {setError('');notify('')}
  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {await action()}
    catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  async function loadRows() {
    setRows((await request('listings')).filter(h=>h.mine));
    refresh(Date.now());
  }
  async function load() {
    const account = await request('me');
    if (account && !publish) await loadRows();
    setUser(account);
  }
  useEffect(()=>{if(api!==null) run(load)},[]);
  async function signIn(account) {
    setUser(account);
    onAuth(account);
    scrollTop();
    if (!publish) await loadRows();
  }
  function logout() {
    run(async()=>{
      await request('logout',{});
      setUser(null);
      onAuth(null);
      setRows([]);
      clear();
      scrollTop();
    });
  }
  function changePhoto() {
    run(async()=>{
      const photo = await choosePhoto(true);
      if (!photo) return;
      const {avatar}=await request('photo',photo);
      refresh(Date.now());
      setUser({...user,avatar,hasPhoto:true});
      notify('Photo de profil mise à jour.');
    });
  }
  function save(data) {
    run(async()=>{
      await request('listings',data);
      if (publish) return open('Profil','published');
      edit(null);
      scrollTop();
      notify(editor?'Modifications enregistrées.':data.rented?'Logement marqué comme loué.':'Votre annonce est en ligne.');
      await loadRows();
    });
  }
  function cancel() {
    clear();
    if (publish) return open('Profil');
    edit(null);
    scrollTop();
  }
  const state = {busy,run,error,clear,scrollTop};
  if (user && editor) return <Editor {...state} {...{centers,save,cancel}} initial={editor}/>;
  if (user) return <Profile {...{user,version,rows,open,changePhoto,logout,save,busy,error,success}}
    edit={home=>{clear();edit(home);scrollTop()}}/>;
  return <>
    {!publish && !registerInitially && <Favorites open={open}/>}
    {api===null ? <Text style={s.body}>Profil indisponible hors connexion.</Text> : user===undefined ?
      error ? <><Notice error={error}/><Button onPress={()=>run(load)}>Réessayer</Button></> :
        <ActivityIndicator size="large" color={clay} accessibilityLabel="Chargement du profil"/> :
      <Account {...state} {...{registerInitially,publish,signIn}}/>}
  </>;
}

const s = StyleSheet.create({
  stack:{gap:14},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  fill:{flex:1,minWidth:0},
  center:{alignItems:'center',justifyContent:'center'},
  heading:{fontFamily:'DMHeavy',fontSize:29,color:ink,letterSpacing:-0.8},
  title:{fontFamily:'DMHeavy',fontSize:22,color:ink,letterSpacing:-0.55},
  price:{fontFamily:'DMBold',fontSize:20,color:clay},
  label:{fontFamily:'DMBold',fontSize:15,color:ink},
  body:{fontFamily:'DM',fontSize:15,lineHeight:21,color:muted},
  caption:{fontFamily:'DM',fontSize:13,color:muted},
  input:{backgroundColor:'#fffdf9',color:ink,fontSize:16,fontFamily:'DM',minHeight:48,flex:1,minWidth:0},
  chip:{backgroundColor:'#efe8de',borderRadius:18,paddingVertical:9,paddingHorizontal:12},
  round:{borderRadius:22,backgroundColor:'#f1eae1',width:44,height:44,alignItems:'center',justifyContent:'center'},
  notice:{backgroundColor:'#eceee1',padding:12,borderRadius:14},
  card:{backgroundColor:'#fffdf9',borderWidth:1,borderColor:line,borderRadius:18,padding:12,gap:12},
  photo:{aspectRatio:1.82,width:'100%',borderRadius:13,backgroundColor:'#f6ede5'},
  avatar:{height:84,width:84,borderRadius:42,backgroundColor:'#f8e6d8'},
  badge:{position:'absolute',top:10,left:10,backgroundColor:olive,paddingHorizontal:12,paddingVertical:6,borderRadius:18},
  badgeLabel:{color:'white',fontFamily:'DMBold',fontSize:13},
  drop:{minHeight:225,borderWidth:1,borderStyle:'dashed',borderColor:'#c2937e',backgroundColor:'#fffaf5',
    borderRadius:18,gap:8,alignItems:'center',justifyContent:'center'},
  thumb:{borderRadius:14,borderWidth:2,borderColor:'transparent',padding:2},
  track:{width:'100%',flexDirection:'row',alignItems:'center'},
  dot:{width:25,height:25,borderRadius:13,backgroundColor:'#eee5da',alignItems:'center',justifyContent:'center'},
  line:{flex:1,height:2,backgroundColor:line},
  reached:{backgroundColor:clay},
  noLine:{backgroundColor:'transparent'}
});
