import * as T from 'three';
import {unpack,attach,mountKit,activate} from './expedition.js';
import {readBytes} from './payload.js';
import {expand,layout,Refinement} from './streams.js';
import {lineRig} from './brakelines.js';
import {geartrain} from './geartrain.js';
import {solver} from './solver.js';
import {MeshoptDecoder} from 'meshoptimizer/decoder';

export const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const world = a=>V(a.x,a.z,-a.y);
export const local = a=>V(a.x,-a.z,a.y);
export const mat = ()=>new T.Matrix4();
export const clamp = (x,min=0,max=1)=>Math.max(min,Math.min(x,max));
export const ease = x=>(x=clamp(x),x*x*(3-2*x));
export const lerp = (a,b,f)=>a+(b-a)*f;
export const tau = 2*Math.PI;
export const wrap = x=>x-Math.floor(x);
const tick=()=>new Promise(r=>setTimeout(r,0));
const unitX=V(1,0,0),unitY=V(0,1,0),unitZ=V(0,0,1);
const running=new Set('frame engine trans axleF axleR shafts spare pipe Wheel_FL Wheel_FR Wheel_RL Wheel_RR tankL tankR radiator'.split(' '));
const mechanical=new Set('engine trans axleF axleR shafts Wheel_FL Wheel_FR Wheel_RL Wheel_RR'.split(' '));
const chassisOnly=new Set('engine trans axleF axleR shafts'.split(' '));
const freeRoof=new Set('roof liner'.split(' '));
const reName=s=>s.replace(/\.\d+$/u,'');
const pivot=V();
const translation=mat();
function rotate(m,axis,origin,theta) {
    m.makeRotationAxis(axis,theta);
    pivot.copy(origin).applyMatrix4(m).sub(origin).negate();
    return m.setPosition(pivot);
}
export function channel(target,k,steps) {
    const n=steps.length/12-1;
    const x=clamp(k)*n, r=clamp((x|0)-1,0,n-3), z=x-r;
    // Four-point interpolation keeps rotating parts rigid at fractional input values.
    const a=-(z-1)*(z-2)*(z-3)/6,b=z*(z-2)*(z-3)/2,c=-z*(z-1)*(z-3)/2,d=z*(z-1)*(z-2)/6;
    const e=target.elements;
    for(let i=0;i<12;i++){
        const j=r*12+i;
        e[(i%4)*4+Math.floor(i/4)]=a*steps[j]+b*steps[j+12]+c*steps[j+24]+d*steps[j+36];
    }
    return target;
}
function partControl(p) {
    const s=p.name, d=p.center.x>0?'L':'R';
    if(/^Стекло • Кабина/.test(s)) return 'Glass'+d;
    if(/^Клеймо стекла/.test(s)&&p.group.startsWith('Door_F'))return 'Glass'+d;
    const y=p.center.y;
    if(/^Клеймо стекла/.test(s)&&y>2.42&&y<2.71)return 'Slide'+d+'3';
    if((s==='Стойка стекла'||s==='Направляющая стекла')&&(Math.abs(y-1.347)<.003||Math.abs(y-2.443)<.003))
        return 'Slide'+d+(y<1.86?'2':'3');
    if(/^Стекло • [ЛП] [23]|Защёлка форточки/.test(s))return 'Slide'+d+(y<1.86?'2':'3');
    if(s==='Треугольник форточки'||s==='Поворотная ручка')return 'Vent'+d;
    if(/^(Валик|Кольцо рукоятки|Диск рукоятки|Стеклоподъёмник)$/.test(s))return 'Crank'+d;
    if(/^(Пробка бака|Обойма пробки|Барашек пробки|Замок пробки|Паз сердечника)$/.test(s))return 'Tank'+d;
    if(s==='Воздухозаборник')return 'Vent';
    if(p.section==='cover')return 'Cover';
    return '';
}
export function actionFor(p) {
    if(!p)return '';
    if(p.control)return p.control.replace('Crank','Glass');
    if(p.group.startsWith('Door_'))return p.group;
    if(p.group.startsWith('Wiper_')||/дворника|стеклоочистителя/.test(p.name))return 'Sweep';
    if(p.group==='Steering')return /^(Ступица руля|Знак на руле|Щиток руля|Кант клавиши сигнала)/.test(p.name)?'Horn':'Steer';
    if(p.section==='shafts'||p.group.startsWith('Wheel_'))return 'Drive';
    if(p.section==='engine')return 'Motor';
    if(/^lamps|^tails/.test(p.section)||p.name==='Стоп-сигнал')return 'Lamps';
    if(p.name==='Панель крыши')return 'Roof';
    if(/горловины/.test(p.name)&&p.section!=='engine')return 'Tank'+(p.center.x>0?'L':'R');
    return '';
}
export async function archive(name) {
    const src=document.getElementById('b-'+name);
    const arr=await readBytes(src);
    if(arr[0]!==31||arr[1]!==139){src.remove();return arr}
    const stream=new Blob([arr]).stream().pipeThrough(new DecompressionStream('gzip'));
    const out=new Uint8Array(await new Response(stream).arrayBuffer());
    src.remove();return out;
}

export class Vehicle {
    constructor(meta,rig,points,indices,stream=null) {
        this.stream=stream;
        this.meta=meta;
        this.rig=rig;
        this.rigid=mat();
        this.look=mat();
        this.parts=[];
        this.geom=new T.BufferGeometry();
        this.poseData=new Float32Array(1024*Math.ceil((meta.parts.length+204)/256)*4);
        this.bones=new T.DataTexture(this.poseData,1024,this.poseData.length/4096,T.RGBAFormat,T.FloatType);
        this.bones.needsUpdate=true;
        const sections=this.sections=Object.fromEntries(rig.sections.map(s=>[s.id,{...s,offset:V(...s.offset),center:V(),box:new T.Box3(),move:V(),ids:[]}]));
        const q=new Uint16Array(points.buffer);
        this.raw=q;
        const span=new Float32Array(this.poseData.length/2);
        this.extents=new T.DataTexture(span,512,span.length/2048,T.RGBAFormat,T.FloatType);
        this.extents.needsUpdate=true;
        // Complementary motions are exported directly from the mechanical door rig.
        const detail=rig.extras, driven=new Map(), actions=new Map();
        for(const i of detail.shield.all)driven.set(i,'Shield');
        for(const [i,n] of Object.entries(detail.levers))actions.set(+i,['','Shift','Front_Hubs','Low_Range'][n]);
        this.hood=Object.fromEntries(Object.entries(detail.hood).map(([k,a])=>[k,{pivot:V(...a.pivot),ids:a.ids}]));
        this.shieldPivot=V(...detail.shield.hinge);
        this.shieldPins=detail.shield.locks.map(p=>({p:V(...p.axis),ids:p.ids}));
        for(const [key,ids] of Object.entries(detail.handles||{}))for(const id of ids)actions.set(id,key);
        for(const [key,ids] of Object.entries(detail.slide))for(const id of ids)driven.set(id,key);
        for(const [key,id] of Object.entries(detail.companion))actions.set(id,key);
        for(const tr of detail.turn)for(const id of tr.indices){
            actions.set(id,tr.key);
            if(tr.crank)driven.set(id,tr.key.replace('Glass','Crank'));
        }
        // Keep quantisation local to each part. Very small fasteners remain stable during the orbit.
        for(let i=0;i<meta.parts.length;i++){
            const rec=meta.parts[i];
            const [fullName,group,id,layer,nv,ni,x,y,z,w,d,h,full,light,nl,v0]=rec;
            const section=rig.group[id], g=sections[section];
            const box=new T.Box3(V(x,y,z),V(x+w,y+d,z+h));
            g.box.union(box);g.ids.push(i);
            const center=box.getCenter(V());
            const item={i,id,name:reName(fullName),fullName,group,section,g,layer,center,radius:Math.hypot(w,d,h)*.5,box,
                matrix:mat(),extra:id!==i,full,light,ni,nl,visible:true,random:wrap(Math.sin(79.74*i+3.474)*127812.9)};
            item.control=driven.get(i)||partControl(item);
            item.gear=detail.gears?.[i];
            item.brake=detail.brakes?.[i];item.seat=detail.salon?.[i];
            item.catalog=detail.codes?.[i]||'';
            item.action=actions.get(i)||actionFor(item);
            item.trim=detail.service[i];
            this.parts.push(item);
            span.set([x,y,z,1.,w,d,h,1.],i*8);
        }
        for(const g of Object.values(sections))g.box.getCenter(g.center);
        this.motions=new Map();
        for(const p of this.parts) {
            const j=p.random,z=wrap(27.217*j),a=tau*wrap(194.71*j);
            p.axis=V(Math.cos(a),Math.sin(a),z*2-1).normalize();
            const r=clamp(.17+.49*j+.14*z,.115,.808)/(1+.46*p.radius);
            p.delta=V().subVectors(p.center,p.g.center).multiplyScalar(.237+.318*z).addScaledVector(p.axis,r);
            const lateral=V(.64278761,-.76604444,0);
            const ex=p.center.clone().add(p.g.offset).sub(V(0,1.16,1.04)).dot(lateral);
            p.delta.addScaledVector(lateral,.347*ex+.288*Math.tanh(ex*1.31));
            p.axis.crossVectors(p.axis,z>.5?unitZ:unitX).normalize();
            p.spin=(j-.5)*.995/(1+p.radius);
            if(p.control) {
                if(!this.motions.has(p.control))this.motions.set(p.control,[]);
                this.motions.get(p.control).push(p);
            }
        }
        this.secondary=detail.turn.map(tr=>({...tr,o:V(...tr.pivot),a:V(...tr.axis).normalize(),nodes:tr.indices.map(i=>this.parts[i])}));
        // Every glass, cable and spindle shares the hinge as its outermost transform.
        for(const [name,mode] of Object.entries(rig.modes))for(const tr of mode.tracks) {
            tr.m=new Float32Array(tr.m);
            tr.nodes=tr.ids.map(i=>this.parts[i]);
            if(name==='Tyres')tr.arcs=['FL','FR','RL','RR'].map(tag=>[tag,tr.nodes.filter(p=>p.group==='Wheel_'+tag)]).filter(([,subset])=>subset.length);
        }
        for(const m of rig.motors){m.o=V(...m.o);m.axis=V(...m.axis).normalize()}
        const vbo=new T.InterleavedBuffer(q,10);
        this.geom.setAttribute('position',new T.InterleavedBufferAttribute(vbo,3,0,true));
        this.geom.setAttribute('memberIndex',new T.InterleavedBufferAttribute(vbo,1,3,false));
        this.geom.setAttribute('normal',new T.InterleavedBufferAttribute(vbo,2,4,false));
        this.geom.setAttribute('surfaceInfo',new T.InterleavedBufferAttribute(vbo,2,6,false));
        this.geom.setAttribute('uv',new T.InterleavedBufferAttribute(vbo,2,8,true));
        this.geom.boundingSphere=new T.Sphere(V(0,1.18,1.),13.);
        // Group contiguous triangles without breaking object-local index ranges for picking.
        this.indexStreams=indices.map((arr,level)=>{
            const len=[0,0,0],groups=[];
            const base=meta.kit?.base??this.parts.length;
            for(const p of this.parts) {
                if(p.i<base)len[p.layer]+=level?p.nl:p.ni;
                p[level?'lp':'hp']=level?p.light:p.full;
            }
            let cursor=0;
            for(let j=0;j<3;j++){groups.push([cursor,len[j],j]);cursor+=len[j]}
            if(meta.kit){groups.push([cursor,meta.kit.indices[level],0]);cursor+=meta.kit.indices[level]}
            if(cursor!==arr.length)throw Error('Index mismatch');
            return {faces:new T.BufferAttribute(arr,1),groups};
        });
        this.support=Object.entries(meta.hull||{}).map(([k,points])=>({points,part:this.parts[+k]}));
        if(meta.kit)for(const p of this.parts.slice(meta.kit.base)){
            const {min:a,max:b}=p.box,points=[];
            for(const x of [a.x,b.x])for(const y of [a.y,b.y])for(const z of [a.z,b.z])points.push(x,y,z);
            this.support.push({points,part:p});
        }
        // Identify the moving members by their exported Blender parents.
        for(const [key,ids] of Object.entries(rig.pins)){
            for(const i of ids)this.parts[i].mechanism=key;
        }
        this.coupled=solver(rig,this.parts);
        this.train=geartrain(rig,this.parts);
        this.flex=lineRig(this);
        this.sortedModes=Object.entries(this.rig.modes).sort(([a],[b])=>+a.startsWith('Lift')-+b.startsWith('Lift'));
        this.leaves=this.parts.filter(p=>p.name==='Лист рессоры'||p.name==='Подрессорник');
        this.ordered=this.parts.slice().sort((a,b)=>a.hp-b.hp);
        mountKit(this);activate(this,'stock');
        this.detail(false);
        this.assemble({});
    }
    activate(key){activate(this,key)}
    detail(compact) {
        this.requestCompact=!!compact;
        this.applyView();
    }
    // Use full resolution in the parts magnifier, even on a phone. Submit just the
    // visible triangles instead of processing the entire car with a visibility flag.
    // One dynamic buffer is shared across selections, with an explicit range per layer.
    applyView() {
        const narrow=this.state?.single!=null||!!this.state?.only;
        let filtered=narrow&&this.visibleCount>0&&this.visibleCount<=3*360000;
        let compact=!!this.requestCompact&&!filtered;
        if(!compact&&this.stream&&!this.stream.ready(filtered)){
            compact=true;filtered=false;
        }
        if(this.filtered===filtered&&this.compact===compact&&(!filtered||!this.maskChanged))return;
        this.filtered=filtered;
        this.compact=compact;
        const ix=this.indexStreams[+this.compact];
        this.geom.clearGroups();
        if(filtered){
            const pool=this.selectedIndex??=new T.BufferAttribute(new Uint32Array(360000*3),1).setUsage(T.DynamicDrawUsage);
            let cursor=0,start=0,last=-1;
            for(const p of this.ordered){
                if(!p.visible)continue;
                if(p.layer!==last){
                    if(cursor>start)this.geom.addGroup(start,cursor-start,last);
                    start=cursor;last=p.layer;
                }
                p.indexOffset=cursor;
                pool.array.set(ix.faces.array.subarray(p.hp,p.hp+p.ni),cursor);
                cursor+=p.ni;
            }
            if(cursor>start)this.geom.addGroup(start,cursor-start,last);
            pool.clearUpdateRanges();pool.addUpdateRange(0,cursor);
            pool.needsUpdate=true;
            this.geom.setIndex(pool);this.geom.setDrawRange(0,cursor);
            this.maskChanged=false;
            return;
        }
        this.geom.setIndex(ix.faces);
        const groups=this.variant==='stock'?ix.groups.slice(0,3):ix.groups;
        this.geom.setDrawRange(0,groups.reduce((n,g)=>n+g[1],0));
        for(const group of groups)this.geom.addGroup(...group);
        this.maskChanged=false;
    }
    special(k,m) {
        for(const p of this.motions.get(k)||[]) {
            p.matrix.premultiply(m);
        }
    }
    hardware(s) {
        const r=this.rigid;
        if(s.Vent)this.special('Vent',rotate(r,unitX,V(0,-.911,1.023),.95993*s.Vent)
            .premultiply(translation.makeTranslation(0,-.014*ease(s.Vent*6),0)));
        if(s.Shield){
            const f=clamp(s.Shield/.14);
            for(const pin of this.shieldPins){
                rotate(r,unitZ,pin.p,-tau*f).premultiply(translation.makeTranslation(0,0,-.01425*f));
                for(const i of pin.ids)this.parts[i].matrix.copy(r);
            }
            this.special('Shield',rotate(r,unitX,this.shieldPivot,-1.334*clamp((s.Shield-.14)/.86)));
        }
        if(s.Cover) {
            const f=s.Cover,h=this.hood;
            const pivot=(joint,axis,theta)=>{
                rotate(r,axis,joint.pivot,theta);
                for(const i of joint.ids)this.parts[i].matrix.premultiply(r);
            };
            for(const sign of [-1,1])pivot(h['latch'+sign],unitY,-sign*1.375*ease(f/.154));
            pivot(h.stay,unitX,-2.31*ease((f-.69)/.235));
            pivot(h.panel,unitX,1.113*ease((f-.16)/.535)-.043*ease((f-.927)/.073));
            for(const i of h.stay.ids)this.parts[i].matrix.premultiply(r);
        }
        for(const tr of this.secondary) {
            const f=s[tr.key];
            if(!f)continue;
            const t=tr.motion==='latch'?ease(f*6):tr.motion==='vent'?clamp((f-.16)/.84):f;
            rotate(r,tr.a,tr.o,t*tr.angle);
            for(const p of tr.nodes)p.matrix.premultiply(r);
        }
        for(const side of ['L','R']) {
            const sign=side==='L'?1:-1;
            const window=s['Glass'+side]||0;
            if(window) {
                this.special('Glass'+side,r.makeTranslation(sign*.049*window,0,-.401*window));
            }
            for(const j of [2,3]){
                const key='Slide'+side+j;
                if(s[key])this.special(key,r.makeTranslation(-sign*.018*ease(s[key]*8),(j===2?.349:-.215)*clamp((s[key]-.125)/.875),0));
            }
            const tank=s['Tank'+side]||0;
            if(tank){
                const p=V(sign*.879,sign<0?.626:1.164,.826);
                rotate(r,V(sign*.501,0,.866).normalize(),p,2.1*ease(tank*2));
                this.special('Tank'+side,r.premultiply(translation.makeTranslation(sign*.134*ease(tank*1.35-.35),.069*ease(tank*1.42-.42),.023*ease(tank*2))));
            }
        }
    }
    assemble(s) {
        this.state=s;
        for(const p of this.parts)p.matrix.identity();
        this.hardware(s);
        s.rearView?.orient();
        const m=this.rigid;
        for(const [key,mode] of this.sortedModes) {
            let value=s[key]??(key==='Front_Hubs'?1:0);
            if(key.startsWith('Latch'))value=clamp(Math.max(value,10*(s['Door_R'+key.slice(-1)]||0)));
            if(key==='Door_RL'||key==='Door_RR')value=this.isCombi?clamp((value-this.meta.kit.interval.Doors[0])/(1-this.meta.kit.interval.Doors[0])):clamp((value-.1)/.9);
            if(key==='Tyres'&&(s.arcs||s.Split_F||s.Split_R)){
                for(const tr of mode.tracks)for(const [tag,nodes] of tr.arcs){
                    const stand=(s['Split_'+tag[0]]||0)*Math.PI/180*.369*(tag[1]==='L'?1:-1);
                    channel(m,wrap(((s.travel??s.Travel_m??value)+(s.arcs?.[tag]||0)+stand)/mode.stop),tr.m);
                    for(const p of nodes)p.matrix.premultiply(m);
                }
                continue;
            }
            if(value===(key==='Front_Hubs'?1:0))continue;
            const t=(value-mode.start)/(mode.stop-mode.start);
            for(const tr of mode.tracks){
                channel(m,t,tr.m);
                for(const p of tr.nodes)p.matrix.premultiply(m);
            }
        }
        this.steeringAngles=this.coupled(s);
        this.train(s,this.steeringAngles);
        if(s.engine)for(const d of this.rig.motors) {
            rotate(m,d.axis,d.o,s.engine*d.ratio);
            for(const id of d.ids)this.parts[id].matrix.premultiply(m);
        }
        if(this.isCombi)this.expeditionPose(s);
        const amount=clamp(s.explode||0);
        const macro=clamp(amount/.68), micro=clamp((amount-.68)/.32);
        for(const g of Object.values(this.sections)) {
            const f=ease((macro-g.start)/(g.end-g.start));
            g.move.copy(g.offset).multiplyScalar(!s.only?f:0);
        }
        const box=this.bounds||(this.bounds=new T.Box3());
        box.makeEmpty();
        const tmp=new T.Box3();
        const wheelSet=s.only?.startsWith('Wheel_');
        this.visibleCount=0;
        for(const p of this.parts){
            let on=true;
            if(s.single!=null)on=p.id===s.single;
            else if(s.visible)on=s.visible(p,s);
            else if(s.only==='rearPair')on=p.section==='Door_RL'||p.section==='Door_RR'||p.section==='back';
            else if(s.only)on=s.only===p.section;
            else if(s.cut==='chassis')on=running.has(p.section)||
                (!!s.frontKit&&p.section==='frontB'&&(!p.guard||s.frontKit==='on'));
            else if(s.cut==='drive')on=mechanical.has(p.section);
            else if(s.cut==='power')on=chassisOnly.has(p.section);
            else if(s.cut==='roof')on=!freeRoof.has(p.section);
            if(!p.enabled||(p.guard&&s.Shield>.001&&s.single==null))on=false;
            if(p.trim && s.single==null && s.service===p.trim[0] && s.trim>=p.trim[1])on=false;
            const q=p.matrix;
            if(on&&amount>0) {
                if(micro>0) {
                    const t=ease((micro-p.random*.26)/(1-p.random*.26));
                    rotate(m,p.axis,p.center,p.spin*t);
                    q.premultiply(m);
                    const f=s.only?0:1.;
                    if(s.only){
                        const unit=wheelSet?.351:.583;
                        q.elements[12]+=(p.center.x-p.g.center.x+p.axis.x*unit)*t;
                        q.elements[13]+=(p.center.y-p.g.center.y+p.axis.y*unit)*t;
                        q.elements[14]+=(p.center.z-p.g.center.z+p.axis.z*unit)*t;
                    }
                    q.elements[12]+=p.delta.x*t*f;
                    q.elements[13]+=p.delta.y*t*f;
                    q.elements[14]+=p.delta.z*t*f;
                }
                q.elements[12]+=p.g.move.x;q.elements[13]+=p.g.move.y;q.elements[14]+=p.g.move.z;
            }
            if(p.visible!==on)this.maskChanged=true;
            if(on)this.visibleCount+=p.ni;
            p.visible=on;
            if(on&&(amount||s.only||s.fit))box.union(tmp.copy(p.box).applyMatrix4(q));
            const i=p.i*16;
            q.toArray(this.poseData,i);
            const hover=s.hover;
            this.poseData[i+3]=hover&&(hover.p===p.i||hover.group&&p.action===hover.group)?1:on&&s.tint?s.tint(p,s):0;
            this.poseData[i+7]=s.service?1:0;
            this.poseData[i+11]=0;
            this.poseData[i+15]=on?1:0;
        }
        if(s.LiftF||s.LiftR||s.BankF||s.BankR)for(const p of this.leaves){
            const tag=p.center.y<1?'F':'R';
            const b=Math.sin((s['Bank'+tag]||0)*Math.PI/180),lift=(s['Lift'+tag]||0)*.001;
            // Keep the service switch in the integer part. The front spring
            // pad follows the axle as a rigid section, including its roll.
            if(tag==='F'){
                this.poseData[16*p.i+7]+=.125+b;
                this.poseData[16*p.i+11]=lift;
            }else this.poseData[16*p.i+11]=lift-Math.sign(p.center.x)*.44*b;
        }
        this.flex(s);
        if(box.isEmpty()){
            if(this.isCombi)box.set(V(-1.09,-1.18,0),V(1.09,3.685,2.284));
            else box.set(V(-1.09,-1.01,0),V(1.09,3.37,2.07));
        }
        this.applyView();
        this.bones.needsUpdate=true;
    }
    // Save the pose at tap time. Only objects intersected by the ray need
    // high resolution vertices, even if the car moves before they arrive.
    async measure(ray,skipGlass,notify){
        const stream=this.stream;
        const r=new T.Ray(local(ray.origin),local(ray.direction)),m=mat(),q=new T.Ray();
        const parts=[],wanted=new Set();
        for(const p of this.parts){
            if(!p.visible||p.layer===1&&skipGlass)continue;
            q.copy(r).applyMatrix4(m.copy(p.matrix).invert());
            const hose=p.hose?.active?p.hose:null;
            if(!q.intersectsBox(hose?.bounds||p.box))continue;
            const chunk=stream.info.chunks[stream.info.group[p.i]];
            if(chunk&&!chunk.done)wanted.add(chunk);
            parts.push({...p,matrix:p.matrix.clone(),hose:hose?{active:true,bounds:hose.bounds.clone(),stations:hose.stations.map(s=>s.clone())}:null});
        }
        const plane=this.state.sliceVector?.slice();
        if(wanted.size){
            notify();
            const ok=await Promise.all([...wanted].map(c=>stream.request(c)));
            if(ok.includes(false))return false;
        }
        const context={state:{sliceVector:plane},parts,compact:false,raw:this.raw,indexStreams:this.indexStreams};
        return this.pick.call(context,ray,skipGlass,true);
    }
    pick(ray,skipGlass=false,precise=false) {
        const r=new T.Ray(local(ray.origin),local(ray.direction)),m=mat(),q=new T.Ray(),hit=V(),A=V(),B=V(),C=V();
        let best=Infinity,part=null,point;
        const compact=this.compact&&(!precise||this.stream&&!this.stream.complete), values=this.raw,indices=this.indexStreams[+compact].faces.array;
        const read=(point,i,b)=>{
            const k=i*10,a=b.min,m=b.max;
            return point.set(lerp(a.x,m.x,values[k]/65535),lerp(a.y,m.y,values[k+1]/65535),lerp(a.z,m.z,values[k+2]/65535));
        };
        for(const p of this.parts) {
            if(!p.visible||p.layer===1&&skipGlass)continue;
            m.copy(p.matrix).invert();
            q.copy(r).applyMatrix4(m);
            const bent=p.hose?.active?p.hose:null;
            if(!q.intersectsBox(bent?.bounds||p.box))continue;
            const start=compact?p.lp:p.hp,n=(compact?p.nl:p.ni)+start;
            for(let i=start;i<n;i+=3) {
                read(A,indices[i],p.box);read(B,indices[i+1],p.box);read(C,indices[i+2],p.box);
                if(bent){
                    A.applyMatrix4(bent.stations[values[indices[i]*10+8]]);
                    B.applyMatrix4(bent.stations[values[indices[i+1]*10+8]]);
                    C.applyMatrix4(bent.stations[values[indices[i+2]*10+8]]);
                }
                if(!q.intersectTriangle(A,B,C,false,hit))continue;
                hit.applyMatrix4(p.matrix);
                const plane=this.state.sliceVector;
                if(plane&&hit.x*plane[0]+hit.y*plane[1]+hit.z*plane[2]>plane[3])continue;
                const d=hit.distanceToSquared(r.origin);
                if(d<best&&d>.000024){best=d;part=p;point=world(hit)}
            }
        }
        return part?{part,point}:null;
    }
}
export async function vehicle(progress=()=>{}) {
    const hosted=!!document.getElementById('b-core');
    const [data,src,contact,fullBytes,lightBytes,kitBytes]=await Promise.all([
        archive('model'),archive(hosted?'core':'points'),hosted?null:archive('solo'),
        archive('tri'),archive('light'),document.getElementById('b-expedition')?archive('expedition'):null,MeshoptDecoder.ready
    ]);
    const {meta,rig}=JSON.parse(new TextDecoder().decode(data));
    progress(hosted?.49:.21);await tick();
    const kit=unpack(kitBytes,meta);
    const points=new Uint8Array((meta.vertices+(kit?.vertices||0))*20);
    const indices=[fullBytes,lightBytes].map((bytes,i)=>{
        const out=new Uint32Array((i?meta.mobile:meta.triangles)*3);
        MeshoptDecoder.decodeIndexBuffer(new Uint8Array(out.buffer),out.length,4,bytes);
        return out;
    });
    let stream=null;
    progress(.55);await tick();
    if(hosted){
        const info=layout(meta,rig,indices[1]);
        expand(info,info.base,new Uint16Array(points.buffer),src);
        stream=new Refinement(info,points,archive);
    }else{
        MeshoptDecoder.decodeVertexBuffer(points.subarray(0,meta.vertices*20),meta.vertices,20,src);
        // The high byte holds AO for parts viewed outside the assembly.
        if(contact.length!==meta.vertices)throw Error('Incorrect occlusion sample count');
        for(let i=0;i<contact.length;i++)points[20*i+15]=contact[i];
    }
    attach(kit,meta,rig,points,indices);
    progress(.66);await tick();
    return new Vehicle(meta,rig,points,indices,stream);
}
