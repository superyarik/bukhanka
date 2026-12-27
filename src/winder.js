/** Interactive service bench for the two door assemblies. All distances in metres.
 * The pointer drives the real spindle angle in door space after camera unprojection.
 */
import * as T from 'three';
import {world,local,clamp,tau} from './asset.js';

const inward={L:-1,R:1};
const labels={0:'Карта двери',1:'Без обивки',2:'Открытый механизм',3:'Со снятой рукояткой'};
const levels=[0,.36,.8,1];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2,minimumFractionDigits:2});
const names=new Set(['Валик','Кольцо рукоятки','Диск рукоятки','Стеклоподъёмник','Шлицевой хвостовик']);
export class Winder {
    constructor(app) {
        this.a=app;
        this.side='L';
        this.stage=2;this.returnStage=null;
        this.lens='door';
        this.loop=false;
    }
    get active(){return this.a.ui.panel==='winder'}
    get key(){return 'Glass'+this.side}
    get measure(){
        const amount=this.a.drive.live[this.key];
        return [Math.round(401*amount)+' мм',fmt.format(2.15*amount)+' об.'];
    }
    open(side='L') {
        const a=this.a;
        if(!this.active){
            a.endTour();a.leaveStudy();a.deselect();
            a.spin=false;a.hover=null;
            a.drive.stopBurst();a.drive.stopVehicle();
            a.drive.set('land',0);
            a.d.cut='';a.d.only='';a.d.slice=0;
            a.d.material=0;
            this.side=side;this.stage=2;this.loop=false;
            a.ui.bodyPage='glass';
            a.ui.change('winder',false);
        }
        this.switchSide(side);
    }
    switchSide(side){
        const a=this.a;
        this.side=side;this.returnStage=null;
        this.loop=false;a.spin=false;
        const key='Door_F'+side;
        a.d[key]=a.drive.live[key]=0;
        a.d.only=key;
        a.ui.renderPanel();a.ui.refresh();
        this.view('door',true);
    }
    setStage(index) {
        const a=this.a;
        this.returnStage=null;this.stage=Number(index);
        a.drive.audio.play('clack',.68);
        a.deselect();
        if(this.stage<2||this.stage===3)this.view(this.stage===3?'drum':'door');
        else if(this.lens==='drum')this.view('door');
        a.ui.refresh();a.request();
    }
    view(name='door',instant=false) {
        const a=this.a,sign=-inward[this.side];
        const from=name==='drum'?[.491*sign,-.114,1.203]:name==='clamp'?[.186*sign,.14,1.249]:[-1.28*sign,.209,1.487];
        const target=name==='drum'?[.88*sign,-.216,1.095]:name==='clamp'?[.863*sign,.065,1.173]:[.86*sign,-.127,1.252];
        if(name==='drum'&&this.stage!==3){this.returnStage=this.stage;this.stage=3}
        if(name!=='drum'&&this.returnStage!=null){this.stage=this.returnStage;this.returnStage=null}
        this.lens=name;if(name!=='door'&&this.stage<2)this.stage=2;
        a.spin=false;a.deselect();
        a.cam.load(name==='door'?'winder':'focus',a.reduced||instant,[labels[this.stage],from,target,name==='drum'?27:name==='clamp'?49:37]);
        a.ui.refresh();a.request();
    }
    leave(reset=true) {
        this.loop=false;
        const a=this.a;
        a.spin=false;a.d.only='';a.drive.live.service='';
        if(reset)a.cam.load('hero',true);
    }
    run(){
        const a=this.a;
        if(!this.loop) {
            const f=clamp(a.drive.live[this.key]);
            this.phase=Math.acos(1-2*f);
            if(f>.66)this.phase=tau-this.phase;
            this.loop=true;a.drive.audio.play('move',.33);
        }else this.loop=false;
        a.ui.refresh();a.request();
    }
    frame(s,dt) {
        if(!this.active){s.service='';s.trim=0;return}
        const a=this.a;
        s.service=this.side;s.trim=levels[this.stage];
        s.only='Door_F'+this.side;s.land=0;
        if(this.loop){
            const f0=Math.floor(this.phase/Math.PI);
            this.phase+=dt*.994;
            if(f0!==Math.floor(this.phase/Math.PI))a.drive.audio.play('clack',.41);
            s[this.key]=a.drive.live[this.key]=a.d[this.key]=clamp(.5-.5*Math.cos(this.phase));
        }
    }
    turnAt(x,y) {
        const a=this.a;
        const rc=new T.Raycaster();
        rc.setFromCamera(new T.Vector2(x/a.width*2-1,-y/a.height*2+1),a.cam.camera);
        const dir=local(rc.ray.direction),o=local(rc.ray.origin);
        if(Math.abs(dir.x)<.11)return null;
        const t=(-inward[this.side]*.777-o.x)/dir.x;
        if(t<=0)return null;
        const p=o.addScaledVector(dir,t);
        const dy=p.y+.216,dz=p.z-1.095;
        return {angle:Math.atan2(dz,dy),radius:Math.hypot(dy,dz)};
    }
    pointerDown(x,y,tap){
        if(!this.active||!tap||this.a.cam.flying||this.stage===3)return;
        const a=this.a,r=this.turnAt(x,y);
        if(!r||r.radius>.165||r.radius<.012)return;
        const key=this.key;
        const knob=a.model.parts.find(p=>p.group==='Door_F'+this.side&&p.name==='Валик');
        const q=world(knob.center.clone().applyMatrix4(knob.matrix)).project(a.cam.camera);
        const close=Math.hypot((q.x+1)*a.width/2-x,(1-q.y)*a.height/2-y)<(a.narrow?25:16);
        const part=a.ray(x,y,false)?.part;
        if((close&&Math.sign(a.cam.camera.position.x-knob.center.x)===inward[this.side])||names.has(part?.name)){
            this.loop=false;
            a.d[key]=a.drive.live[key];a.spin=false;
            return {key,angle:r.angle};
        }
    }
    drag(turn,x,y) {
        const a=this.a,r=this.turnAt(x,y);
        if(!r||r.radius<.009)return;
        const f=clamp(a.d[turn.key]-wrap(r.angle-turn.angle)/(2.15*tau));
        if((f===0||f===1)&&f!==a.d[turn.key])a.drive.audio.play('clack',.41);
        a.d[turn.key]=a.drive.live[turn.key]=f;
        turn.angle=r.angle;
        a.ui.sync();
    }
}

