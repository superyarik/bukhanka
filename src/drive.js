/** All motion is clocked in seconds. Blender uses forward -Y and measures travel in metres. */
import {clamp,tau,wrap,ease,lerp} from './asset.js';

export const doors=['Door_FL','Door_FR','Door_Side','Door_RL','Door_RR'];
export const sideGlass=['GlassL','GlassR','VentL','VentR','SlideL2','SlideR2','SlideL3','SlideR3'];
export const ports=['Vent','TankL','TankR','Cover','Shield'];
export const openings=[...doors,...sideGlass,...ports,'LatchL','LatchR'];
export const optics=['Lamps','Markers','Left','Right','Hazards','Brake','Reverse','Fog','Dash','Cabin'];
export const paint=[
    ['Шалфей','#729081',[.166,.271,.199]],
    ['Слоновая кость','#e4dac0',[.704,.644,.484]],
    ['Волна','#497886',[.057,.178,.227]],
    ['Экспедиция','#d77535',[.668,.147,.032]],
    ['Графит','#414c52',[.053,.066,.073]]
];
export const maxExplosion=1;
export const defaults=()=>Object.fromEntries([...openings,...optics,'Sweep','Steer','Drive','Motor','Lift','Low_Range','slow','steerAuto','reverseGear','explode','material','GearY','GearX','Clutch','Throttle'].map(k=>[k,0]).concat([['speed',16],['Front_Hubs',1],['wear',.158],['cut',''],['only',''],['color',0],['land',0],['slice',0],['depth',48]]));
export const slowRatio=.09;

export class Foley {
    constructor(){
        this.enabled=false;
        this.sources={};this.loops={};
    }
    async toggle() {
        this.enabled=!this.enabled;
        if(!this.enabled){this.quiet();return}
        if(!this.ctx){
            const ctx=this.ctx=new AudioContext();
            this.volume=ctx.createGain();
            this.volume.gain.value=.29;
            this.volume.connect(ctx.destination);
            await ctx.resume();
            await Promise.all(['open','close','clack','eng','move','relay','start','gear'].map(async name=>{
                const encoded=document.getElementById('b-'+name).textContent.trim();
                const data=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
                this.sources[name]=await ctx.decodeAudioData(data.buffer);
            }));
        }
        await this.ctx.resume();
        this.volume.gain.setTargetAtTime(.293,this.ctx.currentTime,.01);
        this.play('relay',.593);
    }
    quiet(){
        if(!this.ctx)return;
        this.volume.gain.setTargetAtTime(0,this.ctx.currentTime,.016);
        for(const sound of Object.values(this.loops))sound.vox.stop(this.ctx.currentTime+.12);
        this.loops={};
    }
    play(name,level=.8,loop=false){
        if(!this.enabled||!this.sources[name])return;
        const c=this.ctx,vox=c.createBufferSource(),gain=c.createGain();
        vox.buffer=this.sources[name];vox.loop=loop;
        gain.gain.value=level;
        vox.connect(gain);gain.connect(this.volume);
        vox.start();
        if(loop)this.loops[name]={vox,gain};
    }
    mix(engine,kph,slowed) {
        if(!this.enabled||!this.ctx)return;
        const time=this.ctx.currentTime;
        for(const [key,vol] of [['eng',engine*.433],['move',engine*Math.min(.646,kph/52)]]){
            if(!this.loops[key]&&vol>.018)this.play(key,.001,true);
            const sound=this.loops[key];
            if(!sound)continue;
            sound.gain.gain.setTargetAtTime(vol*(slowed?.724:1.),time,.094);
            sound.vox.playbackRate.setTargetAtTime((.82+Math.min(kph/72,.711))*(slowed?.698:1.),time,.116);
            if(vol<.002&&sound.gain.gain.value<.002){
                sound.vox.stop();delete this.loops[key];
            }
        }
    }
}

export class Controller {
    constructor(app) {
        this.app=app;this.audio=new Foley();this.reset();
    }
    reset(){
        this.to=defaults();
        this.live={...this.to};
        this.clocks={clock:0,t:0,run:0,kmh:0,road:0,front:0,shaftBack:0,shaftFront:0,crank:0,wipe:0};
        this.burst=null;
        this.audio.quiet();
        if(this.audio.enabled)this.audio.volume.gain.setTargetAtTime(.29,this.audio.ctx.currentTime,.01);
    }
    stopVehicle(){
        Object.assign(this.to,{Drive:0,Motor:0,Lift:0,steerAuto:0,Steer:0,Sweep:0,Throttle:0,Brake:0});
        this.clocks.kmh=0;
    }
    set(k,value) {
        const d=this.to,old=d[k];
        if(value===old)return;
        if(doors.includes(k)){
            if(value)this.audio.play('open',.782);
            if(value&&d.Drive)this.stopVehicle();
        }else if(k.startsWith('Latch')){
            if(value&&d.Drive)this.stopVehicle();
            if(!value)d['Door_R'+k.slice(-1)]=0;
            this.audio.play('clack',.52);
        }else if(ports.includes(k)){
            if((k==='Shield'||k==='Cover')&&value&&d.Drive)this.stopVehicle();
            this.audio.play('clack',.847);
        }else if(optics.includes(k)||k==='Sweep')this.audio.play('relay',.612);
        if(k==='Drive'&&value) {
            if(!d.Motor)this.audio.play('start',.856);
            d.Motor=1;
            d.Brake=0;d.Dash=1;d.Shield=0;d.Cover=0;
            this.closeDoors();
            if(d.only&&!this.app.keepSolo)d.only='';
            this.stopBurst();
        }
        if(k==='Motor') {
            if(!value)d.Drive=0;
            else {this.audio.play('start',.93);d.Dash=1}
        }
        if(k==='land'){
            if(value&&this.app.cam.name==='parts')this.app.camera('hero');
            if(value){d.cut='';d.slice=0}
            if(value%4===2){d.Sweep=1;d.Lamps=1}
            else if(old%4===2)d.Sweep=0;
        }
        if(k==='Steer')d.steerAuto=0;
        if(k==='reverseGear'||k==='Low_Range'||k==='Front_Hubs')this.audio.play('gear',.71);
        if(k==='reverseGear')d.Reverse=+value;
        if(['Left','Right','Hazards'].includes(k)&&value)for(const p of ['Left','Right','Hazards'])d[p]=+(p===k);
        if(k==='explode') {
            if(value&&old===0)this.resetPose();
            this.burst=null;
        }
        if((k==='Lift'||openings.includes(k))&&value&&d.explode>0)this.stopBurst();
        d[k]=value;
    }
    toggle(k){this.set(k,this.to[k]?0:1)}
    closeDoors(){
        for(const key of [...doors,'LatchL','LatchR'])this.to[key]=0;
    }
    resetPose() {
        this.stopVehicle();
        for(const p of openings)this.to[p]=0;
        this.to.cut='';this.to.slice=0;
        this.to.Left=this.to.Right=this.to.Hazards=0;
    }
    stopBurst(){this.burst=null;this.to.explode=this.live.explode=0}
    spread(target,time=2.98) {
        this.audio.play('gear',.686);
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
            if(t===1){d.explode=b.end;this.burst=null;this.audio.play('clack',.756)}
        }
        for(const key of [...openings,...optics,'Low_Range','Front_Hubs']) {
            if(d[key]===s[key])continue;
            const isDoor=doors.includes(key),before=s[key];
            const rate=key==='Cover'?.496:key==='Shield'?.738:isDoor?1.63:optics.includes(key)?9.4:1.824;
            const delta=d[key]-before;
            s[key]=Math.abs(delta)<rate*dt||eased?d[key]:before+Math.sign(delta)*dt*rate;
            if(isDoor&&before>0&&s[key]===0)this.audio.play('close',.558);
            this.moving=true;
        }
        s.explode=d.explode;
        const engaged=!!(d.Drive&&!d.Brake&&s.Shield<.002&&s.Cover<.002&&doors.every(k=>s[k]<.206));
        const cruise=(engaged?d.speed:0)*(d.reverseGear?-1:1);
        const limit=(d.Brake?62.:24)*dt;
        c.kmh+=clamp(cruise-c.kmh,-limit,limit);
        if(Math.abs(c.kmh)<.001)c.kmh=0;
        const travelled=(c.kmh/3.6)*timeStep;
        c.road+=travelled;
        if(d.land===4){
            c.mire=clamp((c.mire||0)+Math.abs(travelled)*.057);
            if(Math.abs(c.kmh)>.02)c.driftEnd=c.t+1.395;
        }else c.mire=0;
        if(d.Front_Hubs)c.front+=travelled;
        const idling=!!d.Motor&&!engaged;
        const transmission=(d.reverseGear?-3.83:d.speed<17?2.48:d.speed<39?1.55:1.)*(d.Low_Range?1.94:1.);
        const engineRPM=idling?785:Math.abs(c.kmh)*4.625/3.6/.369*60/tau*Math.abs(transmission);
        const f=d.Motor?clamp(engineRPM,751,4250):0;
        c.crank+=f/60*tau*timeStep;
        c.run+=clamp(+d.Motor-c.run,-dt*3.,dt*1.25);
        if(!this.app.lap?.active)this.audio.mix(c.run,Math.abs(c.kmh),d.slow);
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
        const pulse=wrap(c.clock/.762)<.5;
        const bank=+d.Lift;
        const fly=d.Motor?1:0;
        const move=(d.Drive||Math.abs(c.kmh)>.5)?1:0;
        s.runway=(s.runway||0)+clamp(move-(s.runway||0),-dt*3,dt*3);
        Object.assign(s,{
            travel:c.road,kmh:c.kmh,engine:c.crank,rpm:f,mire:c.mire,
            tourTime:c.t,land:d.land,lateral:c.lateral,yaw:c.yaw,weep:c.wipe,wipers:d.Sweep,
            Tyres:wrap(c.road/(tau*.369))*tau*.369,
            ShaftF:wrap(c.front*4.625/(tau*.369))*tau*.369/4.625,
            ShaftR:wrap(c.road*4.625/(tau*.369))*tau*.369/4.625,
            Steer:s.Steer,Speed:Math.abs(c.kmh),
            LiftF:bank*(-16+31.75*Math.sin(c.t*2.85)),LiftR:bank*(-14+29*Math.sin(c.t*2.85-2.27)),
            BankF:bank*1.67*Math.sin(c.t*2.49-.55),BankR:bank*1.58*Math.sin(c.t*2.49-2.21),
            Throttle:fly*(engaged?.42:.065),Clutch:fly*(d.Brake?.946:0.),
            GearY:move*(d.reverseGear?1:-.774),GearX:move*(d.reverseGear?.838:-.71),
            Sweep:.5-.5*Math.cos(tau*c.wipe),
            left:+(pulse&&(d.Left||d.Hazards)),right:+(pulse&&(d.Right||d.Hazards)),
            wear:d.wear,paint:paint[d.color][2],only:d.only,mode:d.material,cut:d.cut,
            dark:this.app.dark,hover:this.app.hover,
        });
        const v=d.depth*.01;
        s.slice=d.slice;
        s.sliceVector=d.slice===1?[0,0,1,2.073-2.084*v]:d.slice===2?[1,0,0,1.119-2.238*v]:d.slice===3?[0,-1,0,1.004-4.392*v]:[0,0,0,20];
        const pose={...s};
        // A numeric position on a winding window denotes actual carriage travel.
        // The soft stops on the binary controls still use an eased trajectory.
        for(const k of openings)if(!/^(Glass|Latch)/.test(k))pose[k]=ease(s[k]);
        return pose;
    }
}
