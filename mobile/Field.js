import React, {useState} from 'react';
import {TextInput} from 'react-native';

export default function Field({style, ...props}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return <TextInput {...props}
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={[{padding:12, borderWidth:1, borderRadius:14, borderColor:'#ded4c8'}, style,
      hovered && {borderColor:'#ba6a49'},
      focused && {borderColor:'#a63e21', borderWidth:2, padding:11}]}
  />;
}
