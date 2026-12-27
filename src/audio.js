/** A single local Sound bank. No network microphones, oscillator or audio
 * framework. Audio unlocks inside a gesture. All spatial and speed cues take
 * their input from the pose being drawn, including direct manipulation.
 */
import {events} from './events.js';
import {readBytes} from './payload.js';
const levelKey='uaz.volume.1';
const clip=(x,l=0,h=1)=>Math.max(l,Math.min(x,h));
const curve=x=>(x=clip(x),x*x*(3-2*x));
const lerp=(a,b,f)=>a+(b-a)*f;
const abs=Math.abs;
const doors={
    Door_FL:['handle','hold','slam', 1,-.28],Door_FR:['handle','hold','slam',-.97,-.28],
    Door_Side:['side','sideOpen','sideClose',-1,1.31],
    Door_RL:['barn','barnOpen','boot', .46,3.2],Door_RR:['rod','barnOpen','barnClose',-.46,3.2]
};
const flaps={TankL:['cap','capClose'],TankR:['cap','capClose'],Vent:['vent','ventClose'],
    VentL:['snap','slideLatch'],VentR:['snap','slideLatch'],Cover:['clasp','cowl'],Shield:['lever','boot']};
const windows=['GlassL','GlassR','SlideL2','SlideL3','SlideR2','SlideR3'];
const buttons=['Lamps','Markers','Dash','Cabin','Fog','Reverse','Sweep'];
const raw=()=>document.getElementById('b-events');
function decodeBank(ctx,buffer) {
    // Use the energy centroid. Safari and Firefox trim different MP3 padding.
    const all=buffer.getChannelData(0),rate=buffer.sampleRate;
    let energy=0,center=0;
    for(let i=0;i<.189*rate;i++){
        const w=all[i]*all[i];energy+=w;center+=w*i;
    }
    const delay=Math.round(center/energy-rate*(.072-.5/48000));
    if(!Number.isFinite(delay)||abs(delay)>rate*.055)throw Error('Sound data unavailable');
    const bank={};
    for(const [name,[start,length,loop]] of Object.entries(events)){
        const n=Math.round(length*rate/48000),from=delay+Math.round(start*rate/48000);
        const b=ctx.createBuffer(1,n,rate),out=b.getChannelData(0);
        out.set(all.subarray(from,from+n));
        if(loop){
            // Flatten only the codec offset at the loop point. Preserve the wave.
            const d=(out[n-1]+out[n-1]-out[n-2]-out[0]);
            for(let j=0;j<52;j++)out[j]+=d*(1-curve(j/51));
        }
        bank[name]=b;
    }
    return bank;
}
const ramp=(param,val,t,tc=.029)=>param.setTargetAtTime(val,t,tc);
export class Foley {
    constructor(app){
        this.app=app;this.level=73;this.enabled=true;
        this.sources={};this.loops=new Map();this.active=new Set();this.pending=[];
        this.lastHit={};this.old={};this.vary=0;this.serial=0;
        this.previous={};this.valve=0;this.strike=0;
        try {
            const saved=JSON.parse(localStorage.getItem(levelKey));
            if(Number.isFinite(saved?.level))this.level=clip(saved.level,0,100);
            if(typeof saved?.enabled==='boolean')this.enabled=saved.enabled;
        }catch{}
    }
    save(){
        try{localStorage.setItem(levelKey,JSON.stringify({enabled:this.enabled,level:this.level}))}catch{}
    }
    get paused(){
        return document.hidden||this.app.ui?.dialog==='film'&&this.app.ui?.modal.open;
    }
    get open(){return this.enabled&&this.level>0&&!this.paused}
    prepare(){
        if(!this.data&&!this.loaded&&raw())this.data=readBytes(raw()).catch(()=>{this.data=null;return null});
    }
    bind(){
        const unlock=e=>{
            if(!this.open||this.ctx?.state==='running'&&this.decoding)return;
            if(e.target.closest?.('[data-toggle="audio"],[data-do="sound"]'))return;
            this.unlock().catch(()=>this.warn());
        };
        for(const name of ['pointerdown','pointerup','touchend','keydown','click'])
            window.addEventListener(name,unlock,{capture:true,passive:true});
        // Pointer capture keeps long horn presses usable during an orbit.
        let pointer=null;
        document.addEventListener('pointerdown',e=>{
            const b=e.target.closest?.('[data-do="horn"]');
            if(!b||e.button!==0)return;
            b.setPointerCapture?.(e.pointerId);
            this.horn(true);pointer=e.pointerId;
        });
        const up=e=>{if(pointer===e.pointerId){pointer=null;this.horn(false)}};
        for(const k of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(k,up,true);
        window.addEventListener('keyup',e=>{if(e.code==='KeyY')this.horn(false)});
        window.addEventListener('blur',()=>this.horn(false));
        window.addEventListener('pagehide',()=>this.quiet());
        window.addEventListener('pageshow',()=>{this.resume();this.app.request()});
    }
    warn(){
        if(!this.enabled)return;
        this.enabled=false;this.quiet();
        this.app.ui.notice('Не удалось включить звук. Попробуйте ещё раз.');
        this.app.ui.refresh();
    }
    graph(){
        const C=window.AudioContext||window.webkitAudioContext;
        const c=this.ctx=new C({latencyHint:'interactive'});
        this.volume=c.createGain();this.volume.gain.value=0;
        this.limiter=c.createDynamicsCompressor();
        const q=this.limiter;
        q.threshold.value=-12;q.knee.value=9;q.ratio.value=5;q.attack.value=.003;q.release.value=.154;
        this.volume.connect(q);q.connect(c.destination);
        this.outdoor=c.createBiquadFilter();this.outdoor.type='lowpass';this.outdoor.Q.value=-.8;
        this.outdoor.frequency.value=16500;this.outdoor.connect(this.volume);
    }
    async unlock(){
        if(!this.open)return;
        if(!this.ctx)this.graph();
        const c=this.ctx;
        // resume() must be called synchronously on the first input event.
        const running=c.state==='running'?null:c.resume();
        if(!this.decoding){
            this.prepare();
            this.decoding=Promise.resolve(this.data).then(async bytes=>{
                if(!bytes)throw Error('No sound bank');
                this.sources=decodeBank(c,await c.decodeAudioData(bytes.buffer.slice(0)));
                this.data=null;this.loaded=true;
                raw()?.remove();
            }).catch(error=>{this.decoding=null;this.data=null;throw error});
        }
        await running;await this.decoding;
        if(!this.open)return;
        this.resume();
        if(this.holding)this.loop('horn',.163,.923,0,true,'sustain',0,.08);
        const q=this.pending.splice(0);
        for(const [at,args] of q)if(performance.now()-at<1600)this.play(...args);
        this.app.request();
    }
    async toggle(){
        this.enabled=!this.enabled;
        if(!this.enabled){this.quiet();this.save();return}
        if(!this.level)this.level=73;
        this.save();await this.unlock();this.play('switchOn',.38);
    }
    setLevel(value){
        this.level=clip(value,0,100);this.enabled=this.level>0;
        if(!this.enabled)this.quiet();
        else if(this.ctx?.state==='running')this.resume();
        else this.unlock().catch(()=>this.warn());
        this.save();
    }
    resume(){
        if(!this.open||!this.ctx)return;
        ramp(this.volume.gain,1.609*(this.level/100)**1.37,this.ctx.currentTime,.021);
    }
    quiet(){
        this.pending.length=0;this.holding=false;clearTimeout(this.cutHorn);
        if(!this.ctx)return;
        const now=this.ctx.currentTime;
        ramp(this.volume.gain,0,now,.009);
        for(const o of this.active)this.release(o,.012);
        this.loops.clear();
        this.decorate(false);
    }
    reset(){
        this.quiet();this.old={};this.previous={};this.lastHit={};
        this.resume();
    }
    release(o,decay=.028){
        if(!o||o.stopped)return;
        o.stopped=true;clearTimeout(o.timer);
        const now=this.ctx.currentTime;
        o.gain.gain.cancelScheduledValues(now);
        ramp(o.gain.gain,0,now,decay);
        o.src.stop(now+decay*5.5+.009);
    }
    start(name,level,pitch,pan,outside=false,delay=0,loop=false,bus=''){
        const b=this.sources[name],c=this.ctx;
        if(!b||!this.open)return;
        const src=c.createBufferSource(),gain=c.createGain();
        const balance=c.createStereoPanner?.();
        src.buffer=b;src.loop=loop;
        src.playbackRate.value=pitch;
        gain.gain.value=loop?0:level;
        const out=outside?this.outdoor:this.volume;
        src.connect(gain);
        if(balance){balance.pan.value=clip(pan,-1,1);gain.connect(balance);balance.connect(out)}
        else gain.connect(out);
        const o={src,gain,balance,name,bus};
        this.active.add(o);
        src.onended=()=>{
            this.active.delete(o);src.disconnect();gain.disconnect();balance?.disconnect();
            if(this.loops.get(bus)===o)this.loops.delete(bus);
        };
        src.start(c.currentTime+delay);
        return o;
    }
    play(name,level=.48,pitch=1,pan=0,outside=false,wait=0,group=''){
        if(!this.open||!this.ctx||!events[name])return;
        if(!this.loaded){
            this.pending.push([performance.now(),[name,level,pitch,pan,outside,wait,group]]);
            if(this.pending.length>18)this.pending.shift();
            return;
        }
        if(this.active.size>40&&level<.52)return;
        // Bound repeated slider detents and group simultaneous opens.
        const t=this.ctx.currentTime+wait;
        const pair=name+':'+Math.sign(pan);
        if(this.lastHit[pair]!==undefined&&t-this.lastHit[pair]<.087)return;
        this.lastHit[pair]=t;
        if(group)for(const o of this.active)if(o.bus===group)this.release(o);
        this.start(name,level,pitch,pan,outside,wait,false,group);
    }
    loop(name,amp,pitch=1,pan=0,outside=true,bus=name,hold=0,tc=.051){
        let o=this.loops.get(bus);
        if(!this.open||!this.loaded||amp<.001||o&&o.name!==name){
            if(o){this.release(o,tc);this.loops.delete(bus);o=null}
            if(!this.open||!this.loaded||amp<.001)return;
        }
        const t=this.ctx.currentTime;
        pitch=clip(pitch,.15,3.05);
        if(!o){
            o=this.start(name,0,pitch,pan,outside,0,true,bus);
            this.loops.set(bus,o);
        }
        // Target ramps avoid zipper noise when a phone skips a display frame.
        if(o.amp==null||abs(o.amp-amp)>.0009){ramp(o.gain.gain,amp,t,tc);o.amp=amp}
        if(o.pitch==null||abs(o.pitch-pitch)>.0006){ramp(o.src.playbackRate,pitch,t,tc*.86);o.pitch=pitch}
        if(o.balance&&(o.pan==null||abs(o.pan-pan)>.006)){ramp(o.balance.pan,clip(pan,-1,1),t,.08);o.pan=pan}
        if(hold){
            clearTimeout(o.timer);
            o.timer=setTimeout(()=>{
                if(this.loops.get(bus)!==o)return;
                this.release(o,.033);this.loops.delete(bus);
            },hold);
        }
    }
    decorate(pressed){
        for(const b of document.querySelectorAll('[data-do="horn"]'))b.setAttribute('aria-pressed',String(pressed));
    }
    horn(held){
        if(held===!!this.holding)return;
        this.holding=held;
        this.decorate(held);
        if(held){
            clearTimeout(this.cutHorn);this.hornAt=performance.now();
            this.play('detent',.24,1.24);
            this.play('honk',.348,.915,0,true,0,'honk');
            this.loop('horn',.163,.923,0,true,'sustain',0,.08);
            if(!this.open)this.app.ui.notice('Звук выключен. Нажмите на динамик.');
        }else{
            // Mechanical minimum pulse, including a very short touch or key tap.
            const remaining=Math.max(0,218-(performance.now()-this.hornAt));
            this.cutHorn=setTimeout(()=>{
                this.loop('horn',0,1,0,true,'sustain',0,.037);
                this.play('pin',.23,1.14);
                for(const o of this.active)if(o.bus==='honk')this.release(o,.046);
            },remaining);
        }
    }
    beep(){
        if(performance.now()-(this.hornAt||-1e4)<304||this.holding)return;
        this.horn(true);setTimeout(()=>this.horn(false),243);
    }
    pan(x=0,y=1.15){
        const m=this.app.cam?.camera?.matrixWorld?.elements;
        if(!m)return 0;
        // The vehicle's left is +X in Blender. Ahead is -Y, or +Z on screen.
        return clip((m[0]*x-m[8]*(y-1.15))*.435,-.649,.649);
    }
    engine(state,dt){
        const {cam,d,drive,lap}=this.app,c=drive.clocks;
        const runningLap=lap.active&&lap.running,still=lap.active&&!lap.running;
        const motor=state.motorStudy,gear=state.caseStudy;
        const playing=lap.active?runningLap:motor?motor.playing:gear?gear.playing:!!d.Motor;
        const speed=still?0:abs(state.kmh||0),rpm=playing?clip(abs(state.rpm||781),670,4550):0;
        const pan=this.pan(.057,.12),back=this.pan(.52,3.21);
        const camera=cam.name,inside=cam.interior||camera==='driver'||camera==='cab';
        const bonnet=state.Cover||0,close=['engine','tunnel','belts','hood','shield'].includes(camera);
        const under=!!gear||['shaft','bottom','axles','chassis'].includes(camera)||state.cut==='drive';
        const windows=Math.max(state.GlassL,state.GlassR,state.Door_FL,state.Door_FR,bonnet);
        const shelter=inside?(.87-.64*windows):0;
        const slowed=lap.active?lap.rate<.9:gear?gear.slow:d.slow;
        const scale=slowed?.717:1;
        const mesh=gear?gear.rate:1;
        const reverse=state.kmh<-.15;
        if(!this.loaded||!this.open)return;
        const now=this.ctx.currentTime;
        const cutoff=15800-12400*shelter;
        if(this.filter!==cutoff){ramp(this.outdoor.frequency,cutoff,now,.11);this.filter=cutoff}
        const load=clip(.94*(state.Throttle||0)+.16*clip((speed-(this.previous.speed||0))/Math.max(.01,dt)*.05));
        const crank=playing?(runningLap||gear||motor?1:curve((c.run-.31)/.62)):0;
        const amp=crank*(motor?.667:gear?.52:1)*(slowed?.78:1);
        const driveSound=amp*(close?1.31:under?.737:.94)*(inside?.794+bonnet*.38:1);
        const exhaust=amp*(camera==='rear'?1.31:inside?.526:under?.969:.85);
        const idle=curve((rpm-898)/620),power=curve((rpm-1840)/762);
        const torque=curve((rpm-1450)/909),fast=curve((rpm-2340)/794);
        const firing=rpm*scale/30; // Two firings per revolution in the four-stroke four.
        const rough=1+.0032*Math.sin(c.t*22.1)+.0047*Math.sin(c.t*8.52);
        this.loop('idle',driveSound*.531*Math.sqrt(1-idle),firing*2/68.1*rough,pan);
        this.loop('drive',driveSound*(.419+.165*load)*Math.sqrt(idle*(1-power)),firing/69.8,pan);
        this.loop('power',driveSound*(.379+.248*load)*Math.sqrt(power),firing/86.1,pan);
        this.loop('throat',exhaust*(.245+.371*load)*Math.sqrt(1-torque),firing*2/73.3*rough,back);
        this.loop('pull',exhaust*(.283+.331*load)*Math.sqrt(torque*(1-fast)),firing/83.7,back);
        this.loop('roar',exhaust*(.329+.312*load)*Math.sqrt(fast),firing/96.7,back);
        // Shaft whine tracks wheel speed through a shift. In reverse it gets louder.
        const k=speed*mesh*(gear?12.4:1),box=clip(k/7),gearGain=gear?.276:under?.123:inside?.065:.037;
        this.loop('box',box*gearGain*(1+.43*(state.Low_Range||0)),scale*clip(.296+k/55,.236,1.598),this.pan(0,1.245));
        this.loop('reverse',box*(reverse?.082:0),scale*(.264+k*.029),this.pan(0,1.245));
        this.loop('roller',motor?.166*crank:gear?.146*box:under?.059*box:0,motor?.64+rpm/5000:scale*(.56+.019*k),this.pan(-.17,.862));
        const surface=gear?0:state.land||0,wet=surface%4===2,snow=surface%4===3,trail=surface===4;
        const contact=gear?0:curve(k/24)*.54+.46*clip(k/69);
        const roll=contact*(camera==='wheel'?1.77:camera==='headlight'?1.28:1)*(1-.333*shelter);
        const rate=scale*(.696+speed/99);
        this.loop('asphalt',roll*(trail||snow?.127:.358),rate,.086);
        this.loop('gravel',roll*(trail?.49:0),rate,-.126);
        this.loop('snow',roll*(snow?.451:0),rate,-.111);
        this.loop('water',roll*(wet?.255:trail?.258:0),rate,-.12);
        this.loop('air',contact*(.078+windows*.047)*curve(speed/59),rate*.89,-.133);
        this.loop('rain',wet?(inside?.174:.159):0,1.009,.143);
        if((trail||wet)&&k>3&&this.previous.land===surface){
            this.puddle=(this.puddle||0)+abs((state.travel||0)-(this.previous.travel||0));
            if(this.puddle>(this.nextPool||4)){
                this.puddle=0;this.nextPool=(trail?4.7:23)+((++this.serial*7.178)%6.4);
                this.play(trail?'mud':'splash',.221+.37*contact,rate*(.963+.087*(this.serial%3)),this.pan(this.serial%2?1:-1,.23),true);
            }
        }else this.puddle=0;
        if(this.previous.load>.54&&load<.24&&rpm>860&&playing)
            this.play('burble',.193+.133*clip((rpm-700)/2400),scale*(.768+rpm/7600),back,true,0,'coast');
        this.previous={speed,land:surface,travel:state.travel,load};
    }
    move(s,p,dt){
        const a=this.app,d=a.d,c=a.drive.clocks;
        const play=(...args)=>this.play(...args);
        const pan=(x,y)=>this.pan(x,y);
        const active=Object.keys(doors).filter(k=>s[k]!==p[k]);
        const damp=1/Math.sqrt(active.length||1);
        for(const [i,key] of active.entries()){
            const [open,atEnd,close,x,y]=doors[key];
            const f=s[key],q=p[key],b=pan(x,y),r=(x<0?1.037:.965);
            const delay=i*.063;
            if(q===0&&f>0){
                play(open,.739*damp,r,b,true,delay);
                if(key.startsWith('Door_R'))play('bearing',.313*damp,.879,b,true,delay+.043);
            }
            if(f>0&&q===1&&f<q)play('pin',.247*damp,r,b,true,delay);
            if(f===1&&q<1)play(atEnd,.453*damp,r,b,true,delay);
            if(f===0&&q>0){
                play(close,.867*damp,r,b,true,delay);
                if(key.startsWith('Door_R'))play('lock',.519*damp,1.08,b,true,delay+.078);
            }
        }
        for(const key of ['LatchL','LatchR']){
            if(s[key]===p[key])continue;
            const b=pan(key.endsWith('L')?.44:-.44,3.2);
            if(p[key]===0||p[key]===1)play('rod',.8,.973,b);
            if(s[key]===0||s[key]===1)play(s[key]?'catch':'lock',.625,s[key]?1.05:1,b);
        }
        for(const [key,[first,last]] of Object.entries(flaps)){
            const f=s[key],q=p[key];
            if(f===q)continue;
            const side=key.endsWith('L')?1:key.endsWith('R')?-1:0;
            const b=pan(side,key.startsWith('Tank')?1.21:.12);
            if(q===0||q===1)play(q?'catch':first,.59,1+side*.044,b);
            if(f===0||f===1)play(f===1?(key==='Shield'?'coil':key==='Cover'?'lever':'pin'):last,.54,1+side*.022,b);
            if((key==='Cover'||key==='Shield')&&f>0&&f<1)this.loop('hinge',.142,f<q?.71:.921,b,false,'cover',163,.039);
        }
        let wind=0,slide=0,wb=0,sb=0;
        for(const key of windows){
            const f=s[key],q=p[key],manual=key.startsWith('Glass');
            if(f===q)continue;
            const b=pan(key.includes('L')?.89:-.89,manual?-.273:key.endsWith('2')?1.28:2.43);
            const r=clip(abs(f-q)/Math.max(.01,dt),.21,2.1);
            if(q===0||q===1)play(manual?'windowStart':'slideLatch',manual?.394:.28,f>q?1:.91,b);
            if(f===0||f===1)play(manual?'windowEnd':'snap',manual?.539:.433,f===1?.96:1.027,b);
            if(f>0&&f<1){
                if(manual){wind=Math.max(wind,r);wb=b}
                else {slide=Math.max(slide,r);sb=b}
            }
        }
        if(wind)this.loop('crank',.325,.67+.493*wind,wb,false,'wind',202,.031);
        else if(['GlassL','GlassR'].some(k=>s[k]!==p[k]))this.loop('crank',0,1,0,false,'wind',0,.025);
        if(slide)this.loop('channel',.201,.672+.31*slide,sb,false,'slide',186,.035);
        if(abs(s.Steer-p.Steer)>.01){
            const v=abs(s.Steer-p.Steer)/Math.max(.008,dt);
            this.loop('hinge',.058+.101*clip(v/61),.38+.367*clip(v/62),pan(.46,-.31),false,'steering',161,.033);
            if(abs(s.Steer)>25.92&&abs(p.Steer)<=25.92)play('lever',.342,.789,pan(.4,.1));
        }
        if(d.Lift&&p.liftPhase!==s.liftPhase)play(s.liftPhase?'strain':'rebound',.183,.712,pan(.22,s.liftPhase?2.3:0),true);
        if(d.Lift!==p.lift)play(d.Lift?'coil':'return',.28,.742,pan(.67,.05));
        if((p.press<.12&&s.press>=.12)||(p.press>.87&&s.press<=.87))play(s.press>p.press?'pedal':'return',.726,1.02,pan(.447,-.4));
        if(p.press<.12&&s.press>=.12&&abs(s.kmh)>3)play('brake',.221,.91,pan(.55,-.031),true,.035);
        if(s.brakeUnit!==p.brakeUnit){
            if(s.brakeUnit)play(s.layer==='wheel'?'wrench':'socket',.44,1.207);
            if(s.brakeUnit&&p.brakeUnit)play(s.layer==='wheel'?'tyre':'wrench2',.54,.922,.233,false,.248);
        }
        if(s.brakeUnit&&s.rotor!==p.rotor)
            this.loop('roller',.142+.184*s.press,.814,pan(.148,.02),false,'rotor',177);
        if(s.mirror&&s.mirror===p.mirror&&(p.tilt!==s.tilt||p.yaw!==s.yaw))
            play('snap',.177,.806,pan(s.mirror==='R'?-.92:.92,-.51));
        if(s.Low_Range!==p.Low_Range||s.Front_Hubs!==p.Front_Hubs){
            const axle=s.Front_Hubs!==p.Front_Hubs;
            const k=axle?'Front_Hubs':'Low_Range';
            if(p[k]===0||p[k]===1||p[k]===.5&&k==='Low_Range'&&s[k]!==d[k])play('detent',.418,.8,pan(-.34,-.42));
            if(s[k]===d[k])play(axle?'hubs':'transfer',.711,s[k]===0?.89:1.03,pan(-.375,-.42));
        }
        const ex=s.explode,old=p.explode,dist=ex-old;
        if(dist){
            const out=dist>0;
            if(old===0||old===1||p.exDir!==Math.sign(dist)){
                play(out?'release':'coil',.62,1.064);
                if(out&&old===0)play('scatter',.424,1.189,.246,true,.018);
            }
            const rate=clip(abs(dist)/Math.max(.003,dt),.063,.95);
            this.loop(out?'separate':'gather',.165+.348*Math.sin(Math.PI*ex),.632+.78*rate,(ex-.5)*.81,true,'spread',193);
            if((old-.68)*(ex-.68)<=0&&old!==.68)play('bearing',.576,1.17);
            if(ex===0||ex===1||!a.drive.burst&&ex===d.explode&&ex===.68){
                this.loop('gather',0,1,0,true,'spread');
                play(out?'coil':'seat',.676,out?.798:1.06);
                if(!ex)play('hit',.526,1.152,0,true);
            }
        }
        if(p.cut!==s.cut||p.slice!==s.slice||p.only!==s.only){
            if(s.cut==='roof'||p.cut==='roof')play(s.cut?'wrench':'tyre',.378,1.056);
            else play('pin',.28,.953);
        }
    }
    update(state,dt){
        const {drive,bench,mirrors,lap,d,gears}=this.app,c=drive.clocks;
        const p=this.old;
        const s={...state,press:bench.active||lap.active?state.Brake:d.Brake,lift:d.Lift,liftPhase:+(Math.cos(c.t*2.85)<0),
            brakeUnit:bench.key==='brakes'?bench.corner+bench.layer:'',rotor:bench.rev,
            mirror:mirrors.active?mirrors.id:'',yaw:mirrors.horizontal,tilt:mirrors.vertical,
            blink:+(state.left||state.right),signal:d.Hazards?3:d.Left?1:d.Right?2:0,
            swept:d.Sweep,wiping:Math.floor(c.wipe*2),wipeAt:c.wipe,
            gear:c.gear,ignition:d.Motor,reverse:d.reverseGear,range:d.Low_Range,
            lap:lap.active&&lap.running,run:d.Drive,slow:d.slow,
            switches:buttons.map(k=>+!!d[k]),exDir:Math.sign(state.explode-p.explode)||0
        };
        this.old=s;
        if(!this.open||!this.ctx)return;
        this.engine(state,dt);
        if(!Number.isFinite(p.explode))return;
        const hit=(...args)=>this.play(...args);
        const dash=this.pan(.45,-.49);
        if(s.ignition!==p.ignition){
            const start=!!s.ignition;
            hit(start?'turn':'keys',.368,start?1.09:1,dash);
            hit(start?'starter':'off',start?.563:.385,start?1.586:1.324,this.pan(.02,.13),true,start?.04:0,'starter');
            if(start)hit('fire',.391,1.336,this.pan(.6,3.21),true,.58,'firing');
            else for(const o of this.active)if(o.bus==='firing')this.release(o);
        }
        if(s.run!==p.run||s.reverse!==p.reverse)hit('link',.451,s.run?1.13:.909,this.pan(.35,-.28));
        if(s.gear!==p.gear&&s.run&&s.gear&&p.gear&&s.reverse===p.reverse){
            hit('pedal',.288,1.05,dash);
            hit(s.gear%2?'gear':'gear2',.625,s.gear>p.gear?1.035+.062*s.gear:1.026,this.pan(.356,-.32),false,.074);
        }
        if(s.motorStudy&&p.motorStudy){
            const q=s.motorStudy,last=p.motorStudy;
            if(q.playing&&!last.playing)hit('starter',.25,1.3,0,false);
            if(!q.playing&&q.phase!==last.phase)this.loop('roller',.193,.71,0,false,'hand',146);
            if(q.playing&&Math.floor(q.phase/180)>Math.floor(last.phase/180))
                hit('stroke',.161,1.15+q.rpm/8700,.09);
        }
        if(s.caseStudy&&p.caseStudy&&!s.caseStudy.playing&&(s.caseStudy.phase!==p.caseStudy.phase||s.caseStudy.diff!==p.caseStudy.diff))
            this.loop('roller',.248,.81,0,false,'hand',172);
        if(gears.active&&p.Clutch<.22&&s.Clutch>=.22)hit('pedal',.289,1.084,dash);
        if(s.lap&&!p.lap)hit('gear',.434,1.084,dash);
        if(s.signal!==p.signal&&s.signal!=null)hit('stalk',.429,s.signal===3?.898:1,dash);
        if(s.blink!==p.blink&&(s.signal||p.signal))hit(s.blink?'tick':'tock',s.blink?.448:.416,s.blink?1.283:1.194,dash);
        if(s.switches.some((v,i)=>v!==p.switches[i])&&s.ignition===p.ignition){
            const i=s.switches.findIndex((v,j)=>v!==p.switches[j]);
            hit(i===0?'light':s.switches[i]?'switchOn':'switchOff',.491,.864+i*.041,dash);
        }
        if(s.swept&&(!p.swept||s.wiping!==p.wiping)||!s.swept&&p.swept&&s.wipeAt>.116)
            hit(s.swept&&!s.wiping?'wipe':'wipeBack',.154,s.slow?.356:.724,this.pan(s.wiping?-.354:.199,-.65),true,.061);
        if(s.wipeAt===0&&p.wipeAt>0&&!s.swept)hit('pin',.237,.931,dash);
        if(s.slow!==p.slow)hit('detent',.294,s.slow?.733:1.244);
        this.move(s,p,dt);
    }
}

