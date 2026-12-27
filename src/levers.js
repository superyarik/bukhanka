/** Selector geometry follows fig. 3.2 of the 2024 SGR manual.
 * Slot centres, grip origins and angles use the Blender rest pose in metres.
 * The inspection panel is stationary. During driving the shift is automatic.
 */
import {V,world,clamp,ease,lerp} from './asset.js';
const gates={1:[1,1],3:[0,1],5:[-1,1],2:[1,-1],4:[0,-1],R:[-1,-1],N:[0,0]};
const pivot=[V(.344,-.390,.608),V(-.324,-.309,.608),V(-.403,-.329,.608)];
const tip=[V(.363,-.328,1.169),V(-.328,-.413,1.050),V(-.448,-.464,1.046)];
const xAxis=V(1,0,0),yAxis=V(0,1,0);
const channel=['Shift','Front_Hubs','Low_Range'];
export class Selectors{
    constructor(a){this.a=a;this.view='levers';this.gear='N';this.xy=[0,0];this.move=null}
    get active(){return this.a.ui.panel==='gears'}
    open(id='levers'){
        const a=this.a;
        a.endTour();a.leaveStudy();a.deselect();a.spin=false;a.hover=null;
        a.drive.stopBurst();a.drive.stopVehicle();
        Object.assign(a.d,{cut:'',only:'',slice:0,material:0});
        for(const k of ['Cover','Shield','Door_FR','Door_FL'])a.drive.live[k]=a.d[k]=0;
        this.gear='N';this.xy=[0,0];this.move=null;
        this.view=id;a.ui.change('gears',false);
        a.cam.load(id,true);a.ui.refresh();a.request();
    }
    leave(){
        this.move=null;
        if(this.a.d.Low_Range===.5)this.a.drive.set('Low_Range',0);
        this.a.cam.load('cab',true);
    }
    show(id){
        const a=this.a;this.view=id;
        a.cam.load(id,true);a.ui.renderPanel();a.ui.refresh();a.request();
    }
    engage(value){
        if(!this.active)this.open('shifter');
        if(!gates[value]||this.gear===value)return;
        this.gear=value;
        this.move={t:0,from:[...this.xy],to:gates[value],hit:false};
        this.a.request();
    }
    select(name,value,snap=false){
        const a=this.a;
        if(name==='Shift'){this.engage(value);return}
        if(value===a.d[name]&&!snap)return;
        if(name==='Low_Range'&&value===1)a.drive.set('Front_Hubs',1);
        if(name==='Front_Hubs'&&!value&&a.d.Low_Range===1)a.drive.set('Low_Range',0);
        a.drive.set(name,value);
        if(snap)a.drive.live[name]=value;
        a.ui.refresh();a.request();
    }
    frame(s,dt){
        if(!this.active)return;
        const m=this.move;
        if(m){
            const f=m.t=this.a.reduced?1:clamp(m.t+dt/.6);
            const [a,b]=m.from,[x,y]=m.to;
            // Exit one slot, pass through the free cross-gate and seat in the next.
            const across=Math.abs(x-a)>.002;
            this.xy=across?[lerp(a,x,ease((f-.25)/.5)),b*(1-ease(f/.25))+y*ease((f-.75)/.25)]:[x,lerp(b,y,ease(f))];
            s.Clutch=ease(f*6)*ease((1.-f)*5);
            if(f>.832&&!m.hit){m.hit=true;this.a.drive.audio.play('gear',.78)}
            if(f>=1.)this.move=null;
        }
        [s.GearX,s.GearY]=this.xy;
    }
    at(i,value){
        const a=this.a,o=tip[i].clone().sub(pivot[i]);
        if(i===0){
            const [x,y]=gates[value];
            o.applyAxisAngle(xAxis,y*.087266).applyAxisAngle(yAxis,x*.087266);
        }else o.applyAxisAngle(xAxis,i===1?-.165*(1-value):-.189*value);
        const p=world(o.add(pivot[i])).project(a.cam.camera);
        return [(p.x+1)*a.width/2,(1-p.y)*a.height/2];
    }
    pointerDown(x,y,tap){
        if(!tap||!this.active)return;
        const a=this.a,hit=a.ray(x,y,true)?.part;
        let i=channel.indexOf(hit?.action);
        if(i<0){
            // A small screen-space hit radius helps touch input on distant grips.
            let distance=a.narrow?22:14;
            for(const j of this.view==='levers'?[1,2]:[0]){
                const [u,v]=this.at(j,j?a.d[channel[j]]:this.gear);
                const r=Math.hypot(u-x,v-y);
                if(r<distance){distance=r;i=j}
            }
        }
        if(i<0)return;
        const key=channel[i],value=i?a.d[key]:this.gear;
        const [u,v]=this.at(i,value);
        const stops=i===0?Object.keys(gates):i===1?[0,1]:[0,.5,1];
        return {selector:true,i,key,dx:u-x,dy:v-y,x,y,options:stops.map(k=>[k,...this.at(i,k)])};
    }
    drag(turn,x,y){
        if(Math.hypot(turn.x-x,turn.y-y)<4.5)return;
        let nearest=Infinity,choice;
        for(const [k,u,v] of turn.options){
            const r=Math.hypot(x+turn.dx-u,y+turn.dy-v);
            if(r<nearest){nearest=r;choice=k}
        }
        if(choice!==undefined)this.select(turn.key,choice);
    }
}

