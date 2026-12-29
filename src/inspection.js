/** Measured aisle in the 220695-04 and wheel-end service stands.
 * The path is sampled from the millimetre sweep, including both turns.
 * Camera and part coordinates below stay in the source Blender basis.
 */
import {Transmission} from './transmission.js';
import {world,V,tau,clamp,lerp,wrap,ease} from './asset.js';

const bviews={
    wheel:'Колесо в сборе',open:'Без колеса',drum:'Под барабаном',
    pistons:'Поршни',disc:'Диск',back:'Изнутри',gap:'Рулевой привод'
};
const tags=['Door_Side','Door_RL','Door_RR'];
import {Motor} from './motor.js';
const names=['salon','brakes','transfer','motor'];
const formats=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const mm=x=>formats.format(x)+' мм';
const shoe=x=>Math.abs(x)<.005?0:x;
const inColumn=p=>p.group==='Steering'||/^(Steer_|Cross_|Pitman$)/.test(p.mechanism||'')
    ||/^(Картер рулевого механизма|Втулка вала сошки)$/.test(p.name);
const racks=new Set(['claw','seal','inlet','cylinder','piston','slide']);
function track(data){
    let total=0;
    const points=data.map(([x,y],i)=>{
        if(i)total+=Math.hypot(x-data[i-1][0],y-data[i-1][1])*.001;
        return [x*.001,y*.001,total];
    });
    function sample(at){
        const t=clamp(at)*total;
        let j=1;while(j<points.length-1&&points[j][2]<t)j++;
        const [u,v,w]=points[j-1],[x,y,l]=points[j],q=clamp((t-w)/(l-w));
        return [lerp(u,x,q),lerp(v,y,q)];
    }
    return {points,total,sample};
}
export function displayed(p,s){
    if(s.only==='salon')return (p.mount&&p.section==='floor')||!!p.seat||p.section==='dashboard'||p.section==='cover'||p.group==='Steering'||p.name==='Боковины моторного отсека'||p.name==='Ковёр перед рычагами'||p.name==='Накладка у переднего щита';
    const b=p.brake;
    if(s.only!=='brakes'||!b||b[0]!==s.corner)return false;
    const type=b[1];
    if(s.layer==='wheel')return true;
    if(s.layer==='disc')return type==='disc';
    if(s.layer==='pistons')return racks.has(type)&&type!=='claw';
    if(type==='wheel'||type==='cover'||type==='nut')return false;
    if(s.layer==='drum'&&['hub','stud','drum'].includes(type))return false;
    return true;
}
export class Inspection {
    constructor(app){
        this.a=app;this.box=new Transmission(app);this.motor=new Motor(app);
        this.running=false;
        this.where=0;this.direction=1;this.salonView='plan';this.key='';
        this.axle='F';this.side='L';this.layer='open';
        this.rev=0;this.press=0;this.steer=0;this.speed=0;
    }
    get active(){return names.includes(this.a.ui?.panel)}
    get power(){return this.key==='motor'}
    get casing(){return this.key==='transfer'}
    get salon(){return this.key==='salon'}
    get front(){return this.axle==='F'}
    get corner(){return this.axle+this.side}
    get shoes(){return this.layer==='drum'||this.layer==='pistons'}
    get gap(){return this.layer==='gap'}
    get layers(){
        const k=this.front?['wheel','open','back','disc','pistons','gap']:['wheel','open','drum','back'];
        return Object.fromEntries(k.map(id=>[id,bviews[id]]));
    }
    setView(){
        if(this.power)return this.motor.frameView();
        if(this.casing)return this.box.frameView();
        const a=this.a,cam=a.cam,sign=this.side==='L'?1:-1;
        a.deselect();a.spin=false;
        if(this.salon){
            if(this.salonView==='plan')cam.load('roof',true);
            else if(this.salonView==='walk')this.walk();
            else cam.load('focus',true,({
                cargo:['Грузовой отсек',[.022,4.417,1.421],[0,2.4,1.202],64,true],
                rear:['От задних дверей',[-.013,3.105,1.547],[-.105,1.379,1.154],70,true],
                inside:[a.expedition?'Задний ряд':'Проход назад',[-.064,.65,1.635],[-.132,2.426,1.209],68,true],
                entry:['Боковой вход',[-1.67,1.376,1.411],[.084,1.415,1.143],66,true],
                table:['У стола',[-.67,1.715,1.391],[.096,.836,1.162],66,true]
            })[this.salonView]);
        }else{
            const [eye,target,fov]=({
                wheel:[[2.14,-.663,.667],[.74,0,.369],34],
                open:[[1.385,-.31,.547],[.728,.009,.369],33],
                back:[[.189,.331,.588],[.699,.034,.369],35],
                drum:[[1.329,-.211,.543],[.71,0,.372],31],
                disc:[[1.189,-.341,.603],[.728,.006,.374],32],
                pistons:[[1.016,.226,.515],[.662,.123,.37],28],
                gap:({
                    rods:a.expedition?[[.595,-1.186,-1.121],[.286,-.346,.413],41]:[[.636,-1.121,-1.032],[.425,-.257,.415],38],
                    pitman:[[.942,-1.063,.041],[.495,-.576,.523],37],
                    shafts:[[2.044,-1.126,1.258],[.49,-.451,.875],44]
                })[this.steerView]
            })[this.layer];
            const at=([x,y,z])=>[(this.gap&&this.steerView!=='rods'?1:sign)*x,y+(this.front?0:2.30),z];
            cam.load('focus',true,[bviews[this.layer],at(eye),at(target),fov]);
        }
        a.request();
    }
    open(key,view){
        const a=this.a;
        a.endTour();a.leaveStudy();a.deselect();a.spin=false;a.hover=null;
        if(a.ui.panel)a.ui.change('');
        a.drive.stopBurst();a.drive.stopVehicle();a.drive.set('land',0);
        Object.assign(a.d,{cut:'',only:'',slice:0,material:0});
        this.running=false;this.key=key;
        a.drive.live.Steer=a.drive.live.Brake=0;
        if(this.power){this.motor.open(view);a.ui.change(key,false);a.request();return}
        if(this.casing){this.box.open(view);a.ui.change(key,false);a.request();return}
        if(this.salon){
            this.salonView=a.expedition&&view==='walk'?'entry':view||'plan';this.where=0;this.direction=1;
            this.route??=track(a.model.rig.extras.path);
            for(const k of tags)a.drive.live[k]=a.d[k]=1;
            a.ui.bodyPage='doors';
        }else{
            this.axle=view==='drum'?'R':'F';this.side='L';
            this.layer=view||'open';
            this.press=0;this.speed=0;this.rev=0;this.steer=this.gap?23:0;
            this.steerView='rods';this.steerShield='on';this.axleLift=0;this.axleBank=0;
        }
        a.ui.change(key,false);
        this.setView();a.ui.refresh();
    }
    leave(){
        if(this.casing)this.box.leave();
        if(this.power)this.motor.leave();
        this.running=false;this.speed=0;
        if(this.salon)for(const k of tags)this.a.drive.live[k]=this.a.d[k]=0;
        if(this.overlay)this.overlay.hidden=true;
        this.key='';this.a.cam.load('hero',true);
    }
    walk(){
        const a=this.a,sg=this.direction;
        const t=this.where;
        const [x,y]=this.route.sample(t);
        const [x1,y1]=this.route.sample(t-.143),[x2,y2]=this.route.sample(t+.173);
        const yaw=Math.atan2(y2-y1,x2-x1)+Math.PI*ease((t-.615)/.333);
        const up=ease((y-2.866)/.261)*.057;
        const tilt=1.201-.285*Math.sin(Math.PI*ease((t-.615)/.333));
        // A short lead smooths the turn between the single seat and the rear pair.
        a.cam.load('focus',true,['По проходу',[x,y,1.519+up],
            [x+sg*Math.cos(yaw),y+sg*Math.sin(yaw),tilt+up],74,true]);
    }
    field(k,v){
        if(this.casing)return this.box.field(k,v);
        if(k==='walkAt'){
            this.where=v*.01;
            if(this.salonView!=='walk'&&this.salonView!=='plan'){
                this.salonView='walk';this.a.ui.renderPanel();
            }
            if(this.salonView==='walk')this.walk();
        }else if(k==='pressure')this.press=v*.01;
        else if(k==='rotor'){this.rev=v/360;this.speed=0}
        else if(k==='wheelAngle')this.steer=v;
        else if(k==='axleLift')this.axleLift=v;
        else if(k==='axleBank')this.axleBank=v;
        if(k!=='pressure'||this.shoes)this.running=false;
        this.a.ui.refresh();this.a.request();
    }
    choose(k,v){
        // Changing the viewpoint or unbolting the guard leaves the phase
        // and wheel angle intact. Only controls that set a pose stop playback.
        if(k==='steerShield'){
            this.steerShield=v;
            this.a.ui.refresh();this.a.request();return;
        }
        if(!(this.gap&&(k==='steerView'||k==='brakeSide')))this.running=false;
        this.speed=0;
        if(k==='brakeAxle'){
            this.axle=v;this.layer=this.front?'open':'drum';this.steer=0;
        }
        if(k==='brakeSide')this.side=v;
        if(k==='steerView')this.steerView=v;
        if(k==='brakeLayer'){
            this.layer=v;this.steer=this.gap?23:0;
        }
        if(k==='salonView')this.salonView=v;
        this.setView();this.a.ui.renderPanel();this.a.ui.refresh();
    }
    play(){
        if(this.power)return this.motor.toggle();
        if(this.casing)return this.box.toggle();
        this.running=!this.running;
        if(this.salon&&this.a.expedition){this.running=false;return}
        if(this.running&&this.salon){
            if(this.where>=.999)this.where=0;
            this.direction=1;
            if(this.salonView!=='walk'){
                this.salonView='walk';this.a.ui.renderPanel();this.walk();
            }
        }else if(this.running&&this.gap)this.phase=Math.asin(this.steer/26);
        else if(this.running&&this.shoes)this.phase=Math.acos(1.-2*this.press);
        else if(this.running&&this.press>.02)this.press=0;
        if(!this.running)this.speed=0;
        this.a.ui.refresh();this.a.request();
    }
    frame(s,dt){
        if(!this.active)return;
        if(this.power)return this.motor.frame(s,dt);
        if(this.casing)return this.box.frame(s,dt);
        s.slice=0;s.land=0;s.fit=false;s.explode=0;
        if(this.salon){
            s.Cabin=1;
            for(const k of tags)s[k]=1;
            if(this.salonView==='plan'){s.only='salon';s.visible=displayed}
            if(this.running){
                this.where=clamp(this.where+dt/10.);
                this.walk();
                if(this.where>=1)this.running=false;
            }
        }else{
            if(this.running&&this.gap){
                this.phase+=dt*1.35;this.steer=26*Math.sin(this.phase);
            }else if(this.running&&this.shoes){
                this.phase+=dt*2.15;this.press=.5-.5*Math.cos(this.phase);
            }else if(this.running){
                this.speed=clamp(this.speed+dt*(this.press>.02?-.12-this.press*1.58:.42),0,.323);
                this.rev=wrap(this.rev+this.speed*dt);
                if(this.speed<=.00001&&this.press>.02)this.running=false;
            }
            s.Steer=this.steer;s.Brake=this.press;
            s.Tyres=s.travel=s.frontTravel=this.rev*tau*.369;
            s.ShaftF=s.ShaftR=wrap(this.rev*4.625)*tau*.369/4.625;
            if(!this.gap){s.only='brakes';s.visible=displayed;s.corner=this.corner;s.layer=this.layer}
            else{
                s.cut='chassis';
                s.LiftF=this.axleLift;s.BankF=this.axleBank;
                if(this.steerView==='shafts'){s.visible=inColumn;s.noGround=true}
                if(this.steerView==='rods'&&this.a.expedition){
                    s.frontKit=this.steerShield;
                    s.Shield=0;
                }
            }
        }
    }
    sync(icon){
        if(this.power)return this.motor.sync(icon);
        if(this.casing)return this.box.sync(icon);
        if(!this.active)return;
        const play=document.querySelector('[data-do="benchPlay"]');
        const text=this.running?'Пауза':this.salon?'Пройти':this.gap?'Крутить руль':this.shoes?'Нажать педаль':'Вращать';
        if(play&&play.textContent!==text)play.innerHTML=icon(this.running?'pause':'play')+'<span>'+text+'</span>';
        if(this.gap&&this.a.model.steeringAngles){
            const {wheel,arm}=this.a.model.steeringAngles;
            const fmt=x=>formats.format(Math.round(x*10)/10||0)+'°';
            const a=document.getElementById('armSpin'),w=document.getElementById('wheelSpin');
            if(a&&w){a.textContent=fmt(arm);w.textContent=fmt(wheel)}
        }
        const read=document.getElementById('pistonTravel');
        if(read)read.textContent=mm(shoe(this.press*(this.front?.22:.564378)));
    }
    map(){
        if(!this.salon||!this.active||this.salonView!=='plan'||this.a.minimal||this.a.expedition){
            if(this.overlay)this.overlay.hidden=true;
            return;
        }
        const a=this.a,c=a.cam.camera;
        if(!this.overlay){
            const q=this.overlay=document.createElement('div');
            q.className='aislePath';q.setAttribute('aria-hidden','true');
            q.innerHTML='<svg><path/><path/><circle r="5.6"/><circle r="3.8"/><circle r="7.5"/></svg>';
            document.getElementById('car').after(q);
            const svg=q.firstElementChild;
            this.lines=svg.querySelectorAll('path');this.dots=svg.querySelectorAll('circle');
        }
        this.overlay.hidden=a.cam.pitch>.63;
        if(this.overlay.hidden)return;
        const points=this.route.points;
        const project=([x,y])=>{
            const v=world(V(x,y,1.02)).project(c);
            return [((1+v.x)*.5*a.width).toFixed(2),((1-v.y)*.5*a.height).toFixed(2)];
        };
        const path='M'+points.map(p=>project(p).join(' ')).join('L');
        for(const l of this.lines)l.setAttribute('d',path);
        const end=[points[0],points.at(-1),this.route.sample(this.where)];
        for(const [j,point] of end.entries()){
            const [x,y]=project(point);const circle=this.dots[j];
            circle.setAttribute('cx',x);circle.setAttribute('cy',y);
        }
    }
}

