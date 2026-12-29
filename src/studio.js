import * as T from 'three';
import {highlighter} from './catalog.js';
import {landscape} from './route.js';
import {V,world,clamp,tau,archive} from './asset.js';
import {boneCode,makePaint,prepareChannels,inkPass} from './finish.js';
import {sunXZ} from './street_light.js';

const uniform=value=>({value});
export function studioBoxes(render) {
    // All lights and reflections originate from this local, metre-scale cyclorama.
    const live=new T.Scene();
    live.background=new T.Color(.125,.142,.163);
    const quad=new T.PlaneGeometry(1,1);
    function card(p,w,h,color,at=[0,1.04,-1.15],turn=0) {
        const panel=new T.Mesh(quad,new T.MeshBasicMaterial({color:new T.Color(...color),side:T.DoubleSide}));
        panel.position.set(...p);panel.scale.set(w,h,1);
        panel.lookAt(...at);panel.rotateZ(turn);live.add(panel);
    }
    card([0,-.17,-1],35,35,[.316,.337,.353]);
    card([0,5,-1],20,20,[.954,1.,1.05]);
    card([-4.63,2.857,1.45],6.657,1.441,[4.285,4.459,4.617]);
    card([-4.515,1.07,-1.117],7.04,.261,[1.824,1.841,1.87]);
    card([-3.347,1.16,-5.51],.545,5.09,[5.8,5.9,6.4]);
    card([4.75,2.78,-1.51],7.57,2.056,[2.795,2.807,2.671]);
    card([3.81,1.74,2.23],.97,4.21,[3.645,3.546,3.391]);
    card([.61,4.381,2.034],5.97,1.749,[3.82,3.762,3.723]);
    card([-.54,1.816,5.152],5.195,1.398,[.58,.613,.611]);
    card([-1.51,1.615,4.586],1.075,3.528,[2.16,2.071,1.898]);
    card([1,1.838,-7.16],8.3,1.89,[1.617,1.773,1.821]);
    card([4.348,.389,-2.945],7.11,.57,[.018,.021,.022]);
    const env=new T.PMREMGenerator(render);
    const target=env.fromScene(live,.012,.02,55.,{size:256,position:V(0,1,-1.15)});
    for(const card of live.children)card.material.dispose();
    quad.dispose();env.dispose();
    return target;
}
const screenVertex='varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}';
function footprint(renderer,model,small) {
    const n=small?288:512;
    const source=new T.Scene(),eye=new T.OrthographicCamera(-4,4,4,-4,.008,3.89);
    eye.position.set(0,-.64,-1.169);eye.up.set(0,0,-1);eye.lookAt(0,0,-1.169);
    const shader=new T.ShaderMaterial({
        uniforms:{extents:uniform(model.extents),partPose:uniform(model.bones),caster:uniform(0)},side:T.DoubleSide,
        blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquation:T.MaxEquation,
        vertexShader:boneCode+`
        uniform float caster;
        varying float h;
        void main(){
            mat4 q=memberPose(memberIndex);
            vec3 p=q[3].w>.5?(q*vec4(restCoord(position),1.)).xyz:vec3(0.);
            h=max(.0,p.z);
            p.xy+=caster*h*vec2(${sunXZ[0]},${-sunXZ[1]});
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,fragmentShader:`varying float h;
        uniform float caster;
        void main(){gl_FragColor=caster>.5?vec4(.0,.0,1.,1.):vec4(exp(-h*12.2),exp(-h*1.61),.0,1.);}`
    });
    const copy=new T.Mesh(model.geom,shader);
    copy.rotation.x=-Math.PI*.5;copy.frustumCulled=false;source.add(copy);
    const a=new T.WebGLRenderTarget(n,n),b=new T.WebGLRenderTarget(n,n,{depthBuffer:false});
    const flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
    const common={buffer:uniform(a.texture),step0:uniform(new T.Vector2())};
    const blur=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        uniforms:common,depthTest:false,depthWrite:false,vertexShader:screenVertex,fragmentShader:`
        uniform sampler2D buffer;
        uniform vec2 step0;
        varying vec2 p;
        void main(){
            vec3 q=vec3(0.);
            for(int j=-7;j<=7;j++){
                float s=float(j);
                float w=.14476*exp(-s*s*.0646);
                q.r+=texture2D(buffer,p+s*step0*.0062).r*w;
                q.g+=texture2D(buffer,p+s*step0*.0184).g*w;
                q.b+=texture2D(buffer,p+s*step0*.0035).b*w;
            }
            gl_FragColor=vec4(q,1.);
        }`
    }));
    const u={stamp:uniform(a.texture),power:uniform(1),lit:uniform(0),time:uniform(0),road:uniform(0),dark:uniform(0),brake:uniform(0)};
    const floor=new T.Mesh(new T.PlaneGeometry(12,13.),new T.ShaderMaterial({
        depthWrite:false,transparent:true,side:T.FrontSide,uniforms:u,vertexShader:`
        varying vec2 coord;
        void main(){coord=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
        `,fragmentShader:`
        varying vec2 coord;
        uniform sampler2D stamp;
        uniform float power;
        uniform float lit;
        uniform float time;
        uniform float road;
        uniform float dark;
        uniform float brake;
        void main(){
            vec2 g=texture2D(stamp,.5+coord*vec2(-.125,.125)).rg;
            vec2 d=(coord-vec2(.11,.046))*vec2(.717,.447);
            vec2 footprint=vec2((abs(coord.x)-.7325)*5.31,(abs(coord.y+.019)-1.15)*4.94);
            float contact=exp(-dot(footprint,footprint)*1.411);
            float shade=clamp(.773*g.r+.674*g.g+.341*exp(-1.441*dot(d,d))+.507*contact,0.,.948);
            vec2 pos=coord;
            pos.x=abs(pos.x);
            float stripes=sin(45.*(pos.y-time))*.31+cos(63.*(pos.y-time))*.14;
            float lines=(1.-smoothstep(.007,.011,abs(pos.x-1.339)))*smoothstep(.2,.213,fract((pos.y-time)*.487));
            float runway=1.-smoothstep(1.25,1.56,pos.x);
            float track=(1.-smoothstep(.089,.174,abs(pos.x-.7325)))*(.084+.057*stripes);
            float travel=road*(1.-smoothstep(2.23,5.833,abs(pos.y)))*(.05*runway+.45*lines+track);
            vec2 pool=vec2((pos.x-.631)*1.743,(pos.y+3.613)*.513);
            float head=lit*exp(-dot(pool,pool)*1.746)*(1.-smoothstep(-2.486,-1.567,pos.y));
            pool=vec2((pos.x-.795)*3.256,(pos.y-2.426)*2.381);
            float tail=brake*exp(-dot(pool,pool));
            float flash=head*(.24+.391*dark)+tail*.427;
            vec3 tone=mix(vec3(.004,.006,.007),vec3(.0012,.0021,.0026),dark);
            float cover=clamp(shade+travel,.0,.96);
            vec3 col=mix(tone,head>tail?vec3(1.,.817,.544):vec3(.631,.012,.003),flash/max(.001,cover+flash));
            gl_FragColor=vec4(col,clamp((cover+flash)*power,.0,.96));
            #include <colorspace_fragment>
        }`
    }));
    floor.rotation.x=-Math.PI*.5;floor.position.set(0,-.007,-1.169);floor.renderOrder=-2;
    let key='';
    function update(s,camera,cabin) {
        u.lit.value=s.Lamps||0;
        u.brake.value=Math.max(s.Brake||0,.221*(s.Markers||0));
        u.dark.value=s.dark?1:0;u.road.value=s.runway||0;
        u.time.value=(s.travel||0)%8192;
        u.power.value=clamp(camera.position.y*3.48)*(1-clamp((s.explode||0)*6))*(s.only||s.cut==='power'?0:1);
        floor.visible=u.power.value>.012&&!cabin;
        if(!floor.visible)return;
        const town=s.land>=5;
        const hash=['Door_FL','Door_FR','Door_Side','Door_RL','Door_RR'].map(k=>Math.round((s[k]||0)*6)).join('')+'-'+s.cut+'-'+Math.round((s.Steer||0)/20)+'-'+town;
        if(hash===key)return;
        key=hash;
        const rt=renderer.getRenderTarget();
        renderer.setRenderTarget(a);renderer.render(source,eye);
        if(town){
            const auto=renderer.autoClear;
            renderer.autoClear=false;
            renderer.clearDepth();
            shader.uniforms.caster.value=1;
            renderer.render(source,eye);
            shader.uniforms.caster.value=0;
            renderer.autoClear=auto;
        }
        for(const radius of [.134,.337]){
        common.buffer.value=a.texture;common.step0.value.set(radius,0);
        renderer.setRenderTarget(b);renderer.render(blur,flat);
        common.buffer.value=b.texture;common.step0.value.set(0,radius);
        renderer.setRenderTarget(a);renderer.render(blur,flat);
        }
        renderer.setRenderTarget(rt);
    }
    return {floor,update,u};
}
function lampGlare(scene,model) {
    // The glare forms in the camera. Testing the whole billboard against the
    // body cuts a sharp crescent through the halo at oblique viewing angles.
    // Instead test the visible part of the lens against the front accessories.
    const guard={state:{},compact:true,raw:model.raw,indexStreams:model.indexStreams,
        parts:model.parts.filter(p=>p.mount==='Body'&&p.box.min.y<-.922&&p.box.max.z>.65&&p.box.min.z<1.38)};
    const ray=new T.Ray(), samples=[[0,0],[-1,0],[1,0],[0,-1],[0,1],[-.65,-.65],[.65,.65],[-.65,.65],[.65,-.65]];
    function transmission(item,eye){
        if(!model.isCombi)return 1;
        if(item.eye.distanceToSquared(eye)<1e-8)return item.transmission;
        item.eye.copy(eye);
        const turn=item.kind==='turn',at=item.sprite.position;
        let open=0;
        for(const [x,y] of samples){
            ray.origin.set(at.x+x*(turn?.036:.064),at.y+y*(turn?.016:.064),at.z);
            ray.direction.subVectors(eye,ray.origin).normalize();
            const obstacle=model.pick.call(guard,ray);
            if(!obstacle||obstacle.point.distanceToSquared(ray.origin)>eye.distanceToSquared(ray.origin))open++;
        }
        return item.transmission=open/samples.length;
    }
    const flare=new Uint8Array(4*128*128);
    for(let i=0;i<128;i++)for(let j=0;j<128;j++){
        const d=Math.hypot(i-63.5,j-63.5)/64.;
        const alpha=clamp(.661*Math.exp(-d*d*46)+.41*Math.exp(-d*d*5.36)+.129*Math.exp(-d*d*2.761))*(1-clamp((d-.73)/.27));
        flare.set([255,255,255,Math.round(alpha*255)],4*(128*i+j));
    }
    const tex=new T.DataTexture(flare,128,128,T.RGBAFormat);
    tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
    const items=[];
    for(const sign of [-1,1]){
        for(const [x,y,z,kind,size,tint] of [[.596,-.9215,1.045,'lamps',1.09,0xffddb4],[.658,-.936,.8211,'turn',.48,0xff881a],[.839,3.33,.967,'stop',.54,0xff2411]]){
            const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,color:tint,blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:kind==='stop'}));
            sprite.position.copy(world(V(sign*x,y,z)));
            sprite.scale.setScalar(size);
            sprite.renderOrder=6;scene.add(sprite);
            items.push({sprite,kind,sign,eye:V(Infinity,0,0)});
        }
    }
    return (s,camera)=>{
        for(const item of items) {
            const {sprite,sign,kind}=item;
            if(!s){sprite.visible=false;continue}
            const f=V().subVectors(camera.position,sprite.position).normalize().z;
            const face=kind==='stop'?-f:f;
            const light=kind==='lamps'?s.Lamps:kind==='turn'?(sign<0?s.right:s.left):s.Brake;
            sprite.visible=!!(light&&!s.slice&&face>0&&s.single==null&&!s.only&&!s.explode&&(!s.cut||s.cut==='roof'));
            if(!sprite.visible)continue;
            const visible=kind==='stop'?1:transmission(item,camera.position);
            sprite.material.opacity=visible*clamp(face*1.237)*(.59+(s.dark?.286:0))*light;
        }
    };
}

function readPMREM(cache,width){
    const pixels=new Uint16Array(cache.buffer);
    let offset=0;
    const levels=[];
    for(let n=width;n>=8;n>>=1){
        const faces=[];
        for(let i=0;i<6;i++) {
            const count=n*n*4;
            faces.push(new T.DataTexture(pixels.subarray(offset,offset+count),n,n,T.RGBAFormat,T.HalfFloatType));
            offset+=count;
        }
        levels.push(faces);
    }
    const texture=new T.CubeTexture(levels.shift());
    texture.mipmaps=levels.map(image=>({image}));
    texture.isPMREMTexture=true;
    texture.type=T.HalfFloatType;
    texture.format=T.RGBAFormat;
    texture.mapping=T.CubeReflectionMapping;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=false;
    texture.needsUpdate=true;
    return texture;
}
export function preloadStudio(small) {
    return {maps:prepareChannels(small),env:archive('studio')};
}
export async function makeStudio(renderer,model,small,source=preloadStudio(small),askFrame=()=>{}) {
    const scene=new T.Scene();
    const cache=await source.env;
    const texture=readPMREM(cache,256);
    let exterior=null;
    scene.environment=texture;
    const paint=await makePaint(model,small,source.maps);
    const car=new T.Mesh(model.geom,paint.materials);
    car.rotation.x=-Math.PI/2;car.frustumCulled=false;
    scene.add(car);
    const edges=inkPass(model,paint,scene),trace=highlighter(renderer,model);
    const ground=footprint(renderer,model,small);
    scene.add(ground.floor);
    const glow=lampGlare(scene,model);
    function sun(color,power,x,y,z){
        const l=new T.DirectionalLight(color,power);
        l.position.set(x,y,z);
        scene.add(l);return l;
    }
    const key=sun(0xfff0d8,1.35,-4.75,6.871,4.613);
    const rim=sun(0xe4f2ff,.783,2.723,4.468,-5.634);
    const under=sun(0xe5edff,0,-2.41,-4.63,1.836);
    const interior=new T.PointLight(0xffebc7,.0,2.36,1.682);
    interior.position.set(.13,1.794,-.487);scene.add(interior);
    const lens=new T.PointLight(0xeef7ff,0,3.1,1.382);
    scene.add(lens);
    let road=null;
    const hangar=new T.Color(0x263645);
    function render(camera,s,cabin=false,stage='',hall=null) {
        const showLap=!!(s.lap&&hall&&camera.position.y>.021&&stage!=='bottom'&&stage!=='axles');
        if(hall)hall.mesh.visible=showLap;
        scene.background=showLap?hangar:null;

        const route=!!(s.land&&!s.slice&&!s.only&&!s.cut&&!s.explode&&camera.position.y>.211&&!['shaft','axles','bottom','roof','parts','chassis'].includes(stage));
        paint.update(s,cabin,route);
        edges(s.mode===4);
        const service=stage==='hood'||stage==='engine';
        ground.update(s,camera,cabin&&!service&&!route&&!showLap);
        if(route&&!road){
            road=landscape(scene,ground,small,model,paint);
            archive('field').then(bytes=>{exterior=readPMREM(bytes,128);askFrame()});
            T.DefaultLoadingManager.onLoad=()=>askFrame();
        }
        scene.environment=route&&exterior?exterior:texture;
        scene.environmentRotation.y=route?(s.yaw||0):0.;
        if(road)road.visible(route,s,renderer,camera);
        if(s.noGround||route||s.slice||s.single!=null||showLap)ground.floor.visible=false;
        const dark=!!s.dark;
        const chassis=camera.position.y<.122||s.cut==='chassis'||s.cut==='drive'||s.cut==='power';
        const extra=s.explode>.07||s.only||s.slice;
        scene.environmentIntensity=(dark?.452:.78)*(chassis||extra?1.31:1.);
        key.intensity=dark?.632:1.415;
        rim.intensity=dark?1.034:.807;
        under.intensity=chassis?2.846:extra?1.893:.104;
        lens.position.copy(camera.position);
        lens.intensity=(cabin?.214:0)+(stage==='shaft'||stage==='engine'||stage==='wheel'?.256:0);
        if(s.only==='transfer'){
            scene.environmentIntensity*=1.53;
            lens.intensity=(dark?1.67:2.14)*Math.pow(clamp(camera.position.distanceTo(world(V(...s.caseStudy.target))),.056,1.3),1.69);
        }
        else if(s.only==='brakes'){
            scene.environmentIntensity*=1.53;
            lens.intensity=(dark?1.965:2.56)*Math.pow(clamp(camera.position.distanceTo(world(model.bounds.getCenter(V()))),.086,1.2),1.382);
        }
        else if(stage==='engine')lens.intensity=2.258;
        else if(stage==='hood')lens.intensity=.895;
        else if(stage==='tunnel')lens.intensity=.536;
        else if(s.slice)lens.intensity=.817;
        interior.intensity=.064+(s.Cabin||0)*1.05+(s.slice?.681:0);
        if(s.slice||service)scene.environmentIntensity*=1.375;
        renderer.toneMappingExposure=dark?.91:.956;
        key.color.set(route&&s.land===4&&!dark?0xffd69a:0xfff0d8);
        rim.position.set(2.723,4.468,-5.634);rim.color.set(0xe4f2ff);
        if(route){
            key.position.copy(road.sun).multiplyScalar(5);
            key.intensity=dark?.263:s.land%4===1?2.611:s.land%4===2?.449:s.land===4?3.11:1.55;
            rim.intensity=dark?.153:.317;
            scene.environmentIntensity*=exterior?(dark?2.16:s.land%4===2?2.22:s.land%4===3?4.05:3.638):(dark?.388:s.land%4===2?.605:.853);
            renderer.toneMappingExposure=dark?.891:1.064;
            if(dark&&s.land>=5){
                const phase=(s.travel+3.323)*Math.PI/12;
                const pass=Math.exp((Math.cos(phase)-1.)*1.194);
                rim.color.set(0xffc694);
                rim.position.set(-5.91,3.54,-1.69-5.73*Math.sin(phase));
                rim.intensity=.387+.834*pass;
                key.position.set(3.91,4.11,4.61);
                key.color.set(0xbde5ff);key.intensity=.427;
                scene.environmentIntensity*=1.143;
            }
        }else key.position.set(-4.75,6.871,4.613);
        if(showLap){
            const q=hall.draw(s,camera);
            scene.environmentRotation.y=s.lap.attitude.z;
            key.position.set(-2.483,5.57,2.1);
            key.color.set(0xdce9ff);
            key.intensity=(1.34+.515*q)*(dark?.563:1.);
            rim.intensity=dark?.744:1.021;
            scene.environmentIntensity*=(.833+.318*q);
        }
        if(s.rearView){
            glow(null,camera);
            s.rearView.pass(scene,camera,car);
        }
        glow(s,camera);
        renderer.render(scene,camera);
        trace(camera,s);
        s.rearView?.hide();
    }
    return {render,scene,car,paint,ground,texture,get road(){return road}};
}
