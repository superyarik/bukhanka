/** All motion is clocked in seconds. Blender uses forward -Y and measures travel in metres. */
import {clamp,tau,wrap,ease,lerp} from './asset.js';
import {Foley} from './audio.js';

export const doors=['Door_FL','Door_FR','Door_Side','Door_RL','Door_RR'];
export const sideGlass=['GlassL','GlassR','VentL','VentR','SlideL2','SlideR2','SlideL3','SlideR3'];
export const ports=['Vent','TankL','TankR','Cover','Shield'];
export const openings=[...doors,...sideGlass,...ports,'Exp_Ladder','Exp_Carrier','LatchL','LatchR'];
export const optics=['Lamps','Markers','Left','Right','Hazards','Brake','Reverse','Fog','Dash','Cabin'];
export const paint=[
    ['Шалфей','#729081',[.166,.271,.199]],
    ['Слоновая кость','#e4dac0',[.704,.644,.484]],
    ['Волна','#497886',[.057,.178,.227]],
    ['Терракота','#d77535',[.668,.147,.032]],
    ['Графит','#414c52',[.053,.066,.073]]
];
export const maxExplosion=1;
export const defaults=()=>Object.fromEntries([...openings,...optics,'Sweep','Steer','Drive','Motor','Lift','Low_Range','slow','steerAuto','reverseGear','explode','material','GearY','GearX','Clutch','Throttle'].map(k=>[k,0]).concat([['freeRev',0],['speed',16],['Front_Hubs',1],['wear',.158],['cut',''],['only',''],['color',0],['land',0],['slice',0],['depth',48]]));
export const slowRatio=.09;

export class Controller {
    constructor(app) {
        this.app=app;this.audio=new Foley(app);this.reset();
    }
    reset(){
        this.to=defaults();
        this.live={...this.to};
        this.clocks={clock:0,t:0,run:0,kmh:0,road:0,front:0,crank:0,wipe:0,gear:0,change:0,rpm:0,signal:0};
        this.burst=null;
        this.audio.reset();
    }
    stopVehicle(){
        Object.assign(this.to,{Drive:0,Motor:0,Lift:0,steerAuto:0,freeRev:0,Steer:0,Sweep:0,Throttle:0,Brake:0});
        this.clocks.kmh=0;
    }
    set(k,value) {
        const d=this.to,old=d[k];
        if(value===old)return;
        if(this.app.expedition&&(k==='SlideL3'||k==='SlideR3'))return;
        if(k==='Exp_Ladder'||k==='Exp_Carrier'){
            if(!this.app.expedition)return;
            if(value&&d.Drive)this.stopVehicle();
            if(!value){d.Door_RL=d.Door_RR=0;if(k==='Exp_Ladder')d.Exp_Carrier=0}
        }else if(doors.includes(k)){
            if(value&&d.Drive)this.stopVehicle();
        }else if(k.startsWith('Latch')){
            if(value&&d.Drive)this.stopVehicle();
            if(!value)d['Door_R'+k.slice(-1)]=0;
        }else if(ports.includes(k)){
            if((k==='Shield'||k==='Cover')&&value&&d.Drive)this.stopVehicle();
        }
        if(k==='Drive'&&value) {
            d.Motor=1;
            d.Brake=0;d.Dash=1;d.Shield=0;d.Cover=0;
            this.closeDoors();
            if(d.only&&!this.app.keepSolo)d.only='';
            this.stopBurst();
        }
        if(k==='Motor') {
            if(!value)d.Drive=0;
            else d.Dash=1;
        }
        if(k==='land'){
            if(value&&this.app.cam.name==='parts')this.app.camera('hero');
            if(value){d.cut='';d.slice=0}
            if(value%4===2){d.Sweep=1;d.Lamps=1}
            else if(old%4===2)d.Sweep=0;
        }
        if(k==='Steer')d.steerAuto=0;
        if(k==='reverseGear')d.Reverse=+value;
        if(k==='Front_Hubs'&&!value&&d.Low_Range===1)d.Low_Range=0;
        if(k==='Low_Range'&&value===1)d.Front_Hubs=1;
        if(k==='freeRev'&&value&&!d.Drive&&!d.Motor)this.set('Motor',1);
        if(k==='Drive'&&value||k==='Motor'&&!value)d.freeRev=0;
        if(['Left','Right','Hazards'].includes(k)&&value)this.clocks.signal=0;
        if(['Left','Right','Hazards'].includes(k)&&value)for(const p of ['Left','Right','Hazards'])d[p]=+(p===k);
        if(k==='explode') {
            if(value&&old===0)this.resetPose();
            this.burst=null;
        }
        if((k==='Lift'||openings.includes(k))&&value&&d.explode>0)this.stopBurst();
        d[k]=value;
    }
    toggle(k){
        if(this.app.expedition&&(k==='Exp_Ladder'||k==='Exp_Carrier')){
            const d=this.to;
            if(d.Door_RL||d.Door_RR||k==='Exp_Ladder'&&d.Exp_Carrier){
                d.Door_RL=d.Door_RR=d.Exp_Carrier=0;
                if(k==='Exp_Ladder')d.Exp_Ladder=0;
                return;
            }
        }
        this.set(k,this.to[k]?0:1);
    }
    closeDoors(){
        for(const key of [...doors,'Exp_Ladder','Exp_Carrier','LatchL','LatchR'])this.to[key]=0;
    }
    resetPose() {
        this.stopVehicle();
        for(const p of openings)this.to[p]=0;
        this.to.cut='';this.to.slice=0;
        this.to.Left=this.to.Right=this.to.Hazards=0;
    }
    stopBurst(){this.burst=null;this.to.explode=this.live.explode=0}
    spread(target,time=2.98) {
        this.resetPose();
        if(this.app.reduced){this.set('explode',target);this.live.explode=target;return}
        this.burst={t:0,duration:Math.max(.445,time*Math.abs(this.live.explode-target)),start:this.live.explode,end:target};
    }
    active() {
        const d=this.to,s=this.live;
        return !!(d.Drive||d.Motor||d.Lift||d.Sweep||d.Hazards||d.Left||d.Right||d.steerAuto||
            ((d.land%4===2||d.land%4===3)&&!this.app.reduced)||d.land===4&&this.clocks.driftEnd>this.clocks.t||
            this.burst||Math.abs(this.clocks.kmh)>.008||s.runway>.001||this.moving);
    }
    frame(dt,wall) {
        const d=this.to,s=this.live,c=this.clocks;
        const eased=this.app.reduced;
        const factor=d.slow?slowRatio:1;
        const timeStep=dt*factor;
        c.clock+=dt;c.t+=timeStep;
        this.moving=false;
        if(this.burst) {
            const b=this.burst;
            b.t+=dt;
            const t=clamp(b.t/b.duration);
            d.explode=lerp(b.start,b.end,.357*t+.643*ease(t));
            if(t===1){d.explode=b.end;this.burst=null}
        }
        for(const key of [...openings,...optics,'Low_Range','Front_Hubs']) {
            if(d[key]===s[key])continue;
            const isDoor=doors.includes(key),before=s[key];
            const rate=this.app.expedition&&/^Door_R[LR]$/.test(key)?.57:key==='Exp_Carrier'?.79:key==='Exp_Ladder'?1.5:key==='Cover'?.496:key==='Shield'?.738:isDoor?1.63:optics.includes(key)?9.4:1.824;
            const delta=d[key]-before;
            s[key]=Math.abs(delta)<rate*dt||eased?d[key]:before+Math.sign(delta)*dt*rate;
            this.moving=true;
        }
        s.explode=d.explode;
        c.run+=clamp(+d.Motor-c.run,-dt*3.,dt*1.25);
        const driveReady=!!(d.Drive&&c.run>=.67&&!d.Brake&&d.Low_Range!==.5);
        const engaged=!!(driveReady&&s.Shield<.002&&s.Cover<.002&&doors.every(k=>s[k]<.206));
        const signed=engaged?d.reverseGear?-Math.min(d.speed,d.Low_Range?16:31):d.speed:0;
        const cruise=signed*c.kmh<0?0:signed;
        const beforeSpeed=Math.abs(c.kmh);
        const limit=(d.Brake?62.:cruise?18.5:24)*dt;
        c.kmh+=clamp(cruise-c.kmh,-limit,limit);
        if(Math.abs(c.kmh)<.001)c.kmh=0;
        const travelled=(c.kmh/3.6)*timeStep;
        c.road+=travelled;
        if(d.land===4){
            c.mire=clamp((c.mire||0)+Math.abs(travelled)*.057);
            if(Math.abs(c.kmh)>.02)c.driftEnd=c.t+1.395;
        }else c.mire=0;
        if(d.Front_Hubs)c.front+=travelled;
        // Virtual driver. The five manual slots have separate ratios and
        // hysteresis at their shift points. Low range multiplies road rpm.
        const v=Math.abs(c.kmh),loadSpeed=v*(d.Low_Range===1?1.94135802469:1);
        const demand=clamp((v-beforeSpeed)/(18.5*dt||1),-1,1);
        let gear=c.gear;
        if(!engaged||signed*c.kmh<0)gear=0;
        else if(d.reverseGear)gear=-1;
        else{
            if(gear<1)gear=1;
            const up=[0,17,29,44,61];
            while(gear<5&&loadSpeed>up[gear])gear++;
            while(gear>1&&loadSpeed<up[gear-1]-4)gear--;
        }
        if(gear!==c.gear){
            c.oldX=s.GearX;c.oldY=s.GearY;c.from=c.gear;
            c.change=gear&&c.gear?.337:.235;c.duration=c.change;c.gear=gear;
        }
        c.change=Math.max(0,c.change-dt);
        if(c.change>0)this.moving=true;
        const u=c.change>0?1-c.change/c.duration:1;
        const clutch=u===1?0:ease(u*5)*ease((1-u)*3.1);
        const tx=gear===0?0:gear<0||gear===5?-1:gear<=2?1:0,ty=gear===0?0:gear<0||gear%2===0?-1:1;
        const gx=lerp(c.oldX||0,tx,ease((u-.17)/.635)),gy=(c.oldY||0)*(1-ease(u*3.1))+ty*ease((u-.49)*1.96);
        const ratio=gear<0?3.83:[0,4.155,2.48,1.55,1,.88][gear];
        const engineRPM=loadSpeed*4.625/3.6/.369*60/tau*ratio;
        const idle=786+6.6*Math.sin(c.t*6.09)+4.7*Math.sin(c.t*9.5);
        const launch=clamp((d.freeRev||0)*.01);
        const accelerator=(engaged?clamp(.318+.518*demand+.182*v/72,.058,.978):.055+.905*launch)*(1-.821*clutch);
        const desired=engaged?Math.max(idle+213*accelerator,engineRPM):idle+launch*3317;
        c.rpm+=clamp((d.Motor?desired:0)-c.rpm,-dt*(clutch?7310:5400),dt*7100);
        const f=d.Motor?clamp(c.rpm,0,4270):0;
        c.crank+=f/60*tau*timeStep;
        if(d.Sweep)c.wipe=wrap(c.wipe+.719*timeStep);
        else if(c.wipe>0){
            c.wipe=Math.max(0,Math.min(c.wipe,1.-c.wipe)-1.51*dt);
            this.moving=true;
        }
        const steer=d.steerAuto?Math.sin(c.t*1.145)*19.332:d.Steer;
        const delta=steer-s.Steer;
        s.Steer+=eased?delta:clamp(delta,-65*dt,65*dt);
        if(Math.abs(delta)>.001)this.moving=true;
        const shift=clamp(s.Steer/26,-1,1)*.612;
        const old=c.lateral||0,step=Math.min(1,Math.abs(travelled)*.21);
        c.lateral=lerp(old,shift,step);
        c.yaw=clamp((c.lateral-old)/Math.max(Math.abs(travelled),.003),-.17,.17);
        c.signal=(d.Hazards||d.Left||d.Right)?c.signal+dt:0;
        const pulse=wrap(c.signal/.762)<.5;
        const bank=+d.Lift;
        const fly=d.Motor?1:0;
        const move=(d.Drive||Math.abs(c.kmh)>.5)?1:0;
        s.runway=(s.runway||0)+clamp(move-(s.runway||0),-dt*3,dt*3);
        Object.assign(s,{
            travel:c.road,frontTravel:c.front,kmh:c.kmh,engine:c.crank,rpm:f,mire:c.mire,
            tourTime:c.t,land:d.land,lateral:c.lateral,yaw:c.yaw,weep:c.wipe,wipers:d.Sweep,
            Tyres:wrap(c.road/(tau*.369))*tau*.369,
            ShaftF:wrap(c.front*4.625/(tau*.369))*tau*.369/4.625,
            ShaftR:wrap(c.road*4.625/(tau*.369))*tau*.369/4.625,
            Steer:s.Steer,Speed:Math.abs(c.kmh),
            LiftF:bank*(-16+31.75*Math.sin(c.t*2.85)),LiftR:bank*(-14+29*Math.sin(c.t*2.85-2.27)),
            BankF:bank*1.67*Math.sin(c.t*2.49-.55),BankR:bank*1.58*Math.sin(c.t*2.49-2.21),
            Throttle:fly*accelerator,Clutch:fly*Math.max(clutch,d.Brake?.946:0.),
            GearY:gy,GearX:gx,driveGear:gear,
            Sweep:.5-.5*Math.cos(tau*c.wipe),
            left:+(pulse&&(d.Left||d.Hazards)),right:+(pulse&&(d.Right||d.Hazards)),
            wear:d.wear,paint:paint[d.color][2],only:d.only,mode:d.material,cut:d.cut,
            dark:this.app.dark,hover:this.app.hover,
        });
        const depth=d.depth*.01;
        s.slice=d.slice;
        s.sliceVector=d.slice===1?[0,0,1,(this.app.expedition?2.29-2.3*depth:2.073-2.084*depth)]:d.slice===2?[1,0,0,1.119-2.238*depth]:d.slice===3?[0,-1,0,(this.app.expedition?1.19-4.89*depth:1.004-4.392*depth)]:[0,0,0,20];
        const pose={...s};
        // A numeric position on a winding window denotes actual carriage travel.
        // The soft stops on the binary controls still use an eased trajectory.
        for(const k of openings)if(!/^(Glass|Latch)/.test(k))pose[k]=ease(s[k]);
        return pose;
    }
}
