/* Smart Adaptive Reading: conservative PDF layout analysis, no network/OCR. */
'use strict';
(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function textMetrics(items,width,height){
 const words=items.filter(x=>typeof x.str==='string'&&x.str.trim()&&x.transform?.length===6&&Number.isFinite(x.width)&&x.width>0);
 const sizes=words.map(x=>({size:Math.abs(x.height)||Math.hypot(x.transform[2],x.transform[3]),weight:x.str.trim().length})).filter(x=>x.size>0&&Number.isFinite(x.size)).sort((a,b)=>a.size-b.size);
 const weight=sizes.reduce((n,x)=>n+x.weight,0);let sum=0,median=0;for(const x of sizes){sum+=x.weight;if(sum>=weight/2){median=x.size;break}}
 return {median,characters:weight,width,height};
}
function screenSize(metrics,w,h){return metrics.median*Math.min(w/metrics.width,h/metrics.height)}
// Inspect every pixel of the rendered page. Never discard visible graphics deliberately.
function inkBounds(data,w,h){
 let x0=w,y0=h,x1=-1,y1=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(data[i+3]<16)continue;if(Math.min(data[i],data[i+1],data[i+2])<250){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
 if(x1<0)return null;return {x0,y0,x1:x1+1,y1:y1+1}
}
function cropRect(bounds,w,h){
 if(!bounds)return {x:0,y:0,w,h};
 const pad=Math.ceil(Math.min(w,h)*.025);
 const x=Math.min(Math.floor(w*.22),Math.max(0,bounds.x0-pad)),y=Math.min(Math.floor(h*.22),Math.max(0,bounds.y0-pad));
 const right=Math.max(Math.ceil(w*.78),Math.min(w,bounds.x1+pad)),bottom=Math.max(Math.ceil(h*.78),Math.min(h,bounds.y1+pad));
 return {x,y,w:right-x,h:bottom-y}
}
function analyzeText(content,viewport){
 if(viewport.rotation%360!==0)return null;
 const items=content.items.filter(x=>typeof x.str==='string'&&x.str.trim());
 if(items.length===0)return null;
 const metric=textMetrics(items,viewport.width,viewport.height);
 if(metric.characters<90||!metric.median)return null;
 const lines=[];let current=null;
 for(const item of items){
 const tr=item.transform;if(!tr||item.dir==='rtl'||item.dir==='ttb'||Math.abs(tr[1])>.1||Math.abs(tr[2])>.1||tr[0]<=0||tr[3]<=0)return null;
 const x=tr[4],y=tr[5],size=Math.abs(item.height)||Math.abs(tr[3]),right=x+item.width;
 if(![x,y,size,right].every(Number.isFinite)||size<=0)return null;
 if(!current||Math.abs(current.y-y)>Math.max(1,metric.median*.28)){
 if(current&&y>current.y+metric.median*.6)return null; // order not a single top-down column
 current={y,x,right,size,text:item.str.trim(),font:item.fontName};lines.push(current);
 }else{
 if(x<current.right-metric.median*.7||x-current.right>Math.max(metric.median*2.2,viewport.width*.07))return null;
 const separator=x-current.right>size*.13&&!/\s$/.test(current.text)?' ':'';
 current.text+=separator+item.str.trim();current.right=Math.max(current.right,right);current.size=Math.max(current.size,size);
 }
 if(item.hasEOL)current=null;
 }
 if(lines.length<3)return null;
 // Reject columns, table-like blocks, uncertain reading order and highly fragmented layout.
 for(let i=1;i<lines.length;i++){if(lines[i].y>=lines[i-1].y-metric.median*.25)return null}
 const body=lines.filter(l=>l.size<=metric.median*1.25&&l.text.length>35);
 if(body.length<2)return null;
 const minX=Math.min(...body.map(l=>l.x)),maxX=Math.max(...body.map(l=>l.x));
 if(maxX-minX>viewport.width*.24)return null;
 const gap=lines.slice(1).map((l,i)=>lines[i].y-l.y).filter(v=>v>0).sort((a,b)=>a-b);
 const lineGap=gap[Math.floor(gap.length/2)]||metric.median*1.3;
 const blocks=[];let paragraph='';
 const flush=()=>{if(paragraph.trim())blocks.push({tag:'p',text:paragraph.trim()});paragraph=''};
 for(let i=0;i<lines.length;i++){
 const l=lines[i],prev=lines[i-1],heading=l.size>metric.median*1.25&&l.text.length<120;
 if(heading){flush();blocks.push({tag:'h2',text:l.text});continue}
 if(prev&&(prev.y-l.y>lineGap*1.55||(/^[•●▪◦]|^\d+[.)]\s/.test(l.text))||(l.x-prev.x>metric.median*1.4&&/[.!?:]$/.test(prev.text))))flush();
 paragraph+=(paragraph?' ':'')+l.text;
 }
 flush();return blocks.length?blocks:null
}
function hasComplexGraphics(list,ops){
 if(!ops)return true;
 const names=['paintImageXObject','paintInlineImageXObject','paintImageMaskXObject','paintImageMaskXObjectGroup','paintImageXObjectRepeat','paintImageMaskXObjectRepeat','paintInlineImageXObjectGroup','paintSolidColorImageMask','paintFormXObjectBegin','shadingFill','stroke','closeStroke','fill','eoFill','fillStroke','eoFillStroke','closeFillStroke','closeEOFillStroke','constructPath'];
 const forbidden=new Set(names.map(n=>ops[n]).filter(Number.isFinite));return list.fnArray.some(n=>forbidden.has(n))
}
function safeSettings(x={}){return {fit:['auto','height','width'].includes(x.fit)?x.fit:'auto',mode:['smart','original','reflow'].includes(x.mode)?x.mode:'smart',size:clamp(Number(x.size)||18,13,32),font:['theme','serif','sans','verdana'].includes(x.font)?x.font:'theme',leading:clamp(Number(x.leading)||1.48,1.2,2.1),margin:clamp(Number(x.margin)||23,16,70),zoom:clamp(Number(x.zoom)||1,.8,1.8)}}
function anchorIndex(pages,source,offset=0){let best=-1,score=Infinity;for(let i=0;i<pages.length;i++){const p=pages[i];if(p.source!==source)continue;const d=Math.abs((p.offset||0)-offset);if(d<score){best=i;score=d}}return best<0?Math.max(0,Math.min(pages.length-1,source)):best}
// All measurements are CSS pixels; keep a single source of truth for fitting, rendering and gesture overflow.
function readerGeometry(width,height,topChrome,bottomChrome){const mobile=width<=700,w=Math.max(1,Math.floor(Math.min(width,620))),h=Math.max(1,Math.floor(mobile?height:Math.min(height-24,850)));const offset=mobile?0:Math.max(0,(height-h)/2);const top=Math.min(Math.max(0,h*.24),Math.max(mobile?4:42,Math.ceil(topChrome-offset)+6));const bottom=Math.min(Math.max(0,h*.24),Math.max(mobile?4:30,Math.ceil(bottomChrome-offset)+6));return {w,h,top,bottom,mobile,pdfW:Math.max(1,w-(mobile?12:20)),pdfH:Math.max(1,h-top-bottom)}}
function fitPage(ratio,w,h,fit='auto',zoom=1){ratio=Number(ratio);if(!Number.isFinite(ratio)||ratio<=0)ratio=.707;w=Math.max(1,w);h=Math.max(1,h);const natural=fit==='height'?h*ratio:fit==='width'?w:Math.min(w,h*ratio);const width=natural*clamp(Number(zoom)||1,.8,1.8),height=width/ratio;return {width,height,pan:width>w+.5||height>h+.5}}
window.AdaptivePDF={readerGeometry,fitPage,textMetrics,screenSize,inkBounds,cropRect,analyzeText,hasComplexGraphics,safeSettings,anchorIndex};
})();