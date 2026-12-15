let currentThread=null;
let messageTimer;
function openThread(id, listing){
  currentThread=id;
  selected=listing;
  authorize('chat');
}
function liveChat(){
  return '<button onclick="go(\'messages\')">‹ '+t('Messages','الرسائل')+'</button>'+
    '<section id="thread"></section><form class="row composer" onsubmit="sendMessage(event)">'+
    '<input name="msg" required maxlength="4000" placeholder="'+t('Écrire un message…','اكتب رسالة…')+'">'+
    '<button aria-label="Envoyer">➤</button></form>';
}
function pollMessages(){
  clearTimeout(messageTimer);
  const target=document.querySelector('#thread,#inquiries');
  if(!target)return;
  const chat=target.id==='thread';
  const home=homes.find(h=>h.id===selected);
  async function refresh(){
    try{
      const threads=await requestAccount('messages');
      if(!target.isConnected)return;
      if(chat){
        const thread=threads.find(row=>currentThread?row.id===currentThread:row.listing===selected);
        if(thread)currentThread=thread.id;
        const heading=escapeText(thread?.name||home?.owner||'');
        const label=escapeText(thread?.title||home?.title||'');
        const messages=(thread?.messages||[]).map(m=>
          '<p class="bubble '+(m.outgoing?'out':'')+'">'+escapeText(m.body)+'</p>').join('');
        const html='<h2>'+heading+'</h2><p>'+label+'</p>'+messages;
        if(target.innerHTML!==html){
          const nearEnd=document.documentElement.scrollHeight-window.innerHeight-window.scrollY<140;
          target.innerHTML=html;
          if(nearEnd)window.scrollTo(0,document.documentElement.scrollHeight);
        }
      }else{
        target.innerHTML=threads.map(row=>`<button onclick="openThread(${row.id},${row.listing})">
          <b>${escapeText(row.name)}</b> · ${escapeText(row.title)}
          <small>${escapeText(row.messages.at(-1).body)}</small></button>`).join('')||
          t('Aucune conversation pour le moment.','لا توجد محادثات بعد.');
      }
    }catch{
      target.textContent=t('Messages indisponibles. Nouvelle tentative…','تعذر تحميل الرسائل. نحاول مجدداً…');
    }
    if(target.isConnected)messageTimer=setTimeout(refresh,3000);
  }
  refresh();
}
async function sendMessage(event){
  event.preventDefault();
  const form=event.target;
  if(!form.msg.value.trim()||form.querySelector('button').disabled)return;
  form.querySelector('button').disabled=true;
  form.msg.readOnly=true;
  try{
    const result=await requestAccount('messages',{thread:currentThread,listing:selected,body:form.msg.value});
    if(!form.isConnected)return;
    currentThread=result.id;
    form.reset();
    render();
    document.querySelector('.composer input')?.focus();
  }catch{
    alert(t('Envoi impossible. Réessayez.','تعذر الإرسال. حاول مجدداً.'));
  }finally{
    form.msg.readOnly=false;
    form.querySelector('button').disabled=false;
  }
}
