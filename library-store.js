'use strict';
/* Local library: original documents and catalog in separate IndexedDB stores. */
(()=>{
const defaultCategories=['Sin clasificar','Tecnología y programación','Tecnología y programación / Desarrollo web','Tecnología y programación / Desarrollo móvil','Tecnología y programación / Inteligencia artificial','Tecnología y programación / Bases de datos','Educación','Educación / Cursos','Educación / Material de estudio','Ciencia','Historia','Novelas y literatura','Negocios y finanzas','Desarrollo personal','Documentos personales'];
const categories=[...defaultCategories];let customCategories=[],iconChoices=new Map(),editingCategory=null,chosenIcon='auto';
const $=id=>document.getElementById(id);
let opening=null,api=null,filter='all',revision=0,view='home',latest=null,allCategoriesVisible=false;
const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('mi-biblioteca-cambios-v1'):null;
function announce(){window.dispatchEvent(new Event('folio:local-change'));if(changes)changes.postMessage('changed');else try{localStorage.setItem('folio:library-changed',String(Date.now()))}catch{}}
if(changes)changes.onmessage=()=>window.dispatchEvent(new Event('folio:local-change'));
else window.addEventListener('storage',e=>{if(e.key==='folio:library-changed')window.dispatchEvent(new Event('folio:local-change'))});
function open(){
 if(!opening)opening=new Promise((resolve,reject)=>{
 const req=indexedDB.open('mi-biblioteca-local',3);
 req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('books'))db.createObjectStore('books',{keyPath:'id'});if(!db.objectStoreNames.contains('files'))db.createObjectStore('files',{keyPath:'id'});if(!db.objectStoreNames.contains('categories'))db.createObjectStore('categories',{keyPath:'key'});if(!db.objectStoreNames.contains('categoryIcons'))db.createObjectStore('categoryIcons',{keyPath:'key'})};
 req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null};resolve(db)};
 req.onerror=()=>reject(req.error||Error('IndexedDB no disponible'));req.onblocked=()=>reject(Error('Cierra las otras ventanas de la aplicación'));
 }).catch(e=>{opening=null;throw e});
 return opening;
}
async function tx(names,mode,work,notify=mode==='readwrite'){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const t=db.transaction(names,mode);let value;
  t.oncomplete=()=>{resolve(value);if(notify)announce()};t.onabort=()=>reject(t.error||Error('Operación cancelada'));
  try{work(t,v=>value=v)}catch(e){try{t.abort()}catch{}reject(e)}
 });
}
function read(store,id){return tx([store],'readonly',(t,done)=>{const q=id===undefined?t.objectStore(store).getAll():t.objectStore(store).get(id);q.onsuccess=()=>done(q.result)})}
function patch(id,values,notify=true){return tx(['books'],'readwrite',(t,done)=>{const store=t.objectStore('books'),q=store.get(id);q.onsuccess=()=>{if(!q.result)return;const v={...q.result,...values};store.put(v);done(v)}},notify)}
function normalize(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function categoryPath(name,parent='',known=categories){
 const clean=String(name||'').trim().normalize('NFC').replace(/\s+/g,' ');
 if(!clean||clean.length>60||/[\/\\\x00-\x1f\x7f]/.test(clean)||clean==='.'||clean==='..'||clean.startsWith('@'))throw Error('Escribe un nombre válido de 1 a 60 caracteres, sin barras.');
 if(parent&&!known.includes(parent))throw Error('La carpeta superior no existe.');
 const path=parent?parent+' / '+clean:clean;
 if(path.length>240||path.split(' / ').length>4)throw Error('Máximo cuatro niveles de carpetas.');
 if(known.some(c=>normalize(c)===normalize(path)))throw Error('Ya existe una categoría con ese nombre en esta ubicación.');
 return path;
}
async function createCategory(name,parent,icon='auto'){
 return tx(['categories','categoryIcons'],'readwrite',(t,done)=>{
 const store=t.objectStore('categories'),req=store.getAll();
 req.onsuccess=()=>{try{
 const known=[...defaultCategories,...req.result.map(c=>c.path)];
 const path=categoryPath(name,parent,known);
 store.add({key:normalize(path),path,created:Date.now()});if(icon!=='auto'&&CategoryIcons.get(icon))t.objectStore('categoryIcons').put({key:normalize(path),icon});done(path);
 }catch(e){done({error:e.message})}};
 }).then(result=>{if(result?.error)throw Error(result.error);return result});
}
async function removeCategory(path){
 if(!customCategories.includes(path))throw Error('Solo puedes eliminar categorías personalizadas.');
 const result=await tx(['categories','books','categoryIcons'],'readwrite',(t,done)=>{
  const request=t.objectStore('books').getAll();
  request.onsuccess=()=>{
   if(request.result.some(book=>inCategory(book,path))||categories.some(c=>c.startsWith(path+' / '))){done('La categoría contiene libros o subcategorías. Muévelos primero.');return}
   t.objectStore('categories').delete(normalize(path));t.objectStore('categoryIcons').delete(normalize(path));done('');
  };
 },false);
 if(result)throw Error(result);
 announce();
}
async function loadCategories(){
 const [saved,icons]=await Promise.all([read('categories'),read('categoryIcons')]);iconChoices=new Map(icons.filter(x=>CategoryIcons.get(x.icon)).map(x=>[x.key,x.icon]));customCategories=saved.map(c=>c.path).sort((a,b)=>a.localeCompare(b,'es'));
 categories.splice(0,categories.length,...defaultCategories,...customCategories);
}
function syncOptions(){
 const importValue=$('importCategory').value,filterValue=$('bookCategory').value,parentValue=$('categoryParent').value;
 options($('importCategory'));if(categories.includes(importValue))$('importCategory').value=importValue;
 options($('bookCategory'),true);$('bookCategory').add(new Option('Otros (agrupados)','@other'));if(filterValue==='@other'||categories.includes(filterValue))$('bookCategory').value=filterValue;
 const parent=$('categoryParent');parent.replaceChildren(new Option('Biblioteca (carpeta principal)',''));
 for(const c of categories.filter(c=>c.split(' / ').length<4))parent.add(new Option(c,c));
 if(categories.includes(parentValue))parent.value=parentValue;
}
// Expanded view shows real categories, not the aggregated "Otros" shortcut.
const categoryIcons={
 'Tecnología y programación':'M8 6 2 12l6 6m8-12 6 6-6 6M14 4l-4 16',
 'Desarrollo web':'M3 5h18v14H3zM3 9h18m-14 3-2 2 2 2m10-4 2 2-2 2',
 'Desarrollo móvil':'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 16h2',
 'Inteligencia artificial':'M12 3a4 4 0 0 0-4 4 4 4 0 0 0-3 7 4 4 0 0 0 3 5 4 4 0 0 0 4 2V3Zm0 0a4 4 0 0 1 4 4 4 4 0 0 1 3 7 4 4 0 0 1-3 5 4 4 0 0 1-4 2M8 7v3m8-3v3M8 15v4m8-4v4',
 'Bases de datos':'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0Zm0 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
 'Educación':'M2 9l10-5 10 5-10 5-10-5Zm4 3v5c4 3 8 3 12 0v-5m4-3v7',
 'Cursos':'M4 4h16v12H4zM8 20h8m-4-4v4m-2-13 5 3-5 3z',
 'Material de estudio':'M5 3h12l3 3v15H5zM17 3v4h3M8 11h9m-9 4h9m-9 3h6',
 'Ciencia':'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 15h8',
 'Historia':'M3 9 12 3l9 6H3Zm2 2h14M6 11v7m4-7v7m4-7v7m4-7v7M3 21h18',
 'Novelas y literatura':'M12 6c-3-3-7-3-10-2v16c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v16',
 'Negocios y finanzas':'M3 7h18v14H3zM8 7V4h8v3M3 12h18m-10 0v3h2v-3',
 'Desarrollo personal':'M12 21v-9m0 4C4 16 3 9 3 7c6 0 9 3 9 9Zm0-4c0-6 4-9 9-9 0 6-3 9-9 9Z',
 'Documentos personales':'M6 3h9l4 4v14H6zM15 3v5h4M9 12h7m-7 4h7',
 'Sin clasificar':'M3 6h7l2 2h9v12H3Zm9 5v4m0 2v.2'
};
const folderIcon='M3 6h7l2 2h9v12H3Z';
const quickCategories=[['Tecnología y programación','Tecnología'],['Educación','Educación'],['Ciencia','Ciencia'],['Novelas y literatura','Literatura'],['Negocios y finanzas','Negocios'],['@other','Otros']];
function visibleCategoryEntries(all,custom=customCategories,known=categories){
 return all?known.map(path=>[path,path.split(' / ').pop()]):[...quickCategories,...custom.map(path=>[path,path.split(' / ').pop()])];
}
function categoryIcon(path){const name=path.split(' / ').pop(),custom=CategoryIcons.get(iconChoices.get(normalize(path)));return custom?.path||categoryIcons[name]||(path==='@other'?folderIcon:CategoryIcons.suggest(name).path)}
function syncCategoryTiles(){
 const container=$('categoryTiles'),entries=visibleCategoryEntries(allCategoriesVisible);
 const active=document.activeElement,focused=container.contains(active)?active.dataset.category:null;
 const fragment=document.createDocumentFragment();
 for(const [path,label] of entries){
 const tile=node('button','category-tile');tile.type='button';tile.dataset.category=path;tile.setAttribute('aria-pressed','false');tile.title=path==='@other'?'Otros (agrupados)':path;
 tile.append(CategoryIcons.svg(categoryIcon(path)),node('strong','',label),node('small','category-count','0 libros'));
 if(path.includes(' / '))tile.append(node('small','category-parent',path.split(' / ').slice(0,-1).join(' / ')));
 fragment.append(tile);
 }
 container.replaceChildren(fragment);
 if(focused){const tile=[...container.children].find(el=>el.dataset.category===focused);tile?.focus({preventScroll:true})}
}
const primaryGroups=['Tecnología y programación','Educación','Ciencia','Novelas y literatura','Negocios y finanzas'];
function inCategory(b,c){return !c||(c==='@other'?!primaryGroups.some(g=>inCategory(b,g)):b.category===c||b.category.startsWith(c+' / '))}
function matches(b,q,c,f){return normalize(b.title+' '+b.category).includes(normalize(q))&&inCategory(b,c)&&(f!=='favorites'||b.favorite)&&(f!=='reading'||b.index<b.total-1)&&(f!=='finished'||b.index>=b.total-1)}
function bytes(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'}
async function identity(file,buffer){if(crypto.subtle){const hash=await crypto.subtle.digest('SHA-256',buffer);return 'sha256:'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}return 'local:'+file.name+':'+file.size+':'+file.lastModified}
function options(select,all=false){select.replaceChildren();if(all)select.add(new Option('Todas las categorías',''));for(const c of categories)select.add(new Option(c,c))}
function selectedCategory(){const value=$('importCategory').value;if(!categories.includes(value))throw Error('Selecciona una categoría válida antes de importar.');return value}
async function save(file,id,category,total,progress,marks){
 return tx(['books','files','categories'],'readwrite',(t,done)=>{
 const books=t.objectStore('books'),q=books.get(id),valid=t.objectStore('categories').get(normalize(category));
 let oldReady=false,catReady=false;const persist=()=>{if(!oldReady||!catReady)return;if(!defaultCategories.includes(category)&&valid.result?.path!==category){done({error:'La categoría seleccionada ya no existe. Vuelve a elegirla.'});return}
 const old=q.result,now=Date.now(),record=old?{...old,category,total,lastOpened:now}:{id,name:file.name,title:file.name.replace(/\.[^.]+$/,''),kind:file.name.split('.').pop().toLowerCase(),size:file.size,type:file.type,modified:file.lastModified,category,favorite:false,index:progress||0,total,marks:marks||[],lastOpened:now,added:now};
 books.put(record);t.objectStore('files').put({id,blob:file.slice(0,file.size,file.type)});done({record,duplicate:!!old})};
 q.onsuccess=()=>{oldReady=true;persist()};valid.onsuccess=()=>{catReady=true;persist()};
 }).then(result=>{if(result?.error)throw Error(result.error);return result});
}

async function saveNotebook(file,id,category,hash,expected=null,title=file.name.replace(/\.folionote$/i,''),total=null){
 if(!/^note:[a-f0-9-]{36}$/i.test(id)||!/^([a-f0-9]{64})$/.test(hash))throw Error('Identificador de cuadernillo inválido.');
 return tx(['books','files','categories'],'readwrite',(t,done)=>{
 const books=t.objectStore('books'),q=books.get(id),valid=t.objectStore('categories').get(normalize(category));let a=false,b=false;
 function commit(){if(!a||!b)return;const old=q.result;if(!defaultCategories.includes(category)&&valid.result?.path!==category){done({error:'La categoría ya no existe.'});return}
 if((old?.contentHash||null)!==expected||(old&&old.kind!=='folionote')){done({error:'Este cuadernillo cambió en otra ventana. Cierra el editor y vuelve a abrirlo para evitar sobrescribir cambios.'});return}
 const now=Date.now(),record={...(old||{id,favorite:false,index:0,total:1,marks:[],added:now}),name:file.name,title,kind:'folionote',size:file.size,type:file.type,modified:now,category,contentHash:hash,lastOpened:now,...(Number.isInteger(total)&&total>0?{total}:{} )};
 books.put(record);t.objectStore('files').put({id,blob:file.slice(0,file.size,file.type)});done(record)}
 q.onsuccess=()=>{a=true;commit()};valid.onsuccess=()=>{b=true;commit()}
 }).then(result=>{if(result?.error)throw Error(result.error);return result});
}
function readNotebook(id){return tx(['books','files'],'readonly',(t,done)=>{const a=t.objectStore('books').get(id),b=t.objectStore('files').get(id);let ready=0;const finish=()=>{if(++ready===2)done({record:a.result,blob:b.result?.blob})};a.onsuccess=finish;b.onsuccess=finish})}
function track(id,index,total,marks){if(id&&id!=='demo')patch(id,{index,total,marks:[...marks],lastOpened:Date.now()},false).catch(e=>console.warn('Progreso local',e))}
async function remove(id){await tx(['books','files'],'readwrite',t=>{t.objectStore('books').delete(id);t.objectStore('files').delete(id)})}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function action(text,fn,cls='pill'){const b=node('button',cls,text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){api.notify(e.message||'No se pudo completar')}finally{b.disabled=false}};return b}
async function openBook(book){const current=await read('books',book.id),stored=await read('files',book.id);if(!current||!stored?.blob)throw Error('La copia local no está disponible. Vuelve a importar el archivo.');await api.read(new File([stored.blob],current.name,{type:current.type,lastModified:current.modified}),current)}
async function render(){
 if(!api)return;const v=++revision,grid=$('savedBooks'),status=$('libraryStatus');
 try{
 await loadCategories();if(v!==revision)return;syncOptions();syncCategoryTiles();const books=await read('books');if(v!==revision)return;books.sort((a,b)=>b.lastOpened-a.lastOpened);
 status.textContent=books.length+' libros guardados · '+bytes(books.reduce((n,b)=>n+b.size,0))+' en este dispositivo';
 latest=books[0]||null;
 const recent=$('recentBtn'),title=$('recentTitle'),progressLabel=$('recentProgress'),bar=$('recentBar'),offline=$('recentOffline');
 title.textContent=latest?latest.title:'Cuaderno de lectura';
 progressLabel.textContent=latest?'Página '+Math.min(latest.total,latest.index+1)+' de '+latest.total:'Documento de ejemplo';
 bar.max=Math.max(1,latest?.total||1);bar.value=latest?Math.min(bar.max,latest.index+1):0;
 offline.textContent=latest?'Copia local guardada':'Explora el lector';recent.onclick=()=>resumeLatest();
 for(const tile of $('categoryTiles').querySelectorAll('[data-category]')){
   const n=books.filter(b=>inCategory(b,tile.dataset.category)).length;tile.querySelector('.category-count').textContent=n+' '+(n===1?'libro':'libros');
   tile.setAttribute('aria-pressed',String($('bookCategory').value===tile.dataset.category));
 }
 const selected=$('bookCategory').value;$('activeCategory').hidden=!selected;$('activeCategoryName').textContent=selected==='@other'?'Otros':selected;
 $('deleteCategory').hidden=!customCategories.includes(selected);$('editCategoryIcon').hidden=!categories.includes(selected);
 const state=$('readingFilter').value;
 const shown=books.filter(b=>matches(b,view==='downloads'?'':$('bookSearch').value.trim(),view==='downloads'?'':$('bookCategory').value,view==='downloads'?'offline':filter)&&matches(b,'','',state));
 grid.replaceChildren();
 if(!shown.length)grid.append(node('p','saved-empty',books.length?'No hay coincidencias.':'Importa un PDF o Word, o crea tu primer cuadernillo.'));
 for(const book of shown){
  const card=node('article','saved-book'),cover=node('div','saved-cover',book.kind==='folionote'?'NOTAS':book.kind.toUpperCase()),info=node('div','saved-info');
  info.append(node('strong','saved-title',book.title),node('small','saved-meta',book.category),node('small','saved-meta',bytes(book.size)+' · '+(window.DriveLibrary?.bookStatus(book)||'Copia local')));const uploadError=window.DriveLibrary?.bookError(book.id);if(uploadError&&window.DriveLibrary?.isPending(book.id))info.append(node('small','saved-meta','Drive: '+uploadError));
  const progress=node('progress','saved-progress');progress.max=Math.max(1,book.total);progress.value=Math.min(progress.max,book.index+1);progress.setAttribute('aria-label','Progreso de lectura');info.append(progress,node('small','saved-meta','Página '+Math.min(book.total,book.index+1)+' de '+book.total));
  const controls=node('div','saved-actions');
  controls.append(action('Leer',()=>openBook(book),'pill saved-read'),action(book.favorite?'★ Favorito':'☆ Favorito',async()=>{await patch(book.id,{favorite:!book.favorite});await render()}));
  if(book.kind==='folionote')controls.append(action('Editar',()=>Notebook.open(book.id)));
  const cat=node('select','saved-select');options(cat);cat.value=book.category;cat.setAttribute('aria-label','Categoría de '+book.title);cat.onchange=async()=>{try{await patch(book.id,{category:cat.value});await render()}catch(e){api.notify(e.message)}};
  controls.append(cat,action('Subir a Drive',async()=>{if(!window.DriveLibrary?.canBackup()){setView('cloud');window.DriveLibrary?.selectCategory(book.category);api.notify('Conecta Google Drive y vincula la carpeta principal.');return}if(!confirm('¿Guardar una copia de «'+book.title+'» en Drive, categoría «'+book.category+'»?'))return;const result=await window.DriveLibrary.backupImported(book);api.notify(result.message);if(!result.ok){setView('cloud');window.DriveLibrary?.selectCategory(book.category)}await render()}),action('Eliminar',async()=>{if(window.DriveLibrary?.isPending(book.id))throw Error('Este libro tiene una subida pendiente. Reintenta la sincronización antes de eliminarlo.');if(confirm('¿Eliminar la copia local de «'+book.title+'»? Conserva una copia de respaldo. Esta acción no afecta Google Drive.')){await remove(book.id);await render()}}));
  card.append(cover,info,controls);grid.append(card);
 }
 const e=await navigator.storage?.estimate?.().catch(()=>null);if(v===revision)$('storageInfo').textContent=e?.quota?'Uso estimado del sitio: '+bytes(e.usage||0)+' de '+bytes(e.quota)+'.':'El navegador puede liberar los datos locales.';
 }catch(e){if(v===revision){status.textContent='Biblioteca local no disponible: '+e.message;grid.replaceChildren()}}
}
function resumeLatest(){if(latest)openBook(latest).catch(e=>api.notify(e.message));else $('resume').click()}
function setView(next){
 if(next==='read'){resumeLatest();return}
 view=next;
 $('libraryHome').hidden=next!=='home';$('libraryCatalog').hidden=next!=='home'&&next!=='downloads';
 $('libraryStorage').hidden=next!=='settings'&&next!=='downloads';$('libraryCloudPanel').hidden=next!=='cloud';
 $('catalogTitle').textContent=next==='downloads'?'Libros descargados':'Mis libros';
 $('libraryNav').querySelectorAll('button').forEach(b=>{if(b.dataset.view===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('library').scrollTop=0;render();
}
async function saveCategoryIcon(path,icon){
 return tx(['categories','categoryIcons'],'readwrite',(t,done)=>{
 const req=t.objectStore('categories').get(normalize(path));
 req.onsuccess=()=>{if(!defaultCategories.includes(path)&&req.result?.path!==path){done(false);return}
 const store=t.objectStore('categoryIcons');if(icon==='auto')store.delete(normalize(path));else if(CategoryIcons.get(icon))store.put({key:normalize(path),icon});else{done(false);return}done(true)};
 }).then(ok=>{if(!ok)throw Error('No se pudo guardar el icono de esta categoría.')});
}
function iconPreview(){
 const name=editingCategory?editingCategory.split(' / ').pop():$('categoryName').value.trim();
 const item=CategoryIcons.get(chosenIcon)||CategoryIcons.suggest(name);
 const path=chosenIcon==='auto'?(categoryIcons[name]||item.path):item.path;
 $('categoryIconPreview').replaceChildren(CategoryIcons.svg(path));$('categoryPreviewName').textContent=name||'Nueva categoría';$('categoryIconLabel').textContent=chosenIcon==='auto'?'Automático · '+item.label:item.label;
}
function renderIconPicker(){
 const grid=$('categoryIconGrid'),query=$('categoryIconSearch').value,group=$('categoryIconGroup').value,items=CategoryIcons.search(query,group);
 const fragment=document.createDocumentFragment();
 function tile(id,label,path){const b=node('button','category-icon-choice');b.type='button';b.dataset.icon=id;b.setAttribute('aria-pressed',String(chosenIcon===id));b.title=label;b.append(CategoryIcons.svg(path),node('span','',label));fragment.append(b)}
 if(!query.trim()&&!group)tile('auto','Automático',CategoryIcons.suggest(editingCategory||$('categoryName').value).path);
 for(const item of items)tile(item.id,item.label,item.path);
 if(!items.length)fragment.append(node('p','privacy','No se encontraron iconos. Prueba otra palabra.'));
 grid.replaceChildren(fragment);$('categoryIconCount').textContent=items.length+' de '+CategoryIcons.entries.length+' iconos';iconPreview();
}
function resetIconPicker(path=null){
 editingCategory=path;chosenIcon=path?(iconChoices.get(normalize(path))||'auto'):'auto';
 $('categoryFormTitle').textContent=path?'Cambiar icono':'Nueva categoría';$('categoryName').disabled=!!path;$('categoryParent').disabled=!!path;
 if(path)$('categoryName').value=path.split(' / ').pop();else $('categoryName').value='';
 $('saveCategory').textContent=path?'Guardar icono':'Crear carpeta';$('categoryIconSearch').value='';$('categoryIconGroup').value='';$('categoryError').textContent='';renderIconPicker();
}
function closeCategoryForm(){const form=$('categoryForm');form.hidden=true;$('newCategory').setAttribute('aria-expanded','false');resetIconPicker();$('newCategory').focus()}
function init(handlers){api=handlers;syncOptions();for(const g of CategoryIcons.groups)$('categoryIconGroup').add(new Option(g,g));$('autoCategoryIcon').onclick=()=>{chosenIcon='auto';renderIconPicker()};$('categoryIconSearch').oninput=renderIconPicker;$('categoryIconGroup').onchange=renderIconPicker;$('categoryName').oninput=()=>{iconPreview();if(chosenIcon==='auto')renderIconPicker()};$('categoryIconGrid').onclick=e=>{const button=e.target.closest('[data-icon]');if(!button)return;chosenIcon=button.dataset.icon;for(const b of $('categoryIconGrid').querySelectorAll('[data-icon]'))b.setAttribute('aria-pressed',String(b===button));iconPreview()};$('editCategoryIcon').onclick=()=>{const path=$('bookCategory').value;if(!categories.includes(path))return;resetIconPicker(path);$('categoryForm').hidden=false;$('categoryIconSearch').focus();$('categoryForm').scrollIntoView({block:'nearest'})};window.addEventListener('folio:local-change',()=>render());window.addEventListener('folio:drive-change',()=>{if(!$('library').hidden)render()});
 $('libraryNav').querySelectorAll('button').forEach(b=>b.onclick=()=>setView(b.dataset.view));
 $('libraryCloud').onclick=()=>setView('cloud');$('librarySettings').onclick=()=>setView('settings');
 $('readingFilter').onchange=render;
 $('showAllCategories').onclick=()=>{allCategoriesVisible=!allCategoriesVisible;$('showAllCategories').textContent=allCategoriesVisible?'Ver menos':'Ver todas';$('showAllCategories').setAttribute('aria-expanded',String(allCategoriesVisible));render()};
 $('clearCategory').onclick=()=>{$('bookCategory').value='';render()};
 $('deleteCategory').onclick=async()=>{const path=$('bookCategory').value;if(!customCategories.includes(path))return;if(!confirm('¿Eliminar la categoría local «'+path+'»? La carpeta de Google Drive y los archivos remotos se conservan.'))return;try{await removeCategory(path);$('bookCategory').value='';await render();api.notify('Categoría local eliminada.')}catch(e){api.notify(e.message||'No se pudo eliminar la categoría.')}};
 $('categoryTiles').onclick=e=>{const b=e.target.closest('[data-category]');if(!b)return;$('bookCategory').value=$('bookCategory').value===b.dataset.category?'':b.dataset.category;if(categories.includes($('bookCategory').value))$('importCategory').value=$('bookCategory').value;render()};
 $('newCategory').onclick=()=>{const form=$('categoryForm');if(!form.hidden&&!editingCategory){closeCategoryForm();return}resetIconPicker();form.hidden=false;$('newCategory').setAttribute('aria-expanded','true');const current=$('bookCategory').value;$('categoryParent').value=categories.includes(current)&&current.split(' / ').length<4?current:'';$('categoryName').focus()};
 $('cancelCategory').onclick=closeCategoryForm;
 $('categoryForm').onsubmit=async e=>{e.preventDefault();const submit=$('saveCategory');if(submit.disabled)return;submit.disabled=true;$('categoryError').textContent='';
 try{const editing=editingCategory;let path;if(editing){await saveCategoryIcon(editing,chosenIcon);path=editing}else path=await createCategory($('categoryName').value,$('categoryParent').value,chosenIcon);await loadCategories();syncOptions();$('bookCategory').value=path;$('importCategory').value=path;closeCategoryForm();await render();api.notify(editing?'Icono actualizado':'Categoría creada: '+path)}
 catch(err){$('categoryError').textContent=err.message||'No se pudo guardar.'}finally{submit.disabled=false}};

 $('addBook').onclick=()=>{const panel=$('importPanel');panel.hidden=!panel.hidden;$('addBook').setAttribute('aria-expanded',String(!panel.hidden));window.DriveLibrary?.updateImportChoice();if(!panel.hidden)panel.scrollIntoView({block:'nearest'})};
$('bookSearch').oninput=render;$('bookCategory').onchange=render;$('libraryFilters').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;$('libraryFilters').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()});$('persistBooks').onclick=async()=>{try{const ok=await navigator.storage?.persist?.();api.notify(ok?'Persistencia concedida.':'Persistencia no concedida. Conserva una copia de los libros.')}catch{api.notify('No se pudo solicitar persistencia.')}};render()}
window.LocalLibrary={init,render,save,saveNotebook,readNotebook,openBook,track,identity,selectedCategory,matches,inCategory,bytes,categories,categoryPath,visibleCategoryEntries,categoryIcon,listBooks:()=>read('books'),getBook:id=>read('books',id),readBlob:async id=>(await read('files',id))?.blob,importCloud:(file,category)=>api.read(file,null,category)};
})();
