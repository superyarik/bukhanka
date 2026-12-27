/** Cutaway ZMZ-40911. Optional payload, reconstructed for inspection.
 * The player uses degrees after compression TDC in cylinder one.
 */
import * as T from 'three';
import {archive,V,clamp,local} from './asset.js';
import {MotorModel,names} from './motor-model.js';
const $=id=>document.getElementById(id);
const fmt=x=>x.toFixed(1).replace('.',',')+' мм';
const loop=v=>v-Math.floor(v/720)*720;
const presets={
    whole:['Мотор целиком',[-.88,-.75,.48],[-.008,-.019,.138],.822],
    pistons:['Поршни и шатуны',[-.79,-.08,.241],[0.,-.006,.105],.618],
    face:['Цепи ГРМ',[-.085,-1.06,.233],[-.035,-.253,.187],.586],
    teeth:['Две ступени',[-.21,-.61,.291],[-.087,-.254,.166],.232],
    cams:['Кулачки и клапаны',[-.205,-.302,.406],[-.046,-.158,.346],.169],
    spark:['Свеча и сёдла',[-.143,-.208,.219],[.003,-.158,.25],.104],
    crown:['Поршневые кольца',[-.157,-.222,.309],[0,-.159,.199],.196],
    rod:['Шатун',[-.384,-.099,.131],[.0,-.157,.101],.332],
    crank:['Коленвал',[-.711,-.053,.089],[.0,-.004,.0],.54],
    fly:['Маховик',[-.353,.762,.159],[.0,.186,.018],.43],
    pulley:['Шкив и диск 60−2',[-.201,-.752,.133],[0,-.305,.0],.241]
};
const detail=['crown','spark','cams','rod'];
const bare=['pistons','crank','rod','crown'];
export class Motor {
    constructor(app){
        this.a=app;this.stand=null;this.loading=null;this.angle=0;this.style='cycle';
        this.cylinder=1;this.speed=15;this.playing=false;this.view='whole';
        this.hit=null;this.failed=false;
        this.views=Object.fromEntries(Object.entries(presets).map(([k,p])=>[k,p[0]]));
    }
    get active(){return this.a.bench.power}
    value(k){
        return ({motView:this.view,motRate:this.speed,motAngle:this.arc,motStyle:this.style,
            motCylinder:this.cylinder,motBlock:this.block,motShaft:this.shaft,motPulley:this.pulley})[k];
    }
    async prepare(){
        if(this.stand)return;
        if(!this.loading){
            this.failed=false;
            this.loading=archive('motor').then(x=>{this.stand=new MotorModel(x)});
        }
        try{
            await this.loading;
            if(this.active){
                this.stand.update(this);
                this.a.ui.refresh();this.a.request();
            }
        }catch(e){
            this.failed=true;this.loading=null;this.playing=false;
            if(this.active){
                this.a.ui.notice('Не загрузился разрез двигателя. Попробуйте ещё раз.');
                this.a.ui.refresh();this.a.request();
            }
        }
    }
    open(key){
        this.speed=15;this.style='cycle';this.cylinder=1;
        this.atEnd=false;
        this.view=Object.hasOwn(presets,key)?key:'whole';
        this.angle=this.view==='spark'?454:66;
        this.playing=!this.a.reduced;
        this.change(this.view);
        this.prepare();
    }
    leave(){
        this.hit=null;this.playing=false;this.focus=null;
        this.a.ui.tooltip('');
        if(this.caption)this.caption.hidden=true;
    }
    change(k){
        this.view=k;
        this.block=!['face','teeth','cams','rod','crank','fly','pulley','spark'].includes(k);
        this.pulley=!['teeth','face','rod'].includes(k);
        this.shaft=!bare.includes(k);
        this.frameView();
    }
    frameView(){
        const [title,pos,at,d]=presets[this.view];
        const dy=detail.includes(this.view)?(this.cylinder-1)*.106:0;
        this.baseDiameter=d;this.atEnd=false;
        this.focus=null;this.hit=null;
        this.a.spin=false;
        this.a.cam.load('focus',true,[title,[pos[0],pos[1]+dy,pos[2]],[at[0],at[1]+dy,at[2]],30]);
        this.a.request();
    }
    toggle(){
        if(this.failed){this.prepare();return}
        this.playing=!this.playing;
        this.a.drive.audio.play(this.playing?'release':'pin',.274,this.playing?1.06:.93);
        this.a.ui.refresh();this.a.request();
    }
    stopAt(a){
        this.playing=false;this.angle=a;
        this.a.request();
    }
    next(){
        this.atEnd=false;
        const target=Math.floor(this.angle/180+1)*180;
        this.cylinder=[1,3,4,2][Math.floor(loop(target)/180)];
        this.stopAt(target);
        if(detail.includes(this.view))this.frameView();
        this.a.drive.audio.play('pin',.293,.94);
        this.a.ui.refresh();
    }
    step(n){
        this.atEnd=false;
        this.stopAt(Math.round(this.angle)+n);
        this.a.drive.audio.play('detent',.249,n>0?1.02:.962);
        this.a.ui.refresh();
    }
    get arc(){
        const value=Math.round(loop(this.angle));
        return value===0&&this.atEnd?720:value;
    }
    select(name,value){
        const a=this.a;
        if(name==='motAngle'){
            value=+value;
            this.stopAt(this.angle-loop(this.angle)+value-(this.atEnd?720:0));
            this.atEnd=value===720;
        }else if(name==='motView')this.change(value);
        else if(name==='motCylinder'){
            this.cylinder=+value;this.hit=null;
            if(detail.includes(this.view))this.frameView();
        }else if(name==='motStyle')this.style=value;
        else if(name==='motRate')this.speed=+value;
        else if(['motBlock','motPulley','motShaft'].includes(name)){
            const id={motBlock:'block',motPulley:'pulley',motShaft:'shaft'}[name];
            this[id]=!this[id];this.hit=null;
            a.drive.audio.play('pin',.299,this[id]?1.03:.91);
        }
        if(name!=='motAngle'&&!name.startsWith('motBlock'))a.drive.audio.play('detent',.189,1.05);
        a.ui.refresh();a.request();
    }
    frame(s,dt){
        const moving=this.playing&&!!this.stand;
        if(moving){this.angle+=dt*this.speed*6;this.atEnd=false}
        this.stand?.update(this);
        // Follow the selected piston in the macro view even while paused.
        if(!this.focus&&this.view==='crown'&&this.stand)
            this.a.cam.look.y=(this.stand.pistons[this.cylinder-1].h+22.)*.001;
        if(this.focus&&this.hit){
            const r=this.hit;
            const target=this.focus.clone().applyMatrix4(r.matrix).applyMatrix4(this.stand.root.matrixWorld);
            this.a.cam.look.copy(target);
        }
        const rpm=moving?({6:794,15:1450,40:2750})[this.speed]:0;
        Object.assign(s,{only:'motor',visible:()=>false,fit:false,slice:0,explode:0,cut:'',land:0,Motor:+moving,
          motorStudy:{playing:moving,phase:this.angle,rpm,diameter:this.baseDiameter},kmh:0,rpm,Speed:0,Throttle:moving?.19:0});
    }
    render(renderer,texture,camera){
        if(!this.stand){renderer.clear();return}
        this.stand.draw(renderer,texture,camera,this.a.dark);
    }
    tap(x,y,double){
        if(!this.stand)return;
        const a=this.a;
        const rc=new T.Raycaster();
        const {left,top,width,height}=a.renderer.domElement.getBoundingClientRect();
        rc.setFromCamera(new T.Vector2((x-left)*2/width-1,1-(y-top)*2/height),a.cam.camera);
        const found=this.stand.pick(rc);
        if(found){
            const {record,point,radius}=found;
            this.hit=record;
            if(record.cyl)this.cylinder=record.cyl;
            if(double){
                const back=a.cam.camera.getWorldDirection(V()).negate();
                const at=local(point);
                const eye=local(point.clone().addScaledVector(back,.45));
                this.baseDiameter=clamp(.00291*radius,.041,.44);
                a.cam.load('focus',true,[record.name,eye.toArray(),at.toArray(),27]);
                this.focus=point.clone().applyMatrix4(this.stand.root.matrixWorld.clone().invert()).applyMatrix4(record.matrix.clone().invert());
            }else this.focus=null;
            a.drive.audio.play('detent',.198,1.14);
        }else{
            this.hit=null;this.focus=null;a.ui.notice('');
            if(double)this.frameView();
        }
        a.ui.refresh();a.request();
    }
    sync(icon){
        const play=document.querySelector('[data-do="benchPlay"]');
        const text=this.failed?'Загрузить':!this.stand?'Загрузка':this.playing?'Пауза':'Вращать';
        if(play){
            if(play.textContent!==text)play.innerHTML=icon(this.playing?'pause':'play')+'<span>'+text+'</span>';
            play.setAttribute('aria-pressed',String(this.playing));
        }
        if(!this.caption){
            this.caption=document.createElement('span');
            this.caption.id='motCaption';this.caption.className='frosted';
            this.caption.setAttribute('aria-live','polite');$('chrome').appendChild(this.caption);
        }
        this.caption.hidden=this.a.minimal||!this.hit;
        if(!this.caption.hidden){
            const [l,t,r,b]=this.a.gutters();
            this.caption.textContent=this.hit.name;
            this.caption.style.left=(l+this.a.width-r)*.5+'px';
            this.caption.style.maxWidth=Math.max(72,this.a.width-l-r)+'px';
            this.caption.style.bottom=(b+1)+'px';
        }
        if(!$('motStroke'))return;
        const pistons=this.stand?.pistons;
        $('motRead').textContent=this.hit?.name??(this.failed?'Повторите загрузку разреза':'ЗМЗ-40911.10   ·   2 693 см³');
        if(!pistons)return;
        const piston=pistons[this.cylinder-1],s=this.stand.timing;
        for(let j=0;j<4;j++){
            const p=pistons[j],op=Math.floor(p.phase/180)%4,b=$('motC'+j);
            b.dataset.stroke=['power','exhaust','intake','compress'][op];
            b.querySelector('small').textContent=names[op];
            b.setAttribute('aria-pressed',String(this.cylinder===j+1));
            b.style.setProperty('--pos',(1-(s.rod+s.crank-p.h)/(2*s.crank)).toFixed(4));
        }
        $('motStroke').textContent=fmt(Math.max(0,s.rod+s.crank-piston.h));
        $('motCam').textContent=(this.arc*.5).toFixed(1).replace('.',',')+'°';
        $('motIn').textContent=fmt(piston.lift[0]);
        $('motEx').textContent=fmt(piston.lift[1]);
    }
}
