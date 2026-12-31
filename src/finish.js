/** A physical material per render layer. The palette retains Blender material ids. */
import * as T from 'three';
import {V,clamp} from './asset.js';
import {readBytes} from './payload.js';
import {west} from './street_light.js';
import steer from './steer.json' with {type:'json'};

const uniform=value=>({value});
const vertexCode=`
attribute float memberIndex;
attribute vec2 surfaceInfo;
uniform highp sampler2D extents;
vec3 restCoord(vec3 unitVertex){
    int id=int(memberIndex+.5);
    ivec2 address=ivec2((id&255)*2,id>>8);
    return texelFetch(extents,address,0).xyz+unitVertex*texelFetch(extents,address+ivec2(1,0),0).xyz;
}
vec3 unpackUnitNormal(vec2 oct){
    oct=(oct-step(32768.,oct)*65536.)/2047.;
    vec3 n=vec3(oct,1.-dot(abs(oct),vec2(1.)));
    if(n.z<0.)n.xy=(1.-abs(n.yx))*(step(0.,oct)*2.-1.);
    return normalize(n);
}
`;
const poses=`
uniform highp sampler2D partPose;
mat4 memberPose(float part){
    int id=int(part+.5);
    ivec2 uv0=ivec2((id&255)*4,id>>8);
    return mat4(texelFetch(partPose,uv0,0),texelFetch(partPose,uv0+ivec2(1,0),0),texelFetch(partPose,uv0+ivec2(2,0),0),texelFetch(partPose,uv0+ivec2(3,0),0));
}
`;
// Match the three Blender shape keys on the front leaf pack. The weight
// and its first derivative are continuous at the seat and at both eyes.
const springCode=`
void deflect(inout vec3 p,inout vec3 n,float bank,float lift){
    if(bank==0.){
        float t=(p.y-2.3)/.551;
        p.z+=lift*max(0.,1.-t*t);
        if(abs(t)<1.)n.y+=2.*t*lift*n.z/.551;
    }else{
        float t=clamp((abs(p.y)-${steer.springLand})/(${steer.springFlexEnd}-${steer.springLand}),0.,1.);
        float w=(1.-t*t)*(1.-t*t);
        float dw=-4.*t*(1.-t*t)*sign(p.y)/(${steer.springFlexEnd}-${steer.springLand});
        float s=bank-.125, c=sqrt(1.-s*s)-1.;
        mat2 r=mat2(c,-s,s,c);
        vec2 d=r*vec2(p.x,p.z-.369)+vec2(0.,lift);
        p.xz+=w*d;
        n.xz=transpose(inverse(mat2(1.)+w*r))*n.xz;
        n.y-=dot(dw*d,n.xz);
    }
    n=normalize(n);
}
`;
export const boneCode=vertexCode+poses+springCode;
const shared=`
uniform vec4 sliceVector;
varying float cutting;
varying float sheetId;
uniform float grilleIndex;
uniform float kitBegin;
varying vec3 restPoint;
varying vec4 swatch;
varying vec4 finish;
varying vec4 state;
varying vec2 enamelUV;
`;
const functions=`
uniform float ageing;
uniform float mire;
uniform float blown;
uniform float coatMode;
uniform vec3 lacquer;
uniform vec4 lamps;
uniform vec4 extras;
uniform float dashboard;
uniform float ceiling;
uniform float night;
uniform float clearwind;
uniform vec2 beltPhase;
// Industrial stencil on the outer face, phased by actual pitch-line travel.
float bandPrint(vec2 uv) {
    bool outer=uv.y>.5;
    float t=(uv.x-(outer?beltPhase.y:beltPhase.x))*(outer?${steer.pumpBelt.toFixed(4)}:1220.);
    float x=mod(t,outer?${(steer.pumpBelt/4).toFixed(4)}:305.);
    float y=(uv.y-(outer?.75:.25))*(21.36/.46);
    float d=abs(y);
    float stripe=min(abs(x-3.)-1.6,min(abs(x-8.)-.77,abs(x-10.6)-.76));
    float aa=clamp(fwidth(t),.13,4.);
    float ink=(1.-smoothstep(-aa,aa,stripe))*(1.-smoothstep(8.,9.2,d));
    if(x>15.&&x<(outer?42.:93.)&&d<6.4){
        int n=int((x-15.)/9.);
        int col=int(mod(x-15.,9.)/1.5);
        int row=int((6.4-y)/1.82);
        if(col<4&&row<7){
            int digit=n==0?0x6988e96:n==1?0xe99e888:n==2?0x99acaa9:n==4?0x2622227:
              n==5||n==6?0x691248f:n==7?0x6999996:0;
            ink=max(ink,float((digit>>(27-(row*4+col)))&1)*(1.-smoothstep(.7,3.,aa)));
        }
    }
    return ink;
}
uniform vec4 weather;
uniform samplerCube streetMap;
uniform vec4 street;
${west}
uniform sampler2D pigment;
uniform sampler2D paintMap;
uniform float expedition;
uniform vec4 mintUpper;
uniform sampler2D packedORM;
uniform sampler2D wear;
uniform sampler2D pits;
uniform sampler2D stipple;
float sat(float v){return clamp(v,0.,1.);}
float hash3(vec3 p){
  p=fract(p*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float grain(vec3 p){
  vec3 q=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(mix(hash3(q),hash3(q+vec3(1,0,0)),u.x),mix(hash3(q+vec3(0,1,0)),hash3(q+vec3(1,1,0)),u.x),u.y),mix(mix(hash3(q+vec3(0,0,1)),hash3(q+vec3(1,0,1)),u.x),mix(hash3(q+vec3(0,1,1)),hash3(q+vec3(1,1,1)),u.x),u.y),u.z);
}
float smear(vec2 uv) {
    vec2 cell=floor(uv);
    float h=hash3(vec3(cell,.891));
    vec2 delta=fract(uv)-vec2(h,hash3(vec3(cell,.043)))*.453-.264;
    float rad=.012+.193*h*h;
    float aa=clamp(length(fwidth(uv))*.58,.017,.333);
    return (1.-smoothstep(rad-aa,rad+aa,length(delta)))*sat(.716+.836*h-aa*2.);
}
float droplets(vec2 pt,float t,float dry){
    vec2 cell=floor(pt);
    float r=hash3(vec3(cell,.17));
    float cycle=fract(r+t*(.015+.347*r));
    vec2 offset=vec2(r,hash3(vec3(cell,.97)))*.646+.177;
    vec2 pos=fract(pt)-offset;
    pos.y*=.846;
    float rad=.02+.1849*r*r+.031*cycle;
    float dist=length(pos);
    float aa=max(.009,min(.28,length(fwidth(pt))*.54));
    float round0=1.-smoothstep(rad-aa,rad+aa,dist);
    float rim=1.-smoothstep(aa,aa+.04,abs(dist-rad));
    return (round0*(.2+.411*sat(pos.y/.12))+.311*rim)*smoothstep(.04,.48,cycle*dry)*sat(2.-aa*5.);
}
uniform mat3 normalMatrix;
// Small die profiles are sampled from shape.py in the unused strip of the
// existing normal map. UV and position are both measured before door motion.
vec3 pressedNormal(vec3 base,float face){
    vec3 p=restPoint;
    float tile;
    vec2 q;
    if(p.y>3.&&enamelUV.x>.7){
        // The rear corners wrap round the body. The UV carries the original
        // parameter of the loft, as opposed to the final, foreshortened X.
        float u=abs(3.42-5.46*enamelUV.y);
        tile=3.;
        q=(vec2(p.z,u)-vec2(.976,.862))/vec2(.229,.130);
    }else if(p.x<-.895&&abs(p.y-.632)<.115){
        tile=2.;
        q=(p.zy-vec2(1.182,.632))/vec2(.112,.115);
    }else if(abs(p.x)>.895&&(p.y<.35||p.x<0.)){
        tile=step(1.,p.y);
        q=(p.yz-vec2(mix(.186,1.664,tile),1.275))/vec2(.119,.064);
    }else return base;
    float edge=max(abs(q.x),abs(q.y));
    if(edge>=1.)return base;
    vec2 st=(vec2(12.+tile*200.,926.)+vec2(96.,47.)*(1.+q))/1024.;
    vec3 n=texture2D(stipple,st).xyz*2.-1.;
    // The side samples are off the right-hand door, the tail off the left rear.
    n.x*=sign(p.x)*(tile==3.?1.:-1.);
    vec3 lit=normalMatrix*mat3(memberPose(sheetId))*n;
    return normalize(mix(normalize(lit)*face,base,smoothstep(.82,1.,edge)));
}
vec3 microNormal(vec3 N,vec3 p,vec2 v,vec3 n) {
  vec3 a=dFdx(p),b=dFdy(p);
  vec2 du=dFdx(v),dv=dFdy(v);
  vec3 c=cross(b,N),d=cross(N,a);
  vec3 T=c*du.x+d*dv.x;
  vec3 B=c*du.y+d*dv.y;
  float m=inversesqrt(max(dot(B,B),max(dot(T,T),1.e-24)));
  return normalize(N*n.z+.86*m*(T*n.x+B*n.y));
}
`;
const start=`
if(cutting>0.||state.w<.5)discard;
int id=int(finish.x+.5);
vec3 albedo=swatch.rgb;
float gloss=swatch.a;
float alloy=finish.y;
float contact=mix(finish.z,finish.w,blown);
float coat=.035;
vec3 glow=vec3(0.);
vec3 bump=vec3(.0,.0,1.);
float bead=0.;
bool mint=expedition>2.5;
// The rest mesh is upstream of the hinge, suspension and exploded-view transforms.
float aaMint=clamp(.6*fwidth(restPoint.z),.00013,.012);
float grille=float(abs(sheetId-grilleIndex)<.25);
float isWhite=mint?max(grille,smoothstep(mintUpper.w-aaMint,mintUpper.w+aaMint,restPoint.z)):0.;
vec3 enamel=mix(lacquer,mintUpper.rgb,isWhite);
if(id==11&&expedition>.5&&(abs(restPoint.x)>.43||restPoint.y>1.5))
    albedo=mint?mintUpper.rgb:vec3(.013,.015,.017);
if(id==1){
    vec3 om=texture2D(packedORM,enamelUV).rgb;
    vec3 mask=texture2D(wear,enamelUV).rgb;
    float ochre=texture2D(pigment,enamelUV).r;
    float age2=sat(2.*ageing-1.);
    float dust=sat(1.53*ageing)*sat(mask.r*1.066-.05);
    float chip=sat(1.42*mask.b-.082)*ageing;
    float oxide=sat(1.48*mask.g-.09)*age2;
    vec3 mud=mix(vec3(.048,.031,.019),vec3(.36,.231,.135),ochre);
    vec3 rust=mix(vec3(.045,.009,.003),vec3(.415,.122,.031),ochre*ochre*1.46);
    vec3 body=texture2D(paintMap,enamelUV).rgb;
    albedo=mix(body*enamel/vec3(.166,.271,.199),vec3(.382,.377,.277),.24*age2);
    albedo=mix(albedo,mud,.755*dust);
    albedo=mix(albedo,vec3(.121,.122,.111),chip);
    albedo=mix(albedo,rust,oxide);
    // The thin rolled edge is heavily occluded. Interpolating that value
    // across the next row of vertices would project the triangulation onto the paint.
    // The four Combi sheets reuse lower paint UVs and have independent lighting islands.
    float skinAO=om.r;
    if(sheetId>kitBegin-.5){
        float rear=step(3.,restPoint.y);
        float tile=1.-step(0.,restPoint.x)+rear*2.;
        vec2 st=vec2(.007+.25*tile+.16*(restPoint.z-.45),
                     .893+.104*mix(restPoint.y-1.812,abs(restPoint.x),rear));
        skinAO=texture2D(packedORM,st).r;
    }
    contact=mix(skinAO,1.,blown);
    float damage=sat(dust+chip+oxide);
    gloss=clamp(om.g+damage*.487,.206,.95);
    alloy=sat(om.b+.516*chip*(1.-oxide));
    coat=(.614-.284*ageing)*(1.-damage);
    bump=mix(texture2D(stipple,enamelUV).xyz,texture2D(pits,enamelUV).xyz,ageing)*2.-1.;
}else if(id==2||id==17||id==62){
    albedo=enamel;
    coat=.447;
    gloss=.298;
    alloy=.044;
    float trace=ageing*sat(.89-restPoint.z*.5)*grain(restPoint*18.);
    albedo=mix(albedo,vec3(.163,.088,.036),trace*.876);
    gloss+=.22*trace;
}else if(id==3||id==4){
    albedo=vec3(.021,.051,.056);
    gloss=.057+ageing*.022;
    alloy=.146;
    coat=.647;
    float gu=grain(restPoint*49.)*ageing;
    // The gasket occludes diffuse light. Multiplying the specular reflection
    // by the same vertex factor projected the rim triangles onto the glass.
    albedo=mix(albedo,vec3(.11,.091,.053),gu*.19)*contact;
    contact=1.;
}else if(id==40||id==49) {
    gloss=id==49?.118:.069;alloy=.376;coat=.931;
    albedo=id==49?vec3(.036,.054,.047):vec3(.602,.656,.577);
}else if(id==7||id==12||id==14||id==24||id==34||id==37||id==39) {
    alloy=id==14?.729:.937;
    gloss=id==24||id==39?.126:id==14?.453:.246;
    albedo*=.826+.335*grain(restPoint*114.);
}else if(id==8||id==9||id==10||id==5||id==0||id==6||id==35||id==18||id==11){
    float freckles=grain(restPoint*182.)*.336+grain(restPoint*31.)*.664;
    float dust=ageing*sat((freckles-.242)*1.31)*sat(1.407-restPoint.z);
    albedo*=.875+.287*freckles;
    albedo=mix(albedo,vec3(.143,.094,.048),dust*.748);
    gloss=sat(gloss+freckles*.081);
    coat=id==11?.35:.015;
    if(id==5&&enamelUV.y>.014){
        float stamp=bandPrint(enamelUV);
        albedo=mix(albedo,vec3(.439,.43,.331),stamp*(.762-.39*ageing));
        gloss=mix(gloss,.58,stamp);
    }
}else if(id==22||id==28||id==30||id==56||id==16||id==23){
    float weave=.85+.29*grain(restPoint*416.);
    albedo*=weave;gloss=.736;
}
if(expedition>1.5&&!mint&&(id==1||id==2||id==17||id==62)){
    float speckle=grain(restPoint*420.);
    albedo*=.947+.101*speckle;
    gloss=clamp(gloss+.184+.096*speckle,.49,.93);
    alloy*=.19;
    coat*=.20;
    bump.xy+=.123*(vec2(speckle,grain(restPoint.yzx*453.))-.5);
}
if(mire>0.&&coatMode==0.&&restPoint.z<1.57){
    float side=abs(restPoint.x);
    float stain=smoothstep(.749,.861,side);
    float shield=max(stain,smoothstep(.82,.96,max(-restPoint.y,restPoint.y-2.36)));
    if(shield>.001||restPoint.z<.61){
        float arch=abs(abs(restPoint.y-1.15)-1.15);
        float height0=.856+.076*cos(restPoint.y*2.821)+.244*stain;
        float base0=1.-smoothstep(height0-.754,height0,restPoint.z);
        float vehicle=max(shield,1.-smoothstep(.451,.628,restPoint.z));
        float wake=.5+.5*sign(restPoint.y-step(1.15,restPoint.y)*2.3);
        float w=grain(restPoint*17.)*.501+grain(restPoint*65.)*.279+grain(restPoint*201.)*.22;
        vec2 uv=vec2(side>.761?restPoint.y:restPoint.x,restPoint.z);
        vec2 slant=vec2(uv.x+.371*uv.y,uv.y-.499*uv.x);
        float spray=smear(slant*vec2(9.,22.))+smear(slant*vec2(30.,46.)+.093);
        float tire=(1.-smoothstep(.24,.56,arch))*(1.-smoothstep(.57,.889,restPoint.z));
        float cover=sat((.071+1.342*w)*base0+.183*wake*stain*spray-.171+spray*.564+
            .129*tire-.638*(1.-mire)-(1.-vehicle));
        float wet=smoothstep(.051,.474,cover)*(.703+sat(w+.345)*.227)*sat(.409+3.*mire);
        albedo=mix(albedo,mix(vec3(.045,.018,.009),vec3(.243,.131,.054),w*w*1.41),wet);
        gloss=mix(gloss,.163+.242*w,wet);
        alloy*=1.-wet;
        coat=mix(coat,.359,wet);
    }
}
if(weather.x>0.&&coatMode==0.){
    bool window0=(id==3||id==4);
    if(id==1||id==2||id==17||id==62||id==5||window0){
        float dusting=smoothstep(.71,.99,restPoint.z);
        gloss=mix(gloss,.082,.513*dusting);
        albedo*=1.-.134*dusting;
        coat+=.316*dusting;
    }
    if(window0){
        bool screen0=restPoint.y<-.435;
        vec2 plane=vec2(screen0||restPoint.y>3.169?restPoint.x:restPoint.y,restPoint.z);
        float dry=1.;
        if(screen0&&weather.w>.001){
            vec2 span=vec2(.524-abs(restPoint.x),(restPoint.z-1.406)*1.107);
            float v=length(span);
            float angle=atan(span.y,span.x)-.24;
            float sector=smoothstep(.043,.106,v)*(1.-smoothstep(.489,.544,v))*smoothstep(-.04,.01,angle)*(1.-smoothstep(.951,1.012,angle));
            float half0=acos(clamp(1.-2.*angle/.914,-1.,1.))/6.283185307;
            float passed=min(fract(weather.z-half0),fract(weather.z+half0));
            dry=mix(1.,.017+.524*smoothstep(.012,.809,passed),sector);
        }
        bead=(droplets(plane*66.,weather.y,dry)+.473*droplets(plane*141.+.321,weather.y+.817,dry))*
                 mix(.167,.886,1.-smoothstep(.795,4.326,length(vViewPosition)));
    }
}
if(weather.x<0.&&coatMode==0.&&id==1&&restPoint.z>1.92){
    float frost=smoothstep(1.966,2.035,restPoint.z+.047*(grain(restPoint*22.)-.5));
    albedo=mix(albedo,vec3(.782,.853,.889),frost*.84);
    gloss=mix(gloss,.796,frost);
    coat*=1.-frost;
}
// The moulded optics stay in part space through posing and the exploded view.
// Fade sub-pixel ridges before they alias on the phone or during a drive.
bool amber051=(id==32||id==46);
bool pf051=(id==42||amber051)&&restPoint.y<-.898&&restPoint.z>.73&&restPoint.z<.87;
bool up051=amber051&&abs(restPoint.y-.385)<.045&&abs(restPoint.z-1.862)<.045;
vec2 lens051=vec2(0.);
vec3 slope051=vec3(0.,0.,1.);
if((pf051||up051)&&coatMode==0.){
    vec2 plane=pf051?vec2(abs(restPoint.x)-.658,restPoint.z-.799):vec2(restPoint.y-.385,restPoint.z-1.859);
    plane*=1000.;
    lens051=vec2(plane.x,pf051?abs(plane.y)-22.1:plane.y-3.);
    float r=length(lens051);
    float rings=sat(3.04-r*.115);
    float wall=pf051?1.-smoothstep(.927,.929,-restPoint.y):1.-smoothstep(.845,.850,abs(restPoint.x));
    float radial=atan(plane.y,plane.x+.00001)*151.;
    vec2 v=lens051/max(.01,r);
    vec3 phase=vec3(lens051.x*2.97,r*2.276,radial);
    vec3 gate=1.-smoothstep(vec3(.84),vec3(3.36),fwidth(phase));
    vec3 ripple=sin(phase)*gate;
    float h=mix(mix(ripple.x,ripple.y,rings),ripple.z,wall);
    vec3 dh=cos(phase)*gate;
    vec2 flank=vec2(-plane.y,plane.x)/max(.01,length(plane));
    slope051.xy=-.19*mix(mix(vec2(dh.x,0.),v*dh.y,rings),flank*dh.z,wall);
    albedo*=sat(r*.126+.50)*((id==42?.75:.86)-r*.006)+.172*h;
    gloss=.169;
    alloy=id==42?.41:.36;
    coat=.38;
}
if(id==41||id==40)glow=vec3(1.,.809,.504)*lamps.x*(id==41?14.:3.65);
if(id==42)glow=vec3(1.,.74,.346)*extras.x*1.905;
if(id==43)glow=vec3(1.,.007,.001)*extras.x*1.937;
if(id==44||id==45)glow=vec3(1.,.007,.001)*lamps.y*5.64;
if(id==32||id==46)glow=vec3(1.,.233,.002)*4.816*(id==46?lamps.z:lamps.w);
if(id==38)glow=vec3(1.,.016,.002)*extras.z*5.501;
if(id==47)glow=vec3(1.,.876,.686)*extras.y*5.614;
if(id==31)glow=vec3(1.,.783,.511)*ceiling*2.15;
if(id==26)glow=vec3(.356,.692,.127)*(.23+.81*dashboard);
if(id==50)glow=vec3(.77,.94,1.)*dashboard*.875;
if(id==51)glow=vec3(1.,.041,.009)*1.213*dashboard;
if(id==52)glow=vec3(1.,.012,.003)*lamps.y*2.;
if(id==53||id==54)glow=vec3(.107,.93,.018)*1.68*(id==54?lamps.z:lamps.w);
if(id==55)glow=vec3(.18,.86,.143)*extras.x;
if(coatMode==1.){
    albedo=vec3(.557,.596,.592);alloy=0.;gloss=.63;coat=0.;glow=vec3(0.);
}
vec4 diffuseColor=vec4(albedo,opacity);
`;
const end=`
if(coatMode==2.)outgoingLight=normal*.5+.5;
else if(coatMode==3.)outgoingLight=vec3(contact);
else if(coatMode==4.){
    float facing=abs(dot(normal,normalize(vViewPosition)));
    outgoingLight=mix(vec3(.648,.803,.737),vec3(.014,.092,.071),night)*(.364+.754*facing)*(.516+.484*contact);
}
else {
    float fill=state.y;
    float cosine=max(0.,dot(normal,normalize(vec3(.41,.19,.782))));
    vec3 bench=albedo*(.102+cosine*.135)*(1.-alloy*.45)*fill;
    outgoingLight=outgoingLight*mix(.124+.246*fill,1.,pow(contact,1.617))+glow+bench;
    if(id==65||id==66)outgoingLight+=fill*vec3(.069,.075,.078);
    if(street.x>.5&&(id<=4||alloy>.65)){
        vec3 n=normalize(normal*mat3(viewMatrix));
        vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 ray=normalize(p-cameraPosition);
        vec3 r=reflect(ray,n);
        // Box projection onto the nearby shop fronts instead of an infinite sky.
        float dist=min(21.,max(.85,((r.x>0.?13.5:-9.91)-p.x)/(abs(r.x)<.001?.001:r.x)));
        if(r.y<-.01)dist=min(dist,max(.25,p.y/(-r.y)));
        vec3 lookup=r*dist+p-vec3(0.,1.32,-1.15);
        float border=pow(sat(1.-abs(dot(ray,n))),3.);
        float glass=step(2.5,float(id))*step(float(id),4.5);
        vec3 city=textureLod(streetMap,lookup,mix(clamp(gloss*7.9,.663,4.963),.57,glass)).rgb;
        float amount=mix(.047+border*.373,.379+border*.511,glass);
        amount*=mix(1.,.24,clearwind);
        outgoingLight=mix(outgoingLight,outgoingLight*.63+city*(.83+.331*night),amount*contact);
        float co=cos(street.w),si=sin(street.w);
        vec2 q=mat2(co,-si,si,co)*p.xz+street.zy;
        if(night<.5){
            float shade=shadeAt(vec3(q.x,p.y,q.y))*(1.-abs(weather.x)*.784);
            outgoingLight*=mix(vec3(1.),vec3(.498,.564,.671),shade);
        }
        float z=mod(q.y+16.473,24.)-12.;
        vec3 toLamp=vec3((q.x>0.?5.19:-1.676)-q.x,7.36-p.y,-z);
        toLamp.xz=mat2(co,si,-si,co)*toLamp.xz;
        float spec=pow(sat(dot(normalize(toLamp),r)),mix(141.,331.,glass));
        float light=max(dot(n,normalize(toLamp)),.0)*exp(-z*z*.023);
        outgoingLight+=night*(spec*1.878+albedo*light*.785)*vec3(1.,.748,.494)*contact;
    }
}
if(state.x>1.5){
    vec3 dye=state.x<2.5?vec3(.069,.565,.927):state.x<3.5?vec3(1.,.452,.072):vec3(.058,.743,.394);
    float value=dot(outgoingLight,vec3(.26,.65,.09));
    outgoingLight=mix(outgoingLight,dye*(value*1.53+.071),.866);
}else outgoingLight+=vec3(.066,.291,.179)*state.x*(.52+pow(1.-abs(dot(normal,normalize(vViewPosition))),1.7));
if(id==3||id==4){
    float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    diffuseColor.a=(id==4?.282:.362)+rim*.51+ageing*.125;
    diffuseColor.a*=mix(1.,.192,clearwind);
    if(bead>.001){
        diffuseColor.a=min(.969,diffuseColor.a+.712*bead);
        outgoingLight=mix(outgoingLight,vec3(.777,.821,.894)*(1.-.57*night),sat(bead*1.58));
    }
    if(coatMode==4.)diffuseColor.a=1.;
}
if(id==40)diffuseColor.a=.507;
if(id==49)diffuseColor.a=.102;
if(coatMode==4.)diffuseColor.a=1.;
if(cutting>-.011){
    float line=smoothstep(-max(.0022,1.33*fwidth(cutting)),0.,cutting);
    outgoingLight=mix(outgoingLight,vec3(2.137,.45,.071),line);
    diffuseColor.a=max(diffuseColor.a,line);
}
`;
async function surfaceMap(k,compact) {
    const src=document.getElementById('b-'+k);
    const bytes=await readBytes(src,compact);
    const blob=new Blob([bytes],{type:'image/webp'});
    const size=compact?(k==='Wear'||k==='NormalOld'?2048:k==='ORM'?1536:1024):0;
    let tex;
    if(window.createImageBitmap){
        const bitmap=await createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',...(size?{resizeWidth:size,resizeHeight:size,resizeQuality:'medium'}:{})});
        tex=new T.Texture(bitmap);
        tex.flipY=false;
    }else{
        const uri=URL.createObjectURL(blob);
        tex=await new T.TextureLoader().loadAsync(uri);
        URL.revokeObjectURL(uri);
    }
    src.remove();
    tex.anisotropy=compact?4:8;
    if(k==='BaseColor')tex.colorSpace=T.SRGBColorSpace;
    tex.needsUpdate=true;
    return tex;
}
export async function prepareChannels(small) {
    const names={paintMap:'BaseColor',wear:'Wear',pigment:'Pigment',packedORM:'ORM',stipple:'Normal',pits:'NormalOld'};
    const maps={};
    await Promise.all(Object.entries(names).map(async([key,file])=>{maps[key]=uniform(await surfaceMap(file,small))}));
    return maps;
}
export async function makePaint(asset,small,maps) {
    const width=Object.keys(asset.meta.materials).length;
    const look=new Float32Array(width*2*4);
    for(const [id,rgb,g,m] of Object.values(asset.meta.materials)){
        look.set([...rgb,g],4*id);
        look[4*(width+id)]=m;
    }
    const palette=new T.DataTexture(look,width,2,T.RGBAFormat,T.FloatType);
    palette.needsUpdate=true;
    const u={expedition:uniform(0),beltPhase:uniform(new T.Vector2()),extents:uniform(asset.extents),partPose:uniform(asset.bones),palette:uniform(palette),ageing:uniform(.14),blown:uniform(0),coatMode:uniform(0),lacquer:uniform(V(.166,.271,.199)),lamps:uniform(new T.Vector4(0,0,0,0)),extras:uniform(new T.Vector4(0,0,0,0)),ceiling:uniform(0),dashboard:uniform(0),night:uniform(0),clearwind:uniform(0),weather:uniform(new T.Vector4()),sliceVector:uniform(new T.Vector4(0,0,0,20))};
    const tones=asset.meta.kit?.twoTone;
    u.mintUpper=uniform(new T.Vector4(...(tones?.white||[1,1,1]),tones?.line||0));
    u.grilleIndex=uniform(tones?.grille??-1);
    u.kitBegin=uniform(asset.meta.kit?.base??asset.parts.length);
    Object.assign(u,await (maps||prepareChannels(small)));
    u.mire=uniform(0);
    u.streetMap=uniform(null);u.streetSun=uniform(null);u.street=uniform(new T.Vector4());
    const layers=[0,1,2].map(group=>{
        const material=new T.MeshPhysicalMaterial({
            roughness:.5,metalness:.1,clearcoat:.6,clearcoatRoughness:.141,ior:1.482,
            side:T.DoubleSide,transparent:!!group,depthWrite:group===0,
            name:['Эмаль и механизмы','Триплекс','Поликарбонат'][group]
        });
        material.forceSinglePass=true;
        material.onBeforeCompile=shader=>{
            Object.assign(shader.uniforms,u);
            shader.vertexShader=boneCode+shared+'uniform highp sampler2D palette;\n'+shader.vertexShader
                .replace('#include <beginnormal_vertex>',`
                mat4 rest=memberPose(memberIndex);
                state=vec4(rest[0].w,rest[1].w,rest[2].w,rest[3].w);
                vec3 objectNormal=unpackUnitNormal(normal.xy);
                sheetId=memberIndex;
                restPoint=restCoord(position);
                if(state.z>1.){
                    mat4 section=memberPose(state.z+floor(uv.x*65535.+.5));
                    restPoint=(section*vec4(restPoint,1.)).xyz;
                    objectNormal=mat3(section)*objectNormal;
                }else if(state.z!=0.||fract(state.y)!=0.){
                    deflect(restPoint,objectNormal,fract(state.y),state.z);
                    state.y=floor(state.y);
                }
                objectNormal=mat3(rest)*objectNormal;
                int id=int(surfaceInfo.x+.5);
                swatch=texelFetch(palette,ivec2(id,0),0);
                finish=vec4(surfaceInfo.x,texelFetch(palette,ivec2(id,1),0).r,mod(surfaceInfo.y,256.)/255.,floor(surfaceInfo.y/256.)/255.);
                enamelUV=uv;
                `)
                .replace('#include <begin_vertex>',`
                vec3 transformed=state.w>.5?(rest*vec4(restPoint,1.)).xyz:vec3(0.);
                cutting=dot(transformed,sliceVector.xyz)-sliceVector.w;
                `);
            shader.fragmentShader=shared+poses+functions+shader.fragmentShader
                .replace('vec4 diffuseColor = vec4( diffuse, opacity );',start)
                .replace('#include <roughnessmap_fragment>','float roughnessFactor=gloss;')
                .replace('#include <metalnessmap_fragment>','float metalnessFactor=alloy;')
                .replace('#include <normal_fragment_maps>',`
                    if(id==1){
                        normal=pressedNormal(normal,faceDirection);
                        nonPerturbedNormal=normal;
                        if(coatMode==0.)normal=microNormal(normal,-vViewPosition,enamelUV,bump);
                    }else if((pf051||up051)&&coatMode==0.)
                        normal=microNormal(normal,-vViewPosition,lens051,slope051);
                `)
                .replace('#include <lights_physical_fragment>',T.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;','material.clearcoat=coat;').replace('material.clearcoatRoughness = clearcoatRoughness;','material.clearcoatRoughness=gloss*.552;'))
                .replace('#include <opaque_fragment>',end+'\n#include <opaque_fragment>');
        };
        return material;
    });
    function update(state,cabin,road=false) {
        const {paint,wear=0,explode=0,dark,mode=0}=state;
        u.expedition.value=asset.variant==='mint'?3:asset.variant==='raptor'?2:asset.isCombi?1:0;
        u.lacquer.value.set(...(u.expedition.value?asset.meta.kit.paint[asset.variant]:(paint||[.166,.271,.199])));
        u.sliceVector.value.fromArray(state.sliceVector||[0,0,0,20]);
        u.weather.value.set(road?(state.land%4===2?1:state.land%4===3?-1:0):0,state.tourTime||0,state.weep||0,state.wipers||0);
        u.ageing.value=wear;
        const beltTravel=(state.engine||0)*steer.crankRadius;
        u.beltPhase.value.set(beltTravel/1220%1,beltTravel/steer.pumpBelt%1);
        const isolate=state.single!=null ? 1 : state.only==='brakes' ? .74 : state.only ? .36 : state.service ? .21 : 0;
        u.blown.value=isolate+(1-isolate)*(.57*clamp(explode/.68)+.43*clamp((explode-.68)/.32));
        u.mire.value=road&&state.land===4?(state.mire||0):0;
        u.street.value.set(+(road&&state.land>=5),state.travel||0,state.lateral||0,state.yaw||0);
        u.coatMode.value=mode;
        u.lamps.value.set(state.Lamps||0,state.Brake||0,state.left||0,state.right||0);
        u.extras.value.set(Math.max(state.Markers||0,state.Lamps||0),state.Reverse||0,state.Fog||0,0);
        u.ceiling.value=state.Cabin||0;
        u.dashboard.value=Math.max(state.Dash||0,state.Lamps||0);
        u.night.value=dark?1:0;u.clearwind.value=cabin?1:0;
        layers[1].depthWrite=layers[2].depthWrite=mode===4;
    }
    return {materials:layers,update,u};
}

/** Depth-correct triangle display. Keep the opaque shaded body in the depth buffer
 * and draw only the visible edges above it. Allocate indices on first demand. */
export function inkPass(model,paint,scene){
    const layers=new Map();
    const shader=new T.ShaderMaterial({
        uniforms:paint.u,transparent:true,depthWrite:false,depthTest:true,
        vertexShader:boneCode+`
        uniform vec4 sliceVector;
        varying float keep;
        varying float show;
        void main(){
            mat4 q=memberPose(memberIndex);
            vec3 p=restCoord(position);
            if(q[2].w>1.)p=(memberPose(q[2].w+floor(uv.x*65535.+.5))*vec4(p,1.)).xyz;
            else if(q[2].w!=0.||fract(q[1].w)!=0.){
                vec3 n=vec3(0.,0.,1.);
                deflect(p,n,fract(q[1].w),q[2].w);
            }
            vec3 point=(q*vec4(p,1.)).xyz;
            keep=dot(point,sliceVector.xyz)-sliceVector.w;
            show=q[3].w;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
            gl_Position.z-=.0000031*gl_Position.w;
        }`,
        fragmentShader:`
        uniform float night;
        varying float keep;
        varying float show;
        void main(){
            if(keep>0.||show<.51)discard;
            gl_FragColor=vec4(mix(vec3(.003,.051,.035),vec3(.216,.752,.531),night),mix(.682,.442,night));
            #include <colorspace_fragment>
        }`
    });
    function upload(geom){
        const t=model.geom.index.array,n=model.geom.drawRange.count;
        const ix=geom.index.array;
        for(let i=0;i<n;i+=3){
            const a=t[i],b=t[i+1],c=t[i+2];
            const j=i*2;
            ix[j]=a;ix[j+1]=b;ix[j+2]=b;ix[j+3]=c;ix[j+4]=c;ix[j+5]=a;
        }
        geom.setDrawRange(0,2*n);
        geom.index.clearUpdateRanges();geom.index.addUpdateRange(0,2*n);
        geom.index.needsUpdate=true;
        geom.userData.indexVersion=model.geom.index.version;
    }
    function lines(){
        const geom=new T.BufferGeometry();
        for(const [k,a] of Object.entries(model.geom.attributes))geom.setAttribute(k,a);
        geom.setIndex(new T.BufferAttribute(new Uint32Array(2*model.geom.index.count),1)
            .setUsage(model.filtered?T.DynamicDrawUsage:T.StaticDrawUsage));
        upload(geom);
        const wire=new T.LineSegments(geom,shader);
        wire.rotation.x=-Math.PI*.5;
        wire.frustumCulled=false;wire.renderOrder=3;
        scene.add(wire);return wire;
    }
    return active=>{
        const key=model.filtered?2:+model.compact;
        if(active&&!layers.has(key))layers.set(key,lines());
        if(active&&key===2){
            const geom=layers.get(key).geometry;
            if(geom.userData.indexVersion!==model.geom.index.version)upload(geom);
        }
        for(const [id,m] of layers)m.visible=active&&id===key;
    };
}
