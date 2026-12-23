'use strict';
/* Explicit Drive backups via Google Identity Services and Drive v3. Access token stays in memory. */
(()=>{
const $=id=>document.getElementById(id),SCOPE='https://www.googleapis.com/auth/drive.file',API='https://www.googleapis.com/drive/v3',FOLDER='application/vnd.google-apps.folder',MAX=100*1024*1024;
// OAuth client IDs identify a public web application; this is not a client secret.
const PUBLIC_CLIENT_ID='737686575822-lm1hd9v5vrrhob0m8q0fit55ibbfra6q.apps.googleusercontent.com';
let token='',expires=0,root=null,account='',accountName='',quota=null,busy=false,remote=[],local=[],config={},scripts=new Map(),lastMappingCheck=0;
const LIVE_INTERVAL=15000;
const cfgKey='folio:drive-config-v1',mapKey='folio:drive-folders-v1';
const queueKey='folio:drive-pending-v1',errorKey='folio:drive-errors-v1';
function saveError(key,id,message){try{const all=read(errorKey,{});all[key]={...(all[key]||{})};if(message)all[key][id]=message;else delete all[key][id];write(errorKey,all)}catch{}}
function bookError(id){const all=read(errorKey,{});return Object.values(all).map(group=>group?.[id]).filter(Boolean).pop()||''}
function queueAuthorized(book,scope){if(!scope)return false;try{enqueue(book.id,scope);return true}catch{return false}}
function verifyCopy(file,parent,hash,size){return !!file&&!file.trashed&&file.parents?.includes(parent)&&file.appProperties?.folioHash===hash&&Number(file.size)===Number(size)}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function validClient(s){return /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(s)}
function validId(s){return /^[A-Za-z0-9_-]{5,200}$/.test(s)}
function quote(s){return "'"+String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'"}
function active(){return !!token&&Date.now()<expires-15000}
function status(msg){$('driveStatus').textContent=msg}
function configRead(){return {client:PUBLIC_CLIENT_ID,key:$('driveKey').value.trim(),project:$('driveProject').value.trim()}}
function driveError(code,payload){const raw=payload?.error?.errors?.[0]?.reason||payload?.error?.status||'',reason=raw==='storageQuotaExceeded'||/storage.?quota|storage limit/i.test(payload?.error?.message||'')?'storageQuotaExceeded':raw;const error=Error(reason==='storageQuotaExceeded'?'Tu cuenta de Google no tiene espacio suficiente. Libera espacio o consulta opciones de almacenamiento.':code===403?'Google no autorizó esta operación. Comprueba los permisos de tu cuenta.':code===404?'No se puede acceder al archivo o carpeta seleccionado.':'Google Drive respondió '+code);error.code=reason;return error}
function formatBytes(value){const n=Number(value);return Number.isFinite(n)?(n/1073741824).toFixed(1)+' GB':'—'}
function quotaText(){if(!quota?.limit)return 'Almacenamiento de Google: límite no disponible.';const free=Math.max(0,Number(quota.limit)-Number(quota.usage||0));return free<=0?'Tu almacenamiento de Google está lleno. Libera espacio o consulta las opciones de ampliación.':'Espacio disponible en Google: '+formatBytes(free)+' de '+formatBytes(quota.limit)+'.'}
function checkConfig(c){if(!validClient(c.client))throw Error('Introduce el ID de cliente OAuth de tipo Aplicación web.');if(c.key&&!/^[A-Za-z0-9_-]+$/.test(c.key))throw Error('La clave de API no es válida.');if(c.project&&!/^\d+$/.test(c.project))throw Error('El número de proyecto debe ser numérico.')}
function script(url,ready){if(ready())return Promise.resolve();if(!scripts.has(url))scripts.set(url,new Promise((resolve,reject)=>{const e=document.createElement('script');e.src=url;e.async=true;const timer=setTimeout(()=>{e.remove();reject(Error('No se pudo cargar Google. Comprueba la conexión.'))},15000);e.onload=()=>{clearTimeout(timer);ready()?resolve():reject(Error('Google no está disponible.'))};e.onerror=()=>{clearTimeout(timer);e.remove();reject(Error('No se pudo cargar Google.'))};document.head.append(e)}).catch(e=>{scripts.delete(url);throw e}));return scripts.get(url)}
const gis=()=>script('https://accounts.google.com/gsi/client',()=>!!window.google?.accounts?.oauth2);
async function pickerReady(){await script('https://apis.google.com/js/api.js',()=>!!window.gapi);if(!window.google?.picker)await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('No se pudo cargar Picker')),timeout:15000,ontimeout:()=>reject(Error('Tiempo de espera de Picker'))}))}
function resetSession(){token='';expires=0;root=null;account='';accountName='';quota=null;remote=[];local=[];render()}
function requireToken(){if(!active()){resetSession();throw Error('Conecta o renueva el acceso a Google Drive.')}return token}
async function request(url,opts={}){
 const t=requireToken(),u=new URL(url,API+'/');if(u.origin!=='https://www.googleapis.com')throw Error('Destino no autorizado');
 const headers=new Headers(opts.headers||{});headers.set('Authorization','Bearer '+t);
 const res=await fetch(u,{...opts,headers,cache:'no-store',credentials:'omit'});
 if(res.status===401){resetSession();throw Error('La autorización expiró. Conecta de nuevo.')}
 if(!res.ok){let payload=null;try{payload=await res.json()}catch{}throw driveError(res.status,payload)}
 return res;
}
async function json(path,opts){return (await request(path,opts)).json()}
async function refreshQuota(){const about=await json(API+'/about?fields=storageQuota(limit,usage)');quota=about.storageQuota||null;render()}
function fields(){return 'id,name,mimeType,parents,trashed,capabilities(canAddChildren),appProperties,size,modifiedTime'}
async function metadata(id){if(!validId(id))throw Error('ID de carpeta no válido.');return json(API+'/files/'+encodeURIComponent(id)+'?fields='+encodeURIComponent(fields()))}
async function list(q){let files=[],page='';do{const params=new URLSearchParams({q:'trashed = false and ('+q+')',fields:'nextPageToken,files('+fields()+')',pageSize:'100',spaces:'drive'});if(page)params.set('pageToken',page);const res=await json(API+'/files?'+params);files.push(...(res.files||[]));page=res.nextPageToken||''}while(page);return files}
async function folder(name,parent,props){return json(API+'/files?fields='+encodeURIComponent(fields()),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:FOLDER,...(parent?{parents:[parent]}:{}),appProperties:props||{}})})}
function mappingKey(){return config.client+'|'+account+'|'+root?.id}
function getMappings(){return read(mapKey,{})[mappingKey()]||{}}
function mappedCategory(category){const m=getMappings();return Object.prototype.hasOwnProperty.call(m,category)?m[category]:null}
function putMapping(category,id){const all=read(mapKey,{});all[mappingKey()]={...(all[mappingKey()]||{}),[category]:id};write(mapKey,all)}
function rootKey(){return 'folio:drive-root:'+config.client+'|'+account}
function pendingKey(){return mappingKey()}
function pending(){return read(queueKey,{})[pendingKey()]||[]}
function setPending(ids,key=pendingKey()){const all=read(queueKey,{});all[key]=[...new Set(ids)];write(queueKey,all);render();window.dispatchEvent(new Event('folio:drive-change'))}
function enqueue(id,key=pendingKey()){setPending([...(read(queueKey,{})[key]||[]),id],key)}
function dequeue(id,key=pendingKey()){setPending((read(queueKey,{})[key]||[]).filter(x=>x!==id),key)}
async function verifyFolder(id){const f=await metadata(id);if(f.trashed||f.mimeType!==FOLDER||!f.capabilities?.canAddChildren)throw Error('Selecciona una carpeta de Drive con permiso de escritura.');return f}
async function selectFolder(id,managed=false){const f=await verifyFolder(id);root={id:f.id,name:f.name,managed:managed&&f.appProperties?.folioRoot==='1'};write(rootKey(),root);remote=[];lastMappingCheck=0;render();await refresh()}
async function connect(chooseAccount=false){
 const next=configRead();checkConfig(next);
 await gis();
 resetSession();config=next;write(cfgKey,config);
 status('Autoriza Mi biblioteca en la ventana de Google.');
 const client=google.accounts.oauth2.initTokenClient({client_id:config.client,scope:SCOPE,include_granted_scopes:false,callback:async res=>{
 if(res.error||!res.access_token||!google.accounts.oauth2.hasGrantedAllScopes(res,SCOPE)){status('No se concedió acceso a Drive.');return}
 token=res.access_token;expires=Date.now()+Number(res.expires_in||3600)*1000;
 try{const about=await json(API+'/about?fields=user(permissionId,displayName),storageQuota(limit,usage)');account=about.user?.permissionId;accountName=about.user?.displayName||'Cuenta de Google';quota=about.storageQuota||null;if(!account)throw Error('No se pudo identificar la cuenta de Drive.');
 const saved=read(rootKey(),null);if(saved?.id){try{await selectFolder(saved.id,saved.managed)}catch{root=null;render();status('No se pudo abrir tu carpeta anterior. Comprueba Drive o vuelve a seleccionarla.')}}else await ensureRoot();
 }catch(e){if(!account)resetSession();else render();status(e.message)}
 },error_callback:e=>status(e.type==='popup_closed'?'Autorización cancelada.':'No se pudo abrir la autorización de Google.')});
 client.requestAccessToken({prompt:chooseAccount?'select_account':''});
}
function pickerOptions(folders){
 if(!active())throw Error('Conecta Google Drive primero.');
 const c=configRead();checkConfig(c);if(!c.key||!c.project)throw Error('Para seleccionar carpetas existentes, introduce la clave API y el número del proyecto.');
 if(c.client!==config.client)throw Error('Conecta de nuevo con el cliente OAuth seleccionado.');
 if(!window.google?.picker)throw Error('Selector aún no cargado.');
 const view=new google.picker.DocsView(folders?google.picker.ViewId.FOLDERS:google.picker.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(folders);
 if(!folders)view.setMimeTypes('application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/json');
 return new google.picker.PickerBuilder().addView(view).setOAuthToken(requireToken()).setDeveloperKey(c.key).setAppId(c.project).setOrigin(location.origin);
}
async function choose(folders,callback){
 if(!window.google?.picker){await pickerReady();status('Selector listo. Pulsa de nuevo para abrirlo.');return}
 pickerOptions(folders).setCallback(async data=>{if(data.action!==google.picker.Action.PICKED)return;const id=data.docs?.[0]?.id;if(!id)return;try{await callback(id)}catch(e){status(e.message)}}).build().setVisible(true);
}
async function useRoot(){await choose(true,id=>selectFolder(id,false))}
async function createRoot(){
 if(!confirm('Crear una nueva carpeta Mi biblioteca administrada por la app. Si ya tienes una carpeta, usa Seleccionar carpeta existente para evitar duplicados. ¿Continuar?'))return;
 await ensureRoot();
}
async function ensureRoot(){
 const found=await list("mimeType = "+quote(FOLDER)+" and appProperties has { key='folioRoot' and value='1' } and 'root' in parents");
 if(found.length>1)throw Error('Hay varias carpetas administradas. Selecciona una manualmente.');
 const f=found[0]||await folder('Mi biblioteca',null,{folioRoot:'1'});await selectFolder(f.id,true);
}
async function isDescendant(id,ancestor){
 let frontier=[id],seen=new Set();
 for(let depth=0;depth<12&&frontier.length;depth++){const next=[];for(const current of frontier){if(current===ancestor)return true;if(seen.has(current))continue;seen.add(current);const f=await metadata(current);next.push(...(f.parents||[]).filter(validId))}frontier=next}
 return false;
}
async function mapCategory(){
 if(!root)throw Error('Primero vincula la carpeta principal.');
 const cat=$('driveCategory').value;
 await choose(true,async id=>{const f=await verifyFolder(id);if(!await matchesPath(f.id,cat))throw Error('Selecciona la ruta exacta de «'+cat+'» dentro de tu biblioteca. Autoriza sus carpetas superiores si hace falta.');putMapping(cat,f.id);render();status('Carpeta vinculada: '+cat)});
}
async function createCategoryFolder(){
 if(!root)throw Error('Primero vincula la carpeta principal.');
 const cat=$('driveCategory').value;
 if(!window.LocalLibrary?.categories.includes(cat))throw Error('Selecciona una categoría local válida.');
 if(getMappings()[cat])throw Error('Esta categoría ya tiene una carpeta vinculada.');
 const parts=cat.split(' / '),name=parts.pop(),parentCategory=parts.join(' / ');
 const parent=parentCategory?getMappings()[parentCategory]:root.id;
 if(!parent)throw Error('Primero vincula la carpeta de «'+parentCategory+'».');
 await verifyFolder(parent);
 if(!await isDescendant(parent,root.id))throw Error('La carpeta principal de esta categoría fue movida. Vincúlala otra vez.');
 const found=await list(quote(parent)+' in parents and mimeType = '+quote(FOLDER)+' and name = '+quote(name));
 if(found.length)throw Error('Ya hay una carpeta accesible con ese nombre. Vincúlala para evitar duplicados.');
 if(!confirm('¿Crear «'+name+'» en Google Drive para la categoría «'+cat+'»? Si ya existe una carpeta con ese nombre, usa Vincular carpeta para evitar duplicados.'))return;
 const created=await folder(name,parent,{folioCategory:'1',folioRoot:root.id});
 if(!created?.id)throw Error('Google no confirmó la creación de la carpeta.');
 putMapping(cat,created.id);render();status('Carpeta creada y vinculada: '+cat);
}
async function matchesPath(id,category){const parts=category.split(' / ');let current=id;for(let i=parts.length-1;i>=0;i--){const f=await verifyFolder(current);if(f.name!==parts[i]||!f.parents?.length)return false;current=f.parents[0]}return current===root?.id}
async function targetCategory(category){
 if(!root)throw Error('Selecciona la carpeta principal.');
 const mapped=mappedCategory(category);
 if(mapped){if(!await matchesPath(mapped,category))throw Error('La carpeta vinculada no coincide con la ruta «'+category+'». Vincúlala otra vez.');return mapped}
 let parent=root.id;
 for(const name of category.split(' / ')){
 const found=await list(quote(parent)+" in parents and mimeType = "+quote(FOLDER)+" and name = "+quote(name));
 if(found.length>1)throw Error('Hay carpetas duplicadas. Vincula la correcta.');
 const f=found[0]||await folder(name,parent,{folioCategory:'1',folioRoot:root.id});parent=f.id;
 }
 putMapping(category,parent);return parent;
}
function bookHash(book){return book.kind==='folionote'&&/^[a-f0-9]{64}$/.test(book.contentHash||'')?book.contentHash:hashOf(book.id)}
function hashOf(id){return /^sha256:[a-f0-9]{64}$/.test(id)?id.slice(7):''}
function transfer(url,body,onProgress){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('POST',url);xhr.responseType='json';xhr.setRequestHeader('Authorization','Bearer '+requireToken());xhr.setRequestHeader('Content-Type',body.type);xhr.timeout=120000;
  xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100))};
  xhr.onerror=()=>reject(Error('Se interrumpió la conexión durante la subida.'));
  xhr.ontimeout=()=>reject(Error('La subida agotó el tiempo de espera.'));
  xhr.onload=()=>{if(xhr.status===401){resetSession();reject(Error('La autorización expiró. Conecta de nuevo.'))}else if(xhr.status<200||xhr.status>=300)reject(driveError(xhr.status,xhr.response));else resolve(xhr.response)};
  xhr.send(body);
 });
}
async function finishBackup(book,key,hash){const current=await LocalLibrary.getBook(book.id);if(current&&current.category===book.category&&bookHash(current)===hash){dequeue(book.id,key);saveError(key,book.id,'')}else{saveError(key,book.id,'Se respaldó una versión anterior; guarda la versión actual en Drive.');throw Error('Se respaldó una versión anterior. La versión actual está pendiente.')}}
async function upload(book){
 const key=pendingKey(),rootId=root?.id;const guard=()=>{if(!active()||!root||pendingKey()!==key)throw Error('La sesión cambió. Reconecta la misma cuenta para reintentar.');};guard();const parent=await targetCategory(book.category),stored=await LocalLibrary.readBlob(book.id);guard();
 if(!stored)throw Error('No hay una copia local del libro.');
 const hash=bookHash(book);if(!hash)throw Error('Vuelve a importar el libro para obtener su huella SHA-256.');if(book.kind==='folionote'){const actual=await LocalLibrary.identity(stored,await stored.arrayBuffer());if(actual!=='sha256:'+hash)throw Error('El cuadernillo cambió mientras se preparaba la subida. Reintenta.')}guard();
 const existing=await list(quote(parent)+" in parents and appProperties has { key='folioHash' and value="+quote(hash)+" }");
 guard();if(existing.length){const verified=existing.find(f=>verifyCopy(f,parent,hash,stored.size));if(!verified)throw Error('Hay una copia con la misma huella, pero no coincide su tamaño o ubicación. Revísala en Drive.');await finishBackup(book,key,hash);status('Copia verificada en «'+book.category+'».');return 'Copia verificada en Drive · '+book.category}
 const boundary='folio_'+crypto.randomUUID(),mime=book.kind==='folionote'?'application/json':book.kind==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 const versionName=book.kind==='folionote'?book.name.replace(/\.folionote$/i,'')+' · '+new Date(book.modified).toISOString().slice(0,16).replace('T',' ').replace(':','-')+' · '+hash.slice(0,8)+'.folionote':book.name;
 const meta={name:versionName,mimeType:mime,parents:[parent],appProperties:{folioHash:hash,folioRoot:rootId}};
 // Drive multipart/related; explicit user action only.
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: '+mime+'\r\n\r\n',stored,'\r\n--'+boundary+'--\r\n'],{type:'multipart/related; boundary='+boundary});
 const result=await transfer('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,appProperties',body,p=>status('Subiendo «'+book.title+'» · '+p+' %'));
 if(!result.id)throw Error('Google no confirmó la subida.');
 guard();const verified=await metadata(result.id);guard();if(!verifyCopy(verified,parent,hash,stored.size))throw Error('Drive recibió el archivo, pero no se pudo verificar su carpeta o tamaño. Reintenta la comprobación.');await finishBackup(book,key,hash);
 await refreshQuota().catch(()=>{});
 const message='Copia verificada en Drive · '+book.category;status(message);return message;
}
async function uploadOrQueue(book){const result=await backupImported(book,backupScope(),true);status(result.message)}
function canBackup(){return active()&&!!account&&!!root}
function backupScope(){return canBackup()?pendingKey():null}
function bookStatus(book){if(Object.values(read(queueKey,{})).some(ids=>Array.isArray(ids)&&ids.includes(book.id)))return 'Copia local · subida pendiente';const parent=root&&mappedCategory(book.category);return parent&&remote.some(f=>verifyCopy(f,parent,bookHash(book),book.size))?'Copia local + Drive':'Copia local'}
let importChoiceInitialized=false;
function updateImportChoice(){const input=$('importDrive'),hint=$('importDriveHint');if(!input||!hint)return;const available=canBackup();input.disabled=!available;if(!available){input.checked=false;importChoiceInitialized=false}else if(!importChoiceInitialized){input.checked=true;importChoiceInitialized=true}hint.textContent=available?'Se enviará una copia a la categoría seleccionada. Si falla, conserva la copia local y reintenta en Nube.':'Conecta Google Drive y vincula la carpeta principal para subir también a la nube.'}
async function backupImported(book,scope=backupScope(),insideRun=false){if(!scope)return {ok:false,message:'Guardado localmente en «'+book.category+'». Conecta Drive para subirlo.'};const key=scope;if(!queueAuthorized(book,key))return {ok:false,message:'Guardado localmente; no se pudo registrar la subida. Reintenta desde Nube.'};if(!canBackup()||scope!==pendingKey()){saveError(key,book.id,'Conecta de nuevo la cuenta y carpeta que autorizaste al importar.');window.dispatchEvent(new Event('folio:drive-change'));return {ok:false,message:'Guardado localmente. Subida pendiente: reconecta la cuenta y carpeta autorizadas.'}}if(busy&&!insideRun)return {ok:false,message:'Guardado localmente. Subida pendiente en Nube.'};const wasBusy=busy;busy=true;try{const current=await LocalLibrary.getBook(book.id);if(!current)throw Error('La copia local no está disponible.');if(current.category!==book.category)throw Error('La categoría cambió. Revisa el destino antes de reintentar.');if(pendingKey()!==key||!canBackup())throw Error('La cuenta o carpeta cambió.');const message=await upload(current);try{await refresh()}catch{}status(message);window.dispatchEvent(new Event('folio:drive-change'));return {ok:true,message}}catch(e){const reason=e.message||'error de subida';saveError(key,book.id,reason);const message='Guardado localmente · pendiente en Drive: '+reason;status(message);window.dispatchEvent(new Event('folio:drive-change'));return {ok:false,message}}finally{busy=wasBusy;render()}}

async function uploadAll(){
 if(!root||!active())throw Error('Conecta Google Drive primero.');
 const books=await LocalLibrary.listBooks(),missing=books.filter(book=>bookStatus(book)!=='Copia local + Drive'&&!pending().includes(book.id));
 if(!missing.length){status('Todos los libros locales ya tienen una copia en Drive.');return}
 if(!confirm('¿Guardar '+missing.length+' libro(s) locales en Google Drive de '+accountName+', organizados por categoría? Los originales seguirán en este dispositivo.'))return;
 const scope=backupScope();setPending([...pending(),...missing.map(book=>book.id)],scope);let failed=0;
 for(const book of missing){const result=await backupImported(book,scope,true);if(!result.ok){failed++;if(/espacio|cuota/i.test(result.message)||!navigator.onLine)break}}
 await refresh().catch(()=>{});if(failed)status(pending().length+' subida(s) pendientes. Revisa el espacio disponible y vuelve a intentar.');
}
async function retryPending(){
 const key=pendingKey(),ids=pending();if(!ids.length){status('No hay subidas pendientes.');return}
 const books=await LocalLibrary.listBooks();let failed=0;
 for(const id of ids){if(!canBackup()||pendingKey()!==key){failed++;break}const book=books.find(b=>b.id===id);if(!book){failed++;continue}try{await upload(book)}catch(e){failed++;saveError(key,id,e.message);status('Error de sincronización: '+e.message);if(!navigator.onLine)break}}
 await refresh();window.dispatchEvent(new Event('folio:drive-change'));status(failed?failed+' subida(s) pendientes. Puedes reintentar al recuperar la conexión.':'Todas las subidas pendientes terminaron.');
}
async function refresh(){
 if(!root||!active())return;
 const q="appProperties has { key='folioRoot' and value="+quote(root.id)+" }";
 const files=await list(q);remote=files.filter(f=>/\.(pdf|docx|folionote)$/i.test(f.name)&&f.mimeType!==FOLDER);
 let invalid=[];
 if(Date.now()-lastMappingCheck>60000){
  const mappings=getMappings();
  for(const [category,id] of Object.entries(mappings)){
   try{const f=await metadata(id);if(f.trashed||f.mimeType!==FOLDER||!await matchesPath(id,category))invalid.push(category)}catch(e){if(/no se puede acceder|404/i.test(e.message))invalid.push(category);else throw e}
  }
  if(invalid.length){const all=read(mapKey,{});for(const category of invalid)delete all[mappingKey()][category];write(mapKey,all)}
  lastMappingCheck=Date.now();
 }
 local=await LocalLibrary.listBooks();render();window.dispatchEvent(new Event('folio:drive-change'));status('Conectado: '+accountName+' · '+root.name+' · '+remote.length+' copias de la aplicación en Drive.');
 if(invalid.length)status('Carpetas ya no disponibles: '+invalid.join(', ')+'. Vuelve a vincularlas si existen.');
}
async function download(id){
 const category=$('driveCategory').value;const f=await metadata(id);if(!/\.(pdf|docx|folionote)$/i.test(f.name)||f.trashed)throw Error('Selecciona un PDF, DOCX o cuadernillo editable.');
 if(Number(f.size)>MAX)throw Error('El documento supera 100 MB.');
 const res=await request(API+'/files/'+encodeURIComponent(id)+'?alt=media'),blob=await res.blob();if(blob.size>MAX)throw Error('El documento supera 100 MB.');
 const file=new File([blob],f.name,{type:f.mimeType,lastModified:Date.parse(f.modifiedTime)||Date.now()});
 // The existing reader validates and stores the original. No remote overwrite or deletion.
 await LocalLibrary.importCloud(file,category);
}
function el(tag,text,cls){const e=document.createElement(tag);e.textContent=text||'';if(cls)e.className=cls;return e}
function button(text,fn){const e=el('button',text,'pill');e.type='button';e.onclick=()=>run(fn);return e}
function render(){
 const connected=active()&&!!account;
 $('driveConnect').hidden=connected;$('driveDisconnect').hidden=!connected;$('driveSwitchAccount').hidden=!connected;
 $('driveNoAccount').hidden=connected;$('driveStorageLink').hidden=!connected;$('driveQuota').textContent=connected?quotaText():'';
 $('driveActions').hidden=!connected;$('driveLibraryActions').hidden=!connected||!root;
 $('driveRootLabel').textContent=root?'Carpeta: '+root.name+(root.managed?' (administrada por la app)':' (vinculada)'):'Sin carpeta vinculada';
 const select=$('driveCategory'),prev=select.value;select.replaceChildren(...(window.LocalLibrary?.categories||['Sin clasificar']).map(c=>new Option(c,c)));if([...select.options].some(o=>o.value===prev))select.value=prev;
 const linked=root&&getMappings()[select.value];$('driveCategoryStatus').textContent=linked?'Carpeta vinculada':'Se preparará al subir un libro.';
 $('driveMapCategory').hidden=!!root?.managed;$('driveCreateCategory').hidden=!!linked||!!root?.managed;
 $('driveLocalBooks').replaceChildren();$('driveRemoteBooks').replaceChildren();
 if(connected&&root){
 $('driveUploadAll').hidden=!local.some(book=>bookStatus(book)!=='Copia local + Drive'&&!pending().includes(book.id));
 for(const book of local){const row=el('div','','drive-book-row'),queued=pending().includes(book.id),synced=bookStatus(book)==='Copia local + Drive';row.append(el('span',book.title+' · '+book.category+' · '+(queued?'Pendiente de sincronizar':synced?'Verificado en Drive · disponible sin conexión':'Guardado localmente')+(queued&&bookError(book.id)?' · '+bookError(book.id):'')),button(queued?'Reintentar':'Subir',async()=>{if(!queued&&!confirm('¿Guardar una copia de «'+book.title+'» en Google Drive?'))return;await uploadOrQueue(book)}));if(!synced&&!mappedCategory(book.category)&&!root.managed)row.append(button('Vincular categoría',async()=>{$('driveCategory').value=book.category;await mapCategory()}));$('driveLocalBooks').append(row)}
 if(!local.length)$('driveLocalBooks').append(el('p','No hay libros locales guardados.'));
 for(const f of remote){const row=el('div','','drive-book-row');row.append(el('span',f.name),button('Descargar y leer',()=>download(f.id)));$('driveRemoteBooks').append(row)}
 if(!remote.length)$('driveRemoteBooks').append(el('p','No hay copias visibles de esta aplicación. Usa Importar desde Drive para elegir otros archivos.'));
 $('driveRetry').hidden=!pending().length;
 }
 updateImportChoice();
}
async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status(e.message||'No se pudo completar.')}finally{busy=false}}
function init(){
 config={...read(cfgKey,{}),client:PUBLIC_CLIENT_ID};$('driveClient').value=PUBLIC_CLIENT_ID;$('driveKey').value=config.key||'';$('driveProject').value=config.project||'';
 const prepareGoogle=()=>{if(!navigator.onLine){$('driveConnect').disabled=true;status('Conéctate a internet para vincular Google Drive.');return}$('driveConnect').disabled=true;gis().then(()=>{$('driveConnect').disabled=false;if(!active())status('Conecta tu cuenta para guardar libros en tu Google Drive.')}).catch(()=>{$('driveConnect').disabled=false;status('No se pudo cargar Google. Comprueba tu conexión.')})};
 $('driveConnect').onclick=()=>run(()=>connect(false));$('driveSwitchAccount').onclick=()=>run(()=>connect(true));$('driveDisconnect').onclick=()=>{if(busy){status('Hay una operación en curso.');return}const t=token;if(t&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(t,()=>{});resetSession();status('Desconectado. Tus libros locales se conservan.')};
 $('driveChooseRoot').onclick=()=>run(useRoot);$('driveCreateRoot').onclick=()=>run(createRoot);$('driveMapCategory').onclick=()=>run(mapCategory);$('driveRefresh').onclick=()=>run(refresh);$('driveImport').onclick=()=>run(()=>choose(false,download));$('driveCategory').onchange=render;
 $('driveCreateCategory').onclick=()=>run(createCategoryFolder);
 $('driveRetry').onclick=()=>run(retryPending);
 $('driveUploadAll').onclick=()=>run(uploadAll);
 $('driveClient').onchange=()=>{if(token){resetSession();status('Cliente cambiado. Conecta de nuevo.')}};
 $('libraryCloud').addEventListener('click',()=>{render();if(root&&active())run(refresh);if(navigator.onLine)gis().catch(()=>{})});
 $('libraryNav').addEventListener('click',e=>{if(e.target.closest('[data-view="cloud"]')){render();if(root&&active())run(refresh);if(navigator.onLine)gis().catch(()=>{})}});
 window.addEventListener('offline',()=>{$('driveConnect').disabled=true;status('Sin internet. Tus copias locales siguen disponibles.')});
 window.addEventListener('folio:local-change',async()=>{local=await LocalLibrary.listBooks();render()});
 const live=()=>{if(!document.hidden&&!$('libraryCloudPanel').hidden&&root&&active()&&navigator.onLine)run(refresh)};
 setInterval(live,LIVE_INTERVAL);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)live()});
 window.addEventListener('focus',live);window.addEventListener('online',()=>{prepareGoogle();live()});
 render();
 prepareGoogle();
}
window.DriveLibrary={init,validClient,validId,quote,hashOf,canBackup,backupScope,backupImported,bookStatus,bookError,queueAuthorized,updateImportChoice,verifyCopy,selectCategory:category=>{render();$('driveCategory').value=category;render()},isPending:id=>Object.values(read(queueKey,{})).some(ids=>Array.isArray(ids)&&ids.includes(id))};
document.addEventListener('DOMContentLoaded',init,{once:true});
})();
