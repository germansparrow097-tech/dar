let member = null;
let registering = true;
let photoVersion = Date.now();
async function requestAccount(action, body) {
  const options = body === undefined ? {} : {
    method: 'POST',
    headers: {'X-Dar-Request': '1','Content-Type':body instanceof File ? body.type : 'application/json'},
    body: body instanceof File ? body : JSON.stringify(body)
  };
  const response = await fetch('/api/'+action,options);
  const result = await response.json().catch(()=>({}));
  if (!response.ok) throw Error(result.error || t('Réessayez avec une image de moins de 5 Mo.','حاول مجددًا بصورة أصغر من 5 ميغابايت.'));
  return result;
}
function inputRow(name,label,type,autocomplete,extra='') {
  return `<label>${label}<input required name="${name}" type="${type}" autocomplete="${autocomplete}" ${extra}></label>`;
}
function account() {
  const passwordLabel=t('Mot de passe','كلمة المرور');
  return back+logo+`<h1>${registering?t('Créer mon compte','إنشاء حسابي'):t('Se connecter','تسجيل الدخول')}</h1>
  <form onsubmit="submitAccount(event)">
  ${registering ? inputRow('first',t('Prénom(s)','الاسم الشخصي'),'text','given-name','maxlength="80"')+
  inputRow('last',t('Nom de famille','الاسم العائلي'),'text','family-name','maxlength="80"')+
  inputRow('phone',t('Téléphone','الهاتف'),'tel','tel','placeholder="+212 …"') : ''}
  ${inputRow('email',t('Adresse e-mail','البريد الإلكتروني'),'email','email')}
  ${inputRow('password',passwordLabel,'password',registering?'new-password':'current-password',registering?'minlength="10" placeholder="10 caractères minimum"':'')}
  ${registering?inputRow('confirm',t('Confirmer le mot de passe','تأكيد كلمة المرور'),'password','new-password'):''}
  <p role="alert"></p><button class="primary">${registering?t('Créer mon profil','إنشاء ملفي'):t('Se connecter','دخول')}</button></form>
  <button class="link" onclick="registering=!registering;render()">${registering?t('Déjà inscrit ? Se connecter','لديك حساب؟ سجل الدخول'):t('Créer un compte','إنشاء حساب')}</button>`;
}
async function submitAccount(event) {
  event.preventDefault();
  const form=event.target, data=Object.fromEntries(new FormData(form)), message=form.querySelector('[role=alert]');
  if(registering && data.password!==data.confirm){message.textContent=t('Les deux mots de passe sont différents.','كلمتا المرور غير متطابقتين.');form.confirm.focus();return}
  form.querySelector('button').disabled=true;
  try {
    applyMember(await requestAccount(registering?'register':'login',data));
    await refreshHomes();go(pending);render();
  } catch(error){message.textContent=error.message;form.querySelector('button').disabled=false}
}
function applyMember(value){
  currentThread=null;
  member=value;owner=value?[value.first,value.last].join(' '):'';
  homes=homes.filter(h=>!h.mine).concat(read(scoped('mine'),[]));
  saved=read(scoped('saved'),value?[]:[1,2]);
  talks=read(scoped('talks'),{});
}
function scoped(key){return (member?'user-'+member.id:'guest')+'-'+key}
function profileCard(){
 if(!member)return '<h1>'+t('Mon profil','حسابي')+'</h1>'+btn(t('Créer un compte ou se connecter','إنشاء حساب أو تسجيل الدخول'),"pending='profile';go('auth')");
 return `<div class="identity">${member.hasPhoto?`<img class="portrait" alt="" src="/api/photo?v=${photoVersion}">`:`<span class="initial">${escapeText(member.first.slice(0,1))}</span>`}<div><h2>${escapeText(owner)}</h2><p>${escapeText(member.email)}</p></div></div>
 <label class="photo-control">${t('Modifier la photo de profil','تغيير صورة الملف')}<input type="file" accept="image/jpeg,image/png,image/webp" onchange="uploadAvatar(this)"></label><p id="photoError" role="alert"></p>`;
}
async function uploadAvatar(input){
 const file=input.files[0];if(!file)return;
 try{if(file.size>5*1024*1024)throw Error(t('Maximum 5 Mo.','الحد الأقصى 5 ميغابايت.'));
 await requestAccount('photo',file);member.hasPhoto=true;photoVersion=Date.now();render()}
 catch(error){document.querySelector('#photoError').textContent=error.message}
}
async function logout(){await requestAccount('logout',{});applyMember(null);draft={};await refreshHomes();go('profile');render()}
