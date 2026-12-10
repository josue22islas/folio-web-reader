'use strict';
/* Local library: original documents and catalog in separate IndexedDB stores. */
(()=>{
const categories=['Sin clasificar','Tecnología y programación','Tecnología y programación / Desarrollo web','Tecnología y programación / Desarrollo móvil','Tecnología y programación / Inteligencia artificial','Tecnología y programación / Bases de datos','Educación','Educación / Cursos','Educación / Material de estudio','Ciencia','Historia','Novelas y literatura','Negocios y finanzas','Desarrollo personal','Documentos personales'];
const $=id=>document.getElementById(id);
let opening=null,api=null,filter='all',revision=0;
function open(){
 if(!opening)opening=new Promise((resolve,reject)=>{
 const req=indexedDB.open('mi-biblioteca-local',1);
 req.onupgradeneeded=()=>{req.result.createObjectStore('books',{keyPath:'id'});req.result.createObjectStore('files',{keyPath:'id'})};
 req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null};resolve(db)};
 req.onerror=()=>reject(req.error||Error('IndexedDB no disponible'));req.onblocked=()=>reject(Error('Cierra las otras ventanas de la aplicación'));
 }).catch(e=>{opening=null;throw e});
 return opening;
}
async function tx(names,mode,work){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const t=db.transaction(names,mode);let value;
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(t.error||Error('Operación cancelada'));
  try{work(t,v=>value=v)}catch(e){try{t.abort()}catch{}reject(e)}
 });
}
function read(store,id){return tx([store],'readonly',(t,done)=>{const q=id===undefined?t.objectStore(store).getAll():t.objectStore(store).get(id);q.onsuccess=()=>done(q.result)})}
function patch(id,values){return tx(['books'],'readwrite',(t,done)=>{const store=t.objectStore('books'),q=store.get(id);q.onsuccess=()=>{if(!q.result)return;const v={...q.result,...values};store.put(v);done(v)}})}
function normalize(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function matches(b,q,c,f){return normalize(b.title+' '+b.category).includes(normalize(q))&&(!c||b.category===c||b.category.startsWith(c+' / '))&&(f!=='favorites'||b.favorite)&&(f!=='reading'||b.index<b.total-1)&&(f!=='finished'||b.index>=b.total-1)}
function bytes(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'}
async function identity(file,buffer){if(crypto.subtle){const hash=await crypto.subtle.digest('SHA-256',buffer);return 'sha256:'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}return 'local:'+file.name+':'+file.size+':'+file.lastModified}
function options(select,all=false){select.replaceChildren();if(all)select.add(new Option('Todas las categorías',''));for(const c of categories)select.add(new Option(c,c))}
function selectedCategory(){return categories.includes($('importCategory').value)?$('importCategory').value:'Sin clasificar'}
async function save(file,id,category,total,progress,marks){
 return tx(['books','files'],'readwrite',(t,done)=>{
 const books=t.objectStore('books'),q=books.get(id);
 q.onsuccess=()=>{const old=q.result,now=Date.now(),record=old?{...old,total,lastOpened:now}:{id,name:file.name,title:file.name.replace(/\.[^.]+$/,''),kind:file.name.split('.').pop().toLowerCase(),size:file.size,type:file.type,modified:file.lastModified,category:categories.includes(category)?category:'Sin clasificar',favorite:false,index:progress||0,total,marks:marks||[],lastOpened:now,added:now};
 books.put(record);t.objectStore('files').put({id,blob:file.slice(0,file.size,file.type)});done({record,duplicate:!!old})};
 });
}
function track(id,index,total,marks){if(id&&id!=='demo')patch(id,{index,total,marks:[...marks],lastOpened:Date.now()}).catch(e=>console.warn('Progreso local',e))}
async function remove(id){await tx(['books','files'],'readwrite',t=>{t.objectStore('books').delete(id);t.objectStore('files').delete(id)})}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function action(text,fn,cls='pill'){const b=node('button',cls,text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){api.notify(e.message||'No se pudo completar')}finally{b.disabled=false}};return b}
async function openBook(book){const current=await read('books',book.id),stored=await read('files',book.id);if(!current||!stored?.blob)throw Error('La copia local no está disponible. Vuelve a importar el archivo.');await api.read(new File([stored.blob],current.name,{type:current.type,lastModified:current.modified}),current)}
async function render(){
 if(!api)return;const v=++revision,grid=$('savedBooks'),status=$('libraryStatus');
 try{
 const books=await read('books');if(v!==revision)return;books.sort((a,b)=>b.lastOpened-a.lastOpened);
 status.textContent=books.length+' libros guardados · '+bytes(books.reduce((n,b)=>n+b.size,0))+' en este dispositivo';
 const shown=books.filter(b=>matches(b,$('bookSearch').value.trim(),$('bookCategory').value,filter));grid.replaceChildren();
 if(!shown.length)grid.append(node('p','saved-empty',books.length?'No hay coincidencias.':'Importa un PDF o Word para comenzar.'));
 for(const book of shown){
  const card=node('article','saved-book'),cover=node('div','saved-cover',book.kind.toUpperCase()),info=node('div','saved-info');
  info.append(node('strong','saved-title',book.title),node('small','saved-meta',book.category),node('small','saved-meta',bytes(book.size)+' · Copia local'));
  const progress=node('progress','saved-progress');progress.max=Math.max(1,book.total);progress.value=Math.min(progress.max,book.index+1);progress.setAttribute('aria-label','Progreso de lectura');info.append(progress,node('small','saved-meta','Página '+Math.min(book.total,book.index+1)+' de '+book.total));
  const controls=node('div','saved-actions');
  controls.append(action('Leer',()=>openBook(book),'pill saved-read'),action(book.favorite?'★ Favorito':'☆ Favorito',async()=>{await patch(book.id,{favorite:!book.favorite});await render()}));
  const cat=node('select','saved-select');options(cat);cat.value=book.category;cat.setAttribute('aria-label','Categoría de '+book.title);cat.onchange=async()=>{try{await patch(book.id,{category:cat.value});await render()}catch(e){api.notify(e.message)}};
  controls.append(cat,action('Eliminar',async()=>{if(confirm('¿Eliminar la copia local de «'+book.title+'»? Conserva el archivo original. Esta acción no afecta Google Drive.')){await remove(book.id);await render()}}));
  card.append(cover,info,controls);grid.append(card);
 }
 const e=await navigator.storage?.estimate?.().catch(()=>null);if(v===revision)$('storageInfo').textContent=e?.quota?'Uso estimado del sitio: '+bytes(e.usage||0)+' de '+bytes(e.quota)+'.':'El navegador puede liberar los datos locales.';
 }catch(e){if(v===revision){status.textContent='Biblioteca local no disponible: '+e.message;grid.replaceChildren()}}
}
function init(handlers){api=handlers;options($('importCategory'));options($('bookCategory'),true);$('bookSearch').oninput=render;$('bookCategory').onchange=render;$('libraryFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;$('libraryFilters').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()});$('persistBooks').onclick=async()=>{try{const ok=await navigator.storage?.persist?.();api.notify(ok?'Persistencia concedida.':'Persistencia no concedida. Conserva una copia de los libros.')}catch{api.notify('No se pudo solicitar persistencia.')}};render()}
window.LocalLibrary={init,render,save,track,identity,selectedCategory,matches,bytes,categories};
})();