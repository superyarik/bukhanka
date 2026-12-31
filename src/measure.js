/** Measure the original assembly, never a screen-space distance. The picked points are
 * stored in the coordinates of the part at rest. Each end can therefore move on its own. */
import * as T from 'three';
import {V,world,local,clamp} from './asset.js';

const byId=id=>document.getElementById(id);
export const gauges={custom:'Две точки',base:'Колёсная база',trackF:'Передняя колея',trackR:'Задняя колея',
    jointF:'Передний кардан',jointR:'Задний кардан',side:'Боковая дверь',glass:'Стекло водителя'};
const format=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1,minimumFractionDigits:1});
const mm=v=>format.format(Math.abs(v*1000))+' мм';
const computed=(part,p,label)=>({part,rest:V(...p),label});
function mark(ctx,x,y,symbol,dx,dy,scale,dark) {
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    const fill=dark?'#d1fae1':'#103e32',ink=dark?'#101b15':'#f9fffb';
    ctx.fillStyle=fill;ctx.strokeStyle=ink;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,4.75,0,Math.PI*2);ctx.stroke();ctx.fill();
    ctx.beginPath();ctx.moveTo(dx*6,dy*6);ctx.lineTo(dx*14,dy*14);ctx.stroke();
    ctx.beginPath();ctx.arc(dx*24,dy*24,11.8,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='600 13px -apple-system,system-ui,sans-serif';ctx.fillText(symbol,dx*24,dy*24+.5);
    ctx.restore();
}
export class Tape {
    constructor(app){
        this.app=app;this.pass=0;this.points=[];this.mode='custom';this.through=false;
        this.pad=byId('caliper');this.report=null;
    }
    get active(){return this.app.ui?.panel==='measure'}
    wipe(cancel=true){
        if(cancel)this.pass++;
        this.points=[];this.mode='custom';this.report=null;
        if(this.active)this.app.ui.renderPanel();
        this.app.request();
    }
    open(){
        this.pass++;
        const a=this.app;
        if(this.active){
            if(a.study)a.ui.change('parts',false);
            else a.ui.change('');
            return;
        }
        a.spin=false;a.endTour();a.deselect();a.hover=null;
        clearTimeout(a.delayed);a.lastTap=null;
        if(!this.points.every(p=>!p.part||p.part.visible)||this.mode!=='custom')this.wipe();
        a.ui.change('measure',false);a.request();
    }
    preset(name){
        if(!Object.hasOwn(gauges,name))return;
        if(name==='custom'){this.wipe();return}
        const a=this.app;
        if(!this.active)this.open();
        this.mode=name;
        a.leaveStudy();a.deselect();a.drive.stopBurst();a.drive.stopVehicle();
        a.drive.set('land',0);
        Object.assign(a.d,{only:'',cut:'',slice:0,Steer:0,reverseGear:0,Reverse:0});
        const list=a.model.parts;
        const axis=(i,x,y,label)=>computed(list[i],[x,y,.369],label);
        const wheel=(id,x,y,label)=>axis(id,x*.7325,y,label);
        const f=name==='jointF',front=name==='trackF';
        let points;
        if(name==='base'){
            a.camera('left',true);
            points=[wheel(108,1,0,'Передняя ступица'),wheel(209,1,2.3,'Задняя ступица')];
        }else if(name.startsWith('track')){
            a.camera('bottom',true);
            a.d.cut='chassis';
            const y=front?0:2.3;
            points=[wheel(front?108:209,1,y,'Левая ступица'),wheel(front?208:210,-1,y,'Правая ступица')];
        }else if(name.startsWith('joint')){
            a.camera('bottom',true);
            a.d.cut='drive';
            // Use each cross's own rest centre and animated frame. A point on the
            // tube or an old flange position traces a false circle when the shaft spins.
            const joint=(end,label)=>{
                const ids=a.model.rig.pins['Cross'+end+(f?'_F':'_R')];
                const part=ids.map(i=>list[i]).find(p=>p.name==='046900-2201025-01 • крестовина');
                return {part,rest:part.center.clone(),label};
            };
            points=[joint('A','Раздаточная коробка'),joint('B','Ведущий мост')];
            a.cam.look.copy(world(points[0].rest.clone().lerp(points[1].rest,.5)));
            a.cam.zoom=a.narrow?.404:.413;
        }else if(name==='side'){
            a.camera('hero',true);
            a.cam.az=-1.145;a.cam.pitch=1.044;
            const p=list.find(p=>p.fullName==='Ручка двери.001');const pt=p.center.toArray();
            points=[computed(null,pt,'Ручка при закрытой двери'),computed(p,pt,'Положение ручки')];
            a.drive.set('Door_Side',1);
        }else if(name==='glass'){
            a.camera('left',true);a.cam.look.copy(world(V(.846,-.025,1.374)));a.cam.zoom=.356;
            const p=list.find(p=>p.fullName==='Стекло • Кабина Л'),pt=[.83,.092,1.799];
            const door=list.find(p=>p.fullName==='Ручка двери.002');
            points=[computed(door,pt,'Стекло вверху'),computed(p,pt,'Кромка стекла')];
            a.drive.set('Door_FL',0);
            a.drive.set('GlassL',1);
        }
        this.pass++;
        this.points=points;
        this.report=null;
        a.ui.renderPanel();a.request();
    }
    tap(x,y,through){
        const a=this.app,ray=new T.Raycaster();
        const stream=a.model.stream,skip=this.through||through;
        ray.setFromCamera({x:x/a.width*2-1,y:1-y/a.height*2},a.cam.camera);
        if(!this.waiting&&(!stream||stream.complete))return this.accept(a.model.pick(ray.ray,skip,true));
        // Fetch simultaneously, then place the points in the order tapped.
        const token=this.pass;
        const hit=a.model.measure(ray.ray,skip,()=>a.ui.notice('Уточняем точку по полной сетке…'));
        const task=Promise.all([this.waiting,hit]).then(([,h])=>{
            if(token!==this.pass||!this.active||h===false)return;
            a.ui.notice('');this.accept(h);
        }).catch(()=>a.ui.notice('Не удалось определить точку'));
        this.waiting=task;
        task.finally(()=>{if(this.waiting===task)this.waiting=null});
    }
    accept(hit){
        const a=this.app;
        if(!hit){a.ui.notice('Выберите поверхность машины');return}
        if(this.mode!=='custom'||this.points.length===2)this.wipe(false);
        const q=local(hit.point).applyMatrix4(hit.part.matrix.clone().invert());
        const part=a.model.parts[hit.part.i];
        this.points.push({rest:q,part,label:part.fullName});
        a.request();
    }
    locations(){
        return this.points.map(({rest,part})=>part?rest.clone().applyMatrix4(part.matrix):rest.clone());
    }
    flip(){
        this.through=!this.through;
        this.app.ui.refresh();this.app.request();
    }
    update(){
        const a=this.app;
        if(!this.active||a.minimal){
            if(!this.pad.hidden){this.pad.hidden=true;this.pad.width=1;this.pad.height=1}
            return;
        }
        const coords=this.locations();
        const ends=this.points.map(p=>p.label);
        const live=coords.length===2?coords[1].clone().sub(coords[0]):null;
        const valid=this.points.every(p=>!p.part||p.part.visible);
        this.report={live,distance:live?.length()||0,ends,visible:valid};
        const set=(id,txt)=>{const e=byId(id);if(e&&e.textContent!==txt)e.textContent=txt};
        set('rulerValue',!valid?'Точка скрыта':live?mm(live.length()):coords.length?'Выберите точку Б':'Отметьте точку А');
        for(const [i,n] of ['А','Б'].entries())set('end'+i,n+'    '+(ends[i]||'—'));
        for(const axis of ['x','y','z'])set('span'+axis,live&&valid?mm(live[axis]):'—');
        if(this.mode==='jointF'||this.mode==='jointR'){
            let tilt='—',delta='—';
            if(live&&valid){
                const nominal=this.points[0].rest.distanceTo(this.points[1].rest);
                const change=this.report.distance-nominal;
                const angle=Math.atan2(Math.abs(live.z),Math.hypot(live.x,live.y))*180/Math.PI;
                this.report.tilt=angle;
                this.report.change=change;
                tilt=format.format(angle)+'°';
                delta=(Math.abs(change)<.00005?'':change>0?'+':'−')+mm(change);
            }
            set('shaftAngle',tilt);set('shaftDelta',delta);
        }
        const reset=byId('rulerReset');
        if(reset)reset.disabled=!coords.length;
        this.pad.hidden=!coords.length||!valid||!!a.cam.flying;
        if(this.pad.hidden)return;
        const ratio=Math.min(2,window.devicePixelRatio||1);
        const w=Math.round(a.width*ratio),h=Math.round(a.height*ratio);
        if(this.pad.width!==w||this.pad.height!==h){this.pad.width=w;this.pad.height=h}
        const ctx=this.pad.getContext('2d');
        ctx.setTransform(w/a.width,0,0,h/a.height,0,0);
        ctx.clearRect(0,0,a.width,a.height);
        this.draw(ctx,coords,1);
    }
    draw(ctx,coords,k){
        const a=this.app,W=a.width,H=a.height;
        const pts=coords.map(p=>{
            const u=world(p).project(a.cam.camera);
            return [(u.x+1)*W*.5,(1-u.y)*H*.5,u.z];
        });
        if(!pts.length||pts.some(p=>p[2]<-1||p[2]>1))return;
        let orth=[0,-1];
        const [x,y]=pts[0];
        if(pts.length===2){
            const [b,e]=pts[1],l=Math.hypot(b-x,e-y);
            if(l>.001)orth=[(y-e)/l,(b-x)/l];
            const [u,v]=orth;
            ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
            ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(b,e);
            ctx.strokeStyle='#12382f';ctx.lineWidth=4.5*k;ctx.stroke();
            ctx.strokeStyle='#d5ffe6';ctx.lineWidth=1.84*k;ctx.stroke();
            let m=(x+b)/2,n=(y+e)/2;
            if(l<194*k){m+=u*43*k;n+=v*43*k}
            const text=mm(coords[0].distanceTo(coords[1]));
            ctx.font='600 '+(13.5*k)+'px -apple-system,system-ui,sans-serif';
            const w=ctx.measureText(text).width+23*k;
            m=clamp(m,w/2+6*k,W-w/2-6*k);n=clamp(n,20*k,H-20*k);
            ctx.beginPath();ctx.roundRect(m-w/2,n-14*k,w,28*k,13*k);
            ctx.fillStyle='#153e34';ctx.fill();ctx.lineWidth=1.35*k;ctx.strokeStyle='#f3fff5';ctx.stroke();
            ctx.fillStyle='#f9fffb';ctx.textAlign='center';ctx.textBaseline='middle';
            ctx.fillText(text,m,n+.4*k);
            ctx.restore();
        }
        for(const [i,p] of pts.entries()){
            const u=orth[0],v=orth[1];
            let sign=i?-1:1;
            if(p[0]+u*35*sign*k<0||p[0]+u*35*sign*k>W||p[1]+v*35*sign*k<0||p[1]+v*35*sign*k>H)sign*=-1;
            mark(ctx,p[0],p[1],i?'Б':'А',u*sign,v*sign,k,a.dark);
        }
    }
    annotate(ctx){
        if(!this.active||!this.points.length||this.points.some(p=>p.part&&!p.part.visible))return;
        this.draw(ctx,this.locations(),2.73);
    }
}
