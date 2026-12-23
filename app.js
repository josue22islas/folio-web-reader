'use strict';
const $=id=>document.getElementById(id), root=document.documentElement, stage=$('stage'), front=$('front'), behind=$('behind'), curl=$('curl'), cast=$('cast'), panel=$('panel'), panelBody=$('panelBody');
const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const storage={get(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}},set(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}};
const themes=[['original','Original','#fff','#252525'],['discreto','Discreto','#3a3a3a','#c4c4c4'],['impreso','Impreso','#eeece8','#252525'],['enfatico','Enfático','#0b0b0b','#fff'],['relajante','Relajante','#eee1c4','#443824'],['enfocado','Enfocado','#f7f3e8','#333']];
const animationDefaults={animation:'premium',turnSpeed:'natural',realShadows:true,paperSound:false,haptic:true,bookEdges:true,paperMaterial:'classic',paperRenderer:'css'};
const readingDefaults={...animationDefaults,theme:'original',textSize:null,leading:1.48,font:'theme',margin:0,brightness:1,mode:'page',pdfzoom:1};
const {size:legacySize,...savedPrefs}=storage.get('folio:prefs',{});
// The old default was saved on every visit. Keep previous non-default choices.
if (savedPrefs.textSize === undefined && Number.isFinite(legacySize) && legacySize !== 19) {
  savedPrefs.textSize = legacySize;
}
let prefs={...readingDefaults,...savedPrefs}, index=0, pages=[], doc={id:'demo',title:'Cuaderno de lectura',kind:'docx',demo:true,html:''}, pdf=null, generation=0, loadGen=0, turning=null, scrollTimer, resizeTimer, toastTimer, panelMode='', bookmarkMap=storage.get('folio:marks',{}), positions=storage.get('folio:positions',{}), scriptPromises={}, activeSearch=0;
const example=`<h1>El arte de leer despacio</h1><p><em>Un cuaderno para explorar tu nuevo lector digital.</em></p><p>Hay lugares a los que llegamos sin movernos. Basta abrir un libro y dejar que una frase nos lleve hacia otra, que el tiempo cambie de ritmo y que las palabras hagan su trabajo.</p><p>En esta biblioteca, cada documento puede convertirse en un pequeño refugio. Las páginas conservan el orden de sus ideas, y puedes cambiar la luz, el tamaño de las letras o el color del papel según el momento del día.</p><h2>01 · Una página a la vez</h2><p>Desliza el dedo desde el borde derecho para avanzar. Si quieres regresar, desliza en la dirección contraria. Puedes acompañar la hoja durante su recorrido y soltarla cuando estés listo.</p><p>Un toque en el centro de la página hace aparecer o desaparecer las herramientas. El marcador permite regresar a una página especial, y la barra inferior te lleva directamente a cualquier parte del documento.</p><figure><img alt="Ilustración de un paisaje de montañas" src="data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 720 420"><rect width="720" height="420" fill="#e5c9a6"/><circle cx="530" cy="105" r="55" fill="#f5e6c8"/><path d="M0 320 165 110 320 302 440 155 720 340V420H0" fill="#929c89"/><path d="M0 350 160 250 330 340 530 210 720 330V420H0" fill="#586e61"/><path d="M0 390Q190 315 350 395T720 365V420H0" fill="#3f514a"/></svg>')}"><figcaption>Un paisaje de ejemplo, integrado en el flujo de lectura.</figcaption></figure><p>Las imágenes también forman parte de la historia. En un archivo Word, el lector las adapta al ancho disponible y conserva sus proporciones, sin necesidad de recortarlas.</p><h2>02 · Tu forma de leer</h2><p>Elige un papel blanco para una mañana luminosa, un fondo cálido para la tarde o un tono oscuro cuando prefieras una pantalla más discreta. Experimenta con la tipografía y el espaciado hasta encontrar una lectura cómoda.</p><p>Las notas, los manuales, los informes y los documentos de trabajo pueden acompañarte en cualquier dispositivo compatible. El contenido se mantiene en tu navegador mientras lo lees.</p><h3>Una pequeña guía</h3><table><thead><tr><th>Acción</th><th>Control</th></tr></thead><tbody><tr><td>Pasar página</td><td>Deslizar o usar flechas</td></tr><tr><td>Buscar</td><td>Menú de tres puntos</td></tr><tr><td>Personalizar</td><td>Botón Aa</td></tr><tr><td>Importar</td><td>Biblioteca</td></tr></tbody></table><p>El modo desplazamiento te permite recorrer el documento verticalmente. Cambia entre ambos modos tantas veces como necesites.</p><h2>03 · Un espacio propio</h2><p>No hay una sola manera de leer. A veces buscamos información precisa; otras veces solo queremos disfrutar de una historia. La mejor herramienta es aquella que deja de estorbar cuando empezamos a leer.</p><p>Cuando estés listo, abre la biblioteca e importa un PDF o un documento DOCX. Este cuaderno es solo una muestra de lo que puedes hacer.</p><p><em>Fin del cuaderno.</em></p>`;
// Demo uses original text and an inline illustration.
doc.html=example;
const pdfSettingsByBook=storage.get('folio:pdf-reading-v1',{});let pdfRead=AdaptivePDF.safeSettings(),pdfOps=null,pdfLayoutRun=0,pdfBuilding=false,pdfTextCache=new Map();
const rasterPage=i=>doc.kind==='pdf'&&!!pages[i]&&!pages[i].adapted;
const sourceIndex=(i=index)=>doc.kind==='pdf'?(pages[i]?.source??i):i;
function savePdfSettings(){if(doc.kind==='pdf'){pdfSettingsByBook[doc.id]={...pdfRead,anchor:{source:sourceIndex(),offset:pages[index]?.offset||0}};storage.set('folio:pdf-reading-v1',pdfSettingsByBook)}}
function originalPdfPages(){return Array.from({length:pdf.numPages},(_,source)=>({source,offset:0}))}
function releasePdfPages(){for(const p of pages)if(p.url)URL.revokeObjectURL(p.url)}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},3300)}
function busy(text){$('loadingText').textContent=text;$('loading').hidden=false} function idle(){$('loading').hidden=true}
function loadScript(url,check){if(check())return Promise.resolve();if(!scriptPromises[url])scriptPromises[url]=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.async=true;const timer=setTimeout(()=>{s.remove();reject(new Error('No se pudo descargar la biblioteca. Comprueba tu conexión.'))},18000);s.onload=()=>{clearTimeout(timer);check()?resolve():reject(new Error('Biblioteca no disponible'))};s.onerror=()=>{clearTimeout(timer);reject(new Error('No se pudo descargar la biblioteca. Comprueba tu conexión.'))};document.head.append(s)}).catch(e=>{delete scriptPromises[url];throw e});return scriptPromises[url]}
let readerSize=null,readerResizePending=false,readingLoad=false;
function setDimensions(){const reader=$('reader'),rect=reader.getBoundingClientRect(),vv=window.visualViewport;
 const width=rect.width||document.documentElement.clientWidth||innerWidth,height=rect.height||document.documentElement.clientHeight||innerHeight;
 // dvh is the primary source. Safari may report a smaller visible viewport while its bars are moving.
 const visibleHeight=vv&&Math.abs(vv.scale-1)<.02&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')?Math.min(height,vv.height):height;
 const next=AdaptivePDF.readerGeometry(width,visibleHeight,$('toolbar').getBoundingClientRect().height,$('footer').getBoundingClientRect().height);
 const changed=!readerSize||['w','h','top','bottom','mobile'].some(k=>readerSize[k]!==next[k]);readerSize=next;
 root.style.setProperty('--pagew',next.w+'px');root.style.setProperty('--pageh',next.h+'px');root.style.setProperty('--reader-visible-h',Math.floor(visibleHeight)+'px');root.style.setProperty('--reader-top',next.top+'px');root.style.setProperty('--reader-bottom',next.bottom+'px');
 document.body.classList.toggle('compact-reader',next.mobile);
 const margin=(doc.kind==='pdf'&&pdfRead.mode==='reflow'?pdfRead.margin:prefs.margin)||Math.min(48,Math.max(23,Math.round(next.w*.067)));root.style.setProperty('--margin',Math.min(margin,next.w/4)+'px');return changed
}
function pdfFit(p){const size=readerSize||AdaptivePDF.readerGeometry(innerWidth,innerHeight,56,56);return AdaptivePDF.fitPage(p?.ratio||.707,size.pdfW,size.pdfH,pdfRead.fit,pdfRead.zoom)}
function syncPdfPan(){document.body.classList.toggle('pdf-zoomed',rasterPage(index)&&!!pages[index]?.ratio&&pdfFit(pages[index]).pan)}
function queueReaderResize(){clearTimeout(resizeTimer);resizeTimer=setTimeout(async()=>{if(readingLoad||pdfBuilding){readerResizePending=true;return}if(!setDimensions())return;cancelTurn();dropSnapshots();try{await repaginate()}catch(e){console.warn('Ajuste de altura',e)}},180)}
function flushReaderResize(){if(readerResizePending&&!readingLoad&&!pdfBuilding){readerResizePending=false;queueReaderResize()}}
function applyPrefs(){document.body.dataset.theme=prefs.theme;document.body.dataset.animation=prefs.animation;document.body.classList.toggle('book-edges',!!prefs.bookEdges);syncPdfPan();const adapted=doc.kind==='pdf'&&pdfRead.mode==='reflow',size=adapted?pdfRead.size:prefs.textSize,font=adapted?pdfRead.font:prefs.font;if(size===null)root.style.removeProperty('--size');else root.style.setProperty('--size',size+'px');
root.style.setProperty('--leading',adapted?pdfRead.leading:prefs.leading);root.style.setProperty('--brightness',Math.max(0,1-prefs.brightness)*.78);root.style.setProperty('--pdfzoom',doc.kind==='pdf'?pdfRead.zoom:1);if(font==='theme')root.style.removeProperty('--font');else root.style.setProperty('--font',font==='serif'?"Georgia,'Times New Roman',serif":font==='sans'?'system-ui,sans-serif':'Verdana,sans-serif');setDimensions();storage.set('folio:prefs',prefs);dropSnapshots();scheduleMesh()}
function makeContent(){const d=document.createElement('div');d.className='page-content';return d}
function makePage(html){const t=document.createElement('div');t.innerHTML=html;return{html,text:(t.innerText||t.textContent||'').replace(/\s+/g,' '),title:t.querySelector('h1,h2,h3,h4')?.textContent||''}}
async function settleImages(node){await Promise.all([...node.querySelectorAll('img')].map(im=>im.decode?.().catch(()=>{})||Promise.resolve()))}
function splitBlock(block,fit){if(block.nodeType!==1||!block.textContent.trim()||block.querySelector('img,table,svg,video,figure'))return null;const walk=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);let n;const cuts=[];while(n=walk.nextNode()){for(const m of n.textContent.matchAll(/\s+|$/g))if(m.index>0)cuts.push([n,m.index+m[0].length]);if(n.length&&!cuts.some(c=>c[0]===n&&c[1]===n.length))cuts.push([n,n.length])}if(cuts.length<2)return null;
 function part(cut,tail){const r=document.createRange();r.selectNodeContents(block);if(tail)r.setStart(...cut);else r.setEnd(...cut);const clone=block.cloneNode(false);clone.append(r.cloneContents());return clone}
 let lo=0,hi=cuts.length-2,best=-1;while(lo<=hi){let mid=(lo+hi)>>1;const a=part(cuts[mid],false);if(fit(a)){best=mid;lo=mid+1}else hi=mid-1}if(best<0)return null;const first=part(cuts[best],false),rest=part(cuts[best],true);if(!first.textContent.trim()||!rest.textContent.trim())return null;return[first,rest]}
async function paginate(html,wordImport=false){const source=document.createElement('div');source.innerHTML=html;const content=makeContent();const measuring=document.createElement('div');measuring.className='page-copy';if(wordImport){const w=readerSize?.w||innerWidth,margin=prefs.margin||Math.min(48,Math.max(23,Math.round(w*.067)));measuring.style.setProperty('--margin',Math.min(margin,w/4)+'px');measuring.style.setProperty('--size',prefs.textSize===null?'clamp(1rem,calc(.8rem + .8vw),1.125rem)':prefs.textSize+'px');measuring.style.setProperty('--leading',prefs.leading);measuring.style.setProperty('--font',prefs.font==='theme'?(prefs.theme==='enfocado'?'system-ui,sans-serif':"Georgia,'Times New Roman',serif"):prefs.font==='serif'?"Georgia,'Times New Roman',serif":prefs.font==='sans'?'system-ui,sans-serif':'Verdana,sans-serif')}measuring.append(content);$('measure').append(measuring);const nodes=[];for(const n of [...source.childNodes]){if(n.nodeType===3){if(n.textContent.trim()){const p=document.createElement('p');p.textContent=n.textContent;nodes.push(p)}}else if(n.nodeType===1){if(n.tagName==='TABLE'&&n.rows.length>1){const table=n.cloneNode(false),head=n.tHead?.cloneNode(true);if(head)table.append(head);const body=document.createElement('tbody');table.append(body);const rows=[...n.rows].filter(r=>!n.tHead?.contains(r));let batch=table.cloneNode(true);for(let i=0;i<rows.length;i++){batch.tBodies[0].append(rows[i].cloneNode(true));if(i%4===3||i===rows.length-1){nodes.push(batch);batch=table.cloneNode(true)}}}else nodes.push(n)}}
 // Decode all embedded images before measuring, then retain their native aspect ratio.
 await settleImages(source);const out=[];const save=()=>{if(content.childNodes.length){out.push(makePage(content.innerHTML));content.replaceChildren()}};const fits=el=>{content.append(el);const ok=content.scrollHeight<=content.clientHeight+1;el.remove();return ok};let guard=0;
 while(nodes.length&&guard++<50000){let el=nodes.shift();if(fits(el)){content.append(el);continue}const parts=splitBlock(el,fits);if(parts){content.append(parts[0]);save();nodes.unshift(parts[1]);continue}if(content.childNodes.length){save();nodes.unshift(el);continue}const wrap=document.createElement('div');wrap.className='oversize';wrap.append(el);content.append(wrap);save()}
 save();measuring.remove();return out.length?out:[makePage('<p>Este documento no contiene texto visible.</p>')]}
function marks(){const saved=bookmarkMap[doc.id]||[];if(doc.kind!=='pdf')return saved;return saved.map(i=>AdaptivePDF.anchorIndex(pages,i,0)).filter(i=>i>=0)}
function sourceMarks(){return bookmarkMap[doc.id]||[]}
function markPage(){const current=sourceMarks(),at=sourceIndex(),exists=current.includes(at);bookmarkMap[doc.id]=exists?current.filter(i=>i!==at):[...current,at].sort((a,b)=>a-b);storage.set('folio:marks',bookmarkMap);updateControls();toast(exists?'Marcador eliminado':'Página guardada')}
function updateControls(){syncPdfPan();const total=pages.length||1;stage.style.setProperty('--book-edge',String(Math.min(5,1+Math.log2(Math.max(1,total-index))))+'px');stage.classList.toggle('has-next',index<total-1);$('docTitle').textContent=doc.title;$('docType').textContent=doc.demo?'Documento de ejemplo':doc.kind==='pdf'?(pages[index]?.adapted?'PDF · Lectura adaptable':'Documento PDF'):doc.kind==='folionote'?'Cuadernillo editable':'Documento Word';$('pageLabel').textContent=`${index+1} de ${total}`;$('progress').max=total;$('progress').value=index+1;$('prev').disabled=index===0;$('next').disabled=index>=total-1;$('bookmarkBtn').setAttribute('aria-pressed',String(sourceMarks().includes(sourceIndex())));$('recentTitle').textContent=doc.title;$('recentProgress').textContent=`Página ${index+1} de ${total}`;const savedIndex=sourceIndex(),savedTotal=doc.kind==='pdf'?(pdf?.numPages||total):total;positions[doc.id]={index:savedIndex,total:savedTotal};storage.set('folio:positions',positions);if(doc.kind==='pdf'&&!pdfBuilding)savePdfSettings();if(!doc.demo)window.LocalLibrary?.track(doc.id,savedIndex,savedTotal,sourceMarks());scheduleMesh()}
function renderPage(parent,i){parent.replaceChildren();const p=pages[i];if(!p)return;const head=document.createElement('div');head.className='page-heading';head.textContent=doc.demo?'Muestra':doc.title;parent.append(head);const body=document.createElement('div');if(rasterPage(i)){body.className='pdf-page';if(p.cropped)body.classList.add('smart-cropped');if(p.url){const img=document.createElement('img');const fit=pdfFit(p);img.style.width=fit.width+'px';body.classList.toggle('pdf-pan',fit.pan);img.alt=`Página ${sourceIndex(i)+1} del PDF`;img.src=p.url;img.draggable=false;body.append(img)}else{const x=document.createElement('span');x.className='placeholder';x.textContent=p.error?'No se pudo mostrar esta página':'Preparando página…';body.append(x)}}else{body.className='page-content';body.innerHTML=p.html;body.querySelectorAll('img').forEach(im=>im.draggable=false)}parent.append(body);const num=document.createElement('div');num.className='page-number';num.textContent=doc.kind==='pdf'&&p.adapted?'PDF '+(sourceIndex(i)+1)+' · '+(i+1):i+1;parent.append(num)}
async function ensurePdf(i){
 const p=pages[i],current=pdf,g=generation;if(!rasterPage(i)||!current||p.url||p.error)return;if(p.pending)return p.pending;
 const settings={...pdfRead};p.pending=(async()=>{let c=null,cropped=null;try{
 const page=await current.getPage(sourceIndex(i)+1),base=page.getViewport({scale:1});
 const size=readerSize||AdaptivePDF.readerGeometry(innerWidth,innerHeight,56,56),availableW=size.pdfW,availableH=size.pdfH;
 const dpr=Math.min(devicePixelRatio||1,3),fit=AdaptivePDF.fitPage(base.width/base.height,availableW,availableH,settings.fit,settings.zoom).width/base.width;
 const scale=Math.min(4,Math.sqrt(4200000/(base.width*base.height)),Math.max(1,fit*dpr*1.35));
 const viewport=page.getViewport({scale});c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
 const ctx=c.getContext('2d',{willReadFrequently:settings.mode!=='original'});await page.render({canvasContext:ctx,viewport,background:'rgb(255,255,255)'}).promise;
 if(g!==generation||pages[i]!==p)return;
 let metric=null;try{const t=await page.getTextContent();metric=AdaptivePDF.textMetrics(t.items,base.width,base.height);p.text=t.items.map(x=>x.str||'').join(' ')}catch{}
 let result=c;p.cropped=false;
 if(settings.mode!=='original'&&(metric?.median&&AdaptivePDF.screenSize(metric,availableW,availableH)<15||Math.min(availableW/base.width,availableH/base.height)*base.height<availableH*.85)){
 try{const box=AdaptivePDF.cropRect(AdaptivePDF.inkBounds(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height),c.width,c.height);
 const before=Math.min(availableW/c.width,availableH/c.height),after=Math.min(availableW/box.w,availableH/box.h);if(after>before*1.025&&(box.w<c.width*.97||box.h<c.height*.97)){cropped=document.createElement('canvas');cropped.width=box.w;cropped.height=box.h;cropped.getContext('2d').drawImage(c,box.x,box.y,box.w,box.h,0,0,box.w,box.h);result=cropped;p.cropped=true}
 }catch{}
 }
 p.ratio=result.width/result.height;p.estimatedSize=metric?.median?metric.median*AdaptivePDF.fitPage(p.ratio,availableW,availableH,settings.fit,settings.zoom).width/(result.width/scale):null;
 const blob=await new Promise(resolve=>result.toBlob(resolve,'image/png'));if(g!==generation||pages[i]!==p)return;if(!blob)throw Error('Render vacío');
 p.url=URL.createObjectURL(blob);
 if(index===i&&!turning&&prefs.mode==='page'){renderPage(front,index);syncPdfPan()}
 scheduleMesh();if(prefs.mode==='scroll'){const el=$('scrollView').children[i];if(el)renderPage(el,i)}
 if(index===i&&settings.mode==='smart'&&p.estimatedSize&&p.estimatedSize<15&&!p.tipShown){p.tipShown=true;if(!turning&&panel.hidden)toast('Texto pequeño: Aa → Lectura adaptable.')}
 }catch(e){if(g===generation&&pages[i]===p){p.error=true;console.warn(e);if(i===index&&!turning)renderPage(front,i)}}finally{if(c)c.width=c.height=1;if(cropped)cropped.width=cropped.height=1;p.pending=null}})();return p.pending
}
function warmPdf(){if(doc.kind==='pdf'){for(const i of [index,index+1,index-1,index+2])ensurePdf(i);if(prefs.mode==='page')for(let i=0;i<pages.length;i++){const p=pages[i];if(Math.abs(i-index)>5&&p.url){URL.revokeObjectURL(p.url);p.url=null}}}}
function renderScroll(){const view=$('scrollView');view.replaceChildren();pages.forEach((p,i)=>{const el=document.createElement('div');el.className='scroll-page page-copy';el.dataset.i=i;renderPage(el,i);view.append(el)});view.children[index]?.scrollIntoView({block:'start'});warmPdf()}
function refreshMode(){cancelTurn();syncPdfPan();const scrolling=prefs.mode==='scroll';document.body.classList.toggle('scroll-mode',scrolling);stage.hidden=scrolling;$('scrollView').hidden=!scrolling;if(scrolling)renderScroll();else renderPage(front,index);updateControls();warmPdf()}
function go(i){cancelTurn();index=Math.max(0,Math.min(pages.length-1,Math.round(i)));if(prefs.mode==='scroll'){$('scrollView').children[index]?.scrollIntoView({block:'start',behavior:'instant'});warmPdf()}else{renderPage(front,index);warmPdf()}updateControls()}
$('scrollView').addEventListener('scroll',()=>{if(prefs.mode!=='scroll')return;clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{const v=$('scrollView');const h=(v.children[0]?.getBoundingClientRect().height||readerSize?.h||1)+10;index=Math.max(0,Math.min(pages.length-1,Math.round(v.scrollTop/h)));updateControls();warmPdf()},70)});
async function rebuildPdf(anchor=null){
 if(!pdf||doc.kind!=='pdf')return;
 const run=++pdfLayoutRun,current=pdf,book=doc.id,source=anchor?.source??sourceIndex(),offset=anchor?.offset??pages[index]?.offset??0;
 cancelTurn();const mode=pdfRead.mode;pdfBuilding=true;
 if(mode==='reflow')busy('Preparando lectura adaptable…');
 try{
 let next=[];
 if(mode==='reflow'){
 if(current.numPages>500)throw Error('La lectura adaptable admite hasta 500 páginas en esta versión. Usa Ajuste inteligente.');
 for(let i=0;i<current.numPages;i++){
 if(run!==pdfLayoutRun||current!==pdf||book!==doc.id)return;
 let blocks=pdfTextCache.get(i);
 if(blocks===undefined){
 try{const page=await current.getPage(i+1),content=await page.getTextContent(),ops=await page.getOperatorList();blocks=AdaptivePDF.hasComplexGraphics(ops,pdfOps)?null:AdaptivePDF.analyzeText(content,page.getViewport({scale:1}));}catch{blocks=null}
 pdfTextCache.set(i,blocks);
 }
 if(blocks){
 const holder=document.createElement('div');for(const b of blocks){const el=document.createElement(b.tag);el.textContent=b.text;holder.append(el)}
 const parts=await paginate(holder.innerHTML);let off=0;for(const part of parts){next.push({...part,source:i,offset:off,adapted:true});off+=part.text.length}
 }else next.push({source:i,offset:0});
 if(i%4===0){$('loadingText').textContent='Adaptando PDF '+(i+1)+' de '+current.numPages+'…';await new Promise(resolve=>setTimeout(resolve,0))}
 }
 if(!next.some(p=>p.adapted)){pdfRead.mode='smart';applyPrefs();next=originalPdfPages();toast('No se encontró texto de estructura sencilla. Se conserva el PDF original con ajuste inteligente.')}
 }else next=originalPdfPages();
 if(run!==pdfLayoutRun||current!==pdf||book!==doc.id)return;
 generation++;releasePdfPages();pages=next;index=AdaptivePDF.anchorIndex(pages,source,offset);dropSnapshots();pdfBuilding=false;refreshMode();savePdfSettings();
 }catch(e){if(run===pdfLayoutRun&&current===pdf){pdfRead.mode='smart';generation++;releasePdfPages();pages=originalPdfPages();index=AdaptivePDF.anchorIndex(pages,source);applyPrefs();pdfBuilding=false;refreshMode();toast(e.message||'No se pudo adaptar el PDF.')}}finally{if(run===pdfLayoutRun){pdfBuilding=false;idle();flushReaderResize()}}
}
async function repaginate(){cancelTurn();if(doc.kind==='pdf'){await rebuildPdf();return}const old=pages[index]?.text.slice(0,100).trim(),ratio=index/Math.max(1,pages.length-1),current=++generation;const next=await paginate(doc.html);if(current!==generation)return;pages=next;let found=old?pages.findIndex(p=>p.text.includes(old)): -1;index=found>=0?found:Math.round(ratio*Math.max(0,pages.length-1));refreshMode()}
// Mi biblioteca — Real Paper Physics 2.0: graded curvature, anchored strips and continuous release.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// A bound book turns from its right edge, never around a horizontal roller.
const MAX_BOOK_TILT=50*Math.PI/180;
const MAX_BOOK_SLOPE=Math.tan(MAX_BOOK_TILT);
const stripPool=[];
const PAPER_MATERIALS={classic:{radius:1,bend:.65,weight:1},thin:{radius:.78,bend:.9,weight:.91},aged:{radius:1.13,bend:.78,weight:1.05},thick:{radius:1.34,bend:.35,weight:1.12}};
function paperMaterial(){return PAPER_MATERIALS[prefs.paperMaterial]||PAPER_MATERIALS.classic}
let quality=28,frameCost=0,frameInterval=0,turnQueue=[],soundContext=null;
function animationMode(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return 'none';
  return ['premium','classic','slide','none'].includes(prefs.animation)?prefs.animation:'premium';
}
function curlAxis(w,h,dir,vertical,customTilt){
  const offset=dir===1?clamp((vertical-.5)*2,-1,1):0;
  const magnitude=Math.abs(offset)>=.48?1:Math.max(0,(Math.abs(offset)-.16)/.32);
  const tilt=clamp(customTilt===undefined?Math.sign(offset)*magnitude*Math.PI/4:customTilt,-MAX_BOOK_TILT,MAX_BOOK_TILT);
  const nx=dir*Math.cos(tilt),ny=Math.sin(tilt),tx=-ny,ty=nx;
  const corners=[[0,0],[w,0],[0,h],[w,h]];
  const u=corners.map(([x,y])=>nx*x+ny*y),v=corners.map(([x,y])=>tx*x+ty*y);
  const u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v);
  return {nx,ny,tx,ty,u0,u1,v0,v1,span:u1-u0,tilt};
}
function acquireStrip(i){
  if(!stripPool[i]){
    const el=document.createElement('div'),content=document.createElement('div'),shade=document.createElement('div');
    el.className='strip';content.className='page-copy';shade.className='strip-shade';
    const rear=document.createElement('span'),light=document.createElement('span'),dark=document.createElement('span');
    rear.className='paper-rear';light.className='paper-light';dark.className='paper-dark';shade.append(rear,light,dark);
    el.append(content);stripPool[i]={el,content,shade,rear,light,dark};
  }
  return stripPool[i];
}
// The material point under the finger must be an exact strip boundary.
function stripBoundaries(lo,hi,count,anchor,stableIndex=null){
  const edges=Array.from({length:count+1},(_,i)=>lo+(hi-lo)*i/count);
  if(Number.isFinite(anchor)&&anchor>lo+1e-7&&anchor<hi-1e-7&&count>1){
    const i=clamp(stableIndex??Math.round((anchor-lo)/(hi-lo)*count),1,count-1);
    // Keep the same material seam under the grip when the angle changes.
    for(let j=1;j<=i;j++)edges[j]=lo+(anchor-lo)*j/i;
    for(let j=i+1;j<count;j++)edges[j]=anchor+(hi-anchor)*(j-i)/(count-i);
  }
  return edges;
}
function layoutStrips(q,axis){
  Object.assign(q,axis);if(q.mesh)return;
  const {nx,ny,tx,ty,u0,u1,v0,v1,fragments}=q;
  const anchor=q.grip?nx*q.grip.x+ny*q.grip.y:NaN;
  if(q.grip&&q.anchorIndex==null)q.anchorIndex=clamp(Math.round((anchor-u0)/(u1-u0)*fragments.length),1,fragments.length-1);
  const edges=stripBoundaries(u0,u1,fragments.length,anchor,q.anchorIndex);
  for(let j=0;j<fragments.length;j++){
    const f=fragments[j],a=edges[j],b=edges[j+1];
    f.a=a;f.b=b;
    setPaperStyle(f.el,'width',(b-a+.65)+'px');setPaperStyle(f.el,'height',(v1-v0)+'px');
    setPaperStyle(f.content,'transform','matrix('+[nx,tx,ny,ty,-a,-v0].join(',')+')');
  }
}
// Prepare textures outside the gesture. Never switch renderer in the middle of a successful turn.
let meshRenderer=null,meshTimer=0,meshBusy=false,meshEpoch=0,lastPaperRenderer='Sin giros todavía';
const meshCache=new Map(),meshFailed=new Set();
function meshWanted(){return ['webgl','rust'].includes(prefs.paperRenderer)&&animationMode()==='premium'&&prefs.mode==='page'&&!!window.PaperMesh}
function meshKey(i){return JSON.stringify([generation,i,stage.clientWidth,stage.clientHeight,prefs.theme,prefs.textSize,prefs.leading,prefs.font,prefs.margin,pdfRead.mode,pdfRead.size,pdfRead.leading,pdfRead.font,pdfRead.margin,pdfRead.zoom,pdfRead.fit,pages[i]?.url||''])}
function dropSnapshots(){meshEpoch++;clearTimeout(meshTimer);meshCache.clear();meshFailed.clear()}
function getMeshRenderer(){
 if(meshRenderer&&!meshRenderer.usable())meshRenderer=null;
 if(!meshRenderer){try{meshRenderer=window.PaperMesh.createRenderer()}catch{return null}}
 return meshRenderer;
}
function scheduleMesh(){
 clearTimeout(meshTimer);
 if(!meshWanted())return;
 meshTimer=setTimeout(prepareMesh,90);
}
async function prepareMesh(){
 if(!meshWanted()||turning||meshBusy||stage.hidden||!stage.clientWidth)return;
 const epoch=meshEpoch;
 const renderer=getMeshRenderer();if(!renderer)return;
 meshBusy=true;
 try{
  for(const i of [index,index-1,index+1]){
   if(epoch!==meshEpoch||!meshWanted()||turning)break;
   if(!pages[i]||(rasterPage(i)&&!pages[i].url))continue;
   const key=meshKey(i);if(meshCache.has(key)||meshFailed.has(key))continue;
   try{const snapshot=await captureMeshPage(i);
    if(epoch!==meshEpoch||key!==meshKey(i))continue;
    meshCache.set(key,snapshot);while(meshCache.size>3)meshCache.delete(meshCache.keys().next().value);
   }catch{if(epoch===meshEpoch){meshFailed.add(key);while(meshFailed.size>12)meshFailed.delete(meshFailed.values().next().value)}}
  }
 }finally{meshBusy=false;if(epoch!==meshEpoch)scheduleMesh()}
}
function meshSnapshot(i){return meshCache.get(meshKey(i))}
function awaitImage(img){if(img.complete&&img.naturalWidth)return Promise.resolve();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(false),2500);function finish(ok){clearTimeout(timer);img.removeEventListener('load',on);img.removeEventListener('error',off);ok?resolve():reject(Error('Imagen no disponible'))}const on=()=>finish(true),off=()=>finish(false);img.addEventListener('load',on,{once:true});img.addEventListener('error',off,{once:true});if(img.complete)finish(!!img.naturalWidth)})}
const SNAPSHOT_CSS=['display','position','top','right','bottom','left','width','height','min-width','min-height','max-width','max-height','box-sizing','margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left','border-top','border-right','border-bottom','border-left','border-radius','border-collapse','border-spacing','table-layout','vertical-align','color','background-color','font-family','font-size','font-weight','font-style','line-height','letter-spacing','text-align','text-align-last','text-indent','text-decoration','text-decoration-thickness','font-kerning','font-feature-settings','font-variant','font-stretch','word-spacing','direction','unicode-bidi','white-space','overflow','overflow-wrap','word-break','hyphens','list-style-type','list-style-position','object-fit','object-position','opacity','filter','transform','transform-origin','align-items','justify-content','flex-direction','flex-wrap','gap','text-overflow'];
async function captureMeshPage(i){
 const w=stage.clientWidth,h=stage.clientHeight;
 if(!w||!h)throw Error('Sin dimensiones');if(rasterPage(i)&&pdfFit(pages[i]).pan)throw Error('PDF desplazable: respaldo CSS');
 const host=i===index&&!turning&&front.childElementCount?front.cloneNode(true):document.createElement('div');host.removeAttribute('id');host.className='sheet mesh-snapshot';host.style.cssText='';host.lang=document.documentElement.lang||'es';
 Object.assign(host.style,{width:w+'px',height:h+'px'});
 if(!host.childElementCount)renderPage(host,i);document.body.append(host);
 try{
  if(host.querySelector('.oversize,canvas,video,iframe,svg'))throw Error('Contenido complejo');
  const imgs=[...host.querySelectorAll('img')];await Promise.all(imgs.map(awaitImage));
  const paper=getComputedStyle(host).backgroundColor;
  const rgb=paper.match(/[0-9.]+/g)?.slice(0,3).map(n=>Number(n)/255);
  if(!rgb||rgb.length!==3)throw Error('Color no disponible');
  const scale=Math.min(devicePixelRatio||1,2,2048/Math.max(w,h),Math.sqrt(2400000/(w*h)));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas no disponible');
  ctx.scale(canvas.width/w,canvas.height/h);
  const bounds=host.getBoundingClientRect();
  if(rasterPage(i)){
   const image=imgs[0];if(!image)throw Error('PDF pendiente');
   const style=getComputedStyle(image),filter=style.filter;
   if(filter!=='none'&&(!('filter' in ctx)||prefs.theme==='discreto'||prefs.theme==='enfatico'||prefs.theme==='relajante'))throw Error('Filtro PDF no comprobado');
   ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);
   const rect=image.getBoundingClientRect(),clip=image.parentElement.getBoundingClientRect();
   ctx.save();ctx.beginPath();ctx.rect(clip.left-bounds.left,clip.top-bounds.top,clip.width,clip.height);ctx.clip();
   if(filter!=='none')ctx.filter=filter;
   ctx.drawImage(image,rect.left-bounds.left,rect.top-bounds.top,rect.width,rect.height);ctx.restore();
   for(const el of host.querySelectorAll('.page-heading,.page-number')){
    const cs=getComputedStyle(el),box=el.getBoundingClientRect();if(cs.display==='none'||!box.width||!box.height)continue;ctx.save();ctx.beginPath();ctx.rect(box.left-bounds.left,box.top-bounds.top,box.width,box.height);ctx.clip();
    ctx.font=cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;ctx.fillStyle=cs.color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(el.textContent,box.left-bounds.left+box.width/2,box.top-bounds.top+box.height/2,box.width);ctx.restore();
   }
  }else{
   // SVG foreignObject keeps DOM layout for simple Word pages; Safari may reject readback.
   // A failed/tainted/empty snapshot is deliberately not eligible for WebGL.
   const clone=host.cloneNode(true),orig=[host,...host.querySelectorAll('*')],copy=[clone,...clone.querySelectorAll('*')];
   clone.lang=document.documentElement.lang||'es';
   for(let j=0;j<orig.length;j++){
    const from=orig[j],to=copy[j],style=getComputedStyle(from);to.removeAttribute('style');
    for(const prop of SNAPSHOT_CSS){const value=style.getPropertyValue(prop);if(value)to.style.setProperty(prop,value)}
    to.removeAttribute('id');to.removeAttribute('class');
    if(from.tagName==='IMG'){
     const url=from.currentSrc||from.src;
     if(!/^(data:|blob:)/i.test(url))throw Error('Imagen no local');
     if(url.startsWith('blob:')){const blob=await (await fetch(url)).blob();to.src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}else to.src=url;
    }
   }
   clone.setAttribute('xmlns','http://www.w3.org/1999/xhtml');
   Object.assign(clone.style,{position:'relative',left:'0',top:'0',right:'auto',bottom:'auto',width:w+'px',height:h+'px',overflow:'hidden',backgroundColor:paper});
   const source='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><foreignObject width="100%" height="100%">'+new XMLSerializer().serializeToString(clone)+'</foreignObject></svg>';
   const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);await awaitImage(image);
   ctx.drawImage(image,0,0,w,h);
  }
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let opaque=0,contrast=0;for(let j=0;j<pixels.length;j+=68){if(pixels[j+3]>245)opaque++;if(pixels[j+3]>245&&Math.abs(pixels[j]-rgb[0]*255)+Math.abs(pixels[j+1]-rgb[1]*255)+Math.abs(pixels[j+2]-rgb[2]*255)>35)contrast++}
  if(opaque<pixels.length/68*.92||contrast<3)throw Error('Captura vacía o incompleta');
  return {canvas,paper:rgb};
 }finally{host.remove()}
}

function beginTurn(dir,vertical=.5,freeTilt=false,grip=null){
  if(turning||prefs.mode!=='page'||!pages[index+dir])return false;
  if(rasterPage(index+dir)&&!pages[index+dir].url&&!pages[index+dir].error){ensurePdf(index+dir);return false}
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return false;
  const reverse=dir===-1,mode=animationMode();
  const axis=curlAxis(w,h,1,reverse ? .5 : vertical);
  const movingIndex=reverse?index-1:index,baseIndex=reverse?index:index+1;
  const q={dir,vertical,w,h,mode,material:paperMaterial(),grip:dir===1&&mode==='premium'?grip:null,freeTilt:dir===1&&mode==='premium'&&freeTilt,...axis,fragments:[],t:0,raf:0,dragRaf:0,velocity:0,pressure:0,settling:false,pending:null};
  turning=q;
  if(mode==='none')return true;
  renderPage(behind,baseIndex);curl.replaceChildren();q.movingIndex=movingIndex;
  if(mode==='premium'&&meshWanted()){
    const snapshot=meshSnapshot(movingIndex),renderer=snapshot&&getMeshRenderer();
    if(renderer)try{if(renderer.begin(q,snapshot,prefs.paperRenderer==='rust')){q.mesh=renderer;prepareHybridFlat(q);curl.append(renderer.canvas)}}catch{renderer.end();q.mesh=null;clearHybridFlat(q)}
  }
  if(!q.mesh)buildCSSScene(q);
  lastPaperRenderer=q.mesh?(q.mesh.engine()==='rust'?'Rust + WebGL híbrido':prefs.paperRenderer==='rust'?'WebGL híbrido (respaldo Rust)':'WebGL híbrido'):meshWanted()?'CSS (respaldo automático)':'CSS';
  stage.classList.add('turning');front.style.visibility=q.mesh&&q.dir===1?'visible':'hidden';curl.style.display='block';cast.style.display=prefs.realShadows&&mode!=='slide'?'block':'none';paint(0);return true;
}
function prepareHybridFlat(q){
  stage.classList.add('hybrid-turn');
  if(q.dir===1){q.flat=front;}else{q.flat=document.createElement('div');q.flat.className='sheet hybrid-flat';q.flat.setAttribute('aria-hidden','true');renderPage(q.flat,q.movingIndex);curl.append(q.flat)}
  q.flat.style.clipPath='inset(0 100% 0 0)';
}
function clearHybridFlat(q){
  if(q?.flat){q.flat.style.removeProperty('clip-path');if(q.flat!==front)q.flat.remove();q.flat=null}
  stage.classList.remove('hybrid-turn');
}
function paintHybridFlat(q,fold){
  const poly=window.PaperMesh.flatPolygon(q.w,q.h,q.nx,q.ny,fold);
  const clip=poly.length<3?'inset(0 100% 0 0)':poly.length===4&&fold>=q.u1?'none':'polygon('+poly.map(([x,y])=>x.toFixed(5)+'px '+y.toFixed(5)+'px').join(',')+')';
  setPaperStyle(q.flat,'clipPath',clip);
}
function buildCSSScene(q){
  const {mode,w,h}=q;curl.replaceChildren();
  const template=q.dir===-1?document.createElement('div'):front;if(q.dir===-1)renderPage(template,q.movingIndex);
  const count=mode==='slide'?1:mode==='classic'?28:quality;
  const fragment=document.createDocumentFragment();
  for(let j=0;j<count;j++){
    const f=acquireStrip(j);
    f.content.replaceChildren(...Array.from(template.childNodes,n=>n.cloneNode(true)),f.shade);
    f.shade.classList.toggle('graded-paper',mode==='premium');f.shade.style.background='transparent';f.shade.style.opacity='1';
    f.rear.style.opacity=f.light.style.opacity=f.dark.style.opacity='0';
    f.el.style.background='transparent';f.content.style.left='0';f.content.style.top='0';f.content.style.transformOrigin='0 0';
    q.fragments.push(f);fragment.append(f.el);
  }
  curl.append(fragment);
  if(mode==='slide'){
    const f=q.fragments[0];f.el.style.width=w+'px';f.el.style.height=h+'px';f.content.style.transform='none';f.shade.style.background='transparent';f.shade.style.opacity='0';
  }else layoutStrips(q,q);
}
// Cache a smooth graded curvature profile. Its tangent turns continuously from 0 to pi;
// blending with the cylinder preserves the endpoints and a symmetric paper cross-section.
const PAPER_SAMPLES=96;
const PAPER_PROFILE=(()=>{const rows=[{u:0,z:0,angle:0}],step=Math.PI/PAPER_SAMPLES;let u=0,z=0;
  const angle=a=>a+.30*Math.sin(2*a);
  for(let i=1;i<=PAPER_SAMPLES;i++){const a=(i-1)*step,b=i*step,m=(a+b)/2;u+=step/6*(Math.cos(angle(a))+4*Math.cos(angle(m))+Math.cos(angle(b)));z+=step/6*(Math.sin(angle(a))+4*Math.sin(angle(m))+Math.sin(angle(b)));rows.push({u,z,angle:angle(b)})}
  rows[PAPER_SAMPLES].u=0;return rows;
})();
function paperProfile(a,bend){
  a=clamp(a,0,Math.PI);bend=clamp(bend||0,0,1);
  const u=Math.sin(a),z=1-Math.cos(a);
  if(!bend)return {u,z,angle:a};
  const x=a/Math.PI*PAPER_SAMPLES,i=Math.min(PAPER_SAMPLES-1,Math.floor(x)),f=x-i,A=PAPER_PROFILE[i],B=PAPER_PROFILE[i+1];
  return {u:u+(A.u+(B.u-A.u)*f-u)*bend,z:z+(A.z+(B.z-A.z)*f-z)*bend,angle:a+(A.angle+(B.angle-A.angle)*f-a)*bend};
}
function paperMap(s,fold,radius,bend=0){
  if(s<=fold)return {u:s,z:0,angle:0};
  const d=s-fold;
  if(d<Math.PI*radius){const p=paperProfile(d/radius,bend);return {u:fold+radius*p.u,z:radius*p.z,angle:p.angle}}
  return {u:fold-(d-Math.PI*radius),z:radius*paperProfile(Math.PI,bend).z,angle:Math.PI};
}
function foldAtGrip(anchorU,displacement,radius,bend=0){
  if(displacement<=0)return anchorU;
  const arc=Math.PI*radius;
  if(displacement>=arc)return anchorU-(displacement+arc)/2;
  let lo=0,hi=arc;
  for(let i=0;i<36;i++){
    const d=(lo+hi)/2;
    if(d-radius*paperProfile(d/radius,bend).u<displacement)lo=d;else hi=d;
  }
  return anchorU-(lo+hi)/2;
}
// The normal must retain a lateral component. Preserve exact finger contact
// inside the admissible diagonal cone, and resist only the excessive vertical part.
function bookPull(dx,dy){
  const inward=Math.max(0,-dx);
  if(inward<.01)return null;
  return {inward,x:-inward,y:clamp(dy,-inward*MAX_BOOK_SLOPE,inward*MAX_BOOK_SLOPE)};
}
function bookPullIntent(dx,dy){
  const inward=-dx;
  return inward>2&&inward>=Math.abs(dy)*.30;
}
function gripPose(q,dx,dy){
  const pull=bookPull(dx,dy);
  if(!pull)return null;
  const {x,y,inward}=pull,travel=Math.hypot(x,y);
  const tilt=Math.atan2(-y,-x);
  const axis=curlAxis(q.w,q.h,1,.5,tilt);
  const anchorU=axis.nx*q.grip.x+axis.ny*q.grip.y;
  const material=q.material||paperMaterial(),bend=material.bend*(.45+.55*Math.abs(axis.tilt)/MAX_BOOK_TILT);
  const radius=Math.max(1,Math.min(q.w*.16,2+travel*.22*material.radius)*(1+clamp(q.pressure||0,0,1)*.1));
  const fold=foldAtGrip(anchorU,travel,radius,bend);
  const progress=clamp((axis.u1-fold)/(axis.span+Math.PI*radius),0,.999);
  return {axis,fold,radius,bend,progress,travel,inward};
}
function shouldCommitBookPull(dx,dy,w,elapsed,velocity){
  const pull=bookPull(dx,dy);
  if(!pull)return false;
  const d=pull.inward;
  return d>w*.22||(d>30&&elapsed<260)||(d>18&&velocity>.45);
}
// Continuous lighting and a monotone release curve with matched initial momentum.
function smoothUnit(x){x=clamp(x,0,1);return x*x*(3-2*x)}
function paperReleaseEase(p,slope=0){
  p=clamp(p,0,1);slope=clamp(slope,0,1.35);
  return clamp(p*p*p*(10+p*(-15+6*p))+slope*p*Math.pow(1-p,3),0,1);
}
function paperReleaseDuration(remaining,factor,speed,commit){
  const base=commit?420+380*remaining:340+360*remaining;
  return clamp(base*factor/(1+.07*clamp(speed,0,2.4)),280,1000);
}
function setPaperStyle(el,key,value){if(el.style[key]!==value)el.style[key]=value}
function paperOpacity(el,value){setPaperStyle(el,'opacity',String(Math.round(clamp(value,0,1)*255)/255))}
function paint(progress,pose=null){
  const q=turning;if(!q)return;
  const start=performance.now();q.t=clamp(progress,0,1);
  if(q.lastPaintAt){const dt=start-q.lastPaintAt;if(dt>=5&&dt<=50)frameInterval=frameInterval?frameInterval*.92+dt*.08:dt;}q.lastPaintAt=start;
  if(q.mode==='none')return;
  const t=q.dir===-1?1-q.t:q.t;
  if(q.mode==='slide'){
    q.fragments[0].el.style.transform='translate3d('+(-q.w*t)+'px,0,0)';
    q.fragments[0].el.style.zIndex='1';return;
  }
  const {w,nx,ny,tx,ty,u0,u1,v0,span,fragments}=q;
  const premium=q.mode==='premium',wave=Math.sin(Math.PI*t);
  const flexibility=premium?clamp(1+q.pressure*.22-Math.abs(q.velocity)*.08,.74,1.25):1;
  const material=q.material||PAPER_MATERIALS.classic;
  const bend=premium?(pose?.bend??material.bend*(.45+.55*Math.abs(q.tilt)/MAX_BOOK_TILT)):0;
  const radius=pose?.radius??Math.max(1,w*(.025+.12*wave*flexibility*(premium?material.radius:1))),fold=pose?.fold??u1-(span+Math.PI*radius)*t;
  q.pose={radius,fold,bend};
  const map=s=>paperMap(s,fold,radius,bend);
  if(q.mesh){
    let ok=false;try{ok=q.mesh.paint(q,q.pose,t,paperMap,prefs.realShadows)}catch{}
    if(ok){paintHybridFlat(q,fold);lastPaperRenderer=q.mesh.engine()==='rust'?'Rust + WebGL híbrido':prefs.paperRenderer==='rust'?'WebGL híbrido (respaldo Rust)':'WebGL híbrido';}
    else{q.mesh.end();q.mesh=null;clearHybridFlat(q);front.style.visibility='hidden';lastPaperRenderer='CSS (respaldo automático)';buildCSSScene(q)}
  }
  if(!q.mesh){
  let A=map(fragments[0].a);
  for(const f of fragments){
    const B=map(f.b),scale=(B.u-A.u)/(f.b-f.a),angle=(A.angle+B.angle)/2,z=(A.z+B.z)/2;A=B;
    const startU=B.u-scale*(f.b-f.a);
    const x=nx*startU+tx*v0,y=ny*startU+ty*v0,back=angle>Math.PI/2;
    setPaperStyle(f.el,'transform','matrix('+[nx*scale,ny*scale,tx,ty,x,y].join(',')+')');
    setPaperStyle(f.el,'zIndex',String(Math.round(z*100)+(premium?0:back?10000:0)));
    if(premium){
      // Independent static paint layers: only opacity changes as the paper bends.
      const rear=smoothUnit((angle-(Math.PI/2-.31))/.62),height=clamp(z/Math.max(1,w*.21),0,1);
      const light=prefs.realShadows?Math.pow(Math.max(0,Math.sin(angle*2)),2)*.095*(1-rear):0;
      const shadow=prefs.realShadows?Math.sin(angle)*(.10+.06*height)*(1-.65*rear):0;
      paperOpacity(f.rear,.94*rear);paperOpacity(f.light,light);paperOpacity(f.dark,shadow);continue;
    }
    if(!prefs.realShadows){f.shade.style.background=back?'var(--paper)':'transparent';f.shade.style.opacity=back?'1':'0';continue}
    if(back){
      f.shade.style.background='var(--paper)';f.shade.style.opacity=premium?String(.90+.07*Math.sin(angle)):'1';
      f.shade.style.boxShadow=premium?'inset 0 0 0 100vmax rgba(0,0,0,'+(.025+.08*Math.sin(angle))+')':'none';
    }else{
      const light=premium?Math.max(0,Math.sin(angle*2))*.12:0;
      f.shade.style.background=light>.015?'rgba(255,255,255,'+light+')':'rgba(0,0,0,'+(.27*Math.sin(angle))+')';
      f.shade.style.opacity='1';f.shade.style.boxShadow='none';
    }
  }
  }
  const boundary=100*(fold-u0)/span,deg=Math.atan2(nx,-ny)*180/Math.PI;
  const stop=n=>clamp(boundary+n,0,100).toFixed(2)+'%';
  if(prefs.realShadows&&premium){
    const lift=clamp(map(u1).z/Math.max(1,w*.21),0,1),contact=.24*wave*(1-.35*lift),ambient=.15*wave*(.6+.4*lift),spread=10+16*lift;
    cast.style.background='linear-gradient('+deg+'deg,transparent '+stop(-2)+',rgba(0,0,0,'+contact+') '+stop(0)+',rgba(0,0,0,'+ambient+') '+stop(3+3*lift)+',transparent '+stop(spread)+')';
  }else cast.style.background=prefs.realShadows?'linear-gradient('+deg+'deg,transparent '+stop(-3)+',rgba(0,0,0,'+(.32*wave)+') '+stop(0)+',rgba(0,0,0,'+(.14*wave)+') '+stop(4)+',transparent '+stop(22)+')':'none';
  const cost=performance.now()-start;
  frameCost=frameCost?frameCost*.9+cost*.1:cost;
}
function dragDistance(dx,dy,q){return (q.dir===-1?1:-1)*(dx*q.nx+dy*q.ny)}
// Signed angle from the entire drag: a center grip can roll toward either corner.
function freeDragTilt(dx,dy){
  const vertical=Math.sign(dy)*Math.max(0,Math.abs(dy)-7);
  return clamp(-Math.atan2(vertical,Math.max(0,-dx)+18),-MAX_BOOK_TILT,MAX_BOOK_TILT);
}
function freeEdgeIntent(dx,dy){
  return bookPullIntent(dx,dy);
}
function flushDrag(q){
  if(turning!==q||!q.pending)return;
  const {dx,dy,velocity}=q.pending;q.pending=null;
  q.velocity=velocity;
  if(q.grip){
    q.pressure=clamp(Math.hypot(dx,dy)/q.w,0,1);
    const pose=gripPose(q,dx,dy);
    if(!pose){paint(0);return}
    if(Math.abs(pose.axis.tilt-q.tilt)>1e-10)layoutStrips(q,pose.axis);
    paint(pose.progress,pose);return;
  }
  if(q.freeTilt){
    const target=freeDragTilt(dx,dy),tilt=q.tilt+(target-q.tilt)*.65;
    const next=Math.abs(target-tilt)<.018?target:tilt;
    if(Math.abs(next-q.tilt)>.006||next===0&&q.tilt!==0)layoutStrips(q,curlAxis(q.w,q.h,1,.5,next));
  }else if(q.mode==='premium'&&q.dir===1&&q.vertical!==.5){
    const sign=q.vertical<.5?-1:1;
    const target=sign*clamp(Math.atan2(Math.max(0,-sign*dy)+14,Math.max(0,-dx)+14),Math.PI/9,MAX_BOOK_TILT);
    const tilt=q.tilt+(target-q.tilt)*.42;
    if(Math.abs(tilt-q.tilt)>.008)layoutStrips(q,curlAxis(q.w,q.h,1,q.vertical,tilt));
  }
  q.pressure=clamp(Math.hypot(dx,dy)/q.w,0,1);
  const raw=dragDistance(dx,dy,q)/dragScale(q)*1.18;
  // Resist near the limit without preventing reversal.
  const progress=q.mode==='premium'&&raw>.84 ? .84+.14*(1-Math.exp(-(raw-.84)*5)):raw;
  paint(clamp(progress,0,.98));
}
function queueDrag(dx,dy,velocity){
  const q=turning;if(!q||q.settling)return;
  q.pending={dx,dy,velocity};
  if(!q.dragRaf)q.dragRaf=requestAnimationFrame(()=>{q.dragRaf=0;flushDrag(q)});
}
function cancelTurn(clearQueue=true){
  if(clearQueue){turnQueue.length=0;clearPreview();gesture=null;}
  if(turning){
    cancelAnimationFrame(turning.raf);cancelAnimationFrame(turning.dragRaf);if(turning.mesh)turning.mesh.end();clearHybridFlat(turning);
    for(const f of turning.fragments){f.content.replaceChildren();f.shade.style.cssText=''}
  }
  turning=null;curl.style.display='none';cast.style.display='none';front.style.visibility='visible';stage.classList.remove('turning');curl.replaceChildren();
}
function unlockPaperSound(){
  if(!prefs.paperSound)return;
  try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;soundContext??=new Audio();if(soundContext.state==='suspended')soundContext.resume().catch(()=>{})}catch{}
}
function pageFeedback(){
  if(prefs.haptic&&navigator.vibrate)try{navigator.vibrate(9)}catch{}
  if(!prefs.paperSound||!soundContext||soundContext.state!=='running')return;
  try{
    const ctx=soundContext,len=Math.round(ctx.sampleRate*.13),buffer=ctx.createBuffer(1,len,ctx.sampleRate),data=buffer.getChannelData(0);
    let last=0;for(let i=0;i<len;i++){last=.74*last+.26*(Math.random()*2-1);data[i]=last*Math.sin(Math.PI*i/len)}
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1750;filter.Q.value=.65;gain.gain.value=.15;
    source.connect(filter);filter.connect(gain);gain.connect(ctx.destination);source.start();
  }catch{}
}
function completeTurn(q,commit){
  if(turning!==q)return;
  if(commit)index+=q.dir;
  cancelTurn(false);renderPage(front,index);updateControls();warmPdf();
  if(commit)pageFeedback();
  if(turnQueue.length){const next=turnQueue.shift();requestAnimationFrame(()=>{if(!turning&&prefs.mode==='page'&&$('library').hidden&&panel.hidden)turn(next.dir,next.vertical)})}
}
function finishTurn(commit,velocity=0){
  const q=turning;if(!q||q.settling)return;
  if(q.dragRaf){cancelAnimationFrame(q.dragRaf);q.dragRaf=0;flushDrag(q)}
  q.settling=true;q.commitTarget=commit;
  const gripStart=q.mode==='premium'&&q.pose?{...q.pose}:null;
  if(q.mode==='none'){completeTurn(q,commit);return}
  const from=q.t,target=commit?1:0,started=performance.now(),premium=q.mode==='premium';
  const factor=prefs.turnSpeed==='slow'?(premium?1.2:1.25):prefs.turnSpeed==='fast'?(premium?.8:.72):1;
  const speed=clamp(Math.abs(velocity),0,2.4);
  const finalRadius=Math.max(1,q.w*.025),physicalTarget=q.dir===-1?1-target:target,finalFold=physicalTarget===1?q.u0-Math.PI*finalRadius:q.u1;
  const remaining=gripStart?clamp(Math.abs(finalFold-gripStart.fold)/(q.span+Math.PI*finalRadius),0,1):Math.abs(target-from);
  const duration=premium?paperReleaseDuration(remaining,factor*(q.material?.weight||1),speed,commit):clamp((140+340*Math.abs(target-from))*factor/(1+speed*.19),100,620);
  // Small bounded inherited velocity, not a large acceleration spike on release.
  const inherited=commit?Math.max(0,velocity):Math.max(0,-velocity);
  const slope=clamp(inherited*duration/(Math.max(30,remaining*q.w)*2.5),0,1.35);
  q.releaseFrame=null;
  function frame(now){
    if(turning!==q)return;
    const p=clamp((now-started)/duration,0,1);
    const e=premium?paperReleaseEase(p,slope):1-Math.pow(1-p,3);
    if(premium){
      const dt=q.releaseFrame===null?0:Math.min(50,now-q.releaseFrame);q.releaseFrame=now;
      q.pressure*=Math.exp(-dt/150);q.velocity*=Math.exp(-dt/110);
    }
    // Secondary flex peaks mid-flight and vanishes at both endpoints; no jump on release.
    const physical=q.dir===-1?1-(from+(target-from)*e):from+(target-from)*e;
    const flex=gripStart?q.w*(q.grip ? .012 : .075)*(q.material?.radius||1)*Math.pow(Math.sin(Math.PI*e),2)*remaining:0;
    const pose=gripStart?{radius:gripStart.radius+(finalRadius-gripStart.radius)*e+flex,fold:gripStart.fold+(finalFold-gripStart.fold)*e-Math.PI*flex*physical,bend:gripStart.bend}:null;
    paint(from+(target-from)*e,pose);
    if(p<1)q.raf=requestAnimationFrame(frame);else{
      if(premium)quality=(frameCost>8||frameInterval>23)?Math.max(16,quality-4):(frameCost<3&&frameInterval<19)?Math.min(28,quality+2):quality;
      completeTurn(q,commit);
    }
  }
  q.raf=requestAnimationFrame(frame);
}
function turn(dir,vertical=.5){
  unlockPaperSound();
  if(turning){if(turning.settling&&turnQueue.length<2)turnQueue.push({dir,vertical});return}
  if(!pages[index+dir])return;
  if(rasterPage(index+dir)&&!pages[index+dir].url&&!pages[index+dir].error){
    const originalIndex=index,g=generation;
    ensurePdf(index+dir).then(()=>{if(g===generation&&index===originalIndex&&!turning&&$('library').hidden&&panel.hidden)turn(dir,vertical)});return;
  }
  if(beginTurn(dir,vertical))finishTurn(true);
}
let gesture=null,suppressClickUntil=0,previewTimer=0;
function clearPreview(){clearTimeout(previewTimer);previewTimer=0}
function cornerIntent(x,y){
  if(y>.24&&y<.76)return 0;
  if(x>=.75)return 1;
  return 0;
}
function gestureDistance(dx,dy,q){
  return dragDistance(dx,dy,q);
}
function dragScale(q){return Math.min(q.span,q.w*(q.freeTilt?1+.25*Math.min(1,Math.abs(q.ny)/.7):Math.abs(q.ny)>.3?1.25:1))}
function startGesture(x,y,id,target,button=0){
  // Never truncate an in-flight release: the physical sheet must settle first.
  if(button!==0||turning||gesture||prefs.mode!=='page'||!$('library').hidden||!panel.hidden||!$('loading').hidden)return false;
  const rect=stage.getBoundingClientRect(),u=(x-rect.left)/rect.width,v=(y-rect.top)/rect.height;
  if(u<0||u>1||v<0||v>1||!target.closest)return false;
  const chrome=!!target.closest('#toolbar,#footer');
  const corner=cornerIntent(u,v);
  const freeTilt=u>=.75&&!corner&&animationMode()==='premium';
  const leftCorner=u<=.25&&(v<=.24||v>=.76);
  if(!stage.contains(target)&&!(chrome&&(corner||leftCorner)))return false;
  if(target.closest('input,select,textarea,.oversize,.pdf-page.pdf-pan'))return false;
  gesture={x,y,grip:{x:u*stage.clientWidth,y:v*stage.clientHeight},vertical:corner?(v<.5?0:1):.5,corner,freeTilt,chrome,time:performance.now(),lastX:x,lastY:y,lastTime:performance.now(),velocity:0,horizontalVelocity:0,dir:0,id,preview:false,moved:false};
  unlockPaperSound();
  if((corner||freeTilt)&&!chrome&&animationMode()==='premium'){
    // Holding still must not pull the paper away from the contact point.
    // A small drag provides the interactive preview; tap navigation remains unchanged.
  }
  return true;
}
function moveGesture(x,y,id){
  if(!gesture||gesture.id!==id)return false;
  const g=gesture,dx=x-g.x,dy=y-g.y,now=performance.now();
  const premium=animationMode()==='premium',threshold=premium?2:9;
  if(Math.hypot(dx,dy)>(premium?2:7)){g.moved=true;clearPreview()}
  const axis=turning||curlAxis(stage.clientWidth,stage.clientHeight,g.corner||1,g.vertical);
  const dt=Math.max(8,now-g.lastTime),v=dragDistance(x-g.lastX,y-g.lastY,axis)/dt;
  g.velocity=g.velocity*.45+v*.55;g.horizontalVelocity=g.horizontalVelocity*.45+(g.lastX-x)/dt*.55;g.lastX=x;g.lastY=y;g.lastTime=now;
  if(!g.dir){
    // Right corners and the middle of the right edge can initiate an oblique forward pull.
    let dir=0;
    if(g.corner){
      const axis=curlAxis(stage.clientWidth,stage.clientHeight,g.corner,g.vertical);
      if(premium?(bookPullIntent(dx,dy)&&gestureDistance(dx,dy,axis)>1):(gestureDistance(dx,dy,axis)>7&&Math.hypot(dx,dy)>threshold))dir=g.corner;
    }else if(g.freeTilt&&freeEdgeIntent(dx,dy))dir=1;
    else if(Math.abs(dx)>threshold&&Math.abs(dx)>Math.abs(dy)*.7&&(!g.chrome||dx>0))dir=dx<0?1:-1;
    if(dir&&beginTurn(dir,g.vertical,g.freeTilt,g.grip))g.dir=dir;
  }
  if(g.dir&&turning){if(!g.preview||g.moved)queueDrag(dx,dy,g.velocity);return true}
  return false;
}
function endGesture(x,y,id,cancel=false){
  if(!gesture||gesture.id!==id)return false;
  const g=gesture;gesture=null;clearPreview();
  const dx=x-g.x,dy=y-g.y;
  if(g.dir&&turning){
    const q=turning;if(g.moved){q.pending={dx,dy,velocity:g.velocity};flushDrag(q)}
    const elapsed=performance.now()-g.time,recent=performance.now()-g.lastTime<100;
    const distance=gestureDistance(dx,dy,q),velocity=recent?(q.grip?g.horizontalVelocity:g.velocity):0;
    const commit=q.grip?shouldCommitBookPull(dx,dy,q.w,elapsed,velocity):(distance>dragScale(q)*.22||(distance>30&&elapsed<260)||(distance>18&&velocity>.45));
    suppressClickUntil=performance.now()+350;
    finishTurn(!cancel&&(!g.preview||g.moved)&&commit,velocity);
    return true;
  }
  if(cancel||g.chrome||Math.abs(dx)>12||Math.abs(dy)>12||(animationMode()==='premium'&&g.moved&&Math.abs(dy)>6&&Math.abs(dx)<3))return false;
  const xRatio=(x-stage.getBoundingClientRect().left)/stage.clientWidth;
  if(xRatio<.17)turn(-1);else if(xRatio>.83)turn(1,g.vertical);else document.body.classList.toggle('immersive');
  return true;
}
if(window.PointerEvent){
  document.addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return;
    if(startGesture(e.clientX,e.clientY,e.pointerId,e.target,e.button)&&!gesture.chrome){
      try{stage.setPointerCapture(e.pointerId)}catch{}
    }
  },true);
  document.addEventListener('pointermove',e=>{
    if(moveGesture(e.clientX,e.clientY,e.pointerId)){if(e.cancelable)e.preventDefault()}
  },{capture:true,passive:false});
  document.addEventListener('pointerup',e=>{if(endGesture(e.clientX,e.clientY,e.pointerId)&&e.cancelable)e.preventDefault()},true);
  document.addEventListener('pointercancel',e=>endGesture(e.clientX,e.clientY,e.pointerId,true),true);
  stage.addEventListener('lostpointercapture',e=>{if(e.target===stage&&gesture?.id===e.pointerId)endGesture(gesture.x,gesture.y,e.pointerId,true)});
}else{
  // Touch fallback for older WebKit versions without Pointer Events.
  document.addEventListener('touchstart',e=>{if(e.touches.length===1){const t=e.changedTouches[0];startGesture(t.clientX,t.clientY,t.identifier,e.target)}},{capture:true,passive:true});
  document.addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(moveGesture(t.clientX,t.clientY,t.identifier)&&e.cancelable)e.preventDefault()},{capture:true,passive:false});
  document.addEventListener('touchend',e=>{for(const t of e.changedTouches)if(endGesture(t.clientX,t.clientY,t.identifier)&&e.cancelable)e.preventDefault()},{capture:true,passive:false});
  document.addEventListener('touchcancel',e=>{for(const t of e.changedTouches)endGesture(t.clientX,t.clientY,t.identifier,true)},{capture:true,passive:true});
}
document.addEventListener('click',e=>{
  if(performance.now()<suppressClickUntil&&e.target.closest('#stage,#toolbar,#footer')){e.preventDefault();e.stopImmediatePropagation()}
},true);
function openLibrary(){cancelTurn();$('library').hidden=false;closePanel();document.body.classList.remove('immersive');window.LocalLibrary?.render()}function closeLibrary(){$('library').hidden=true;scheduleMesh()}function openPanel(mode){cancelTurn();panelMode=mode;panel.hidden=false;$('backdrop').hidden=false;document.body.classList.remove('immersive');if(mode==='settings')showSettings();else if(mode==='search')showSearch();else if(mode==='contents')showContents();else showMenu()}function closePanel(){panel.hidden=true;$('backdrop').hidden=true;panelMode='';activeSearch++}
function row(label,ico,action,small=''){const b=document.createElement('button');b.className='panel-row';b.innerHTML=icon(ico);const s=document.createElement('span');s.textContent=label;b.append(s);if(small){const x=document.createElement('small');x.textContent=small;b.append(x)}b.onclick=action;return b}
function showMenu(){$('panelTitle').textContent='Opciones de lectura';panelBody.replaceChildren(row('Contenido','list',()=>openPanel('contents')),row('Buscar en el libro','search',()=>openPanel('search')),row('Temas y configuraciones','sun',()=>openPanel('settings')),row(marks().includes(index)?'Quitar marcador':'Marcar página','bookmark',()=>{markPage();closePanel()}),row('Importar otro documento','upload',()=>{$('fileInput').click();closePanel()}));if(doc.kind==='folionote')panelBody.prepend(row('Editar cuadernillo','book',()=>{openLibrary();Notebook.open(doc.id).catch(e=>toast(e.message))}))}
function showSettings(){$('panelTitle').textContent='Temas y configuraciones';panelBody.innerHTML=`<div class="settings-top"><div class="seg"><button id="minus" class="smaller" aria-label="Reducir tamaño">A</button><button id="plus" class="larger" aria-label="Aumentar tamaño">A</button></div><div class="seg"><button id="modePage" aria-label="Pasar página">${icon('book')}</button><button id="modeScroll" aria-label="Desplazamiento vertical">${icon('list')}</button></div></div>${doc.kind==='pdf'?`<div class="pdf-reading-options"><label for="pdfReadingMode">Modo de lectura PDF</label><select id="pdfReadingMode"><option value="smart">Ajuste inteligente</option><option value="original">Formato original</option><option value="reflow">Lectura adaptable</option></select><small id="pdfReadingHint"></small><label for="pdfFit">Ajuste de página</label><select id="pdfFit"><option value="auto">Automático · página completa</option><option value="height">Ajustar a la altura</option><option value="width">Ajustar al ancho</option></select><small id="pdfFitHint"></small></div>`:''}<div class="brightness">${icon('sun')}<input type="range" id="bright" min="0.25" max="1" step=".02" value="${prefs.brightness}" aria-label="Luminosidad">${icon('sun')}</div><div class="themes"></div><button class="custom" id="custom">⚙ Personalizar</button><div id="customArea" class="custom-area" hidden><label>Tipografía<select id="font"><option value="theme">Según el tema</option><option value="serif">Georgia</option><option value="sans">Sistema</option><option value="verdana">Verdana</option></select></label><label>Interlineado<input id="leading" type="range" min="1.2" max="2.1" step=".05" value="${prefs.leading}"></label><label>Márgenes<input id="margins" type="range" min="16" max="70" step="2" value="${prefs.margin||Math.round(Math.min(48,Math.max(23,stage.clientWidth*.067)))}"></label><section class="animation-settings"><strong>Animación de lectura</strong><label>Estilo<select id="turnAnimation"><option value="premium">Curvatura premium</option><option value="classic">Curvatura clásica</option><option value="slide">Deslizamiento</option><option value="none">Sin animación</option></select></label><label>Motor gráfico<select id="paperRenderer"><option value="css">CSS · estable</option><option value="webgl">WebGL · híbrido</option><option value="rust">Rust + WebGL · experimental</option></select></label><small class="renderer-note">WebGL híbrido conserva el texto HTML plano. Rust acelera la geometría cuando el módulo WASM está disponible; WebGL/JS y CSS son respaldo. <span id="rustStatus"></span> <span id="frameProfile"></span> <span id="rendererStatus"></span></small><label>Material del papel<select id="paperMaterial"><option value="classic">Clásico</option><option value="thin">Fino y flexible</option><option value="aged">Antiguo</option><option value="thick">Grueso y rígido</option></select></label><label>Velocidad<select id="turnSpeed"><option value="slow">Suave</option><option value="natural">Natural</option><option value="fast">Rápida</option></select></label><label class="animation-check"><input id="turnShadows" type="checkbox">Sombras realistas</label><label class="animation-check"><input id="turnEdges" type="checkbox">Bordes del libro</label><label class="animation-check"><input id="turnSound" type="checkbox">Sonido de papel</label><label class="animation-check"><input id="turnHaptic" type="checkbox">Respuesta háptica (si es compatible)</label></section><button id="reset" class="pill">Restablecer ajustes</button></div>`;
 for(const [id,label,bg,ink] of themes){const b=document.createElement('button');b.className='theme'+(prefs.theme===id?' selected':'');b.style.setProperty('--themebg',bg);b.style.setProperty('--themeink',ink);b.innerHTML=`<b>Aa</b><span>${label}</span>`;b.setAttribute('aria-pressed',String(prefs.theme===id));b.onclick=async()=>{prefs.theme=id;applyPrefs();await repaginate();panelBody.querySelectorAll('.theme').forEach(x=>{const selected=x===b;x.classList.toggle('selected',selected);x.setAttribute('aria-pressed',String(selected))})};panelBody.querySelector('.themes').append(b)}
 const size=async step=>{
  if(doc.kind==='pdf'&&pdfRead.mode!=='reflow'){
    pdfRead.zoom=Math.max(.8,Math.min(1.8,pdfRead.zoom+step*.05));
    toast(`Zoom PDF ${Math.round(pdfRead.zoom*100)}%`);
  }else if(doc.kind==='pdf'){
    pdfRead.size=Math.max(13,Math.min(32,pdfRead.size+step));toast(`Tamaño de texto ${pdfRead.size} px`);
  } else {
    const content=document.querySelector('#front .page-content,#scrollView .page-content');
    const current=prefs.textSize ?? (content ? parseFloat(getComputedStyle(content).fontSize) : 16);
    prefs.textSize=Math.max(13,Math.min(32,Math.round(current)+step));
  }
  applyPrefs();
  await repaginate();
 };
 $('minus').onclick=()=>size(-1);$('plus').onclick=()=>size(1);function modes(){ $('modePage').classList.toggle('active',prefs.mode==='page');$('modeScroll').classList.toggle('active',prefs.mode==='scroll')}modes();$('modePage').onclick=()=>{prefs.mode='page';applyPrefs();refreshMode();modes()};$('modeScroll').onclick=()=>{prefs.mode='scroll';applyPrefs();refreshMode();modes()};$('bright').oninput=e=>{prefs.brightness=Number(e.target.value);applyPrefs()};$('custom').onclick=()=>{$('customArea').hidden=!$('customArea').hidden};$('font').value=doc.kind==='pdf'?pdfRead.font:prefs.font;if(doc.kind==='pdf'){$('leading').value=pdfRead.leading;$('margins').value=pdfRead.margin} $('font').onchange=async e=>{if(doc.kind==='pdf')pdfRead.font=e.target.value;else prefs.font=e.target.value;applyPrefs();await repaginate()};$('leading').onchange=async e=>{if(doc.kind==='pdf')pdfRead.leading=Number(e.target.value);else prefs.leading=Number(e.target.value);applyPrefs();await repaginate()};$('margins').onchange=async e=>{if(doc.kind==='pdf')pdfRead.margin=Number(e.target.value);else prefs.margin=Number(e.target.value);applyPrefs();await repaginate()};$('turnAnimation').value=prefs.animation;$('turnSpeed').value=prefs.turnSpeed;$('paperMaterial').value=PAPER_MATERIALS[prefs.paperMaterial]?prefs.paperMaterial:'classic';$('paperMaterial').onchange=e=>{prefs.paperMaterial=e.target.value;applyPrefs()};$('rendererStatus').textContent='Último giro: '+lastPaperRenderer+'.';$('paperRenderer').value=['webgl','rust'].includes(prefs.paperRenderer)?prefs.paperRenderer:'css';$('rustStatus').textContent='WASM: '+(window.PaperRust?.ready()?'listo':window.PaperRust?.status()==='loading'?'cargando':'no cargado');const stat=window.PaperMesh?.lastProfile?.();$('frameProfile').textContent=stat?'Último giro: '+stat.engine+' · geometría media '+stat.geometryMs.toFixed(2)+' ms · intervalo medio '+stat.intervalMs.toFixed(1)+' ms ('+stat.frames+' cuadros).':'';$('paperRenderer').onchange=e=>{prefs.paperRenderer=e.target.value;applyPrefs();if(['webgl','rust'].includes(prefs.paperRenderer)&&!getMeshRenderer())toast('WebGL no disponible. Se utilizará CSS.');if(prefs.paperRenderer==='rust')window.PaperRust?.prepare().then(ok=>{if($('rustStatus'))$('rustStatus').textContent=ok?'WASM: listo':'WASM no disponible; respaldo WebGL/JS';})};for(const [id,key] of [['turnShadows','realShadows'],['turnEdges','bookEdges'],['turnSound','paperSound'],['turnHaptic','haptic']]){$(id).checked=!!prefs[key];$(id).onchange=e=>{prefs[key]=e.target.checked;if(key==='paperSound')unlockPaperSound();applyPrefs()}}$('turnAnimation').onchange=e=>{prefs.animation=e.target.value;applyPrefs()};$('turnSpeed').onchange=e=>{prefs.turnSpeed=e.target.value;applyPrefs()};$('reset').onclick=async()=>{prefs={...readingDefaults};if(doc.kind==='pdf')pdfRead=AdaptivePDF.safeSettings();applyPrefs();await repaginate();showSettings()};if(doc.kind==='pdf'){const select=$('pdfReadingMode');select.value=pdfRead.mode;const adapted=pdfRead.mode==='reflow';const fitSelect=$('pdfFit');fitSelect.value=pdfRead.fit;fitSelect.disabled=adapted&&pages.every(p=>p.adapted);$('pdfFitHint').textContent='Se conservan las proporciones. Si el contenido excede la pantalla, desliza dentro de la página; usa el control inferior para avanzar. Solo afecta páginas con formato original.';fitSelect.onchange=async e=>{pdfRead.fit=e.target.value;pdfRead.zoom=1;applyPrefs();await rebuildPdf();if(panelMode==='settings')showSettings()};$('font').disabled=$('leading').disabled=$('margins').disabled=!adapted;$('pdfReadingHint').textContent=adapted?'Texto de '+pdfRead.size+' px. Páginas complejas conservan su imagen.':pdfRead.mode==='smart'?'Detecta texto menor a 15 px y recorta solo márgenes claros. A−/A+ ajusta zoom.':'Conserva toda la página. A−/A+ ajusta zoom.';select.onchange=async e=>{pdfRead.mode=e.target.value;pdfRead.zoom=1;applyPrefs();await rebuildPdf();if(panelMode==='settings')showSettings()}}}
function showContents(tab='content'){$('panelTitle').textContent='Contenido';panelBody.innerHTML=`<div class="tabs"><button id="tabContent" class="${tab==='content'?'active':''}">Contenido</button><button id="tabMarks" class="${tab==='marks'?'active':''}">Marcadores</button></div><div id="contentList"></div>`;$('tabContent').onclick=()=>showContents('content');$('tabMarks').onclick=()=>showContents('marks');const list=$('contentList');const items=tab==='marks'?marks().filter(i=>i<pages.length).map(i=>({i,label:`Página ${i+1}`})):pages.map((p,i)=>({i,label:p.title||`Página ${i+1}`})).filter(x=>doc.kind==='pdf'||pages[x.i].title||x.i===0);if(!items.length){list.innerHTML='<div class="empty">Aún no tienes marcadores.</div>';return}for(const item of items)list.append(row(item.label,tab==='marks'?'bookmark':'book',()=>{go(item.i);closePanel()},String(item.i+1)));if(tab==='content'&&doc.kind!=='pdf'){const p=document.createElement('p');p.className='empty';p.textContent='También puedes ir a cualquier página con la barra inferior.';list.append(p)}}
async function pdfText(i){const p=pages[i],d=pdf;if(p.text!==undefined)return p.text;try{const page=await d.getPage(sourceIndex(i)+1),t=await page.getTextContent();p.text=t.items.map(x=>x.str||'').join(' ')}catch{p.text=''}return p.text}
function showSearch(){$('panelTitle').textContent='Buscar en el libro';panelBody.innerHTML='<input type="search" id="searchInput" class="searchbox" placeholder="Palabra o frase…" aria-label="Buscar"><div id="searchResults" class="empty">Escribe algo para buscar en el documento.</div>';const input=$('searchInput');input.oninput=async()=>{const q=input.value.trim().toLocaleLowerCase(),token=++activeSearch,results=$('searchResults');results.replaceChildren();if(!q){results.textContent='Escribe algo para buscar en el documento.';return}results.textContent='Buscando…';const hits=[];for(let i=0;i<pages.length;i++){if(token!==activeSearch||panelMode!=='search')return;const text=doc.kind==='pdf'?await pdfText(i):pages[i].text;if(token!==activeSearch)return;const at=text.toLocaleLowerCase().indexOf(q);if(at>=0)hits.push({i,snippet:text.slice(Math.max(0,at-48),at+q.length+65)});if(hits.length>=150)break}if(token!==activeSearch)return;results.replaceChildren();if(!hits.length){results.textContent='No se encontraron coincidencias. Los PDF escaneados sin texto requieren OCR.';return}const count=document.createElement('p');count.textContent=`${hits.length}${hits.length===150?'+':''} páginas con coincidencias`;results.append(count);for(const hit of hits){const b=document.createElement('button');b.className='result';const title=document.createElement('strong'),snip=document.createElement('small');title.textContent=`Página ${hit.i+1}`;snip.textContent=`…${hit.snippet}…`;b.append(title,snip);b.onclick=()=>{go(hit.i);closePanel()};results.append(b)}};input.focus()}
async function importFile(file,saved=null,cloudCategory=null,backup=null){if(!file)return;let targetCategory;try{targetCategory=saved?.category||cloudCategory||LocalLibrary.selectedCategory()}catch(e){toast(e.message);return}const ext=file.name.split('.').pop().toLowerCase();if(!['pdf','docx','folionote'].includes(ext)){toast('Selecciona un PDF, DOCX o cuadernillo editable.');return}if(file.size>100*1024*1024){toast('Esta versión admite archivos de hasta 100 MB.');return}const myLoad=++loadGen;readingLoad=true;setDimensions();busy('Abriendo documento…');let newPdf=null;try{const buffer=await file.arrayBuffer();const legacyId=`${file.name}:${file.size}:${file.lastModified}`;let bookId=saved?.id||legacyId;try{if(!saved&&window.LocalLibrary)bookId=await LocalLibrary.identity(file,buffer)}catch{}let newDoc={id:bookId,title:file.name.replace(/\.[^.]+$/,''),kind:ext,demo:false,html:''},newPages=[];if(ext==='pdf'){const lib=await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';newPdf=await lib.getDocument({data:new Uint8Array(buffer),isEvalSupported:false}).promise;newPages=Array.from({length:newPdf.numPages},(_,source)=>({source,offset:0}));newDoc.ops=lib.OPS;if(!newPages.length)throw Error('El documento no tiene páginas.')}else if(ext==='folionote'){if(file.size>7*1024*1024)throw Error('Cuadernillo demasiado grande.');const value=Notebook.parse(new TextDecoder().decode(buffer));newDoc.title=value.title;newDoc.html=Notebook.toHtml(value);newPages=await paginate(newDoc.html,true);}else{await Promise.all([loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.10.0/mammoth.browser.min.js',()=>!!window.mammoth),loadScript('https://cdn.jsdelivr.net/npm/dompurify@3.3.0/dist/purify.min.js',()=>!!window.DOMPurify)]);$('loadingText').textContent='Organizando texto e imágenes…';const result=await mammoth.convertToHtml({arrayBuffer:buffer});newDoc.html=DOMPurify.sanitize(result.value,{ALLOWED_TAGS:['p','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','del','sub','sup','ul','ol','li','table','thead','tbody','tfoot','tr','td','th','img','br','a','blockquote','div','span','figure','figcaption','hr','pre','code'],ALLOWED_ATTR:['src','alt','title','colspan','rowspan','start'],FORBID_ATTR:['style','href'],ADD_DATA_URI_TAGS:['img']});const safe=document.createElement('div');safe.innerHTML=newDoc.html;safe.querySelectorAll('img').forEach(im=>{if(!/^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,/i.test(im.getAttribute('src')||''))im.removeAttribute('src')});newDoc.html=safe.innerHTML;newPages=await paginate(newDoc.html,true);if(result.messages.length)console.info('Avisos de conversión Word:',result.messages)}if(myLoad!==loadGen){newPdf?.destroy();return}let saveNotice='',storedBook=null;if(saved){positions[bookId]={index:saved.index||0,total:saved.total||newPages.length};bookmarkMap[bookId]=saved.marks||[]}else{try{let result;if(ext==='folionote'){const value=Notebook.parse(new TextDecoder().decode(buffer)),canonical=Notebook.fileFor(value),hash=await LocalLibrary.identity(canonical,await canonical.arrayBuffer());if(!hash.startsWith('sha256:'))throw Error('No se pudo calcular la huella del cuadernillo.');const matching=(await LocalLibrary.listBooks()).find(b=>b.kind==='folionote'&&b.contentHash===hash.slice(7)&&b.category===targetCategory);if(matching){bookId=matching.id;result={record:matching,duplicate:true}}else{bookId='note:'+crypto.randomUUID();result={record:await LocalLibrary.saveNotebook(canonical,bookId,targetCategory,hash.slice(7),null,value.title,newPages.length),duplicate:false}}newDoc.id=bookId;}else result=await LocalLibrary.save(file,bookId,targetCategory,newPages.length,positions[legacyId]?.index||0,bookmarkMap[legacyId]||[]);positions[bookId]={index:result.record.index||0,total:newPages.length};bookmarkMap[bookId]=result.record.marks||[];storedBook=result.record;if(backup)window.DriveLibrary?.queueAuthorized(storedBook,backup);saveNotice=(result.duplicate?' · Libro actualizado en ':' · Guardado en ')+storedBook.category}catch(e){console.warn('Almacenamiento local',e);saveNotice=' · No guardado: '+(e.message||'error de almacenamiento')+'. Conserva el archivo original.'}}if(myLoad!==loadGen){newPdf?.destroy();return}cancelTurn();pdfLayoutRun++;generation++;releasePdfPages();pdf?.destroy();pdf=newPdf;doc=newDoc;pages=newPages;pdfOps=newDoc.ops||null;pdfTextCache=new Map();pdfRead=AdaptivePDF.safeSettings(pdfSettingsByBook[doc.id]);index=Math.min(pages.length-1,positions[doc.id]?.index||0);applyPrefs();closeLibrary();closePanel();if(doc.kind==='pdf'&&pdfRead.mode==='reflow')await rebuildPdf(pdfSettingsByBook[doc.id]?.anchor||{source:index,offset:0});else refreshMode();toast(`${pages.length} páginas preparadas${saveNotice}`);if(storedBook&&backup&&myLoad===loadGen){idle();const result=await window.DriveLibrary.backupImported(storedBook,backup);if(myLoad===loadGen)toast(result.message)}}catch(e){newPdf?.destroy();console.error(e);toast(`No se pudo abrir el documento. ${e.message||'Comprueba el formato y tu conexión.'}`)}finally{if(myLoad===loadGen){readingLoad=false;idle();flushReaderResize()}$('fileInput').value=''}}
let importIntent=null;function captureImport(){return {category:LocalLibrary.selectedCategory(),backup:$('importDrive').checked&&!$('importDrive').disabled?window.DriveLibrary?.backupScope():null}}$('fileInput').onchange=e=>{const choice=importIntent;importIntent=null;try{const intent=choice||captureImport();importFile(e.target.files[0],null,intent.category,intent.backup)}catch(err){toast(err.message)}};$('dropzone').onclick=()=>{try{importIntent=captureImport();$('fileInput').click()}catch(err){toast(err.message)}};for(const event of ['dragover','dragenter'])$('dropzone').addEventListener(event,e=>{e.preventDefault();$('dropzone').classList.add('drag')});$('dropzone').addEventListener('dragleave',()=>$('dropzone').classList.remove('drag'));$('dropzone').addEventListener('drop',e=>{e.preventDefault();$('dropzone').classList.remove('drag');try{const intent=captureImport();importFile(e.dataTransfer.files[0],null,intent.category,intent.backup)}catch(err){toast(err.message)}});$('homeBtn').onclick=openLibrary;$('resume').onclick=$('recentBtn').onclick=closeLibrary;$('settingsBtn').onclick=()=>openPanel('settings');$('moreBtn').onclick=()=>openPanel('menu');$('contentsBtn').onclick=()=>openPanel('contents');$('closePanel').onclick=$('backdrop').onclick=closePanel;$('bookmarkBtn').onclick=markPage;$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);$('progress').oninput=e=>go(Number(e.target.value)-1);document.addEventListener('keydown',e=>{if(window.Notebook?.isOpen())return;if(e.key==='Escape'){if(!panel.hidden)closePanel();else if(!$('library').hidden)closeLibrary();return}if(!panel.hidden||!$('library').hidden||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();prefs.mode==='page'?turn(1):go(index+1)}if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();prefs.mode==='page'?turn(-1):go(index-1)}});window.addEventListener('resize',queueReaderResize);window.visualViewport?.addEventListener('resize',()=>{if(Math.abs(visualViewport.scale-1)<.02&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||''))queueReaderResize()});
(async()=>{if(prefs.paperRenderer==='rust')window.PaperRust?.prepare();window.LocalLibrary?.init({read:importFile,notify:toast});window.Notebook?.init();window.addEventListener('folio:note-error',e=>toast(e.detail));applyPrefs();pages=await paginate(doc.html);index=Math.min(pages.length-1,positions[doc.id]?.index||0);refreshMode();openLibrary();const prepare=()=>{if(!turning)for(let i=0;i<28;i++)acquireStrip(i)};if('requestIdleCallback' in window)requestIdleCallback(prepare,{timeout:1200});else setTimeout(prepare,120)})();
