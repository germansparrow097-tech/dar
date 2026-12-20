import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg,{Path,Circle} from 'react-native-svg';
import {useFonts} from 'expo-font';
import {Fraunces_900Black} from '@expo-google-fonts/fraunces/900Black';
import {DMSans_500Medium} from '@expo-google-fonts/dm-sans/500Medium';
import {DMSans_700Bold} from '@expo-google-fonts/dm-sans/700Bold';
import {DMSans_800ExtraBold} from '@expo-google-fonts/dm-sans/800ExtraBold';

export const ink='#28221d', rust='#a74220', paper='#fcf8f3', muted='#70655d', olive='#175c4c', line='#e7ddd3';
export const primaryFont='DM';
export function useBrandFonts(){
  const [loaded,error]=useFonts({...Ionicons.font,Display:Fraunces_900Black,DM:DMSans_500Medium,DMBold:DMSans_700Bold,DMHeavy:DMSans_800ExtraBold});
  return loaded||!!error;
}

export function Logo(){
  return <View accessibilityLabel="Dar" style={{flexDirection:'row',alignItems:'center',gap:5}}>
    <Svg width={29} height={36} viewBox="17 3 116 143">
      <Path fill="#b25422" fillRule="evenodd" d="M75 5C55 27 20 30 20 68v76l35-5V59l39 15v70h36V68c0-38-36-43-55-63Z"/>
      <Circle cx={86} cy={108} r={4} fill="#b25422"/>
    </Svg>
    <Text allowFontScaling={false} style={{fontFamily:'Display',fontSize:43,letterSpacing:-2.6,color:ink}}>dar<Text style={{color:rust}}>.</Text></Text>
  </View>;
}
export function Icon({name,size=21,color=ink,...props}) {
  return <Ionicons name={name} size={size} color={color} {...props}/>;
}

const Motion=React.createContext(false);
export function MotionProvider({children}) {
  const [reduce,setReduce]=useState(Platform.OS==='web' && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(()=>{});
    const listener=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduce);
    return ()=>listener.remove();
  },[]);
  return <Motion.Provider value={reduce}>{children}</Motion.Provider>;
}
const native=Platform.OS!=='web';
const AnimatedPressable=Animated.createAnimatedComponent(Pressable);
export function Tap({children,onPress,style,disabled=false,scale=0.96,onPressIn,onPressOut,...props}){
  const size=useRef(new Animated.Value(1)).current;
  const reduce=React.useContext(Motion);
  function zoom(toValue){
    if(!reduce) Animated.spring(size,{toValue,speed:32,bounciness:3,useNativeDriver:native}).start();
  }
  return <AnimatedPressable accessibilityRole="button" {...props} onPress={onPress}
    disabled={disabled} onPressIn={e=>{zoom(scale);onPressIn?.(e)}} onPressOut={e=>{zoom(1);onPressOut?.(e)}}
    style={[style,disabled&&{opacity:.5},{transform:[{scale:size}]}]}>{children}</AnimatedPressable>;
}
export function Button({children,onPress,primary=false,disabled=false,icon,style,...props}){
  const color=primary?'#fff':ink;
  return <Tap {...props} onPress={onPress} disabled={disabled} style={[s.button,primary&&{backgroundColor:rust,borderColor:rust},style]}>
    {icon&&<Icon name={icon} color={color} size={20}/>}
    <Text style={{color,fontFamily:'DMBold',fontSize:16,textAlign:'center',flexShrink:1}}>{children}</Text>
  </Tap>;
}
export function Reveal({children,style}){
  const reduce=React.useContext(Motion);
  const progress=useRef(new Animated.Value(reduce?1:0)).current;
  useEffect(()=>{
    if(reduce){progress.setValue(1);return}
    const entry=Animated.timing(progress,{toValue:1,duration:200,useNativeDriver:native});
    entry.start();
    return ()=>entry.stop();
  },[reduce,progress]);
  return <Animated.View style={[style,{opacity:progress,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[8,0]})}]}]}>{children}</Animated.View>;
}
const s=StyleSheet.create({
  button:{minHeight:49,borderWidth:1,borderColor:line,backgroundColor:'#fffdf9',borderRadius:15,paddingHorizontal:15,paddingVertical:12,alignItems:'center',justifyContent:'center',gap:8,flexDirection:'row'}
});
