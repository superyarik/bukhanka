/** Two-leaf tailgate rig. The followers, pins, springs, keepers and handles are the
 * evaluated Blender components. The same 10% dwell is used for automatic release.
 */
import * as T from 'three';
import {V,world,local,clamp,tau,ease} from './asset.js';

const perspectives={
    handles:['Внутренние ручки',[-.017,2.573,1.34],[0,3.151,1.288],43.5],
    inside:['Открытые замки',[-.036,2.811,1.321],[0,3.157,1.279],38],
    top:['Верхние засовы',[-.115,2.754,1.714],[0,3.078,1.825],34],
    base:['Гнёзда в пороге',[-.152,2.749,.857],[0,3.156,.767],31],
    outside:['Наружная ручка',[-.332,3.944,1.423],[-.086,3.267,1.293],23],
    pair:['Створки в сборе',[-1.137,-.439,1.685],[0,3.264,1.25],38]
};
const axes=['L','R'];
const norm=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1,minimumFractionDigits:1});
const turnMax=1.02;
const centre=(s)=>V(s*.066,3.156,1.28);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export class Locks{
    constructor(a){this.a=a;this.loop=false;this.lens='handles';this.phase=0;this.last=null}
    get active(){return this.a.ui.panel==='locks'}
    open(){
        const a=this.a;
        a.endTour();a.leaveStudy();a.deselect();a.spin=false;a.hover=null;
        a.drive.stopBurst();a.drive.stopVehicle();a.drive.set('land',0);
        Object.assign(a.d,{cut:'',only:'',slice:0,material:0});
        a.ui.bodyPage='doors';
        this.loop=false;this.phase=0;this.last=null;
        this.lens='handles';
        for(const c of ['LatchL','LatchR','Door_RL','Door_RR'])a.d[c]=a.drive.live[c]=0;
        a.ui.change('locks',false);this.view('handles',true);
    }
    leave(){
        const a=this.a;
        this.loop=false;this.last=null;
        a.drive.live.service='';a.d.only='';a.spin=false;
        for(const k of ['Door_RL','Door_RR','LatchL','LatchR'])a.drive.live[k]=a.d[k]=0;
        a.cam.load('hero',true);
    }
    view(name=this.lens,instant=false){
        const a=this.a;
        const switched=(this.lens==='pair')!==(name==='pair');
        this.lens=name;
        if(switched){
            this.phase=0;this.last=null;
            for(const k of ['Door_RL','Door_RR','LatchL','LatchR'])a.d[k]=a.drive.live[k]=0;
            a.ui.renderPanel();
        }
        if(name!=='pair'){
            for(const k of ['Door_RL','Door_RR'])a.drive.live[k]=a.d[k]=0;
        }
        a.spin=false;a.deselect();
        a.cam.load('focus',instant||a.reduced,perspectives[name]);
        a.ui.refresh();a.request();
    }
    operate(restart=false){
        const a=this.a;
        this.loop=restart||!this.loop;
        if(this.loop){
            if(restart||!this.phase){
                this.phase=0;this.last=null;
                for(const k of ['LatchL','LatchR','Door_RL','Door_RR'])a.drive.live[k]=a.d[k]=0;
            }
            a.drive.audio.play('move',.33);
        }
        a.ui.refresh();a.request();
    }
    set(side,value,instant=true){
        const a=this.a;
        this.loop=false;this.phase=0;
        const key=(this.lens==='pair'?'Door_R':'Latch')+side;
        if(instant){
            if((value===0||value===1)&&value!==a.d[key])a.drive.audio.play('clack',.41);
            a.d[key]=a.drive.live[key]=value;
        }else a.drive.set(key,value);
        a.ui.sync();a.request();
    }
    toggle(side){this.set(side,+(this.a.d[(this.lens==='pair'?'Door_R':'Latch')+side]<.5),false)}
    frame(s,dt){
        if(!this.active)return;
        const a=this.a;
        s.only='rearPair';s.service='Rear';s.trim=this.lens==='inside'?.8:0;
        s.land=0;s.slice=0;s.explode=0;
        const pair=this.lens==='pair';
        if(pair)for(const side of axes)s['Door_R'+side]=a.drive.live['Door_R'+side];
        if(this.loop){
            this.phase+=dt;
            // Release right, then left. On closing, reverse that order.
            const pace=this.phase%(pair?7.4:5.8);
            for(const side of axes){
                const start=side==='L'?(pair?1.39:1.04):.12;
                const f=ease((pace-start)/.823)*ease(((pair?7.4:5.8)-start-pace)/.823);
                const cmd=pair?'Door_R'+side:'Latch'+side;
                const clear=pair?'Latch'+side:'Door_R'+side;
                s[clear]=a.d[clear]=a.drive.live[clear]=0;
                s[cmd]=a.d[cmd]=a.drive.live[cmd]=f;
            }
        }
        const now=axes.map(tag=>clamp(Math.max(s['Latch'+tag],10*s['Door_R'+tag])));
        if(this.last&&this.loop)for(let k=0;k<2;k++){
            if(this.last[k]<1&&now[k]===1)a.drive.audio.play('clack',.52);
            if(this.last[k]>0&&now[k]===0)a.drive.audio.play(pair?'close':'clack',.59);
        }
        this.last=now;
    }
    sync(icon){
        if(!this.active)return;
        const el=id=>document.getElementById(id);
        const b=document.querySelector('[data-do="lockPlay"]');
        if(!b)return;
        const text=this.loop?'Пауза':this.phase?'Продолжить':'Запустить';
        if(b.textContent!==text)b.innerHTML=icon(this.loop?'pause':'play')+'<span>'+text+'</span>';
        b.setAttribute('aria-pressed',String(this.loop));
        for(const [j,side] of axes.entries()){
            const q=(this.last?.[j]??0)*turnMax;
            const y=norm.format(21.5*Math.sin(q)/.98871559);
            const z=norm.format(21.5*Math.sin(q));
            el('lock'+side).textContent=y+' / '+z;
        }
    }
    turnAt(x,y,sign,out){
        const a=this.a,ray=new T.Raycaster();
        ray.setFromCamera(new T.Vector2(x/a.width*2-1,-y/a.height*2+1),a.cam.camera);
        const dir=local(ray.ray.direction),pt=local(ray.ray.origin);
        if(Math.abs(dir.y)<.13)return;
        const t=((out?3.286:3.088)-pt.y)/dir.y;
        if(t<=0)return;
        pt.addScaledVector(dir,t).sub(centre(sign));
        if(Math.hypot(pt.x,pt.z)<.007)return;
        return Math.atan2(pt.z,sign*pt.x);
    }
    pointerDown(x,y,tap){
        if(!this.active||!tap||this.a.cam.flying||!['handles','outside'].includes(this.lens))return;
        const a=this.a;
        const hit=a.ray(x,y,false)?.part;
        const outside=this.lens==='outside';
        let side=hit?.action?.startsWith('Latch')?hit.action.slice(-1):'';
        if(!side)for(const tag of (outside?['R']:axes)){
            const sign=tag==='L'?1:-1;
            const angle=turnMax*a.drive.live['Latch'+tag];
            const pt=centre(sign).add(V(sign*.087*Math.cos(angle),outside?.13:-.067,.087*Math.sin(angle)));
            const uv=world(pt).project(a.cam.camera);
            if(Math.hypot((uv.x+1)*a.width/2-x,(1-uv.y)*a.height/2-y)<(a.narrow?22:14))side=tag;
        }
        if(!side)return;
        const sign=side==='L'?1:-1;
        const angle=this.turnAt(x,y,sign,outside);
        if(angle===undefined)return;
        this.loop=false;this.phase=0;
        a.d['Latch'+side]=a.drive.live['Latch'+side];a.spin=false;
        return {lock:true,side,sign,angle,outside};
    }
    drag(turn,x,y){
        const angle=this.turnAt(x,y,turn.sign,turn.outside);
        if(angle===undefined)return;
        this.set(turn.side,clamp(this.a.d['Latch'+turn.side]+wrap(angle-turn.angle)/turnMax));
        turn.angle=angle;
    }
}
export const lockViews=Object.fromEntries(Object.entries(perspectives).map(([k,v])=>[k,v[0]]));
