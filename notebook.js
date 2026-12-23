'use strict';
/* Cuadernillos: structured text, no stored HTML, offline editor and immutable Drive snapshots. */
(()=>{
const kinds={p:'Párrafo',h1:'Título',h2:'Subtítulo',ul:'Lista de viñetas',ol:'Lista numerada',quote:'Cita'};
const LIMIT=1000000,MAX_BLOCKS=500;
const $=id=>document.getElementById(id);
function validate(value){
 if(!value||value.format!=='mi-biblioteca-notebook'||value.version!==1||typeof value.title!=='string'||!Array.isArray(value.blocks)||value.blocks.length>MAX_BLOCKS)throw Error('El cuadernillo no tiene un formato compatible.');
 const title=value.title.trim();if(!title||title.length>120)throw Error('Escribe un título de 1 a 120 caracteres.');
 let chars=0;const blocks=value.blocks.map(b=>{if(!b||!Object.prototype.hasOwnProperty.call(kinds,b.kind)||typeof b.text!=='string')throw Error('Hay un bloque de texto no válido.');chars+=b.text.length;if(chars>LIMIT)throw Error('El cuadernillo supera un millón de caracteres.');return {kind:b.kind,text:b.text,bold:b.bold===true,italic:b.italic===true}});
 return {format:'mi-biblioteca-notebook',version:1,title,blocks};
}
function parse(text){if(typeof text!=='string'||text.length>LIMIT*6+100000)throw Error('Cuadernillo demasiado grande.');return validate(JSON.parse(text))}
function serialize(value){return JSON.stringify(validate(value))}
function toHtml(value){const d=document.createElement('div');for(const b of validate(value).blocks){if(!b.text.trim())continue;const tag=b.kind==='quote'?'blockquote':b.kind;const el=document.createElement(tag);function fill(node,txt){let dest=node;if(b.bold){const s=document.createElement('strong');dest.append(s);dest=s}if(b.italic){const s=document.createElement('em');dest.append(s);dest=s}const lines=txt.split('\n');lines.forEach((line,i)=>{if(i)dest.append(document.createElement('br'));dest.append(document.createTextNode(line))})}
 if(tag==='ul'||tag==='ol'){for(const line of b.text.split('\n').filter(x=>x.trim())){const li=document.createElement('li');fill(li,line);el.append(li)}}else fill(el,b.text);
 d.append(el)}return d.innerHTML||'<p>Cuadernillo vacío.</p>'}
function fileFor(value){const safe=validate(value),name=safe.title.replace(/[\/\\:*?"<>|\x00-\x1f]/g,'-').trim()||'Cuadernillo';return new File([serialize(safe)],name+'.folionote',{type:'application/json'})}
let session=null,timer=null,saving=null,opening=false,cloudBusy=false;const fresh=()=>({kind:'p',text:'',bold:false,italic:false});
function status(s){$('noteStatus').textContent=s}
function setControls(){const busy=!!saving||cloudBusy;$('noteSave').disabled=busy;$('noteRead').disabled=busy;$('noteCloud').disabled=busy;$('noteExport').disabled=busy;$('noteClose').disabled=busy;$('noteDiscard').disabled=busy}
function mark(){if(!session)return;session.dirty=true;session.seq++;status('Cambios sin guardar…');clearTimeout(timer);timer=setTimeout(()=>{if(session&&$('noteTitle').value.trim())save().catch(e=>status('No guardado: '+e.message))},900)}
function make(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function renderBlocks(focus=-1){const list=$('noteBlocks');list.replaceChildren();session.blocks.forEach((b,i)=>{const section=make('section',null,'note-block'),bar=make('div',null,'note-block-bar'),select=make('select');select.setAttribute('aria-label','Formato del bloque '+(i+1));for(const [k,label] of Object.entries(kinds))select.add(new Option(label,k));select.value=b.kind;select.onchange=()=>{b.kind=select.value;area.dataset.kind=b.kind;mark()};bar.append(select);
 function action(label,aria,fn,pressed){const btn=make('button',label,'pill');btn.type='button';btn.setAttribute('aria-label',aria);if(pressed!==undefined)btn.setAttribute('aria-pressed',String(pressed));btn.onclick=fn;bar.append(btn);return btn}
 const bold=action('B','Negrita',()=>{b.bold=!b.bold;bold.setAttribute('aria-pressed',String(b.bold));area.style.fontWeight=b.bold?'700':'400';mark()},b.bold);
 const italic=action('I','Cursiva',()=>{b.italic=!b.italic;italic.setAttribute('aria-pressed',String(b.italic));area.style.fontStyle=b.italic?'italic':'normal';mark()},b.italic);
 action('↑','Mover bloque hacia arriba',()=>{if(i===0)return;[session.blocks[i-1],session.blocks[i]]=[b,session.blocks[i-1]];mark();renderBlocks(i-1)}).disabled=i===0;
 action('↓','Mover bloque hacia abajo',()=>{if(i===session.blocks.length-1)return;[session.blocks[i+1],session.blocks[i]]=[b,session.blocks[i+1]];mark();renderBlocks(i+1)}).disabled=i===session.blocks.length-1;
 action('×','Eliminar bloque',()=>{if(b.text.trim()&&!confirm('¿Eliminar este bloque de texto?'))return;session.blocks.splice(i,1);if(!session.blocks.length)session.blocks.push(fresh());mark();renderBlocks(Math.min(i,session.blocks.length-1))});
 const area=make('textarea');area.rows=3;area.value=b.text;area.maxLength=LIMIT;area.dataset.kind=b.kind;area.style.fontWeight=b.bold?'700':'400';area.style.fontStyle=b.italic?'italic':'normal';area.placeholder=b.kind==='ul'||b.kind==='ol'?'Escribe un elemento por línea…':'Escribe aquí…';area.setAttribute('aria-label','Texto del bloque '+(i+1));area.oninput=()=>{b.text=area.value;mark();grow(area)};section.append(bar,area);list.append(section);grow(area);if(i===focus)area.focus({preventScroll:true})})}
function grow(el){el.style.height='auto';el.style.height=Math.max(90,Math.min(600,el.scrollHeight+4))+'px'}
function data(){return validate({format:'mi-biblioteca-notebook',version:1,title:$('noteTitle').value,blocks:session.blocks})}
async function open(id=null){
 if(opening||session)return;opening=true;
 try{let record=null,value=null;if(id){const stored=await LocalLibrary.readNotebook(id);record=stored.record;const blob=stored.blob;if(record?.kind!=='folionote'||!blob)throw Error('No se encontró el cuadernillo local.');value=parse(await blob.text())}
 const category=record?.category||LocalLibrary.selectedCategory();
 session={id:record?.id||'note:'+crypto.randomUUID(),expected:record?.contentHash||null,record,dirty:false,seq:0,blocks:value?.blocks.length?value.blocks:[fresh()],returnFocus:document.activeElement};
 $('noteTitle').value=value?.title||'';$('noteCategory').replaceChildren(...LocalLibrary.categories.map(c=>new Option(c,c)));$('noteCategory').value=category;$('notebookEditor').hidden=false;renderBlocks();status(record?'Guardado en este dispositivo':'Escribe un título y tus apuntes.');setControls();$('noteTitle').focus()
 }finally{opening=false}
}
async function save(){
 if(!session)throw Error('No hay un cuadernillo abierto.');clearTimeout(timer);if(saving){await saving;return save()}
 if(!session.dirty&&session.record)return session.record;
 const owner=session,seq=owner.seq,value=data(),category=$('noteCategory').value;const file=fileFor(value);status('Guardando en el dispositivo…');
 saving=(async()=>{const identity=await LocalLibrary.identity(file,await file.arrayBuffer());if(!identity.startsWith('sha256:'))throw Error('No se pudo calcular la huella del cuadernillo.');
 const record=await LocalLibrary.saveNotebook(file,owner.id,category,identity.slice(7),owner.expected,value.title);owner.record=record;owner.expected=record.contentHash;if(owner.seq===seq)owner.dirty=false;status(owner.dirty?'Cambios sin guardar…':'Guardado en este dispositivo');return record})();setControls();
 try{return await saving}finally{saving=null;setControls();if(session===owner&&owner.dirty&&owner.seq!==seq){clearTimeout(timer);timer=setTimeout(()=>save().catch(e=>status('No guardado: '+e.message)),900)}}
}
function close(){clearTimeout(timer);const focus=session?.returnFocus;session=null;$('notebookEditor').hidden=true;focus?.isConnected&&focus.focus({preventScroll:true})}
async function saveAndClose(){if(!session)return;if(!session.record&&!$('noteTitle').value.trim()&&!session.blocks.some(b=>b.text.trim())){close();return}await save();if(session.dirty)await save();if(session.dirty)throw Error('Hay cambios pendientes. Vuelve a guardar.');close()}
async function cloud(){const scope=DriveLibrary.backupScope();if(!scope)throw Error('Conecta Google Drive y vincula la carpeta principal desde Nube. Tu cuadernillo permanece local.');
 const record=await save();if(!confirm('¿Guardar una versión editable de «'+record.title+'» en Google Drive, categoría «'+record.category+'»? Las versiones anteriores se conservan.'))return;status('Preparando copia en Drive…');cloudBusy=true;setControls();try{const result=await DriveLibrary.backupImported(record,scope);status(result.message+(session?.dirty?' · Hay cambios locales aún sin guardar.':''))}finally{cloudBusy=false;setControls()}}
async function preview(){const record=await save();if(session.dirty)throw Error('Guarda los cambios pendientes antes de leer.');close();await LocalLibrary.openBook(record)}
async function exportFile(){await save();if(session.dirty)throw Error('Guarda los cambios pendientes antes de exportar.');const file=fileFor(data()),url=URL.createObjectURL(file),a=make('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('Copia editable preparada para descargar.')}
function init(){const run=fn=>()=>Promise.resolve().then(fn).catch(e=>status('No se pudo completar: '+e.message));$('newNotebook').onclick=()=>open().catch(e=>window.dispatchEvent(new CustomEvent('folio:note-error',{detail:e.message})));$('noteTitle').oninput=mark;$('noteCategory').onchange=mark;$('noteAddBlock').onclick=()=>{if(session.blocks.length>=MAX_BLOCKS){status('Máximo 500 bloques.');return}session.blocks.push(fresh());mark();renderBlocks(session.blocks.length-1)};$('noteSave').onclick=run(save);$('noteRead').onclick=run(preview);$('noteCloud').onclick=run(cloud);$('noteExport').onclick=run(exportFile);$('noteClose').onclick=run(saveAndClose);$('noteDiscard').onclick=()=>{if(saving||cloudBusy)return;if(!session.dirty||confirm('¿Descartar los cambios que todavía no se han guardado?'))close()};window.addEventListener('pagehide',()=>{if(session?.dirty)save().catch(()=>{})});window.addEventListener('beforeunload',e=>{if(session?.dirty){e.preventDefault();e.returnValue=''}})}
window.Notebook={validate,parse,serialize,toHtml,fileFor,open,init,isOpen:()=>!!session};
})();