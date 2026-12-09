/* Mi biblioteca — experimental continuous GPU page mesh. No network dependencies. */
'use strict';
(()=>{
 const VERT='attribute vec4 aPos;attribute vec2 aUV;uniform vec2 uSize;uniform float uDepth;varying vec2 vUV;varying float vAngle;varying float vLift;void main(){gl_Position=vec4(aPos.x/uSize.x*2.0-1.0,1.0-aPos.y/uSize.y*2.0,-clamp(aPos.z/uDepth,0.0,0.95),1.0);vUV=aUV;vAngle=aPos.w;vLift=aPos.z/uDepth;}';
 const FRAG='precision mediump float;uniform sampler2D uPage;uniform vec3 uPaper;uniform float uShadows;varying vec2 vUV;varying float vAngle;varying float vLift;void main(){vec3 tex=texture2D(uPage,vUV).rgb;float rear=smoothstep(1.26,1.88,vAngle);vec3 col=mix(tex,uPaper,rear*0.94);float highlight=pow(max(0.0,sin(vAngle*2.0)),2.0)*0.10*(1.0-rear);float shade=sin(vAngle)*(0.11+0.10*clamp(vLift*3.0,0.0,1.0))*(1.0-0.65*rear);col=mix(col,vec3(1.0),highlight*uShadows);col*=1.0-shade*uShadows;gl_FragColor=vec4(col,1.0);}';
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function gridAxis(length,n,grip){
   const values=Array.from({length:n+1},(_,i)=>length*i/n);
   if(Number.isFinite(grip)&&grip>1e-6&&grip<length-1e-6){
     const i=clamp(Math.round(grip/length*n),1,n-1);
     values[i]=grip;
   }
   return values;
 }
 function createGrid(w,h,nx,ny,grip){
   const xs=gridAxis(w,nx,grip?.x),ys=gridAxis(h,ny,grip?.y),count=(nx+1)*(ny+1);
   const uv=new Float32Array(count*2),xy=new Float32Array(count*2),positions=new Float32Array(count*4),indices=new Uint16Array(nx*ny*6);
   let k=0;for(const y of ys)for(const x of xs){xy[k]=x;uv[k++]=x/w;xy[k]=y;uv[k++]=y/h}
   k=0;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;indices[k++]=a;indices[k++]=c;indices[k++]=b;indices[k++]=b;indices[k++]=c;indices[k++]=d}
   return {xy,uv,positions,indices,count,nx,ny};
 }
 // Orthographic projection deliberately keeps the material point at the finger in screen space.
 // A small radius taper along the fold approximates conical flexion, with zero change at the grip.
 function deform(grid,q,pose,t,map){
   const {nx,ny,tx,ty,w,h}=q,{fold,radius,bend}=pose;
   const reference=q.grip?tx*q.grip.x+ty*q.grip.y:(q.v0+q.v1)*.5;
   const spread=Math.max(1,q.v1-q.v0),taper=q.dir===1?Math.min(.24,Math.abs(q.tilt)*.27)*Math.sin(Math.PI*t):0;
   const out=grid.positions;
   for(let i=0,j=0;i<grid.xy.length;i+=2,j+=4){
     const x=grid.xy[i],y=grid.xy[i+1],u=nx*x+ny*y,v=tx*x+ty*y;
     const localRadius=radius*(1+taper*clamp((v-reference)/spread,-1,1));
     const p=map(u,fold,localRadius,bend);
     out[j]=nx*p.u+tx*v;out[j+1]=ny*p.u+ty*v;out[j+2]=p.z;out[j+3]=p.angle;
   }
   return out;
 }
 function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(msg)}return s}
 function createRenderer(){
   const canvas=document.createElement('canvas');canvas.className='paper-webgl';canvas.setAttribute('aria-hidden','true');
   const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
   if(!gl)throw Error('WebGL no disponible');
   let lost=false,grid=null,quality=1,avg=0,prev=0;
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
   canvas.addEventListener('webglcontextrestored',()=>{lost=true});
   const vs=shader(gl,gl.VERTEX_SHADER,VERT),fs=shader(gl,gl.FRAGMENT_SHADER,FRAG),program=gl.createProgram();
   gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   const pos=gl.createBuffer(),uv=gl.createBuffer(),idx=gl.createBuffer(),tex=gl.createTexture(),locations={};
   for(const n of ['uSize','uDepth','uPage','uPaper','uShadows'])locations[n]=gl.getUniformLocation(program,n);
   const aPos=gl.getAttribLocation(program,'aPos'),aUV=gl.getAttribLocation(program,'aUV');
   gl.useProgram(program);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
   gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   function usable(){return !lost&&!gl.isContextLost()}
   function begin(q,snapshot){
     if(!usable())return false;
     const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
     if(snapshot.canvas.width>max||snapshot.canvas.height>max)return false;
     const dpr=Math.min(window.devicePixelRatio||1,1.5,2048/Math.max(q.w,q.h),max/Math.max(q.w,q.h));
     canvas.width=Math.max(1,Math.round(q.w*dpr));canvas.height=Math.max(1,Math.round(q.h*dpr));
     const levels=[[24,40],[40,60],[64,96]],n=levels[quality];
     grid=createGrid(q.w,q.h,n[0],n[1],q.grip);
     gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height);
     gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,snapshot.canvas);
     gl.bindBuffer(gl.ARRAY_BUFFER,uv);gl.bufferData(gl.ARRAY_BUFFER,grid.uv,gl.STATIC_DRAW);
     gl.enableVertexAttribArray(aUV);gl.vertexAttribPointer(aUV,2,gl.FLOAT,false,0,0);
     gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferData(gl.ARRAY_BUFFER,grid.positions.byteLength,gl.DYNAMIC_DRAW);
     gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,4,gl.FLOAT,false,0,0);
     gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,grid.indices,gl.STATIC_DRAW);
     gl.uniform2f(locations.uSize,q.w,q.h);gl.uniform1f(locations.uDepth,Math.max(q.w,q.h));gl.uniform1i(locations.uPage,0);
     gl.uniform3fv(locations.uPaper,snapshot.paper);
     prev=0;avg=0;
     return gl.getError()===gl.NO_ERROR;
   }
   function paint(q,pose,t,map,shadows){
     if(!usable()||!grid)return false;
     const now=performance.now();if(prev){const dt=now-prev;if(dt>=5&&dt<=60)avg=avg?avg*.9+dt*.1:dt}prev=now;
     deform(grid,q,pose,t,map);gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,grid.positions);
     gl.uniform1f(locations.uShadows,shadows?1:0);
     gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     gl.drawElements(gl.TRIANGLES,grid.indices.length,gl.UNSIGNED_SHORT,0);return usable();
   }
   function end(){if(avg>23)quality=Math.max(0,quality-1);else if(avg>0&&avg<15)quality=Math.min(2,quality+1);grid=null;prev=0;canvas.remove()}
   return {canvas,begin,paint,end,usable};
 }
 // Exported for deterministic geometry tests as well as the application.
 window.PaperMesh={createRenderer,createGrid,deform};
})();