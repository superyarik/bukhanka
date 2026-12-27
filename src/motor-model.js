/** Engine inspection scene, separate from the body and its four LODs.
 * Blender coordinates, millimetres. Each physical chain pivot is advanced
 * in unwrapped pitch units, including the two counterrotating idlers. */
import * as T from 'three';
import {V,tau,world} from './asset.js';

const rad=Math.PI/180;
const phase=(v,period)=>v-Math.floor(v/period)*period;
const tones=[0xd27933,0x899096,0x489cbd,0x9284ae];
export const names=['Рабочий ход','Выпуск','Впуск','Сжатие'];
const set=(q,x,y,z,a=0,k=1)=>{
    const c=Math.cos(a),s=Math.sin(a);
    return q.set(c,0,k*s,x, 0,1,0,y, -s,0,k*c,z, 0,0,0,1);
};
function camLift(c,angle){
    const t=Math.abs(phase((angle-c.mid)*rad/2+Math.PI,tau)-Math.PI);
    if(t<c.knee)return c.height-c.d*(1-Math.cos(t));
    if(t<c.width)return c.flank*(1-Math.cos(c.width-t));
    return 0;
}
function pin(q,d,j,i,angle){
    const t=phase(i+angle/360*d.pitchRate[j],d.links[j])*d.pathSteps;
    const k=Math.floor(t),a=d.paths[j][k],b=d.paths[j][k+1],f=t-k;
    const val=n=>a[n]+(b[n]-a[n])*f;
    return set(q,val(0),d.centres[j?'J':'K'][1],val(1),val(2),val(3));
}
export function solveMotor(d,phi,shafts,pistons){
    for(let i=0;i<4;i++){
        const s=pistons[i],a=phi-d.fire[i],r=a*rad;
        s.x=d.crank*Math.sin(r);s.z=d.crank*Math.cos(r);
        s.h=s.z+Math.sqrt(d.rod*d.rod-s.x*s.x);
        s.b=-Math.asin(s.x/d.rod);s.phase=phase(a,720);
        s.lift[0]=camLift(d.cam[0],a);s.lift[1]=camLift(d.cam[1],a);
    }
    for(const {mat:q,desc:[mode,j,i,p]} of shafts){
        if(mode==='fixed')continue;
        if(mode==='crank'){set(q,0,0,0,phi*rad);continue}
        if(mode==='joint'){
            const [x,y,z]=d.centres[j];
            set(q,x,y,z,phi*rad*d.rates[j]);continue;
        }
        if(mode==='link'){pin(q,d,j,i,phi);continue}
        if(mode==='piston'){set(q,0,d.cylinders[j],pistons[j].h);continue}
        if(mode==='rod'){
            const {x,z,b}=pistons[j];set(q,x,d.cylinders[j],z,b);continue;
        }
        const c=d.cam[j],l=pistons[i].lift[j],spring=mode==='coil';
        const s=spring?57.4:-l;
        set(q,c.seatX+Math.sin(c.tilt)*s,d.cylinders[i]+p,c.seatZ+Math.cos(c.tilt)*s,c.tilt,
            spring?1-l/(c.length-c.r-21.4-57.4):1);
    }
}
export function readMotor(bytes){
    if(new TextDecoder().decode(bytes.subarray(0,4))!=='ZMZ1')throw Error('Engine data format');
    const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(4,true);
    const meta=JSON.parse(new TextDecoder().decode(bytes.subarray(8,8+size)));
    const geometries=meta.meshes.map(([key,n,count,lo,step,offset])=>{
        const start=bytes.byteOffset+8+size+offset;
        const x=new Uint16Array(bytes.buffer,start,n*3);
        const t=new Int8Array(bytes.buffer,start+6*n,4*n);
        const faces=new Uint16Array(bytes.buffer,start+10*n,count);
        const xyz=new Float32Array(3*n),norm=new Int8Array(3*n),colors=new Uint8Array(3*n);
        const color=new T.Color('#'+meta.mats[key][0]),cut=new T.Color(0xbf5b41);
        for(let i=0;i<n;i++){
            const c=t[i*4+3]?cut:color;
            colors[i*3]=Math.round(c.r*255);
            colors[i*3+1]=Math.round(c.g*255);
            colors[i*3+2]=Math.round(c.b*255);
            for(let j=0;j<3;j++){
                xyz[3*i+j]=x[3*i+j]*step[j]+lo[j];
                norm[3*i+j]=t[i*4+j];
            }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.BufferAttribute(xyz,3));
        g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
        g.setAttribute('color',new T.BufferAttribute(colors,3,true));
        g.setIndex(new T.BufferAttribute(faces.slice(),1));
        g.computeBoundingSphere();g.computeBoundingBox();
        return g;
    });
    return {meta,geometries};
}
const schedule=[[-.42,-.8,1.52,2.25,0xffefd7],[1.3,-.48,.76,1.86,0xe3f4ff],
    [-.72,1.42,.51,2.15,0xf0f6ff],[-.38,-.22,-.63,.65,0xffdda9]];
export class MotorModel {
    constructor(payload){
        const {meta,geometries}=readMotor(payload);
        this.root=new T.Group();
        this.root.rotation.x=-Math.PI*.5;this.root.scale.setScalar(.001);
        this.scene=new T.Scene();this.scene.add(this.root);
        this.timing=meta.timing;
        this.slides=Object.entries(meta.nodes).map(([name,desc])=>({name,desc,mat:new T.Matrix4()}));
        const pivots=Object.fromEntries(this.slides.map(r=>[r.name,r.mat]));
        this.pistons=Array.from({length:4},()=>({lift:[0,0]}));
        const mats={};
        for(const [k,[,metalness,roughness]] of Object.entries(meta.mats)){
            mats[k]=new T.MeshStandardMaterial({metalness,roughness,vertexColors:true});
        }
        this.bins=geometries.map(()=>[]);
        this.objects=meta.instances.map(([idx,name,unit,joint,p,tag,cut,cyl],id)=>{
            const rec={idx,name,unit,joint,tag,cut,cyl,id,parent:pivots[joint],
                matrix:new T.Matrix4(),local:set(new T.Matrix4(),...p)};
            this.bins[idx].push(rec);return rec;
        });
        this.batches=this.bins.map((rows,i)=>{
            const b=new T.InstancedMesh(geometries[i],mats[meta.meshes[i][0]],rows.length);
            b.frustumCulled=false;b.userData.ordinal=i;
            b.instanceMatrix.setUsage(T.DynamicDrawUsage);
            this.root.add(b);
            b.setColorAt(0,new T.Color(1,1,1));
            b.instanceColor.setUsage(T.DynamicDrawUsage);
            return b;
        });
        this.divisions=this.bins.map(()=>[]);
        this.fill=[];
        for(let i=0;i<4;i++){
            const g=new T.CylinderGeometry(47.12,47.12,1,40,1,false);
            const m=new T.MeshBasicMaterial({transparent:true,opacity:.31,depthWrite:false,side:T.DoubleSide});
            m.forceSinglePass=true;
            const volume=new T.Mesh(g,m);
            volume.rotation.x=Math.PI*.5;volume.renderOrder=10+i;
            this.fill.push(volume);this.root.add(volume);
        }
        this.scene.add(new T.HemisphereLight(0xfffcf4,0xede9e4,.53));
        for(const [x,y,z,i,c] of schedule){
            const l=new T.DirectionalLight(c,i);
            l.position.copy(world(V(x,y,z)));this.scene.add(l);
        }
        this.last=NaN;
        this.tint=new T.Color();
    }
    update(ctl){
        const angle=ctl.angle,selected=ctl.hit?.id??-1;
        const state=[ctl.style,ctl.cylinder,+ctl.block,+ctl.pulley,+ctl.shaft,selected].join('-');
        const refresh=state!==this.state;
        if(!refresh&&angle===this.last)return;
        this.state=state;this.last=angle;
        solveMotor(this.timing,angle,this.slides,this.pistons);
        const tint=this.tint;
        for(let j=0;j<this.batches.length;j++){
            const b=this.batches[j],map=this.divisions[j];
            let n=0;
            for(const r of this.bins[j]){
                if(r.cut===1&&!ctl.block||r.cut===2&&!ctl.pulley||r.cut===3&&!ctl.shaft)continue;
                r.matrix.multiplyMatrices(r.parent,r.local);
                map[n]=r;
                if(refresh){
                    if(r.id===selected)tint.setRGB(3.84,1.76,.36);
                    else if(ctl.style==='one'&&r.cyl&&r.cyl!==ctl.cylinder)tint.setRGB(.329,.396,.47);
                    else if(ctl.style==='one'&&r.cyl===ctl.cylinder)tint.setRGB(1.93,1.16,.41);
                    else tint.setRGB(1,1,1);
                    b.setColorAt(n,tint);
                }
                b.setMatrixAt(n++,r.matrix);
            }
            map.length=n;b.visible=n>0;b.count=n;b.instanceMatrix.needsUpdate=true;
            if(refresh)b.instanceColor.needsUpdate=true;
        }
        for(let i=0;i<4;i++){
            const p=this.pistons[i],v=this.fill[i],top=p.h+this.timing.height;
            v.visible=ctl.style==='cycle';
            if(!v.visible)continue;
            const span=Math.max(.5,this.timing.deck+.28-top);
            v.position.set(0,this.timing.cylinders[i],top+span*.5);
            v.scale.y=span;
            const op=Math.floor(p.phase/180)%4;
            v.material.color.setHex(tones[op]);
            v.material.opacity=op===0?.365+.305*(1-p.phase/180):.294;
        }
        this.root.updateMatrixWorld(true);
    }
    pick(rc){
        const hits=[];
        for(const m of this.batches)if(m.visible){
            m.boundingSphere=null;
            rc.intersectObject(m,false,hits);
        }
        if(!hits.length)return null;
        const hit=hits[0],m=hit.object;
        const r=this.divisions[m.userData.ordinal][hit.instanceId];
        const radius=m.geometry.boundingSphere.radius;
        return {record:r,point:hit.point,radius};
    }
    draw(renderer,texture,camera,dark){
        this.scene.environment=texture;
        this.scene.environmentIntensity=dark?.89:1.04;
        renderer.render(this.scene,camera);
    }
}
