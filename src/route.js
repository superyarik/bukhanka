/**
 * Moving road. The car stays in rig space, with the ground, lamps, guard rail,
 * mountains, trees and weather evaluated in the camera-relative road coordinates.
 * The noise and tree atlases also ship with the project's playable Godot yard.
 */
import * as T from 'three';
import {V,clamp,tau} from './asset.js';
import {trailSurface,trailLight,reflection,roosterTail} from './trail.js';
import {town,cityPaving,cityLight} from './city.js';
import {west,sunXZ} from './street_light.js';
const vertexCommon=`
uniform vec4 road;
uniform vec4 sky;
uniform float urban;
float verge(float x){return smoothstep(4.12,18.,abs(x-1.785));}
float height(float x,float z){
    if(urban>.5)return -.018;
    float rock=.723*sin(x*.124+z*.089)+.51*sin(.247*x-.11*z)+.115*sin(.42*x+z*.259);
    float side=smoothstep(4.11,7.396,abs(x-1.785));
    return -.018+verge(x)*(.739+rock+smoothstep(8.,74.,abs(x))*(4.68+2.07*sin(z*.0379-x*.067))) - side*.246;
}
vec3 drive(vec3 world){
    float t=road.z,co=cos(t),si=sin(t);
    vec3 loc=vec3(world.x-road.y,world.y,world.z-road.x);
    loc.x+=mix(.00144,.00041,urban)*loc.z*loc.z*sin(road.x*.0171+.00274*loc.z);
    loc.xz=mat2(co,si,-si,co)*loc.xz;
    return loc;
}
vec3 loopAt(vec3 p){
    p.z=mod(p.z-road.x+192.,384.)+road.x-192.;
    p.y+=height(p.x,p.z);
    return p;
}
`;
const common=`
${west}
uniform float urban;
uniform vec4 road;
uniform vec4 sky;
uniform vec3 sun;
uniform sampler2D gravel;
uniform vec4 lamp;
float sat(float v){return clamp(v,0.,1.);}
float sq(float x){return x*x;}
vec3 fogColor(vec3 ray){
    vec3 warm=vec3(1.,.693,.374);
    vec3 blue=vec3(.453,.676,.804);
    float sunward=pow(sat(dot(normalize(ray),sun)),3.45);
    vec3 day=mix(blue,warm,.188+sunward*.732);
    day=mix(day,vec3(.864,.541,.287)+warm*sunward*.553,sky.w*.579);
    day=mix(day,vec3(.328,.444,.496),sky.y);
    day=mix(day,vec3(.719,.824,.892),sky.z);
    return mix(day,vec3(.012,.024,.044)+sunward*vec3(.118,.089,.057),sky.x);
}
vec3 aerial(vec3 col,vec3 loc) {
    vec3 eyeRay=loc-cameraPosition;
    float depth=max(length(eyeRay)-3.,0.);
    float d=depth*(.00631+sky.y*.00903+sky.z*.0113);
    return mix(col,fogColor(eyeRay),max(1.-exp(-d*(.464+.743*d)),smoothstep(118.,185.,depth)));
}
float lightPool(vec3 p){
    float a=abs(p.x)-.645;
    float ahead=smoothstep(.651,3.8,p.z)*(1.-smoothstep(14.,42.,p.z));
    float z=max(p.z,.02);
    return lamp.x*ahead*exp(-sq(a/(.62+z*.194))-sq((p.y-.27)/(.87+z*.011)))*(1.-smoothstep(1.02,1.35,p.y))*mix(.213,1.75,sky.x);
}
vec3 applyHeadlamp(vec3 rgb,vec3 p){
    return rgb+lightPool(p)*vec3(.562,.438,.263)*(.212+rgb);
}
`;
const finish=`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;
const skyCode=common+`
varying vec3 dir;
float cloud(vec2 q){
    float p=texture2D(gravel,q).g*.59;
    p+=texture2D(gravel,q*2.381-.178).g*.241;
    return p+texture2D(gravel,q*6.782).g*.169;
}
void main() {
    vec3 d=normalize(dir);
    float h=max(.011,d.y);
    float v=max(dot(d,sun),0.);
    vec3 horizon=fogColor(d);
    vec3 high=mix(vec3(.066,.239,.417),vec3(.136,.191,.259),max(sky.y,sky.z));
    high=mix(high,vec3(.001,.002,.006),sky.x);
    vec3 bg=mix(horizon,high,1.-exp(-h*(4.32-sky.w*2.568)));
    vec2 p=d.xz/(.12+h)*.218+vec2(.132+road.w*.00076,.331);
    float c=cloud(p*vec2(.346,1.12));
    float w=smoothstep(.459-.137*sky.y-.046*sky.z,.591,c);
    vec3 lit=mix(vec3(1.76,1.701,1.449),vec3(.381,.403,.424),smoothstep(.415,.628,c));
    lit=mix(lit,vec3(.012,.013,.021),sky.x);
    bg=mix(bg,lit*(1.-.674*sky.y),w*.74*smoothstep(.006,.203,h));
    float glow=pow(v,31.)*.468+pow(v,479.)*.893+smoothstep(.99984,.999924,v)*24.;
    bg+=glow*mix(vec3(1.,.597,.33),vec3(.132,.157,.216),sky.x)*(1.-w*.84)*(1.-.94*sky.y-.557*sky.z);
    // Two distant ridges follow the horizontal direction, without a panoramic seam.
    vec2 p0=normalize(d.xz+.00001)*.699;
    for(int i=1;i<=2;i++){
        vec2 r=p0+vec2(.36*float(i),.371);
        float mass=cloud(r*.326)-.5;
        float cap=.271-float(i)*.074+mass*.691+.391*(cloud(r*1.163)-.5)+.154*(cloud(r*3.86)-.5);
        cap=max(.032,cap);
        vec3 ridge=mix(vec3(.036,.074,.096),horizon,.814-.234*float(i)+sky.y*.17);
        float snow=smoothstep(.1,.294,d.y+.118*mass+.08*sky.z);
        ridge=mix(ridge,vec3(.986,.938,.801),snow*(1.-sky.x)*.791);
        ridge*=1.-.637*sky.x;
        ridge=mix(horizon,ridge,smoothstep(.007,.085,d.y));
        bg=mix(bg,ridge,1.-smoothstep(cap,cap+.0018,d.y));
    }
    gl_FragColor=vec4(bg,1.);
`+finish+'}';
const groundCode=common+`
varying vec3 loc;
varying vec3 base;
uniform vec3 occlusion;
uniform sampler2D imprint;
uniform sampler2D vanMirror;
uniform vec2 screenPixels;
float stripe(float v,float w) {
    float fw=max(.0004,min(.31,fwidth(v)))*.773;
    return 1.-smoothstep(w-fw,w+fw,abs(v));
}
void main(){
    vec2 p=base.xz;
    vec3 stones=texture2D(gravel,p*.274).rgb;
    vec3 noise=texture2D(gravel,vec2(p.y,-p.x)*.608+.325).rgb;
    vec3 patches=texture2D(gravel,p*.0494).rgb;
    vec3 landscape=texture2D(gravel,p*.0138).rgb;
    float grain=stones.r-.5+(noise.r-.5)*.443;
    float field=.31*(noise.g-.5)+.94*(patches.g-.5)+.788*(landscape.g-.5);
    float rough=.297*(stones.g-.5)+.912*(noise.g-.5)+.073*grain;
    float lane=p.x-1.785;
    float tire=1.-smoothstep(.142,.347,abs(abs(abs(lane)-1.785)-.7325)+field*.11);
    float edge=abs(lane)+rough*.23+field*.096;
    float boundary=smoothstep(3.811,3.96,edge);
    float farEdge=smoothstep(4.382,6.373,edge+rough*2.115);
    vec3 sand=vec3(.304,.227,.157)+vec3(.188,.137,.085)*(grain+field)+.192*rough;
    vec3 grass=mix(vec3(.058,.136,.047),vec3(.325,.28,.105),.448+field*.93)+.084*rough+.184*grain;
    vec3 verge=mix(sand,grass,farEdge)*(.838+.742*field);
    float cracks=smoothstep(.317,.786,stones.b);
    vec3 asphalt=vec3(.088,.09,.093)+.071*field+.178*grain;
    asphalt*=1.-.102*tire-.237*cracks;
    float break0=1.-smoothstep(.312,.333,abs(fract(p.y/7.722+.000378*grain)-.5));
    float line=max(stripe(lane,.063)*break0,stripe(abs(lane)-3.487,.073));
    vec3 marking=mix(vec3(.961,.665,.136),vec3(.87,.833,.756),step(1.,abs(lane)));
    asphalt=mix(asphalt,marking,line*sat(.89+.41*grain+.21*field-.306*cracks));
    vec3 albedo=mix(asphalt,verge,boundary);
    float wet=sky.y*sat(.634+1.795*field-.112*tire+.391*rough);
    float dust=sat(.741+.819*field+.325*grain+boundary*.338-.68*tire);
    albedo=mix(albedo,vec3(.911,.957,.987)+.224*grain,sky.z*dust);
    ${trailSurface}
    ${cityPaving}
    float d=distance(loc.xz,cameraPosition.xz);
    float thick=smoothstep(.1,2.5,d);
    float shadow=smoothstep(.39,.614,texture2D(gravel,vec2(p.y*.039+p.x*.018,p.x*.075)).g);
    float day=(1.-.269*shadow)*(1.-.52*sky.y);
    vec3 rgb=max(albedo,.002)*mix(vec3(1.184,1.057,.931)*day,vec3(.112,.154,.228),sky.x);
    vec3 eye=normalize(loc-cameraPosition);
    float ripple=rough*.096+field*.172;
    vec3 reflected=reflect(eye,normalize(vec3(grain*.152,1.,ripple)));
    float fresnel=pow(1.-sat(-eye.y),4.);
    float glint=pow(sat(dot(reflected,sun)),98.);
    rgb+=fresnel*(.146+.542*wet)*glint*vec3(1.937,1.489,.856)*(1.-.88*sky.x);
    rgb=mix(rgb,fogColor(reflected)*.713,wet*(.142+fresnel*.697)*thick*(1.-sky.w));
    ${trailLight}
    ${cityLight}
    rgb=applyHeadlamp(rgb,loc);
    rgb+=lamp.y*vec3(.227,.004,.001)*exp(-sq((abs(loc.x)-.746)*2.)-sq((loc.z+4.41)*.763))*(.281+sky.x);
    vec2 xy=vec2(loc.x,-loc.z-1.169);
    vec2 sh=texture2D(imprint,.5+xy*vec2(-.125,.125)).rg;
    float ambient=sat(1.-occlusion.x*(.957*sh.r+.764*sh.g+.337*exp(-sq(xy.x*.748)-sq(xy.y*.493))));
    rgb*=mix(vec3(.033,.04,.05),vec3(1.),max(ambient,pool*.261));
    gl_FragColor=vec4(aerial(rgb,loc),1.);
`+finish+'}';
const surfaceCode=common+`
uniform sampler2D spruceA;
uniform sampler2D spruceB;
varying vec3 loc;
varying vec2 tex;
varying vec3 tint;
varying float kind;
varying float diffuse;
varying float reveal;
void main(){
    if(reveal<.999&&reveal<=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
    vec3 col=tint;
    if(kind>-.1&&kind<1.6){
        vec4 branch=kind>.5?texture2D(spruceB,tex):texture2D(spruceA,tex);
        if(branch.a<.379)discard;
        col*=branch.rgb*(.54+.599*tex.y);
        float frost=smoothstep(.037,.331,col.g)*(.491+.647*tex.y);
        col=mix(col,vec3(.536,.648,.701),sky.z*frost);
    }
    else if(kind>11.5){
        float t=abs(tex.x-.5+.172*tex.y*tex.y)*2.;
        if(t>1.-tex.y*.91)discard;
        col*=.633+tex.y*.433;
        col=mix(col,vec3(.971,.979,.985),sky.z*.671);
    }
    float shade=diffuse*(1.-.563*sky.y);
    vec3 light=mix(vec3(1.287,1.128,.933),vec3(.062,.103,.182),sky.x);
    vec3 rgb=applyHeadlamp(col*light*shade,loc);
    if(kind>6.5&&kind<10.)rgb+=col*(sky.x*.32+lightPool(loc)*2.5);
    gl_FragColor=vec4(aerial(rgb,loc),1.);
`+finish+'}';
function vergeObjects(rand,compact){
    const coords=[],refs=[],tex=[],color=[],kind=[],faces=[];
    const quad=(anchor,points,type,tint)=>{
        const id=coords.length/3;
        for(let i=0;i<4;i++){
            coords.push(...points[i]);refs.push(...anchor);
            kind.push(type);color.push(...tint);tex.push((i===1||i===2)?1:0,i>1?1:0);
        }
        faces.push(id,id+1,id+2,id+2,id+3,id);
    };
    const box=(origin,[w,h,d],col,id=3)=>{
        const x=w*.5,z=d*.5;
        const a=[[-x,0,-z],[x,0,-z],[x,h,-z],[-x,h,-z],[-x,0,z],[x,0,z],[x,h,z],[-x,h,z]];
        for(const [ids,f] of [[[0,1,2,3],.821],[[4,7,6,5],1],[[1,5,6,2],.631],[[0,3,7,4],.776],[[3,2,6,7],1.27],[[0,4,5,1],.396]]){
            quad(origin,ids.map(i=>a[i]),id,col.map(e=>e*f));
        }
    };
    const card=(x,y,z,half,h,theta,id,tint)=>{
        const a=half*Math.cos(theta),b=half*Math.sin(theta);
        quad([x,y,z],[[-a,0,-b],[a,0,b],[a,h,b],[-a,h,-b]],id,tint);
    };
    for(let i=0;i<(compact?1075:1983);i++){
        const s=i%2?1:-1,z=rand()*384-192,x=1.785+s*(8.129+rand()**1.421*88);
        const gap=.61+.364*Math.sin(.071*z+.204*x);
        if(rand()>gap&&Math.abs(x)<40)continue;
        const h=3.494+(rand()**.931)*12.144+Math.abs(x)*.072;
        const t=rand()*tau,k=rand()>.51?1:0;
        const tone=.517+.822*rand();
        const c=[tone*1.41,tone*1.291,tone*1.097];
        for(let j=0;j<3;j++)card(x,-.203,z,.215*h,h,t+j*Math.PI/3,k,c);
    }
    for(let i=0;i<(compact?973:2407);i++){
        const z=384*rand()-192,s=i%2?1:-1;
        const x=1.785+s*(4.313+rand()**1.82*5.7);
        const h=.078+rand()**2*.327;
        const cl=[.239+rand()*.106,.261+rand()*.115,.051+rand()*.098];
        for(let j=0;j<7;j++)card(x+rand()*.142,-.047,z+rand()*.177,.008+rand()*.018,h*(.558+rand()*.776),tau*rand(),12,cl);
    }
    const steel=[.209,.218,.221],iron=[.051,.045,.042],pole=[.267,.183,.116];
    for(let z=-192;z<192;z+=12)for(const sg of [-1,1]){
        const x=1.785+sg*4.131;
        box([x,-.087,z],[.092,1.036,.094],[.828,.814,.775]);
        box([x,.631,z],[.099,.213,.104],iron);
        box([x,.681,z],[.082,.102,.107],sg>0?[1.,.839,.604]:[.86,.047,.015],7);
    }
    // Telegraph poles and suspended wires are one continuous mesh across the tile boundary.
    for(let z=-192;z<192;z+=32){
        const x=-4.711;
        box([x,-.574,z],[.19,7.45,.19],pole);
        box([x,6.451,z],[1.84,.103,.138],iron);
        for(let j=0;j<3;j++){
            const t=x-.769+.652*j;
            box([t,6.512,z],[.049,.227,.049],steel);
            box([t,6.681,z],[.102,.14,.101],[.211,.334,.298]);
            for(let w=0;w<12;w++) {
                const mid=[t,6.72,z+(w+.5)*32/12];
                const section=(u,v)=>[v*.015,-1.318*4.*u*(1-u)+v*.012,32*(u-(w+.5)/12)];
                quad(mid,[section(w/12,-1),section(w/12,1),section((w+1)/12,1),section((w+1)/12,-1)],5,[.024,.026,.031]);
            }
        }
        if((z%96)===0) {
            box([5.84,-.082,z],[.091,2.426,.091],steel);
            box([5.84,1.88,z],[.921,.675,.09],[.487,.535,.59]);
            box([5.84,1.919,z],[.837,.599,.097],[.018,.123,.462]);
            // Straight-ahead direction mark on both sides.
            box([5.84,2.036,z],[.075,.311,.106],[.951,.98,.982],7);
            for(const sign of [-1,1])for(let i=0;i<9;i++)
                box([5.84+sign*i*.017,2.319-.017*i,z],[.068,.068,.106],[.951,.98,.982],7);
        }
    }
    // Segment endpoints remain continuous as the origin advances through the period.
    const geom=new T.BufferGeometry();
    for(const [name,values,n] of [['position',coords,3],['uv',tex,2],['tone',color,3],['pin',refs,3],['groupId',kind,1]])
        geom.setAttribute(name,new T.Float32BufferAttribute(values,n));
    geom.setIndex(faces);return geom;
}
const foliageVertex=vertexCommon+`
varying vec3 loc;
varying vec2 tex;
varying vec3 tint;
varying float kind;
varying float diffuse;
varying float reveal;
attribute vec3 tone;
attribute vec3 pin;
attribute float groupId;
void main(){
    vec3 src=pin;
    if(sky.w>.5){
        if(groupId>1.5&&groupId<11.){gl_Position=vec4(0.,0.,3.,1.);return;}
        float side=sign(src.x-1.785);
        float d=abs(src.x-1.785);
        if(groupId>11.)src.x=side*(1.871+.866*(d-4.011));
        else src.x=side*(8.617+(d-8.129)*.676);
    }
    vec3 pivot=loopAt(src);
    vec3 q=pivot+position;
    // Keep an unobstructed view while orbiting on the road. Fade complete
    // roadside elements before a trunk or pole passes between camera and car.
    vec2 chase=cameraPosition.xz+vec2(.0,1.15);
    float reach=length(chase);
    vec2 axis=chase/max(reach,.01);
    vec2 ref=drive(pivot).xz+vec2(.0,1.15);
    float along=dot(ref,axis);
    float off=abs(dot(ref,vec2(axis.y,-axis.x)));
    float width=groupId<2.?3.85:groupId>11.?0.:1.34;
    float block=smoothstep(.672,1.571,along)*(1.-smoothstep(reach+width,reach+width+1.5,along));
    block*=1.-smoothstep(width+2.654,width+4.632,off);
    reveal=groupId>11.?1.:1.-smoothstep(2.,3.4,reach)*block;
    if(reveal<.001){gl_Position=vec4(0.,0.,3.,1.);return;}
    if(groupId<2.||groupId>11.)q.x+=sin(road.w*1.713+q.z+q.x)*uv.y*(groupId<2.?.024:.036);
    kind=groupId;tint=tone;
    tex=uv;
    diffuse=groupId<2.?mix(.627,1.22,fract(pin.z*71.19)):1.;
    loc=drive(q);
    gl_Position=projectionMatrix*viewMatrix*vec4(loc,1.);
}`;
function weather(rand,small,u) {
    // Camera-facing, world-space streaks. The same drops become flakes when fall speed changes.
    const n=small?4166:10013;
    const pos=new Float32Array(n*12),uv=new Float32Array(n*8),indices=[];
    for(let i=0;i<n;i++){
        const seed=[rand(),rand(),rand()];
        for(let j=0;j<4;j++)pos.set(seed,i*12+j*3);
        uv.set([-1,-1,1,-1,1,1,-1,1],i*8);
        const j=4*i;indices.push(j,j+1,j+2,j+2,j+3,j);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(pos,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const cloud=new T.Mesh(geometry,new T.ShaderMaterial({
        uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
        vertexShader:`
        uniform vec4 sky;
        uniform vec4 road;
        uniform vec4 lamp;
        uniform float viewport;
        varying vec4 color;
        varying vec2 coord;
        void main(){
            float time=road.w;
            float kind=sky.z;
            float id=fract(position.x*231.137+position.z);
            float fall=mix(13.167,1.749,kind)*(.716+.562*id);
            vec3 p=position*vec3(19.,9.,24.);
            p+=vec3(.817*time+.15*kind*sin(time*2.114+id*57.),-fall*time,-road.x);
            p=mod(p,vec3(19.,9.,24.))-vec3(9.5,.0,12.);
            vec4 view=viewMatrix*vec4(p,1.);
            vec3 dir=mat3(viewMatrix)*vec3(.817,-fall,-lamp.w);
            float damp=clamp(-view.z/viewport,.0001,.058);
            vec2 along=normalize(dir.xy+vec2(.0001));
            float width=max(damp*.768,mix(.00193,.00997+.006*id,kind));
            float height=mix(.00331*length(dir.xy)+.013,width*1.193,kind);
            view.xy+=vec2(along.y,-along.x)*width*uv.x+along*height*uv.y;
            gl_Position=projectionMatrix*view;
            float a=.323+.413*kind;
            a*=smoothstep(.0,.63,p.y)*smoothstep(.43,1.731,-view.z)*(1.-smoothstep(8.,18.,-view.z));
            if(abs(p.x)<1.&&p.y<2.1&&p.z<.96&&p.z>-3.35)a=0.;
            color=vec4(mix(vec3(.836,.935,1.),vec3(.992),kind),a*(.493+.49*id));
            coord=uv;
        }`,
        fragmentShader:`
        varying vec4 color;
        varying vec2 coord;
        void main(){gl_FragColor=vec4(color.rgb,color.a*(1.-smoothstep(.197,1.,length(coord))));}`
    }));
    cloud.frustumCulled=false;cloud.renderOrder=5;
    return cloud;
}
function spray(rand,small,u) {
    const n=small?671:1541;
    const pos=new Float32Array(n*3);
    for(let i=0;i<pos.length;i++)pos[i]=rand();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(pos,3));
    const haze=new T.Points(geometry,new T.ShaderMaterial({
        uniforms:u,transparent:true,depthWrite:false,
        vertexShader:`
        uniform vec4 sky;
        uniform vec4 road;
        uniform vec4 lamp;
        uniform float viewport;
        varying vec4 color;
        void main(){
            float k=fract(position.x*21.391);
            float a=clamp(abs(lamp.w)/13.,0.,1.16);
            float s=lamp.w<0.?-1.:1.;
            float side=position.x>.5?1.:-1.;
            float end0=position.y>.5?-2.3:0.;
            float t=fract(position.z+road.w*(1.556+position.x*.421))*.53;
            vec3 p=vec3(side*(.717+position.z*.124),.068,end0-s*.252);
            p+=vec3(side*(.17+k*1.871)*a*t,(1.092+position.y*1.99)*t*a-4.905*t*t,-lamp.w*(.652+.391*k)*t);
            vec4 view=viewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*view;
            gl_PointSize=clamp((.015+.054*k)*viewport/max(.1,-view.z),.615,64.);
            float d=sky.y+sky.z;
            color=vec4(mix(vec3(.787,.698,.507),vec3(.929,.946,.994),d),smoothstep(.02,.13,p.y)*a*(.027+d*.149)*(1.-t));
        }`,
        fragmentShader:`varying vec4 color;
        void main(){
            float f=1.-smoothstep(.02,.5,length(gl_PointCoord-.5));
            gl_FragColor=vec4(color.rgb,color.a*f);
        }`
    }));
    haze.frustumCulled=false;haze.renderOrder=4;
    return haze;
}
function assetMap(id,grain=false){
    const src=document.getElementById('b-track-'+id);
    const tex=new T.TextureLoader().load(src.dataset.file||'data:image/webp;base64,'+src.textContent.trim());
    if(grain){
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.anisotropy=4;
    }else tex.colorSpace=T.SRGBColorSpace;
    return tex;
}
export function landscape(scene,ground,small,model,paint){
    let seed=87316691;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const group=new T.Group();
    group.name='Северная трасса';scene.add(group);
    const sun=V(-.279,.207,.957).normalize();
    const u={};
    for(const [k,v] of Object.entries({
        road:new T.Vector4(),sky:new T.Vector4(),lamp:new T.Vector4(),sun,urban:0,streetSun:null,gravel:assetMap('aggregate',true),
        spruceA:assetMap('spruce0'),spruceB:assetMap('spruce1'),viewport:innerHeight,
        imprint:ground.u.stamp.value,occlusion:V(1,1,1),vanMirror:null,screenPixels:new T.Vector2()
    }))u[k]={value:v};
    function mesh(geo,vertexShader,fragmentShader,options={}){
        const m=new T.Mesh(geo,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:u,side:T.DoubleSide,...options}));
        m.frustumCulled=false;group.add(m);return m;
    }
    const sky=mesh(new T.SphereGeometry(218,48,32),`
        varying vec3 dir;
        void main(){
            dir=position;
            gl_Position=(projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww;
        }`,skyCode,{depthWrite:false,side:T.BackSide});
    sky.renderOrder=20;
    const surface=new T.PlaneGeometry(402,408,small?128:254,small?130:260).rotateX(-Math.PI*.5);
    mesh(surface,vertexCommon+`
        varying vec3 loc;
        varying vec3 base;
        void main(){
            base=vec3(position.x,0.,position.z+road.x);
            base.y=height(base.x,base.z);
            loc=drive(base);
            gl_Position=projectionMatrix*viewMatrix*vec4(loc,1.);
        }`,groundCode);
    const forest=mesh(vergeObjects(rand,small),foliageVertex,surfaceCode);
    const precipitation=weather(rand,small,u),mist=spray(rand,small,u);
    group.add(precipitation,mist);
    let ford=null,splash=null,city=null;
    const visible=(active,state,renderer,camera)=>{
        group.visible=active;
        const trail=active&&state.land===4,urban=active&&state.land>=5;
        const wet=active&&(state.land===2||state.land===6);
        const snow=active&&(state.land===3||state.land===7);
        const mirror=trail||(wet&&urban);
        if(mirror&&!ford){
            ford=reflection(model,paint,small);
            u.vanMirror.value=ford.map;
        }
        if(urban&&!city)city=town(mesh,small,u,vertexCommon,common,finish,sky,paint,renderer);
        if(urban)sun.set(-sunXZ[0],1,-sunXZ[1]).normalize();
        else sun.set(-.279,.207,.957).normalize();
        if(city){
            city.obj.visible=urban;
            city.mirror.visible=urban&&wet;
        }
        forest.visible=!urban;
        u.urban.value=+urban;
        if(trail&&!splash){
            splash=roosterTail(rand,small,u);
            group.add(splash.mesh);
        }
        splash?.frame(state,trail);
        if(!active)return;
        const s=state;
        const {kmh,travel,tourTime}=s;
        u.viewport.value=renderer.domElement.height;
        u.sky.value.set(+s.dark,+wet,+snow,+trail);
        u.road.value.set(travel,s.lateral||0,s.yaw||0,tourTime);
        u.lamp.value.set(s.Lamps,Math.max(s.Brake,.213*s.Markers),s.Reverse,kmh/3.6);
        precipitation.visible=wet||snow;
        mist.visible=!trail&&(!urban||wet||snow)&&Math.abs(kmh)>5;
        if(mirror)ford.draw(renderer,camera,u.screenPixels.value,wet&&urban?city.mirror:null);
        if(urban)city.probe(renderer,s);
    };
    return {visible,group,sun,get city(){return city},get ford(){return ford},get splash(){return splash}};
}
