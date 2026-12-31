/** Cutaway bench. A back-driven transfer case, the two actual prop shafts
 * and the front and rear differentials share one unwrapped shaft coordinate.
 * Sprocket angles below are mechanical, the playback rate is illustrative. */
import {tau,wrap} from './asset.js';

const names={T:'Раздатка',F:'Передний мост',R:'Задний мост',A:'Трансмиссия'};
const ratio=37*34/(24*27);
const metres=tau*.369/4.625;
const places={
    T:[[-.171,-.337,.925],[-.085,1.213,.376],.537],
    F:[[.239,.535,.647],[-.210,.051,.365],.389],
    R:[[-.239,-.535,.647],[-.008,2.249,.365],.389],
    A:[[1.228,-.632,2.39],[-.106,1.152,.361],2.934],
    pinF:[[.37,.342,.667],[-.208,.062,.374],.214],
    pinR:[[-.37,-.342,.667],[-.013,2.238,.374],.214],
    satF:[[.326,.238,.765],[-.211,0,.365],.144],
    satR:[[-.326,-.238,.765],[-.01,2.3,.365],.144],
    mesh:[[-.51,.20,.662],[-.092,1.260,.365],.344],
    low:[[-.239,-.11,.752],[-.041,1.177,.398],.23]
};
const faces={T:{T:'Весь узел',mesh:'Выходы на мосты',low:'Вилка и понижение'},F:{F:'Весь узел',pinF:'Зацепление 8 / 37',satF:'Четыре сателлита'},R:{R:'Весь узел',pinR:'Зацепление 8 / 37',satR:'Четыре сателлита'},A:{A:'Оба кардана'}};
const mode={hi:.726,mid:.234,lo:.059};
const signOf=x=>Math.abs(x)<.0001?0:x;
function closest(now,target,period){
    return target+period*Math.round((now-target)/period);
}
function display(p,s){
    const q=s.caseStudy;
    if(p.gear){
        const [u,,,cover]=p.gear;
        return (q.unit==='A'||q.unit===u)&&(!cover||q.layer==='closed'||cover===2&&q.layer==='half');
    }
    if(!p.driveEnd)return false;
    return q.unit==='T'||q.unit==='A'||p.driveEnd===q.unit;
}
// A pale blue machined finish for the propeller shaft, warm brass on its
// partner. Colour is optional and is never baked into the source materials.
function tint(p,s){
    const q=s.caseStudy;
    if(!q.tint)return 0;
    if(p.driveEnd)return p.driveEnd==='F'&&!q.engaged?0:2;
    if(!p.gear)return 0;
    const [u,m,t,,z]=p.gear;
    if(u==='T'){
        if(m==='still'||m.startsWith('fork')||t==='bearing')return 0;
        if(m==='back')return 2;
        if(m==='front')return q.engaged?2:0;
        if(m==='feed'||m==='low')return q.gear==='N'?0:3;
        return q.engaged?4:0;
    }
    if(u==='F'&&!q.engaged)return 0;
    if(t==='pinion')return 2;
    if(t==='crown'||t==='cage')return 3;
    if(t==='planet'&&z)return 4;
    if(t==='side'||t==='axle')return 2;
    return 0;
}
export class Transmission {
    constructor(app){
        this.a=app;
        this.playing=false;
        this.unit='T';this.view='T';this.speed='mid';this.gear='4H';
        this.layer='open';this.turn=0;this.tint=false;this.reverse=false;this.bias=40;
        this.split=0;this.f=0;this.input=0;
    }
    get active(){return this.a.ui?.panel==='transfer'}
    get axle(){return this.unit==='F'||this.unit==='R'}
    get views(){return faces[this.unit]}
    get engaged(){return this.gear!=='2H'}
    get arc(){return this.atEnd?360:Math.round(360*wrap(this.turn))}
    get stepSize(){return 1/(this.axle?8:this.view==='low'?24:34)}
    open(k='T'){
        const a=this.a;
        this.unit=k in names?k:'T';
        this.turn=this.split=this.input=this.f=0;
        this.speed='mid';this.bias=40;this.reverse=false;this.tint=false;this.atEnd=false;this.frontSplit=0;
        // Hold the selector while crossing gear slots. Do not mix the
        // road odometer with the isolated inspection stand's manual crank.
        a.drive.stopVehicle();
        this.gear=a.d.Low_Range===1?'4L':a.d.Low_Range===.5?'N':a.d.Front_Hubs?'4H':'2H';
        if(k==='F'&&this.gear==='2H'){a.drive.set('Front_Hubs',1);this.gear='4H'}
        this.layer='open';this.view=this.unit;
        this.playing=!a.reduced;
        for(const [name,ids] of Object.entries(a.model.rig.pins)){
            if(!/^(Input|Output|Shaft|Sleeve|Cross[AB])_/.test(name))continue;
            for(const i of ids)if(!a.model.parts[i].gear)a.model.parts[i].driveEnd=name.slice(-1);
        }
        this.frameView();
    }
    leave(){
        this.playing=false;
        if(this.gear==='N')this.a.drive.set('Low_Range',0);
    }
    frameView(){
        const a=this.a;
        const [offset,aim,diameter]=places[this.view];
        this.target=aim;this.diameter=diameter;
        a.deselect();a.spin=false;
        a.cam.load('focus',true,[names[this.unit],aim.map((x,i)=>x+offset[i]),aim,32]);
        a.ui.refresh();a.request();
    }
    get description(){
        if(this.unit==='F'&&!this.engaged)return 'В 2H передний кардан отсоединён. Включите 4H, чтобы увидеть движение главной пары.';
        if(this.unit==='A')return 'Оба кардана связаны с раздаткой. В 2H передний кардан остановлен, в 4H и 4L подключены оба моста.';
        if(this.axle)return 'За оборот кардана хвостовик продвигает венец на 8 зубьев из 37. Разница скоростей полуосей заставляет сателлиты вращаться на крестовине.';
        return ({'2H':'Прямая передача на задний мост. Вилка отводит шестерню промежуточного вала и отключает передний кардан.',
            '4H':'Прямая передача. Муфта соединяет входной и задний валы. Через 27-зубую шестерню вращается и передний кардан.',
            'N':'Нейтраль. На стенде колёса через карданы вращают выходные валы, а вал со стороны КПП остаётся неподвижен.',
            '4L':'Пониженная передача. Вилка вводит в зацепление 24 и 37 зубьев, затем работают 27 и 34. На один оборот кардана приходится 1,94 оборота входного вала.'})[this.gear];
    }
    select(name,value){
        const a=this.a;
        if(name==='caseUnit'){
            this.unit=value;this.view=value;
            if(this.unit==='T'&&this.layer==='half')this.layer='open';
            this.frameView();
        }else if(name==='caseView'){
            this.view=value;
            if(this.view!==this.unit)this.layer='open';
            this.frameView();
        }else if(name==='caseLayer'){
            this.layer=value;
            if(this.view!==this.unit&&value!=='open'){this.view=this.unit;this.frameView()}
            a.drive.audio.play(value==='closed'?'socket':'wrench',.48,value==='closed'?.92:1.04);
        }else if(name==='caseTint')this.tint=value==='flow';
        else if(name==='caseRate')this.speed=value;
        else if(name==='caseMode'){
            if(value===this.gear)return;
            this.gear=value;
            a.drive.set('Low_Range',value==='4L'?1:value==='N'?.5:0);
            a.drive.set('Front_Hubs',+this.engaged);
            if(!this.engaged)this.frontSplit=this.split;
            if(this.engaged)this.f=closest(this.f,this.turn,1/34);
            if(value!=='N'){
                const low=value==='4L';
                this.input=closest(this.input,low?this.f*ratio:this.turn,1/(low?24:12));
            }
        }
        if(['caseTint','caseRate'].includes(name))a.drive.audio.play('detent',.28,this.tint?1.18:.96);
        if(['caseMode','caseUnit','caseView','caseLayer'].includes(name))a.ui.renderPanel();
        a.ui.refresh();a.request();
    }
    advance(r){
        this.atEnd=false;
        this.turn+=r;
        if(this.engaged)this.f+=r;
        if(this.gear!=='N')this.input+=r*(this.gear==='4L'?ratio:1);
        this.split+=r*.01*this.bias/4.625;
    }
    field(name,value){
        if(name==='caseRoll'){
            this.playing=false;
            this.advance((value-(this.atEnd?360:360*wrap(this.turn)))/360);
            this.atEnd=value===360;
            if(!value||this.atEnd)this.turn=Math.round(this.turn);
        }
        if(name==='caseBias')this.bias=value;
        if(name==='caseAngle'){
            this.playing=false;
            this.split=value/360;
        }
        this.a.ui.refresh();this.a.request();
    }
    toggle(){
        this.playing=!this.playing;
        this.a.drive.audio.play(this.playing?'pin':'detent',.31,this.playing?1.28:.82);
        this.a.ui.refresh();this.a.request();
    }
    step(sgn){
        this.playing=false;
        const tooth=this.stepSize/(this.view==='low'&&this.gear==='4L'?ratio:1);
        this.advance(sgn*tooth);
        this.a.drive.audio.play('socket',.386,sgn>0?1.3:1.08);
        this.a.ui.refresh();this.a.request();
    }
    frame(s,dt){
        const moving=this.playing&&s.Low_Range===this.a.d.Low_Range&&s.Front_Hubs===this.a.d.Front_Hubs;
        const rev=(this.reverse?-1:1)*mode[this.speed];
        if(moving)this.advance(dt*rev);
        const drive=this.turn*metres;
        const delta=this.split*360;
        const speed=moving?rev*metres*3.6:0;
        const feed=this.gear==='4L'?ratio:1;
        s.caseStudy={unit:this.unit,view:this.view,tint:this.tint,gear:this.gear,engaged:this.engaged,playing:moving,
            layer:this.layer,
            slow:this.speed==='lo',rate:feed,diameter:this.diameter,target:this.target,phase:this.turn,diff:delta};
        // GCut=1 is the housing lid. GCut=2 is the cage and the ten bolts.
        Object.assign(s,{visible:display,only:'transfer',tint,service:true,cut:'',slice:0,land:0,fit:false,explode:0,
            travel:drive,frontTravel:this.f*metres,feedPhase:this.input*tau,
            Split_F:this.engaged?delta:this.frontSplit*360,Split_R:delta,
            ShaftF:wrap(this.f)*metres,ShaftR:wrap(this.turn)*metres,Tyres:wrap(this.turn/4.625)*tau*.369,
            BankF:0,BankR:0,LiftF:0,LiftR:0,Steer:0,kmh:speed,Speed:Math.abs(speed),Throttle:moving?.19:0,
            rpm:moving?Math.max(800,Math.abs(rev)*2350*feed):0});
    }
    sync(icon){
        const play=document.querySelector('[data-do="benchPlay"]');
        const text=this.playing?'Пауза':'Вращать';
        if(play&&play.textContent!==text)play.innerHTML=icon(this.playing?'pause':'play')+'<span>'+text+'</span>';
        const reverse=document.querySelector('[data-do="caseReverse"]');
        if(reverse)reverse.setAttribute('aria-pressed',String(this.reverse));
        const count=document.getElementById('caseCount');
        if(count){
            const r=this.unit==='F'?this.f:this.turn;
            const fmt=x=>signOf(x).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
            count.textContent=fmt(r);
            document.getElementById('casePair').textContent=fmt(this.axle?r/4.625:this.input);
        }
    }
}

