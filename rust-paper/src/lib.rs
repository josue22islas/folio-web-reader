//! Real Paper Physics: shared half-plane clipping + paper deformation.
//! No dependencies. All working buffers allocated once per turn.
use std::collections::HashMap;
use std::f64::consts::PI;
const SAMPLES: usize = 96;
#[repr(C)]
pub struct Workspace {
    xy: Vec<f32>, input: Vec<u16>, pos: Vec<f32>, uv: Vec<f32>, output: Vec<u16>,
    dist: Vec<f64>, edges: HashMap<(u16,u16),u16>, profile: [[f64;3]; SAMPLES+1],
    vertices: usize, count: usize,
}
fn profile_table()->[[f64;3]; SAMPLES+1] {
    let mut rows=[[0.;3]; SAMPLES+1]; let step=PI/SAMPLES as f64;
    let angle=|a:f64| a+0.30*(2.*a).sin();
    for i in 1..=SAMPLES {
        let a=(i-1) as f64*step; let b=i as f64*step; let m=(a+b)/2.;
        rows[i]=[rows[i-1][0]+step/6.*(angle(a).cos()+4.*angle(m).cos()+angle(b).cos()),
            rows[i-1][1]+step/6.*(angle(a).sin()+4.*angle(m).sin()+angle(b).sin()),angle(b)];
    }
    rows[SAMPLES][0]=0.; rows
}
fn profile(rows:&[[f64;3];SAMPLES+1],a:f64,bend:f64)->[f64;3] {
    let a=a.clamp(0.,PI); let bend=bend.clamp(0.,1.);
    let simple=[a.sin(),1.-a.cos(),a];
    let x=a/PI*SAMPLES as f64; let i=(x.floor() as usize).min(SAMPLES-1); let f=x-i as f64;
    std::array::from_fn(|k|simple[k]+(rows[i][k]+(rows[i+1][k]-rows[i][k])*f-simple[k])*bend)
}
fn map(rows:&[[f64;3];SAMPLES+1],u:f64,fold:f64,r:f64,bend:f64)->[f64;3] {
    if u<=fold { return [u,0.,0.]; }
    let d=u-fold;
    if d<PI*r { let p=profile(rows,d/r,bend); [fold+r*p[0],r*p[1],p[2]] }
    else { [fold-(d-PI*r),r*profile(rows,PI,bend)[1],PI] }
}
impl Workspace {
    fn new(n:usize,k:usize)->Option<Self> {
        if n==0||k==0||k%3!=0||n>65535||k>65535*3{return None}
        let cap=n+(k/3)*2;if cap>65535{return None}
        Some(Self{xy:vec![0.;n*2],input:vec![0;k],pos:vec![0.;cap*4],uv:vec![0.;cap*2],
        output:vec![0;k*2],dist:vec![0.;n],edges:HashMap::with_capacity(n),profile:profile_table(),vertices:n,count:0})
    }
    fn intersection(&mut self,a:u16,b:u16,w:f64,h:f64)->u16 {
        let (i,j)=(a as usize,b as usize);
        if self.dist[i].abs()<1e-10{return a} if self.dist[j].abs()<1e-10{return b}
        let key=(a.min(b),a.max(b));if let Some(&v)=self.edges.get(&key){return v}
        let f=self.dist[i]/(self.dist[i]-self.dist[j]);
        let x=self.xy[i*2] as f64+(self.xy[j*2] as f64-self.xy[i*2] as f64)*f;
        let y=self.xy[i*2+1] as f64+(self.xy[j*2+1] as f64-self.xy[i*2+1] as f64)*f;
        let v=self.vertices;self.vertices+=1;
        self.pos[v*4..v*4+4].copy_from_slice(&[x as f32,y as f32,0.,0.]);
        self.uv[v*2..v*2+2].copy_from_slice(&[(x/w) as f32,(y/h) as f32]);
        self.edges.insert(key,v as u16);v as u16
    }
    fn frame(&mut self,w:f64,h:f64,nx:f64,ny:f64,tx:f64,ty:f64,fold:f64,radius:f64,bend:f64,reference:f64,spread:f64,taper:f64)->bool{
        if ![w,h,nx,ny,tx,ty,fold,radius,bend,reference,spread,taper].iter().all(|v|v.is_finite())||w<=0.||h<=0.||radius<=0.||spread<=0.||taper.abs()>=1.{return false}
        let n=self.dist.len();if self.input.iter().any(|&i|i as usize>=n){return false}
        self.vertices=n;self.count=0;self.edges.clear();
        // CPU keeps the same mathematical curve as the JavaScript reference.
        for i in 0..n {
            let x=self.xy[2*i] as f64;let y=self.xy[2*i+1] as f64;
            let u=nx*x+ny*y;let v=tx*x+ty*y;self.dist[i]=u-fold;
            let local=radius*(1.+taper*((v-reference)/spread).clamp(-1.,1.));
            let p=map(&self.profile,u,fold,local,bend);
            self.pos[4*i..4*i+4].copy_from_slice(&[(nx*p[0]+tx*v) as f32,(ny*p[0]+ty*v) as f32,p[1] as f32,p[2] as f32]);
            self.uv[2*i..2*i+2].copy_from_slice(&[(x/w) as f32,(y/h) as f32]);
        }
        for k in (0..self.input.len()).step_by(3) {
            let tri=[self.input[k],self.input[k+1],self.input[k+2]];
            let d=tri.map(|i|self.dist[i as usize]);
            if d.iter().all(|v|*v<=0.){continue}
            if d.iter().all(|v|*v>=0.){self.output[self.count..self.count+3].copy_from_slice(&tri);self.count+=3;continue}
            let mut poly=[0u16;4];let mut len=0;let mut prev=tri[2];
            for next in tri{
                if (self.dist[prev as usize]>0.)!=(self.dist[next as usize]>0.){
                    let p=self.intersection(prev,next,w,h);
                    if len==0||poly[len-1]!=p{poly[len]=p;len+=1}
                }
                if self.dist[next as usize]>0.&&(len==0||poly[len-1]!=next){poly[len]=next;len+=1}
                prev=next;
            }
            if len>1&&poly[0]==poly[len-1]{len-=1}
            for j in 1..len.saturating_sub(1){self.output[self.count..self.count+3].copy_from_slice(&[poly[0],poly[j],poly[j+1]]);self.count+=3}
        }
        true
    }
}
#[no_mangle] pub extern "C" fn engine_version()->u32{1}
#[no_mangle] pub extern "C" fn workspace_new(n:u32,k:u32)->*mut Workspace{Workspace::new(n as usize,k as usize).map(|v|Box::into_raw(Box::new(v))).unwrap_or(std::ptr::null_mut())}
#[no_mangle] pub unsafe extern "C" fn workspace_free(p:*mut Workspace){if !p.is_null(){drop(Box::from_raw(p))}}
#[no_mangle] pub unsafe extern "C" fn xy_ptr(p:*mut Workspace)->*mut f32{(*p).xy.as_mut_ptr()}
#[no_mangle] pub unsafe extern "C" fn input_ptr(p:*mut Workspace)->*mut u16{(*p).input.as_mut_ptr()}
#[no_mangle] pub unsafe extern "C" fn pos_ptr(p:*mut Workspace)->*mut f32{(*p).pos.as_mut_ptr()}
#[no_mangle] pub unsafe extern "C" fn uv_ptr(p:*mut Workspace)->*mut f32{(*p).uv.as_mut_ptr()}
#[no_mangle] pub unsafe extern "C" fn output_ptr(p:*mut Workspace)->*mut u16{(*p).output.as_mut_ptr()}
#[no_mangle] pub unsafe extern "C" fn vertices(p:*mut Workspace)->u32{(*p).vertices as u32}
#[no_mangle] pub unsafe extern "C" fn frame(p:*mut Workspace,w:f64,h:f64,nx:f64,ny:f64,tx:f64,ty:f64,fold:f64,radius:f64,bend:f64,reference:f64,spread:f64,taper:f64)->i32{
    let x=&mut *p;if x.frame(w,h,nx,ny,tx,ty,fold,radius,bend,reference,spread,taper){x.count as i32}else{-1}
}
#[cfg(test)] mod tests{
 use super::*;
 #[test] fn plane_and_hinge(){let mut s=Workspace::new(4,6).unwrap();s.xy.copy_from_slice(&[0.,0.,100.,0.,0.,100.,100.,100.]);s.input.copy_from_slice(&[0,2,1,1,2,3]);
 for fold in [-1.,0.,25.,50.,75.,100.,101.]{
 assert!(s.frame(100.,100.,1.,0.,0.,1.,fold,20.,0.65,50.,100.,0.1));
 assert!(s.count<=12);assert!(s.output[..s.count].iter().all(|&i|(i as usize)<s.vertices));
 if fold>=100.{assert_eq!(s.count,0)}if fold<0.{assert_eq!(s.count,6)}
 for i in 4..s.vertices{assert!((s.pos[4*i] as f64-fold).abs()<1e-5);assert_eq!(s.pos[4*i+2],0.);}
 }}
 #[test] fn invalid_input(){assert!(Workspace::new(65535,6).is_none());}
}
