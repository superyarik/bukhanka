/**
 * Off-road study. Y is up, the front axle sits at Z=0, rear at Z=-2.3.
 * The moving ground uses the same metres / tyre revolutions as the propshaft.
 */
import * as T from 'three';
import {boneCode} from './finish.js';

export const trailSurface=`
    float pool=0.;
    float groove=0.;
    float hollow=0.;
    if(sky.w>.5){
        float desat=field*.454+rough*.314+.381*grain;
        float between=abs(p.x+.144*(landscape.g-.5));
        float distanceFromRut=abs(between-.7325);
        groove=1.-smoothstep(.119,.33,distanceFromRut+rough*.044);
        float verge0=smoothstep(1.47,3.54,between+2.023*field+.41*rough);
        float width=1.-smoothstep(.82,2.485,between+field);
        float crown=1.-smoothstep(.26,.65,between);
        // Long, intermittent flooded sections. Reuse this phase at the four emitters.
        float ford=.5+.3*sin(p.y*.473+.731)+.2*sin(p.y*.849+.347);
        float holes=field*.9+.346*rough+.334*grain;
        hollow=ford+holes+.193*groove-.191*crown-.139*between;
        pool=smoothstep(.382,.448,hollow)*width;
        vec3 clay=vec3(.143,.072,.032)*(1.+desat*1.126);
        vec3 silt=vec3(.198,.119,.062)*(.771+.713*desat);
        vec3 clay0=mix(clay,silt,smoothstep(.23,.82,patches.g));
        // Lay alternating chevron impressions along the two wheel tracks.
        float x0=between-.7325;
        float phase=(p.y+abs(x0)*.734+(step(0.,x0)-.5)*.021)*14.219;
        float lod=1.-smoothstep(.141,.651,fwidth(phase));
        float lug=stripe(fract(phase)-.5,.15)*stripe(x0,.112)*lod;
        float edgeLight=stripe(fract(phase+.18)-.5,.059)*stripe(x0,.115)*lod;
        float soil=1.-.323*groove-.237*lug+.19*edgeLight;
        float pebbles=smoothstep(.741,.948,noise.b)*smoothstep(.241,.506,patches.g);
        clay0=clay0*soil+pebbles*vec3(.189,.151,.117);
        clay0=mix(clay0,vec3(.056,.097,.022)*(.911+.634*field+.683*grain),crown*(1.-width*.717));
        vec3 track0=mix(clay0,grass*(.649+field*1.244),verge0);
        albedo=mix(track0,silt*.564,pool);
        wet=pool;
    }
`;
export const trailLight=`
    if(sky.w>.5){
        // Difference between rough, opaque soil and smoother pockets of standing water.
        vec2 rel=vec2(abs(loc.x)-.7325,abs(loc.z+1.15)-1.15);
        float radius=length(rel);
        float impulse=smoothstep(.5,5.,abs(lamp.w))*(1.-smoothstep(.19,1.28,radius));
        float ring=sin(62.*radius-road.w*25.)*impulse;
        vec2 wave=vec2(rough,grain)*.008+vec2(.004,.012)*ring+
            vec2(.003,.004)*sin(p.y*86.+road.w*5.45+patches.b*18.);
        vec2 uv0=clamp(gl_FragCoord.xy/screenPixels+wave,.002,.998);
        vec4 mirror=texture2D(vanMirror,uv0);
        vec3 n=normalize(vec3(wave.x*4.,1.,wave.y*4.));
        vec3 ray=reflect(eye,n);
        float low=1.-smoothstep(.054,.39,ray.y);
        float trees=texture2D(gravel,vec2(ray.x*.622,ray.z*.85)).g;
        vec3 ambientSky=mix(fogColor(ray),vec3(.217,.386,.557)*(1.-.932*sky.x),smoothstep(.155,.892,ray.y));
        ambientSky*=1.-low*smoothstep(.313,.553,trees)*.911;
        ambientSky+=pow(sat(dot(ray,sun)),98.)*vec3(2.071,1.485,.694)*(1.-sky.x);
        vec3 refl=ambientSky*(1.-mirror.a)+mirror.rgb;
        float dielectric=.067+.901*pow(1.-sat(dot(-eye,n)),4.27);
        float turbid=.117+sat((hollow-.44)*.715)*.262;
        float foam=(.282+.642*grain)*impulse*(.54+.46*ring);
        vec3 water=mix(rgb*.669,refl,sat(dielectric+turbid))+foam*vec3(.311,.205,.135)*(1.-.786*sky.x);
        float wetClay=(1.-smoothstep(1.1,2.381,abs(p.x)))*smoothstep(.043,.354,hollow);
        rgb=mix(rgb,water,max(pool,.162*wetClay));
    }
`;

/**
 * Planar reflection of the real animated exterior. Discard small fittings
 * below the reflected pixel footprint and share the vertex and pose buffers.
 */
export function reflection(model,paint,small) {
    const scene=new T.Scene();
    const mirror=new T.WebGLRenderTarget(small?252:464,small?169:285,{depthBuffer:true});
    const geo=new T.BufferGeometry();
    for(const [k,attr] of Object.entries(model.geom.attributes))geo.setAttribute(k,attr);
    const indices=[],ix=model.indexStreams[1].faces.array;
    // At 464 px a 4.4 m side view spans about 9.5 mm per texel (SGR fig. 1.5).
    // Cluster the reflection indices only, within one rigid part at a time.
    // Keep the original buffers for picking, inspection and the two vehicle LODs.
    const cells=new Map(),scale=1/((small?.012:.009)*65535),q=model.raw;
    const span=new T.Vector3();
    function representative(i){
        const k=i*10;
        const key=Math.round(q[k]*span.x)+1024*(Math.round(q[k+1]*span.y)+1024*Math.round(q[k+2]*span.z));
        const prev=cells.get(key);
        if(prev!==undefined)return prev;
        cells.set(key,i);return i;
    }
    for(const p of model.parts){
        if(p.radius<.103&&p.layer===0)continue;
        if(Math.abs(p.center.x)<.506&&p.center.z>.759&&p.center.y>-.39&&p.center.y<2.96&&p.radius<.519)continue;
        cells.clear();
        p.box.getSize(span).multiplyScalar(scale);
        const start=indices.length,end=p.lp+p.nl;
        for(let i=p.lp;i<end;i+=3){
            const a=representative(ix[i]),b=representative(ix[i+1]),c=representative(ix[i+2]);
            if(a!==b&&b!==c&&c!==a)indices.push(a,b,c);
        }
        if(indices.length===start)for(let i=p.lp;i<end;i++)indices.push(ix[i]);
    }
    geo.setIndex(indices);
    const mat=new T.ShaderMaterial({
        uniforms:paint.u,side:T.DoubleSide,toneMapped:false,
        vertexShader:boneCode+`
            uniform highp sampler2D palette;
            uniform vec3 lacquer;
            uniform vec4 lamps;
            uniform float night;
            varying vec3 color0;
            void main(){
                mat4 m=memberPose(memberIndex);
                vec3 p=(m*vec4(restCoord(position),1.)).xyz;
                vec3 loc=vec3(p.x,-.036-p.z,-p.y);
                vec3 n=mat3(m)*unpackUnitNormal(normal.xy);
                int ix=int(surfaceInfo.x+.5);
                vec3 tone=texelFetch(palette,ivec2(ix,0),0).rgb;
                if(ix==1||ix==2||ix==17)tone=lacquer;
                if(ix==3||ix==4)tone=vec3(.037,.072,.062);
                float diff=.486+.927*max(0.,dot(n,vec3(-.278,-.926,.205)));
                color0=tone*diff*(1.-.88*night);
                if(ix==40||ix==41)color0+=lamps.x*vec3(.924,.837,.661);
                if(ix==44||ix==45)color0+=lamps.y*vec3(.926,.037,.006);
                if(m[3].w<.5)loc=vec3(0.);
                gl_Position=projectionMatrix*viewMatrix*vec4(loc,1.);
            }
        `,
        fragmentShader:`varying vec3 color0;
        void main(){gl_FragColor=vec4(color0,1.);}`
    });
    const vehicle=new T.Mesh(geo,mat);
    vehicle.frustumCulled=false;scene.add(vehicle);
    const clear=new T.Color();
    return {map:mirror.texture,triangles:indices.length/3,draw(renderer,camera,screen,extra=null) {
        if(extra&&extra.parent!==scene)scene.add(extra);
        renderer.getDrawingBufferSize(screen);
        const rt=renderer.getRenderTarget();
        renderer.getClearColor(clear);
        const alpha=renderer.getClearAlpha();
        renderer.setClearColor(0,0);
        renderer.setRenderTarget(mirror);
        renderer.render(scene,camera);
        renderer.setRenderTarget(rt);
        renderer.setClearColor(clear,alpha);
    }};
}

/** Sample actual earlier positions rather than translating all drops with
 * the vehicle. Released spray carries on after braking, steering or reversing.
 * A uniform array of 27 vec4 values stores the last 1.30 s of the path. */
export function roosterTail(rand,small,u) {
    const n=small?4332:11264;
    const geo=new T.BufferGeometry();
    const seeds=new Float32Array(n*12),uv=new Float32Array(n*8),indices=[];
    for(let i=0;i<n;i++){
        const xyz=[rand(),rand(),(i+rand())/n];
        for(let j=0;j<4;j++)seeds.set(xyz,i*12+j*3);
        uv.set([-1,-1,1,-1,1,1,-1,1],i*8);
        const j=i*4;
        indices.push(j,j+1,j+2,j+2,j+3,j);
    }
    geo.setIndex(indices);
    geo.setAttribute('position',new T.BufferAttribute(seeds,3));
    geo.setAttribute('uv',new T.BufferAttribute(uv,2));
    const trail=new Float32Array(4*27);
    const times=[];
    const vertexShader=`
        uniform vec4 road;
        uniform vec4 sky;
        uniform vec4 lamp;
        uniform float viewport;
        uniform vec4 path0[27];
        varying vec4 pigment;
        varying vec2 coord;
        varying vec2 sun2;
        varying float viewDot;
        float remap(float x){return clamp(x,0.,1.);}
        void main(){
            float age=fract(position.z+road.w/1.26)*1.26;
            float f=age*20.;
            int idx=int(floor(f));
            vec4 r=mix(path0[idx],path0[idx+1],fract(f));
            float speed=r.y;
            float sign0=speed>=0.?1.:-1.;
            float side=position.x>.5?1.:-1.;
            float axle=position.y>.5?-2.3:0.;
            float ford=.5+.3*sin((r.x+axle)*.473+.731)+.2*sin((r.x+axle)*.849+.347);
            float a=fract(position.x*71.457);
            float b=fract(position.y*19.814);
            float c=fract(a*17.82+position.z*19.83);
            float d=fract(position.y*199.+position.z*36.);
            float v=remap(abs(speed)*.131);
            float jet=remap(.067+abs(speed)*.172)*(.498+.665*smoothstep(.094,.855,ford));
            float kick=.855+.145*sin((r.x+axle)*9.659+side);
            float lift=jet*kick*(.515+4.575*pow(a,1.657));
            float xdot=jet*(.44+1.374*b+.712*a);
            float dz=(.307-b*.631)*speed;
            if(d>.821){
                // Denser sheets at the leading edge, under the more widely scattered clods.
                lift=jet*(1.103+1.964*c);
                dz=.343*speed+sign0*(b-.5)*1.381;
                xdot=jet*(1.551+.167*c+.309*b);
            }
            vec3 p=vec3(side*(.733+.094*c+age*xdot)+r.z-road.y,
                        .046+age*(lift-4.905*age),r.x-road.x+axle-sign0*(.163+.152*c)+age*dz);
            p.x+=road.z*p.z-r.w*axle;
            vec3 velocity=vec3(side*xdot,lift-9.81*age,dz-lamp.w);
            vec4 view=viewMatrix*vec4(p,1.);
            vec3 dir=mat3(viewMatrix)*velocity;
            vec2 along=normalize(dir.xy+vec2(.0001));
            float rad=.0021+.01271*pow(c,4.16);
            if(d>.821)rad*=1.42;
            float limit0=-view.z/max(1.,viewport);
            float width=max(limit0*.615,rad*min(1.3,1.28-.9*age));
            float height=width*(1.11+a*.761)+.00156*length(dir.xy);
            view.xy+=vec2(along.y,-along.x)*width*uv.x+along*height*uv.y;
            gl_Position=projectionMatrix*view;
            float vis=smoothstep(.026,.419,abs(speed))*(1.-smoothstep(1.18,1.25,age));
            if(p.y<-.01||-view.z<.093)vis=0.;
            vec3 tint=mix(vec3(.016,.008,.003),vec3(.163,.088,.041),b);
            float water=smoothstep(.697,.99,d);
            tint=mix(tint,vec3(.297,.191,.107),water*.502);
            float nearLamps=remap(p.z+.5)*(1.-smoothstep(.781,1.482,abs(p.x)))*lamp.x;
            tint*=vec3(1.,.876,.717)*(1.-sky.x*.896+.951*nearLamps);
            pigment=vec4(tint,vis*min(.991,.292+5.23*v)*(.994-.287*water));
            coord=uv;
            vec3 sun0=mat3(viewMatrix)*normalize(vec3(-.279,.207,.957));
            sun2=vec2(dot(vec2(along.y,-along.x),sun0.xy),dot(along,sun0.xy));
            viewDot=sun0.z;
        }`;
    const fragmentShader=`
        varying vec4 pigment;
        varying vec2 coord;
        varying vec2 sun2;
        varying float viewDot;
        void main(){
            float rr=dot(coord,coord);
            if(rr>1.||pigment.a<.004)discard;
            float z=sqrt(max(0.,1.-rr));
            vec3 N=vec3(coord,z);
            vec3 L=vec3(sun2,viewDot);
            float lit=dot(N,L);
            float glint=pow(max(0.,dot(N,normalize(L+vec3(.0,.0,1.)))),48.);
            vec3 color=pigment.rgb*(.315+1.284*max(lit,.0)+.184*rr*rr)+
                     vec3(1.,.917,.831)*glint*min(.716,4.78*pigment.g);
            gl_FragColor=vec4(color,pigment.a*(1.-smoothstep(.449,.994,rr)));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`;
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
        uniforms:{...u,path0:{value:trail}},transparent:true,side:T.DoubleSide,
        depthWrite:false,forceSinglePass:true,vertexShader,fragmentShader
    }));
    mesh.frustumCulled=false;
    mesh.renderOrder=5;
    let last=-1,rest=0;
    function frame(s,on) {
        mesh.visible=on;
        if(!on){times.length=0;last=-1;return}
        const now=s.tourTime,speed=s.kmh/3.6;
        if(last>=0&&(now<last||now-last>.37))times.length=0;
        if(Math.abs(speed)>.027)rest=now+1.3;
        last=now;
        if(!times.length){
            for(const dt of [1.42,.002])times.push([now-dt,s.travel-dt*speed,speed,s.lateral||0,s.yaw||0]);
        }
        const sample=[now,s.travel,speed,s.lateral||0,s.yaw||0];
        const oldest=times.length-2;
        if(oldest>0&&now-times[oldest][0]<.006)times[oldest+1]=sample;
        else times.push(sample);
        while(times.length>2&&times[1][0]<now-1.41)times.shift();
        let k=times.length-2;
        for(let i=0;i<27;i++){
            const t=now-i*.05;
            while(k>0&&times[k][0]>t)k--;
            const a=times[k],b=times[k+1];
            const mix=Math.min(1,Math.max(0,(t-a[0])/Math.max(.00001,b[0]-a[0])));
            for(let j=0;j<4;j++)trail[i*4+j]=a[1+j]*(1-mix)+b[1+j]*mix;
        }
        mesh.visible=now<rest;
    }
    return {mesh,frame,count:n,history:trail};
}
