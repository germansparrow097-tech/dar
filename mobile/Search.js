import React,{useState} from 'react';
import {Modal,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Tap,Button,Icon,Reveal,ink,line,muted,olive,paper,rust} from './UI';
import Field from './Field';
import {rent} from './samples';

const aliases={'Kénitra':'القنيطرة','Salé':'سلا',Casablanca:'كازا الدار البيضاء',Gauthier:'غوتييه',Rabat:'الرباط',Agdal:'أكدال',Marrakech:'مراكش',Tanger:'طنجة',Fès:'فاس',Agadir:'أكادير'};
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const initial={query:'',budget:'',type:'',rooms:0};
export function filterHomes(homes,{query,budget,type,rooms}){
  const terms=normalize(query).split(/[\s,]+/).filter(Boolean);
  return homes.filter(h=>{
    const text=normalize([h.city,h.area,h.title,h.type,aliases[h.city],aliases[h.area]].join(' '));
    return terms.every(term=>text.includes(term))&&(!budget||h.price<=Number(budget))&&
      (!type||normalize(h.type)===normalize(type))&&(!rooms||(rooms===4?h.rooms>=4:h.rooms===rooms));
  });
}
const options=[
  ['budget','Budget','wallet-outline','Budget mensuel'],
  ['type','Type','business-outline','Type de logement'],
  ['rooms','Chambres','bed-outline','Nombre de chambres']
];
export function Search({value,change,homes,wide,compact}){
  const [sheet,show]=useState(null);
  const [draft,write]=useState('');
  const title=options.find(([key])=>key===sheet)?.[3];
  const picks=sheet==='rooms'?[1,2,3,4]:sheet==='type'?[...new Set(['Appartement','Maison','Studio','Villa',...homes.map(h=>h.type)])]:['2500','3500','5000','7500','10000'];
  const fmt=(key,v)=>key==='budget'?rent(v):key==='rooms'?(v===4?'4+':v)+' ch.':v;
  return <>
    <View style={[s.controls,wide&&s.inline]}>
      <View style={[{justifyContent:'center'},wide&&{flex:1}]}>
        <Field accessibilityLabel="Ville ou quartier" inset={45} style={s.search} placeholder="Ville ou quartier"
          returnKeyType="search" value={value.query} onChangeText={query=>change({...value,query})}/>
        <View pointerEvents="none" style={{position:'absolute',left:16}}><Icon name="search-outline" size={22}/></View>
        {!!value.query&&<Tap accessibilityLabel="Effacer la recherche" onPress={()=>change({...value,query:''})} style={s.clear}>
          <Icon name="close-circle" size={20} color={muted}/>
        </Tap>}
      </View>
      <View style={[s.inline,{gap:7},wide&&{minWidth:415}]}>
        {options.map(([key,label,icon])=>{
          const active=!!value[key],color=active?'white':ink;
          return <Tap key={key} accessibilityLabel={label} onPress={()=>{write(value[key]);show(key)}}
            style={[s.chip,{flex:key==='rooms'?(active?0.87:1.24):key==='type'?(active?1.1:0.86):1.1},active&&s.active]}>
            {active&&<Icon name="checkmark" size={14} color={color}/>}{!compact&&!active&&<Icon name={icon} size={16} color={color}/>}
            <Text numberOfLines={1} style={{fontFamily:'DMBold',color,fontSize:14,flexShrink:1}}>{active?(value[key]==='Appartement'?'Appt.':fmt(key,value[key])):label}</Text>
            {!active&&<Icon name="chevron-down" size={14} color={color}/>}
          </Tap>;
        })}
      </View>
    </View>
    {!!sheet&&<Modal transparent visible animationType="fade" onRequestClose={()=>show(null)}>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={s.overlay}>
        <Pressable accessibilityLabel="Fermer" onPress={()=>show(null)} style={StyleSheet.absoluteFill}/>
        <Reveal style={s.panel}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:20,paddingBottom:14}}>
            <View style={s.inline}>
              <Text style={{flex:1,fontFamily:'DMHeavy',fontSize:22,color:ink}}>{title}</Text>
              <Tap hitSlop={9} onPress={()=>show(null)} accessibilityLabel="Fermer le filtre"><Icon name="close"/></Tap>
            </View>
            {sheet==='budget'&&<Field accessibilityLabel="Budget maximum" keyboardType="numeric" placeholder="Budget maximum (DH / mois)"
              value={draft} onChangeText={v=>write(v.replace(/\D/g,'').slice(0,9))}/>}
            <View style={[s.inline,{flexWrap:'wrap'}]}>
              {picks.map(pick=><Tap key={pick} onPress={()=>write(pick)} style={[s.chip,pick===draft&&s.active,{paddingHorizontal:16}]}>
                <Text style={{fontFamily:'DMBold',color:pick===draft?'white':ink}}>{fmt(sheet,pick)}</Text>
              </Tap>)}
            </View>
            <Button primary onPress={()=>{change({...value,[sheet]:draft});show(null)}}>Appliquer</Button>
            <Tap style={{alignItems:'center',padding:5}} onPress={()=>{change({...value,[sheet]:initial[sheet]});show(null)}}>
              <Text style={{color:rust,fontFamily:'DMBold',fontSize:16}}>Réinitialiser</Text>
            </Tap>
          </ScrollView>
        </Reveal>
      </KeyboardAvoidingView>
    </Modal>}
  </>;
}
const s=StyleSheet.create({
  controls:{gap:12},
  search:{backgroundColor:'#fffdfa',borderRadius:25,height:50,borderColor:'#9a897b'},
  clear:{position:'absolute',right:4,padding:10},
  inline:{flexDirection:'row',alignItems:'center',gap:10},
  chip:{backgroundColor:paper,borderWidth:1,borderColor:line,borderRadius:25,paddingHorizontal:7,minHeight:40,flexDirection:'row',gap:5,alignItems:'center',justifyContent:'center'},
  active:{backgroundColor:olive,borderColor:olive},
  overlay:{flex:1,justifyContent:'flex-end',alignItems:'center',backgroundColor:'rgba(30,21,12,.4)'},
  panel:{backgroundColor:paper,borderTopLeftRadius:28,borderTopRightRadius:28,width:'100%',maxWidth:510,padding:24,maxHeight:'88%'}
});
