import React, {useState} from 'react';
import {TextInput} from 'react-native';

export default function Field({style, inset=12, ...props}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return <TextInput placeholderTextColor="#75695f" selectionColor="#a74220" {...props}
    onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={[{fontFamily:'DM',fontSize:16,color:'#28221d',paddingHorizontal:inset,paddingVertical:12, borderWidth:1, borderRadius:14, borderColor:'#9a897b'}, style,
      hovered && {borderColor:'#ba6a49'},
      focused && {borderColor:'#a63e21', borderWidth:2}]}
  />;
}
