/* Optional Rust/WASM accelerator. Never blocks document opening. */
'use strict';
(()=>{
 const URL_WASM='paper-physics.wasm?v=20261210-rust-v27';
 let exports=null,pending=null,state='not-loaded';
 async function prepare(){
 if(exports)return true;if(pending)return pending;
 state='loading';pending=(async()=>{try{
 const response=await fetch(URL_WASM);if(!response.ok)throw Error('WASM no publicado');
 const bytes=await response.arrayBuffer(),result=await WebAssembly.instantiate(bytes,{});
 const x=result.instance.exports;if(x.engine_version()!==1||!x.memory)throw Error('ABI no compatible');
 exports=x;state='ready';return true;
 }catch(e){state='unavailable';console.info('Rust opcional:',e.message);return false}finally{pending=null}})();return pending;
 }
 function create(grid){
 const x=exports;if(!x)return null;
 const handle=x.workspace_new(grid.count,grid.indices.length);if(!handle)throw Error('No se pudo reservar WASM');
 try{
 new Float32Array(x.memory.buffer,x.xy_ptr(handle),grid.xy.length).set(grid.xy);
 new Uint16Array(x.memory.buffer,x.input_ptr(handle),grid.indices.length).set(grid.indices);
 }catch(e){x.workspace_free(handle);throw e}
 let closed=false;
 return {frame(q,pose,t){
 if(closed)throw Error('WASM cerrado');
 const reference=q.grip?q.tx*q.grip.x+q.ty*q.grip.y:(q.v0+q.v1)*.5;
 const spread=Math.max(1,q.v1-q.v0),taper=q.dir===1?Math.min(.24,Math.abs(q.tilt)*.27)*Math.sin(Math.PI*t):0;
 const count=x.frame(handle,q.w,q.h,q.nx,q.ny,q.tx,q.ty,pose.fold,pose.radius,pose.bend,reference,spread,taper);
 if(count<0)throw Error('Geometría WASM inválida');
 const vertices=x.vertices(handle),buffer=x.memory.buffer;
 return {count,vertices,positions:new Float32Array(buffer,x.pos_ptr(handle),vertices*4),uv:new Float32Array(buffer,x.uv_ptr(handle),vertices*2),indices:new Uint16Array(buffer,x.output_ptr(handle),count)};
 },end(){if(!closed){closed=true;x.workspace_free(handle)}}};
 }
 window.PaperRust={prepare,create,ready:()=>!!exports,status:()=>state};
})();
