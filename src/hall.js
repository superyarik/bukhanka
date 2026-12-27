/** Draw the evaluated Blender test hall in one batch. The surface height,
 * kerbs, typography, reflectors and lights come from the same scene as the wheels. */
import * as T from 'three';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
import {V,archive,clamp} from './asset.js';

const vertex=`
attribute vec3 panel;
varying vec3 P,S,N;varying vec3 kind;
void main(){
  P=position;
  N=normal;
  kind=panel;
  vec4 q=modelMatrix*vec4(position,1.);
  S=q.xyz;
  gl_Position=projectionMatrix*viewMatrix*q;
}`;
const fragment=`
varying vec3 P,S,N,kind;
uniform sampler2D stamp;
uniform vec3 eye;
uniform vec4 palette[14];
uniform vec3 light;
uniform float night;
float sat(float v){return clamp(v,0.,1.);}
float hash(vec2 p){
  vec3 t=fract(vec3(p.xyx)*vec3(.1437,.1841,.1511));
  t+=dot(t,t.yzx+31.325);
  return fract((t.x+t.y)*t.z);
}
float noise(vec2 p){
  vec2 k=floor(p),a=fract(p);a=a*a*(3.-2.*a);
  return mix(mix(hash(k),hash(k+vec2(1.,0.)),a.x),
    mix(hash(k+vec2(0.,1.)),hash(k+vec2(1.)),a.x),a.y);
}
float pulse(float d,float s){return exp(-abs(d)*s);}
float strip(float y){return abs(mod(y,4.2)-2.1);}
vec3 bounce(vec3 p,vec3 n,vec3 view,float grain){
  vec3 r=reflect(-view,n);
  r.xy+=vec2(.009,.015)*(grain-.5);
  float side=(sign(r.x)*6.43-p.x)/(r.x+1e-5);
  float farZ=(sign(r.y)*22.53-p.y)/(r.y+1e-5);
  float roof=r.z<.002?10000.:(5.28-p.z)/r.z;
  float span=max(.0,min(min(side,farZ),roof));
  vec3 hit=p+r*span;
  float blur=1./(1.+.037*span);
  vec3 warm=vec3(1.,.51,.19),cool=vec3(.54,.818,1.);
  vec3 c=vec3(.044,.075,.09);
  if(side<roof&&side<farZ){
    float m=strip(hit.y);
    float h=1.-smoothstep(1.59,2.52,abs(hit.z-2.71));
    c+=mix(cool,warm,pow(max(.0,.5+.5*cos(.373999*(hit.y+21.))),7.))*h*(.789*pulse(m,3.8*blur)+.231*pulse(m,1.31*blur));
    c+=vec3(.021,.291,.432)*pulse(hit.z-.245,6.37*blur);
  }else if(roof<farZ){
    float m=strip(hit.y);
    c+=cool*(.843*pulse(m,4.*blur)+.515*pulse(m,1.667*blur))*(1.-smoothstep(1.97,2.81,abs(abs(hit.x)-2.88)));
  }else c+=cool*pulse(abs(hit.x)-4.,4.7*blur);
  return c*blur;
}
void main(){
  int id=int(kind.x+.5),mask=int(kind.y+.5);
  if((mask==5&&eye.z>5.06)||(mask==1&&eye.x>5.4)||(mask==2&&eye.x< -5.4)||(mask==3&&eye.y>22.34)||(mask==4&&eye.y< -22.34))discard;
  vec4 mat=palette[id];
  float e=mat.w;
  vec3 ink=mat.rgb;
  vec3 eyeV=eye-P,dir=normalize(eyeV);
  vec3 normal0=normalize(N);
  if(dot(normal0,dir)<0.)normal0=-normal0;
  float reach=length(eyeV);
  vec3 color=vec3(0.);
  if(id<=2) {
    vec2 p=P.xy;
    float aa=1.-smoothstep(.006,.048,max(fwidth(p.x),fwidth(p.y)));
    float grain=mix(.5,noise(p*156.),aa)*.427+noise(p*6.73)*.19+noise(p*1.83)*.383;
    float flicker=noise(p*vec2(22.,7.14))-.5;
    float overhead=.5+.5*cos((p.y+21.)*1.4959965);
    float stripe=smoothstep(.601,1.,overhead)*.59+.411*overhead;
    float diffuse=.518+.5*stripe;
    float grazing=.087+pow(1.-sat(dot(dir,normal0)),3.);
    vec3 n=normalize(normal0+vec3((grain-.5)*.047,flicker*.017,0.));
    vec3 refl=bounce(P,n,dir,grain);
    color=ink*vec3(.884,1.07,1.181)*diffuse*(.827+.453*grain);
    color+=(id==0?1.:.16)*refl*(.72+grain)*(.25+.86*grazing);
    // Faint impressions in the two wheel tracks. Cones cast short contact shadows.
    float row=1.58*sin((12.-p.y)*.261799388);
    vec2 track=vec2(abs(p.x-row),p.y);
    float shade=pulse(track.x-.742,13.3)*(.12+.15*grain);
    float ymark=3.*floor(p.y/3.+.5);
    float xmark=1.58*sin((12.-ymark)*.261799388);
    vec2 marker=vec2(abs(p.x-xmark)-2.081,p.y-ymark);
    float cone=step(-18.1,ymark)*step(ymark,18.1);
    shade+=cone*(.637*exp(-dot(marker,marker)*17.)+.297*exp(-dot(marker,marker)*4.114));
    shade+=.38*smoothstep(4.96,5.57,abs(p.x));
    color*=1.-sat(shade);
    // Soft shadow from the current vehicle pose.
    vec2 r=vec2(S.x,-S.z-1.169),uv=.5+r*vec2(-.125,.125);
    vec2 g=texture2D(stamp,clamp(uv,.001,.999)).rg;
    g*=step(max(abs(uv.x-.5),abs(uv.y-.5)),.499);
    vec2 foot=(abs(r)-vec2(.7325,1.15))*vec2(6.6,4.3);
    vec2 body=r*vec2(.922,.51);
    float contact=.324*exp(-dot(body,body))+.474*exp(-dot(foot,foot)*1.37);
    color*=1.-clamp(g.r*.756+g.g*.746+contact,.0,.947);
    vec2 lamp=vec2((abs(r.x)-.615)*1.34,(r.y+4.18)*.431);
    color+=light.x*vec3(.89,.625,.36)*exp(-dot(lamp,lamp))*(1.-smoothstep(-2.41,-1.856,r.y))*(.504+.609*grain);
    vec2 tail=vec2((abs(r.x)-.783)*3.,(r.y-2.55)*1.37);
    color+=vec3(.9,.011,.002)*light.y*exp(-dot(tail,tail))*(.387+.58*grain);
  }else{
    vec3 l=normalize(vec3(.35,.174,.902));
    vec3 n=normal0;
    if(id==6||id==8||id==7)n=normalize(cross(dFdx(P),dFdy(P)));
    float punch=max(0.,dot(n,l));
    float edge=pow(1.-sat(dot(dir,n)),3.);
    float band=1.-smoothstep(0.,1.48,strip(P.y));
    color=ink*(.481+.772*punch+.481*band)*vec3(.866,.971,1.18);
    if(id==4||id==5){
      color=ink*(.5+.87*punch+.32*n.z)+vec3(.343)*pow(max(0.,dot(reflect(-l,n),dir)),15.);
      color*=smoothstep(-.073,.117,P.z+.17);
    }
    color+=edge*vec3(.127,.151,.172);
    if(e>0.)color+=ink*e;
  }
  color*=mix(1.,.555,night);
  float haze=smoothstep(9.,42.,reach);
  color=mix(color,vec3(.079,.141,.201),.253*haze);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export async function makeHall(studio) {
    const bytes=await archive('lap');
    await MeshoptDecoder.ready;
    const end=4+new DataView(bytes.buffer).getUint32(0,true);
    const data=JSON.parse(new TextDecoder().decode(bytes.subarray(4,end)));
    const [nv,ni,q,ix]=data.sizes;
    if(bytes.length!==end+q+ix||data.palette.length!==14)throw Error('Incomplete stage');
    const blob=new Uint8Array(nv*12),indices=new Uint32Array(ni);
    MeshoptDecoder.decodeVertexBuffer(blob,nv,12,bytes.subarray(end,end+q));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer),ni,4,bytes.subarray(end+q));
    const raw=new Int16Array(blob.buffer),signed=new Int8Array(blob.buffer);
    const scale=data.scale||[4000,1250,4000];
    const pos=new Float32Array(nv*3),nor=new Int8Array(nv*3),kinds=new Uint8Array(nv*3);
    for(let i=0;i<nv;i++)for(let j=0;j<3;j++){
        pos[3*i+j]=raw[6*i+j]/scale[j];
        nor[3*i+j]=signed[12*i+6+j];
        kinds[3*i+j]=blob[12*i+9+j];
    }
    const geo=new T.BufferGeometry();
    geo.setIndex(new T.BufferAttribute(indices,1));
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('normal',new T.BufferAttribute(nor,3,true));
    geo.setAttribute('panel',new T.BufferAttribute(kinds,3));
    const uniforms={stamp:studio.ground.u.stamp,eye:{value:V()},light:{value:V()},night:{value:0},
        palette:{value:data.palette.map(m=>new T.Vector4(...m.rgb,m.flux))}};
    const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment});
    const mesh=new T.Mesh(geo,mat);
    mesh.name='Испытательная полоса';
    mesh.visible=false;mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;
    studio.scene.add(mesh);
    const inverse=new T.Matrix4();
    function draw(s,camera) {
        mesh.matrix.copy(s.lap.environment);
        mesh.matrixWorldNeedsUpdate=true;
        inverse.copy(mesh.matrix).invert();
        uniforms.eye.value.copy(camera.position).applyMatrix4(inverse);
        uniforms.light.value.set(s.Lamps,Math.max(s.Brake,.155*s.Markers),s.Reverse);
        uniforms.night.value=+s.dark;
        return (.5+.5*Math.cos((s.lap.seat.y+21.)*1.4959965));
    }
    return {mesh,draw,data};
}

