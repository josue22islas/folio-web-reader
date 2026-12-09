'use strict';
const $=id=>document.getElementById(id), root=document.documentElement, stage=$('stage'), front=$('front'), behind=$('behind'), curl=$('curl'), cast=$('cast'), panel=$('panel'), panelBody=$('panelBody');
const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const storage={get(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}},set(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}};
const themes=[['original','Original','#fff','#252525'],['discreto','Discreto','#3a3a3a','#c4c4c4'],['impreso','Impreso','#eeece8','#252525'],['enfatico','Enfático','#0b0b0b','#fff'],['relajante','Relajante','#eee1c4','#443824'],['enfocado','Enfocado','#f7f3e8','#333']];
let prefs={theme:'original',size:19,leading:1.48,font:'theme',margin:0,brightness:1,mode:'page',pdfzoom:1,...storage.get('folio:prefs',{})}, index=0, pages=[], doc={id:'demo',title:'Cuaderno de lectura',kind:'docx',demo:true,html:''}, pdf=null, generation=0, loadGen=0, turning=null, scrollTimer, resizeTimer, toastTimer, panelMode='', bookmarkMap=storage.get('folio:marks',{}), positions=storage.get('folio:positions',{}), scriptPromises={}, activeSearch=0;
const example=`<h1>El arte de leer despacio</h1><p><em>Un cuaderno para explorar tu nuevo lector digital.</em></p><p>Hay lugares a los que llegamos sin movernos. Basta abrir un libro y dejar que una frase nos lleve hacia otra, que el tiempo cambie de ritmo y que las palabras hagan su trabajo.</p><p>En esta biblioteca, cada documento puede convertirse en un pequeño refugio. Las páginas conservan el orden de sus ideas, y puedes cambiar la luz, el tamaño de las letras o el color del papel según el momento del día.</p><h2>01 · Una página a la vez</h2><p>Desliza el dedo desde el borde derecho para avanzar. Si quieres regresar, desliza en la dirección contraria. Puedes acompañar la hoja durante su recorrido y soltarla cuando estés listo.</p><p>Un toque en el centro de la página hace aparecer o desaparecer las herramientas. El marcador permite regresar a una página especial, y la barra inferior te lleva directamente a cualquier parte del documento.</p><figure><img alt="Ilustración de un paisaje de montañas" src="data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 720 420"><rect width="720" height="420" fill="#e5c9a6"/><circle cx="530" cy="105" r="55" fill="#f5e6c8"/><path d="M0 320 165 110 320 302 440 155 720 340V420H0" fill="#929c89"/><path d="M0 350 160 250 330 340 530 210 720 330V420H0" fill="#586e61"/><path d="M0 390Q190 315 350 395T720 365V420H0" fill="#3f514a"/></svg>')}"><figcaption>Un paisaje de ejemplo, integrado en el flujo de lectura.</figcaption></figure><p>Las imágenes también forman parte de la historia. En un archivo Word, el lector las adapta al ancho disponible y conserva sus proporciones, sin necesidad de recortarlas.</p><h2>02 · Tu forma de leer</h2><p>Elige un papel blanco para una mañana luminosa, un fondo cálido para la tarde o un tono oscuro cuando prefieras una pantalla más discreta. Experimenta con la tipografía y el espaciado hasta encontrar una lectura cómoda.</p><p>Las notas, los manuales, los informes y los documentos de trabajo pueden acompañarte en cualquier dispositivo compatible. El contenido se mantiene en tu navegador mientras lo lees.</p><h3>Una pequeña guía</h3><table><thead><tr><th>Acción</th><th>Control</th></tr></thead><tbody><tr><td>Pasar página</td><td>Deslizar o usar flechas</td></tr><tr><td>Buscar</td><td>Menú de tres puntos</td></tr><tr><td>Personalizar</td><td>Botón Aa</td></tr><tr><td>Importar</td><td>Biblioteca</td></tr></tbody></table><p>El modo desplazamiento te permite recorrer el documento verticalmente. Cambia entre ambos modos tantas veces como necesites.</p><h2>03 · Un espacio propio</h2><p>No hay una sola manera de leer. A veces buscamos información precisa; otras veces solo queremos disfrutar de una historia. La mejor herramienta es aquella que deja de estorbar cuando empezamos a leer.</p><p>Cuando estés listo, abre la biblioteca e importa un PDF o un documento DOCX. Este cuaderno es solo una muestra de lo que puedes hacer.</p><p><em>Fin del cuaderno.</em></p>`;
// Demo uses original text and an inline illustration.
doc.html=example;
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},3300)}
function busy(text){$('loadingText').textContent=text;$('loading').hidden=false} function idle(){$('loading').hidden=true}
function loadScript(url,check){if(check())return Promise.resolve();if(!scriptPromises[url])scriptPromises[url]=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.async=true;const timer=setTimeout(()=>{s.remove();reject(new Error('No se pudo descargar la biblioteca. Comprueba tu conexión.'))},18000);s.onload=()=>{clearTimeout(timer);check()?resolve():reject(new Error('Biblioteca no disponible'))};s.onerror=()=>{clearTimeout(timer);reject(new Error('No se pudo descargar la biblioteca. Comprueba tu conexión.'))};document.head.append(s)}).catch(e=>{delete scriptPromises[url];throw e});return scriptPromises[url]}
function setDimensions(){const w=Math.min(innerWidth,620),h=innerWidth<=700?innerHeight:Math.min(innerHeight-24,850);root.style.setProperty('--pagew',`${Math.max(260,w)}px`);root.style.setProperty('--pageh',`${Math.max(260,h)}px`);const margin=prefs.margin||Math.min(48,Math.max(23,Math.round(w*.067)));root.style.setProperty('--margin',`${Math.min(margin,w/4)}px`)}
function applyPrefs(){document.body.dataset.theme=prefs.theme;document.body.classList.toggle('pdf-zoomed',doc.kind==='pdf'&&prefs.pdfzoom>1);root.style.setProperty('--size',`${prefs.size}px`);root.style.setProperty('--leading',prefs.leading);root.style.setProperty('--brightness',Math.max(0,1-prefs.brightness)*.78);root.style.setProperty('--pdfzoom',prefs.pdfzoom);if(prefs.font==='theme')root.style.removeProperty('--font');else root.style.setProperty('--font',prefs.font==='serif'?"Georgia,'Times New Roman',serif":prefs.font==='sans'?'system-ui,sans-serif':'Verdana,sans-serif');setDimensions();storage.set('folio:prefs',prefs)}
function makeContent(){const d=document.createElement('div');d.className='page-content';return d}
function makePage(html){const t=document.createElement('div');t.innerHTML=html;return{html,text:(t.innerText||t.textContent||'').replace(/\s+/g,' '),title:t.querySelector('h1,h2,h3,h4')?.textContent||''}}
async function settleImages(node){await Promise.all([...node.querySelectorAll('img')].map(im=>im.decode?.().catch(()=>{})||Promise.resolve()))}
function splitBlock(block,fit){if(block.nodeType!==1||!block.textContent.trim()||block.querySelector('img,table,svg,video,figure'))return null;const walk=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);let n;const cuts=[];while(n=walk.nextNode()){for(const m of n.textContent.matchAll(/\s+|$/g))if(m.index>0)cuts.push([n,m.index+m[0].length]);if(n.length&&!cuts.some(c=>c[0]===n&&c[1]===n.length))cuts.push([n,n.length])}if(cuts.length<2)return null;
 function part(cut,tail){const r=document.createRange();r.selectNodeContents(block);if(tail)r.setStart(...cut);else r.setEnd(...cut);const clone=block.cloneNode(false);clone.append(r.cloneContents());return clone}
 let lo=0,hi=cuts.length-2,best=-1;while(lo<=hi){let mid=(lo+hi)>>1;const a=part(cuts[mid],false);if(fit(a)){best=mid;lo=mid+1}else hi=mid-1}if(best<0)return null;const first=part(cuts[best],false),rest=part(cuts[best],true);if(!first.textContent.trim()||!rest.textContent.trim())return null;return[first,rest]}
async function paginate(html){const source=document.createElement('div');source.innerHTML=html;const content=makeContent();const measuring=document.createElement('div');measuring.className='page-copy';measuring.append(content);$('measure').append(measuring);const nodes=[];for(const n of [...source.childNodes]){if(n.nodeType===3){if(n.textContent.trim()){const p=document.createElement('p');p.textContent=n.textContent;nodes.push(p)}}else if(n.nodeType===1){if(n.tagName==='TABLE'&&n.rows.length>1){const table=n.cloneNode(false),head=n.tHead?.cloneNode(true);if(head)table.append(head);const body=document.createElement('tbody');table.append(body);const rows=[...n.rows].filter(r=>!n.tHead?.contains(r));let batch=table.cloneNode(true);for(let i=0;i<rows.length;i++){batch.tBodies[0].append(rows[i].cloneNode(true));if(i%4===3||i===rows.length-1){nodes.push(batch);batch=table.cloneNode(true)}}}else nodes.push(n)}}
 // Decode all embedded images before measuring, then retain their native aspect ratio.
 await settleImages(source);const out=[];const save=()=>{if(content.childNodes.length){out.push(makePage(content.innerHTML));content.replaceChildren()}};const fits=el=>{content.append(el);const ok=content.scrollHeight<=content.clientHeight+1;el.remove();return ok};let guard=0;
 while(nodes.length&&guard++<50000){let el=nodes.shift();if(fits(el)){content.append(el);continue}const parts=splitBlock(el,fits);if(parts){content.append(parts[0]);save();nodes.unshift(parts[1]);continue}if(content.childNodes.length){save();nodes.unshift(el);continue}const wrap=document.createElement('div');wrap.className='oversize';wrap.append(el);content.append(wrap);save()}
 save();measuring.remove();return out.length?out:[makePage('<p>Este documento no contiene texto visible.</p>')]}
function marks(){return bookmarkMap[doc.id]||[]}
function markPage(){const current=marks(),exists=current.includes(index);bookmarkMap[doc.id]=exists?current.filter(i=>i!==index):[...current,index].sort((a,b)=>a-b);storage.set('folio:marks',bookmarkMap);updateControls();toast(exists?'Marcador eliminado':'Página guardada')}
function updateControls(){const total=pages.length||1;$('docTitle').textContent=doc.title;$('docType').textContent=doc.demo?'Documento de ejemplo':doc.kind==='pdf'?'Documento PDF':'Documento Word';$('pageLabel').textContent=`${index+1} de ${total}`;$('progress').max=total;$('progress').value=index+1;$('prev').disabled=index===0;$('next').disabled=index>=total-1;$('bookmarkBtn').setAttribute('aria-pressed',String(marks().includes(index)));$('recentTitle').textContent=doc.title;$('recentProgress').textContent=`Página ${index+1} de ${total}`;positions[doc.id]={index,total};storage.set('folio:positions',positions)}
function renderPage(parent,i){parent.replaceChildren();const p=pages[i];if(!p)return;const head=document.createElement('div');head.className='page-heading';head.textContent=doc.demo?'Muestra':doc.title;parent.append(head);const body=document.createElement('div');if(doc.kind==='pdf'){body.className='pdf-page';if(p.url){const img=document.createElement('img');img.style.setProperty('--ratio',p.ratio||.707);img.alt=`Página ${i+1}`;img.src=p.url;img.draggable=false;body.append(img)}else{const x=document.createElement('span');x.className='placeholder';x.textContent=p.error?'No se pudo mostrar esta página':'Preparando página…';body.append(x)}}else{body.className='page-content';body.innerHTML=p.html;body.querySelectorAll('img').forEach(im=>im.draggable=false)}parent.append(body);const num=document.createElement('div');num.className='page-number';num.textContent=i+1;parent.append(num)}
async function ensurePdf(i){const p=pages[i],current=pdf,g=generation;if(doc.kind!=='pdf'||!p||!current||p.url||p.error)return;if(p.pending)return p.pending;p.pending=(async()=>{try{const page=await current.getPage(i+1),base=page.getViewport({scale:1}),scale=Math.min(2.2,Math.max(1,(Math.min(innerWidth,620)*Math.min(devicePixelRatio||1,2))/base.width));const viewport=page.getViewport({scale});p.ratio=viewport.width/viewport.height;const c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);await page.render({canvasContext:c.getContext('2d'),viewport}).promise;if(g!==generation)return;const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(g!==generation)return;if(!blob)throw Error('Render vacío');p.url=URL.createObjectURL(blob);c.width=c.height=1;if(index===i&&!turning&&prefs.mode==='page')renderPage(front,index);if(prefs.mode==='scroll'){const el=$('scrollView').children[i];if(el)renderPage(el,i)}}catch(e){if(g===generation){p.error=true;console.warn(e);if(i===index&&!turning)renderPage(front,i)}}finally{p.pending=null}})();return p.pending}
function warmPdf(){if(doc.kind==='pdf'){for(const i of [index,index+1,index-1,index+2])ensurePdf(i);if(prefs.mode==='page')for(let i=0;i<pages.length;i++){const p=pages[i];if(Math.abs(i-index)>5&&p.url){URL.revokeObjectURL(p.url);p.url=null}}}}
function renderScroll(){const view=$('scrollView');view.replaceChildren();pages.forEach((p,i)=>{const el=document.createElement('div');el.className='scroll-page page-copy';el.dataset.i=i;renderPage(el,i);view.append(el)});view.children[index]?.scrollIntoView({block:'start'});warmPdf()}
function refreshMode(){document.body.classList.toggle('pdf-zoomed',doc.kind==='pdf'&&prefs.pdfzoom>1);const scrolling=prefs.mode==='scroll';document.body.classList.toggle('scroll-mode',scrolling);stage.hidden=scrolling;$('scrollView').hidden=!scrolling;if(scrolling)renderScroll();else renderPage(front,index);updateControls();warmPdf()}
function go(i){cancelTurn();index=Math.max(0,Math.min(pages.length-1,Math.round(i)));if(prefs.mode==='scroll'){$('scrollView').children[index]?.scrollIntoView({block:'start',behavior:'instant'});warmPdf()}else{renderPage(front,index);warmPdf()}updateControls()}
$('scrollView').addEventListener('scroll',()=>{if(prefs.mode!=='scroll')return;clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{const v=$('scrollView');const h=parseFloat(getComputedStyle(root).getPropertyValue('--pageh'))+10;index=Math.max(0,Math.min(pages.length-1,Math.round(v.scrollTop/h)));updateControls();warmPdf()},70)});
async function repaginate(){cancelTurn();if(doc.kind==='pdf'){refreshMode();return}const old=pages[index]?.text.slice(0,100).trim(),ratio=index/Math.max(1,pages.length-1),current=++generation;const next=await paginate(doc.html);if(current!==generation)return;pages=next;let found=old?pages.findIndex(p=>p.text.includes(old)): -1;index=found>=0?found:Math.round(ratio*Math.max(0,pages.length-1));refreshMode()}
// Cylindrical paper curl in an oriented basis: horizontal or diagonal from either corner.
const STRIPS=28;
function curlAxis(w,h,dir,vertical){
  // Only forward page turns may use a diagonal corner fold.
  const offset=dir===1?Math.max(-1,Math.min(1,(vertical-.5)*2)):0;
  const magnitude=Math.abs(offset)>=.48?1:Math.max(0,(Math.abs(offset)-.16)/.32);
  const tilt=Math.sign(offset)*magnitude*Math.PI/4;
  const nx=dir*Math.cos(tilt),ny=Math.sin(tilt),tx=-ny,ty=nx;
  const corners=[[0,0],[w,0],[0,h],[w,h]];
  const u=corners.map(([x,y])=>nx*x+ny*y),v=corners.map(([x,y])=>tx*x+ty*y);
  const u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v);
  return {nx,ny,tx,ty,u0,u1,v0,v1,span:u1-u0};
}
function beginTurn(dir,vertical=.5){
  if(turning||prefs.mode!=='page'||!pages[index+dir])return false;
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return false;
  // Backward turns unfold the previous sheet over the current one, in reverse time.
  const reverse=dir===-1;
  const axis=curlAxis(w,h,1,reverse ? .5 : vertical);
  const movingIndex=reverse?index-1:index,baseIndex=reverse?index:index+1;
  renderPage(behind,baseIndex);curl.replaceChildren();
  const fragments=[],{nx,ny,tx,ty,u0,v0,v1,span}=axis;
  for(let j=0;j<STRIPS;j++){
    const el=document.createElement('div');el.className='strip';
    const content=document.createElement('div');content.className='page-copy';renderPage(content,movingIndex);
    const a=u0+j*span/STRIPS,b=u0+(j+1)*span/STRIPS;
    el.style.width=`${b-a+.65}px`;el.style.height=`${v1-v0}px`;
    el.style.background='transparent';
    content.style.left='0';content.style.top='0';content.style.transformOrigin='0 0';
    content.style.transform=`matrix(${nx},${tx},${ny},${ty},${-a},${-v0})`;
    const shade=document.createElement('div');shade.className='strip-shade';content.append(shade);
    el.append(content);curl.append(el);fragments.push({el,shade,a,b});
  }
  turning={dir,vertical,w,h,...axis,fragments,t:0,raf:0};
  front.style.visibility='hidden';curl.style.display='block';cast.style.display='block';paint(0);return true;
}
function paint(t){
  if(!turning)return;
  const q=turning,{w,nx,ny,tx,ty,u0,u1,v0,span,fragments}=q;
  t=Math.max(0,Math.min(1,t));q.t=t;
  // Gesture progress increases in both directions; physical fold reverses on back.
  if(q.dir===-1)t=1-t;
  const radius=Math.max(1,w*(.025+.12*Math.sin(Math.PI*t))),fold=u1-(span+Math.PI*radius)*t;
  function map(s){
    if(s<=fold)return {u:s,z:0,angle:0};
    const d=s-fold;
    if(d<Math.PI*radius){const a=d/radius;return {u:fold+radius*Math.sin(a),z:radius*(1-Math.cos(a)),angle:a}}
    return {u:fold-(d-Math.PI*radius),z:2*radius,angle:Math.PI};
  }
  for(const f of fragments){
    const A=map(f.a),B=map(f.b),scale=(B.u-A.u)/(f.b-f.a),angle=(A.angle+B.angle)/2,z=(A.z+B.z)/2;
    const x=nx*A.u+tx*v0,y=ny*A.u+ty*v0;
    f.el.style.transform=`matrix(${nx*scale},${ny*scale},${tx},${ty},${x},${y})`;
    f.el.style.zIndex=String(Math.round(z*100)+(angle>Math.PI/2?10000:0));
    f.shade.style.background=angle>Math.PI/2?`color-mix(in srgb,var(--paper) 82%,rgba(90,82,71,${.45*Math.sin(angle)}))`:`rgba(0,0,0,${.27*Math.sin(angle)})`;
  }
  const boundary=100*(fold-u0)/span,deg=Math.atan2(nx,-ny)*180/Math.PI;
  cast.style.background=`linear-gradient(${deg}deg,transparent ${Math.max(0,boundary-2)}%,rgba(0,0,0,${.23*Math.sin(Math.PI*t)}) ${Math.max(0,boundary+1)}%,transparent ${Math.max(0,boundary+18)}%)`;
}
function dragDistance(dx,dy,q){return (q.dir===-1?1:-1)*(dx*q.nx+dy*q.ny)}
function cancelTurn(){if(turning)cancelAnimationFrame(turning.raf);turning=null;curl.style.display='none';cast.style.display='none';front.style.visibility='visible';curl.replaceChildren()}
function finishTurn(commit){if(!turning)return;const q=turning,from=q.t,target=commit?1:0,started=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.max(100,480*Math.abs(target-from));function frame(now){if(turning!==q)return;let p=Math.min(1,(now-started)/duration),e=1-Math.pow(1-p,3);paint(from+(target-from)*e);if(p<1)q.raf=requestAnimationFrame(frame);else{if(commit)index+=q.dir;cancelTurn();renderPage(front,index);updateControls();warmPdf()}}q.raf=requestAnimationFrame(frame)}
function turn(dir,vertical=.5){if(matchMedia('(prefers-reduced-motion: reduce)').matches){go(index+dir);return}if(beginTurn(dir,vertical))finishTurn(true)}
let gesture=null,suppressClickUntil=0;
function cornerIntent(x,y){
  if(y>.24&&y<.76)return 0;
  if(x>=.75)return 1;
  return 0;
}
function gestureDistance(dx,dy,q){
  return dragDistance(dx,dy,q);
}
function dragScale(q){return Math.min(q.span,q.w*(Math.abs(q.ny)>.3?1.25:1))}
function startGesture(x,y,id,target,button=0){
  if(button!==0||turning||gesture||prefs.mode!=='page'||!$('library').hidden||!panel.hidden||!$('loading').hidden)return false;
  const rect=stage.getBoundingClientRect(),u=(x-rect.left)/rect.width,v=(y-rect.top)/rect.height;
  if(u<0||u>1||v<0||v>1||!target.closest)return false;
  const chrome=!!target.closest('#toolbar,#footer');
  const corner=cornerIntent(u,v);
  const leftCorner=u<=.25&&(v<=.24||v>=.76);
  if(!stage.contains(target)&&!(chrome&&(corner||leftCorner)))return false;
  if(target.closest('input,select,textarea,.oversize')||(doc.kind==='pdf'&&prefs.pdfzoom>1&&target.closest('.pdf-page')))return false;
  gesture={x,y,vertical:corner?(v<.5?0:1):.5,corner,chrome,time:performance.now(),dir:0,id};
  return true;
}
function moveGesture(x,y,id){
  if(!gesture||gesture.id!==id)return false;
  const g=gesture,dx=x-g.x,dy=y-g.y;
  if(!g.dir){
    // Only right corners accept a vertical or diagonal pull to advance.
    let dir=0;
    if(g.corner){
      const axis=curlAxis(stage.clientWidth,stage.clientHeight,g.corner,g.vertical);
      if(gestureDistance(dx,dy,axis)>7&&Math.hypot(dx,dy)>9)dir=g.corner;
    }else if(Math.abs(dx)>9&&Math.abs(dx)>Math.abs(dy)*.7&&(!g.chrome||dx>0))dir=dx<0?1:-1;
    if(dir&&beginTurn(dir,g.vertical))g.dir=dir;
  }
  if(g.dir&&turning){paint(Math.max(0,Math.min(.98,gestureDistance(dx,dy,turning)/dragScale(turning)*1.18)));return true}
  return false;
}
function endGesture(x,y,id,cancel=false){
  if(!gesture||gesture.id!==id)return false;
  const g=gesture;gesture=null;
  const dx=x-g.x,dy=y-g.y;
  if(g.dir&&turning){
    const distance=gestureDistance(dx,dy,turning);
    suppressClickUntil=performance.now()+350;
    finishTurn(!cancel&&(distance>dragScale(turning)*.22||(distance>30&&performance.now()-g.time<260)));
    return true;
  }
  if(cancel||g.chrome||Math.abs(dx)>12||Math.abs(dy)>12)return false;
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
function openLibrary(){$('library').hidden=false;closePanel();document.body.classList.remove('immersive')}function closeLibrary(){$('library').hidden=true}function openPanel(mode){panelMode=mode;panel.hidden=false;$('backdrop').hidden=false;document.body.classList.remove('immersive');if(mode==='settings')showSettings();else if(mode==='search')showSearch();else if(mode==='contents')showContents();else showMenu()}function closePanel(){panel.hidden=true;$('backdrop').hidden=true;panelMode='';activeSearch++}
function row(label,ico,action,small=''){const b=document.createElement('button');b.className='panel-row';b.innerHTML=icon(ico);const s=document.createElement('span');s.textContent=label;b.append(s);if(small){const x=document.createElement('small');x.textContent=small;b.append(x)}b.onclick=action;return b}
function showMenu(){$('panelTitle').textContent='Opciones de lectura';panelBody.replaceChildren(row('Contenido','list',()=>openPanel('contents')),row('Buscar en el libro','search',()=>openPanel('search')),row('Temas y configuraciones','sun',()=>openPanel('settings')),row(marks().includes(index)?'Quitar marcador':'Marcar página','bookmark',()=>{markPage();closePanel()}),row('Importar otro documento','upload',()=>{$('fileInput').click();closePanel()}))}
function showSettings(){$('panelTitle').textContent='Temas y configuraciones';panelBody.innerHTML=`<div class="settings-top"><div class="seg"><button id="minus" class="smaller" aria-label="Reducir tamaño">A</button><button id="plus" class="larger" aria-label="Aumentar tamaño">A</button></div><div class="seg"><button id="modePage" aria-label="Pasar página">${icon('book')}</button><button id="modeScroll" aria-label="Desplazamiento vertical">${icon('list')}</button></div></div><div class="brightness">${icon('sun')}<input type="range" id="bright" min="0.25" max="1" step=".02" value="${prefs.brightness}" aria-label="Luminosidad">${icon('sun')}</div><div class="themes"></div><button class="custom" id="custom">⚙ Personalizar</button><div id="customArea" class="custom-area" hidden><label>Tipografía<select id="font"><option value="theme">Según el tema</option><option value="serif">Georgia</option><option value="sans">Sistema</option><option value="verdana">Verdana</option></select></label><label>Interlineado<input id="leading" type="range" min="1.2" max="2.1" step=".05" value="${prefs.leading}"></label><label>Márgenes<input id="margins" type="range" min="16" max="70" step="2" value="${prefs.margin||Math.round(Math.min(48,Math.max(23,stage.clientWidth*.067)))}"></label><button id="reset" class="pill">Restablecer ajustes</button></div>`;
 for(const [id,label,bg,ink] of themes){const b=document.createElement('button');b.className='theme'+(prefs.theme===id?' selected':'');b.style.setProperty('--themebg',bg);b.style.setProperty('--themeink',ink);b.innerHTML=`<b>Aa</b><span>${label}</span>`;b.setAttribute('aria-pressed',String(prefs.theme===id));b.onclick=async()=>{prefs.theme=id;applyPrefs();await repaginate();panelBody.querySelectorAll('.theme').forEach(x=>{const selected=x===b;x.classList.toggle('selected',selected);x.setAttribute('aria-pressed',String(selected))})};panelBody.querySelector('.themes').append(b)}
 const size=async d=>{if(doc.kind==='pdf'){prefs.pdfzoom=Math.max(.8,Math.min(1.8,prefs.pdfzoom+d*.05));toast(`Zoom PDF ${Math.round(prefs.pdfzoom*100)}%`)}else prefs.size=Math.max(13,Math.min(32,prefs.size+d));applyPrefs();await repaginate()};$('minus').onclick=()=>size(-1);$('plus').onclick=()=>size(1);function modes(){ $('modePage').classList.toggle('active',prefs.mode==='page');$('modeScroll').classList.toggle('active',prefs.mode==='scroll')}modes();$('modePage').onclick=()=>{prefs.mode='page';applyPrefs();refreshMode();modes()};$('modeScroll').onclick=()=>{prefs.mode='scroll';applyPrefs();refreshMode();modes()};$('bright').oninput=e=>{prefs.brightness=Number(e.target.value);applyPrefs()};$('custom').onclick=()=>{$('customArea').hidden=!$('customArea').hidden};$('font').value=prefs.font;$('font').onchange=async e=>{prefs.font=e.target.value;applyPrefs();await repaginate()};$('leading').onchange=async e=>{prefs.leading=Number(e.target.value);applyPrefs();await repaginate()};$('margins').onchange=async e=>{prefs.margin=Number(e.target.value);applyPrefs();await repaginate()};$('reset').onclick=async()=>{prefs={theme:'original',size:19,leading:1.48,font:'theme',margin:0,brightness:1,mode:'page',pdfzoom:1};applyPrefs();await repaginate();showSettings()};if(doc.kind==='pdf'){$('font').disabled=$('leading').disabled=$('margins').disabled=true;const p=document.createElement('p');p.className='empty';p.textContent='En PDF, A modifica el zoom. El texto y los márgenes originales no se reorganizan.';$('customArea').prepend(p)}}
function showContents(tab='content'){$('panelTitle').textContent='Contenido';panelBody.innerHTML=`<div class="tabs"><button id="tabContent" class="${tab==='content'?'active':''}">Contenido</button><button id="tabMarks" class="${tab==='marks'?'active':''}">Marcadores</button></div><div id="contentList"></div>`;$('tabContent').onclick=()=>showContents('content');$('tabMarks').onclick=()=>showContents('marks');const list=$('contentList');const items=tab==='marks'?marks().filter(i=>i<pages.length).map(i=>({i,label:`Página ${i+1}`})):pages.map((p,i)=>({i,label:p.title||`Página ${i+1}`})).filter(x=>doc.kind==='pdf'||pages[x.i].title||x.i===0);if(!items.length){list.innerHTML='<div class="empty">Aún no tienes marcadores.</div>';return}for(const item of items)list.append(row(item.label,tab==='marks'?'bookmark':'book',()=>{go(item.i);closePanel()},String(item.i+1)));if(tab==='content'&&doc.kind!=='pdf'){const p=document.createElement('p');p.className='empty';p.textContent='También puedes ir a cualquier página con la barra inferior.';list.append(p)}}
async function pdfText(i){const p=pages[i],d=pdf;if(p.text!==undefined)return p.text;try{const page=await d.getPage(i+1),t=await page.getTextContent();p.text=t.items.map(x=>x.str||'').join(' ')}catch{p.text=''}return p.text}
function showSearch(){$('panelTitle').textContent='Buscar en el libro';panelBody.innerHTML='<input type="search" id="searchInput" class="searchbox" placeholder="Palabra o frase…" aria-label="Buscar"><div id="searchResults" class="empty">Escribe algo para buscar en el documento.</div>';const input=$('searchInput');input.oninput=async()=>{const q=input.value.trim().toLocaleLowerCase(),token=++activeSearch,results=$('searchResults');results.replaceChildren();if(!q){results.textContent='Escribe algo para buscar en el documento.';return}results.textContent='Buscando…';const hits=[];for(let i=0;i<pages.length;i++){if(token!==activeSearch||panelMode!=='search')return;const text=doc.kind==='pdf'?await pdfText(i):pages[i].text;if(token!==activeSearch)return;const at=text.toLocaleLowerCase().indexOf(q);if(at>=0)hits.push({i,snippet:text.slice(Math.max(0,at-48),at+q.length+65)});if(hits.length>=150)break}if(token!==activeSearch)return;results.replaceChildren();if(!hits.length){results.textContent='No se encontraron coincidencias. Los PDF escaneados sin texto requieren OCR.';return}const count=document.createElement('p');count.textContent=`${hits.length}${hits.length===150?'+':''} páginas con coincidencias`;results.append(count);for(const hit of hits){const b=document.createElement('button');b.className='result';const title=document.createElement('strong'),snip=document.createElement('small');title.textContent=`Página ${hit.i+1}`;snip.textContent=`…${hit.snippet}…`;b.append(title,snip);b.onclick=()=>{go(hit.i);closePanel()};results.append(b)}};input.focus()}
async function importFile(file){if(!file)return;const ext=file.name.split('.').pop().toLowerCase();if(!['pdf','docx'].includes(ext)){toast('Selecciona un archivo PDF o DOCX.');return}if(file.size>100*1024*1024){toast('Esta versión admite archivos de hasta 100 MB.');return}const myLoad=++loadGen;busy('Abriendo documento…');let newPdf=null;try{const buffer=await file.arrayBuffer();let newDoc={id:`${file.name}:${file.size}:${file.lastModified}`,title:file.name.replace(/\.[^.]+$/,''),kind:ext,demo:false,html:''},newPages=[];if(ext==='pdf'){const lib=await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';newPdf=await lib.getDocument({data:new Uint8Array(buffer),isEvalSupported:false}).promise;newPages=Array.from({length:newPdf.numPages},()=>({}));if(!newPages.length)throw Error('El documento no tiene páginas.')}else{await Promise.all([loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.10.0/mammoth.browser.min.js',()=>!!window.mammoth),loadScript('https://cdn.jsdelivr.net/npm/dompurify@3.3.0/dist/purify.min.js',()=>!!window.DOMPurify)]);$('loadingText').textContent='Organizando texto e imágenes…';const result=await mammoth.convertToHtml({arrayBuffer:buffer});newDoc.html=DOMPurify.sanitize(result.value,{ALLOWED_TAGS:['p','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','del','sub','sup','ul','ol','li','table','thead','tbody','tfoot','tr','td','th','img','br','a','blockquote','div','span','figure','figcaption','hr','pre','code'],ALLOWED_ATTR:['src','alt','title','colspan','rowspan','start'],FORBID_ATTR:['style','href'],ADD_DATA_URI_TAGS:['img']});const safe=document.createElement('div');safe.innerHTML=newDoc.html;safe.querySelectorAll('img').forEach(im=>{if(!/^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,/i.test(im.getAttribute('src')||''))im.removeAttribute('src')});newDoc.html=safe.innerHTML;newPages=await paginate(newDoc.html);if(result.messages.length)console.info('Avisos de conversión Word:',result.messages)}if(myLoad!==loadGen){newPdf?.destroy();return}cancelTurn();generation++;for(const p of pages)if(p.url)URL.revokeObjectURL(p.url);pdf?.destroy();pdf=newPdf;doc=newDoc;pages=newPages;index=Math.min(pages.length-1,positions[doc.id]?.index||0);refreshMode();closeLibrary();closePanel();toast(`${pages.length} páginas preparadas`)}catch(e){newPdf?.destroy();console.error(e);toast(`No se pudo abrir el documento. ${e.message||'Comprueba el formato y tu conexión.'}`)}finally{if(myLoad===loadGen)idle();$('fileInput').value=''}}
$('fileInput').onchange=e=>importFile(e.target.files[0]);$('dropzone').onclick=()=>$('fileInput').click();for(const event of ['dragover','dragenter'])$('dropzone').addEventListener(event,e=>{e.preventDefault();$('dropzone').classList.add('drag')});$('dropzone').addEventListener('dragleave',()=>$('dropzone').classList.remove('drag'));$('dropzone').addEventListener('drop',e=>{e.preventDefault();$('dropzone').classList.remove('drag');importFile(e.dataTransfer.files[0])});$('homeBtn').onclick=openLibrary;$('resume').onclick=$('recentBtn').onclick=closeLibrary;$('settingsBtn').onclick=()=>openPanel('settings');$('moreBtn').onclick=()=>openPanel('menu');$('contentsBtn').onclick=()=>openPanel('contents');$('closePanel').onclick=$('backdrop').onclick=closePanel;$('bookmarkBtn').onclick=markPage;$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);$('progress').oninput=e=>go(Number(e.target.value)-1);document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!panel.hidden)closePanel();else if(!$('library').hidden)closeLibrary();return}if(!panel.hidden||!$('library').hidden||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();prefs.mode==='page'?turn(1):go(index+1)}if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();prefs.mode==='page'?turn(-1):go(index-1)}});window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{setDimensions();repaginate()},160)});
(async()=>{applyPrefs();pages=await paginate(doc.html);index=Math.min(pages.length-1,positions[doc.id]?.index||0);refreshMode();openLibrary()})();
