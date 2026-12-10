'use strict';
(()=>{
 const install=document.getElementById('installApp'),update=document.getElementById('updateApp'),offline=document.getElementById('offlineApp'),splash=document.getElementById('pwaSplash'),status=document.getElementById('pwaStatus');
 const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const say=m=>{status.textContent=m;status.hidden=false};
 let prompt=null,registration=null,reloading=false;
 install.hidden=standalone;
 if(standalone&&!matchMedia('(prefers-reduced-motion: reduce)').matches){splash.hidden=false;setTimeout(()=>splash.hidden=true,1100)}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;install.hidden=standalone});
 window.addEventListener('appinstalled',()=>{prompt=null;install.hidden=true;say('Mi biblioteca está instalada.')});
 install.onclick=async()=>{if(prompt){const p=prompt;prompt=null;try{await p.prompt();if((await p.userChoice).outcome==='accepted')install.hidden=true;return}catch{}}say(ios?'Safari: Compartir → Agregar a inicio → Abrir como app web (si aparece) → Agregar.':'Chrome: menú ⋮ → Instalar aplicación o Agregar a pantalla principal.')};
 if(!('serviceWorker' in navigator)||!window.isSecureContext){offline.hidden=true;return}
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading)location.reload()});
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{registration=reg;const offer=()=>{if(reg.waiting&&navigator.serviceWorker.controller)update.hidden=false};offer();reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',offer)});reg.update().catch(()=>{})}).catch(()=>say('No se pudo activar el modo sin conexión.'));
 update.onclick=()=>{if(registration?.waiting&&confirm('Actualizar Mi biblioteca cerrará el lector. Los libros guardados localmente se conservan mientras el navegador mantenga sus datos. ¿Actualizar?')){reloading=true;registration.waiting.postMessage({type:'SKIP_WAITING'})}};
 offline.onclick=async()=>{offline.disabled=true;say('Preparando PDF y Word sin conexión…');try{const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),10000))]);const result=await new Promise((resolve,reject)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();reject(Error('timeout'))},16000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};reg.active.postMessage({type:'PREPARE_OFFLINE'},[ch.port2])});say(result.ok?'Bibliotecas PDF y Word guardadas. Puedes abrir tus libros locales sin internet mientras se conserven los datos y la caché.':'Se guardaron '+result.count+' de 4 bibliotecas. Reintenta con conexión.')}catch{say('No se completó la preparación. Reintenta con internet.')}finally{offline.disabled=false}};
})();