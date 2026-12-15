import React, {useEffect,useState} from 'react';
import {Image,Pressable,Text,View,StyleSheet} from 'react-native';
import * as Picker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import Field from './Field';
import LocationPicker from './LocationPicker';
import {api} from './useListings';
import {request} from './request';

function Action({children,onPress,primary,disabled}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[s.button,primary&&{backgroundColor:'#a64728'},disabled&&{opacity:0.5}]}>
    <Text style={{fontWeight:'600',color:primary?'white':'#392e24'}}>{children}</Text>
  </Pressable>;
}

async function choosePhoto(avatar=false) {
  const selection=await Picker.launchImageLibraryAsync({mediaTypes:['images']});
  if(selection.canceled) return;
  const {uri,width,height}=selection.assets[0];
  const limit=avatar?480:1200;
  const actions=Math.max(width,height)>limit?[{resize:{[width>height?'width':'height']:limit}}]:[];
  const photo=await manipulateAsync(uri,actions,{format:SaveFormat.JPEG,compress:0.8,base64:!avatar});
  return avatar ? (await fetch(photo.uri)).blob() : 'data:image/jpeg;base64,'+photo.base64;
}

function fields(data,setData,configs) {
  return configs.map(([key,label,keyboardType='default'])=>
    <Field key={key} accessibilityLabel={label} placeholder={label} value={String(data[key]??'')}
      secureTextEntry={key==='password'||key==='confirm'} keyboardType={keyboardType}
      autoCapitalize="none" multiline={key==='desc'} style={{backgroundColor:'#fffaf5'}}
      onChangeText={value=>setData(prev=>({...prev,[key]:value}))}/>);
}

function Editor({initial,centers,save,cancel,busy,run}) {
  const [data,set]=useState(initial);
  const [step,go]=useState(0);
  const [point,change]=useState(initial.coordinate);
  const {pics,city,area,title,price,rooms,type,desc}=data;
  const center=(city===initial.city&&initial.coordinate)||centers.find(h=>h.city.toLowerCase()===city?.trim().toLowerCase())?.coordinate||centers[0].coordinate;
  const ready=[pics.length>0,[title,desc,type].every(x=>x?.trim())&&[rooms,price].every(x=>/^[1-9]\d*$/.test(x)),
    city?.trim()&&area?.trim()&&point,true][step];
  return <>
    <Text style={s.heading}>{['Photos','Les détails','Localisation','Aperçu de l’annonce'][step]}</Text>
    <Text>Étape {step+1} / 4</Text>
    {(step===0||step===3)&&pics.map((pic,i)=><View key={i} style={s.card}>
      <Image source={{uri:pic.startsWith('/')?api+pic:pic}} style={s.photo}/>
      {step===0&&<>
        {i===0?<Text>Couverture</Text>:<Action onPress={()=>set({...data,pics:[pic,...pics.filter((_,j)=>j!==i)]})}>Choisir comme couverture</Action>}
        <Action onPress={()=>set({...data,pics:pics.filter((_,j)=>j!==i)})}>Retirer</Action>
      </>}
    </View>)}
    {step===0&&pics.length<10&&<Action disabled={busy} onPress={()=>run(async()=>{
      const photo=await choosePhoto();
      if(photo) set(prev=>({...prev,pics:[...prev.pics,photo]}));
    })}>Ajouter une photo</Action>}
    {step===1&&fields(data,set,[['title','Titre'],['desc','Description'],['price','Loyer mensuel (DH)','numeric'],['type','Type de logement'],['rooms','Chambres','numeric']])}
    {step===2&&<>
      {fields(data,update=>{change(null);set(update)},[["city","Ville"]])}
      {fields(data,set,[["area","Quartier"]])}
      <Text>Touchez la carte pour indiquer une position approximative publique.</Text>
      <LocationPicker center={center} point={point} change={change}/>
      {point&&<Text>Position sélectionnée</Text>}
    </>}
    {step===3&&<><Text style={s.title}>{title}</Text><Text>{area}, {city}</Text>
      <Text>{price} DH / mois · {type} · {rooms} chambre(s)</Text><Text>{desc}</Text></>}
    <Action primary disabled={!ready||busy} onPress={()=>step===3?save({...data,coordinate:point}):go(step+1)}>
      {step===3?(data.id?'Enregistrer les modifications':'Publier l’annonce'):step===2?'Prévisualiser':'Continuer'}
    </Action>
    <Action disabled={busy} onPress={()=>step?go(step-1):cancel()}>{step?'Retour':'Annuler'}</Action>
  </>;
}

export default function Owner({publish,open,centers}) {
  const [user,setUser]=useState();
  const [rows,setRows]=useState([]);
  const [editor,edit]=useState(publish?{pics:[]}:null);
  const [register,toggle]=useState(false);
  const [form,setForm]=useState({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [version,refresh]=useState(Date.now);
  async function run(action) {
    if(busy) return;
    setBusy(true);
    setError('');
    try {await action()}
    catch(e){setError(e.message)}
    finally {setBusy(false)}
  }
  async function load() {
    const account=await request('me');
    setUser(account);
    setRows(account?(await request('listings')).filter(h=>h.mine):[]);
    refresh(Date.now());
  }
  useEffect(()=>{if(api!==null) run(load)},[]);
  function save(data) {
    run(async()=>{
      await request('listings',data);
      if(publish){open("Profil");return}
      edit(null);
      await load();
    });
  }
  return <>
    {!publish&&!editor&&<Action onPress={()=>open('Favoris')}>♡ Logements enregistrés</Action>}
    {api===null?<Text>Profil indisponible hors connexion.</Text>:user===undefined?
      <Action disabled={busy} onPress={()=>run(load)}>{busy?'Chargement…':'Réessayer'}</Action>:
    !user?<>
      <Text style={s.heading}>{register?'Créer un compte':'Se connecter'}</Text>
      {register&&fields(form,setForm,[['first','Prénom'],['last','Nom'],['phone','Téléphone','phone-pad']])}
      {fields(form,setForm,[['email','Adresse e-mail','email-address'],['password','Mot de passe']])}
      {register&&<><Text>10 caractères minimum</Text>{fields(form,setForm,[['confirm','Confirmer le mot de passe']])}</>}
      <Action primary disabled={busy} onPress={()=>run(async()=>{
        if(register&&form.password!==form.confirm) throw Error('Les mots de passe ne correspondent pas.');
        await request(register?'register':'login',form);
        setForm({});
        await load();
      })}>{register?'Créer mon compte':'Connexion'}</Action>
      <Action disabled={busy} onPress={()=>{setForm({});setError('');toggle(!register)}}>{register?'Déjà inscrit ?':'Créer un compte'}</Action>
    </>:editor?<Editor {...{centers,save,busy,run}} initial={editor} cancel={()=>publish?open('Profil'):edit(null)}/>:
    <>
      {user.hasPhoto&&<Image source={{uri:api+'/api/photo?v='+version}} style={{height:88,width:88,borderRadius:44}}/>}
      <Text style={s.heading}>{user.first} {user.last}</Text><Text>{user.email}</Text>
      <Action disabled={busy} onPress={()=>run(async()=>{
        const photo=await choosePhoto(true);
        if(photo){await request('photo',photo);await load()}
      })}>{user.hasPhoto?'Changer ma photo':'Ajouter ma photo'}</Action>
      <Text style={s.title}>Mes annonces</Text>
      <Action primary onPress={()=>publish?edit({pics:[]}):open('Publier')}>Publier une annonce</Action>
      {rows.map(home=><View key={home.id} style={s.card}>
        <Image source={{uri:api+home.pic+'?v='+version}} style={s.photo}/>
        <Text style={s.title}>{home.title}</Text><Text>{home.city} · {home.price} DH / mois · {home.rented?'Loué':'Disponible'}</Text>
        <Action disabled={busy} onPress={()=>edit(home)}>Modifier</Action>
        <Action disabled={busy} onPress={()=>save({...home,rented:!home.rented})}>{home.rented?'Remettre en location':'Marquer comme loué'}</Action>
      </View>)}
      <Action disabled={busy} onPress={()=>run(async()=>{await request('logout',{});setUser(null);setRows([]);toggle(false)})}>Se déconnecter</Action>
    </>}
    {!!error&&<Text accessibilityRole="alert" style={{color:'#a63e21'}}>{error}</Text>}
  </>;
}

const s=StyleSheet.create({
  heading:{fontSize:28,fontWeight:'700',color:'#26211d'},
  title:{fontSize:21,fontWeight:'bold'},
  button:{alignItems:'center',padding:14,backgroundColor:'#eee7dc',borderRadius:14},
  card:{backgroundColor:'#fffaf3',borderRadius:16,padding:10,gap:10},
  photo:{height:185,width:'100%',borderRadius:12}
});
