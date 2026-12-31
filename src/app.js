import * as T from 'three';
import {versions,versionControls,currentVersion,shareVersion,permitsView,isCombi,previewURL} from './expedition.js';
import {Inspection} from './inspection.js';
import {Tape} from './measure.js';
import {Lap} from './lap.js';
import {RearView} from './reflect.js';
import {Locks} from './locks.js';
import {Selectors} from './levers.js';
import {Winder} from './winder.js';
import {partIndex} from './catalog.js';
import {vehicle,world,local,V,clamp,tau} from './asset.js';
import {CameraRig,views} from './camera.js';
import expeditionViews from './expedition_views.json';
import mintViews from './mint_views.json';
import {makeStudio,preloadStudio} from './studio.js';
import {Controller,defaults,doors,ports,sideGlass,openings,optics} from './drive.js';
import {UI,$,all,icon,prompt} from './ui.js';

const tick=()=>new Promise(done=>requestAnimationFrame(done));
const status=$('#loadState'),bar=$('#loadBar');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const surface=$('#car'),viewer=$('#viewer');
function progress(p,text) {
    if(location.hash==='#verify')performance.mark('init-'+Math.round(p*100));
    bar.setAttribute('aria-valuenow',String(Math.round(p*100)));
    bar.firstElementChild.style.width=(p*100)+'%';
    if(text)status.textContent=text;
}
const xy=(x,y)=>new T.Vector2(x/innerWidth*2-1,-y/innerHeight*2+1);
const defaultSmall=()=>matchMedia('(max-width: 899px)').matches||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4;

class Viewer {
    constructor(){
        this.quality='auto';this.small=defaultSmall();
        this.variant=currentVersion();document.documentElement.dataset.version=this.variant;this.drive=new Controller(this);
        this.dark=false;this.reduced=motion.matches;
        this.showPoints=true;this.minimal=false;
        this.ready=false;this.drag=new Map();this.spin=false;
        this.cam=new CameraRig(this);this.tape=new Tape(this);this.winder=new Winder(this);this.locks=new Locks(this);this.gears=new Selectors(this);this.mirrors=new RearView(this);this.lap=new Lap(this);
        this.bench=new Inspection(this);
        this.ui=new UI(this);
        this.clock=0;this.frames=0;this.last=0;this.lastSync=0;
        this.width=innerWidth;this.height=innerHeight;this.narrow=innerWidth<900;
        this.focusHit=null;
        this.stalls=0;
        this.fastPass=false;
    }
    get d(){return this.drive.to}
    get expedition(){return isCombi(this.variant)}
    setVersion(key){
        if(!Object.hasOwn(versions,key)||key===this.variant||!this.model?.meta.kit)return;
        this.endTour();
        this.leaveStudy();this.deselect();
        const panel=this.ui.panel;
        if(!['','hero','paint','body'].includes(panel))this.ui.change('');
        if(this.ui.modal.open)this.ui.dismiss();
        this.tape.wipe();this.hover=null;this.filter=this.library=null;
        if(!isCombi(key)||!this.expedition){
            this.d.only='';this.d.cut='';this.d.slice=0;
            for(const k of ['SlideL3','SlideR3','Exp_Ladder','Exp_Carrier','Door_RL','Door_RR','LatchL','LatchR'])this.d[k]=this.drive.live[k]=0;
            if(!isCombi(key))this.d.color=0;
        }
        this.variant=key;this.model.activate(key);
        if(!permitsView(this.cam.name,key))this.camera('hero');
        this.versions.sync();shareVersion(key);
        if(this.ui.panel)this.ui.renderPanel();
        this.ui.refresh();this.request();
        if(this.height>480)this.ui.notice(key==='raptor'?'65 лет · Зелёный Раптор':versions[key].name+' · '+versions[key].detail);
    }
    async init(){
        progress(.07,'Подготавливаем студию');
        this.renderer=new T.WebGLRenderer({canvas:surface,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
        // Once WebGL is available, start both body meshes before the texture requests.
        const geometry=vehicle(p=>progress(p,p<.47?'Загружаем геометрию':'Собираем подвижные детали'));
        const maps=preloadStudio(this.small);
        this.renderer.toneMapping=T.NeutralToneMapping;
        this.renderer.outputColorSpace=T.SRGBColorSpace;
        this.renderer.setClearColor(0,0);
        const asset=await geometry;
        this.model=asset;asset.activate(this.variant);this.versions=versionControls(this);this.model.detail(this.small);
        progress(.819,'Настраиваем отражения');
        await tick();
        this.studio=await makeStudio(this.renderer,asset,this.small,maps,()=>this.request());
        progress(.898,'Подключаем механизмы');
        this.bind();this.drive.audio.bind();
        this.setupMarks();
        this.resize();
        this.ui.refresh();
        await tick();
        this.draw(0);
        progress(1,'Модель готова');
        await tick();
        this.ready=true;
        this.last=0;
        this.frames=0;
        this.request();
        $('#loading').classList.add('ready');
        $('#chrome').inert=false;
        setTimeout(()=>$('#loading')?.remove(),400);
        this.fromLink();this.drive.audio.prepare();
        asset.stream?.start(asset,()=>this.request(),s=>this.ui.notice(s));
        window.addEventListener('hashchange',()=>this.fromLink());
        document.documentElement.dataset.ready='true';
    }
    fromLink(){
        const key=location.hash.slice(1);
        if(!key||key==='verify')return;
        if(!/^[a-zA-Z0-9_-]+$/.test(key))return;
        this.ui.dismiss();
        this.ui.notice('');
        if(key==='film'||key==='hd'){
            this.action('film');return
        }
        if(key==='slalom'){this.lap.open();return}
        if(this.lap.active)this.ui.change('');
        if(key==='mirrors'){this.mirrors.open();return}
        if(key==='mirror-mount'||key==='mirror-width'||key==='mirror-right'||key==='mirror-left'){
            this.mirrors.open(key==='mirror-right'?'R':'L',key==='mirror-width'?'front':key==='mirror-mount'?'mount':'eye');return
        }
        const engineViews={'engine-cut':'whole','engine-cycle':'pistons','timing-chain':'face','camshafts':'cams','crankshaft':'crank'};
        if(Object.hasOwn(engineViews,key)){this.bench.open('motor',engineViews[key]);return}
        const cutaways={transfer:'T','front-diff':'F','rear-diff':'R',powertrain:'A'};
        if(Object.hasOwn(cutaways,key)){this.bench.open('transfer',cutaways[key]);return}
        if(key==='cargo'&&this.expedition){this.bench.open('salon','cargo');return}
        if(['brakes','drum','steering','salon','walk'].includes(key)){
            this.bench.open(['salon','walk'].includes(key)?'salon':'brakes',({drum:'drum',walk:'walk',steering:'gap'})[key]);return
        }
        if(key==='locks'){this.locks.open();return}
        if(key==='levers'||key==='shifter'){this.gears.open(key);return}
        if(key==='winder'||key==='winderR'){this.winder.open(key.endsWith('R')?'R':'L');return}
        if(Object.hasOwn(views,key)){
            this.ui.change('');this.camera(key,true);return;
        }
        const code=this.model.meta.sheets?.find(([n,id])=>id===key);
        if(code){this.studyPart(code[0]);return}
        if(/^part-[0-9]{1,4}$/.test(key)){
            const id=Number(key.slice(5))-1;
            if(id>=0&&id<this.model.parts.length)this.studyPart(id);
            return;
        }
        if(['jointF','jointR','base','glass','trackF','trackR','side'].includes(key)){
            this.tape.preset(key);return;
        }
        if(key==='exploded'){this.ui.change('parts',false);this.explode(1);return}
        if(key==='tour'&&!this.reduced)this.startTour();
        if(key==='tour'&&this.reduced)this.ui.change('hero');
        if(['mud','rain','snow','road','city','city-rain','city-snow'].includes(key)){
            this.ui.change('');this.camera('hero',true);
            this.place({mud:4,rain:2,snow:3,road:1,city:5,'city-rain':6,'city-snow':7}[key]);
            this.drive.set('Lamps',1);
            if(!this.reduced)this.drive.set('Drive',1);
            this.ui.refresh();this.request();
        }
    }
    onRoad(){
        return !!this.d.land&&!this.bench.active&&!this.study&&!this.d.cut&&!this.d.slice&&!this.d.only&&!this.d.explode&&!this.lap.active&&
            !['shaft','axles','bottom','roof','chassis','parts','shield','belts'].includes(this.cam.name)&&this.cam.camera.position.y>.211;
    }
    place(n){
        this.endTour();
        if(n){
            const back=this.bench.active||this.study||this.d.cut||this.d.slice||this.d.only||this.d.explode||this.lap.active||
              ['shaft','axles','bottom','roof','chassis','parts','shield','belts','focus'].includes(this.cam.name)||this.cam.camera.position.y<=.211;
            if(back&&!this.mirrors.active){
                if(!['drive','light','body','hero','paint'].includes(this.ui.panel))this.ui.change('');
                this.camera('hero',true);
                this.drive.stopBurst();
            }
            this.lastLand=n;
        }
        this.sceneSet=true;
        this.drive.set('land',n);
        this.ui.refresh();this.request();
    }
    outside(){
        const n=this.onRoad()?0:(this.d.land||this.lastLand||1);
        if(!n)this.lastLand=this.d.land;
        this.place(n);
        document.getElementById('car').focus({preventScroll:true});
    }
    changeRoute(urban){
        const n=this.d.land%4;
        this.place((n||1)+(urban?4:0));
        if(document.activeElement?.closest('#routes'))surface.focus({preventScroll:true});
    }
    request(){
        if(!this.ready||this.queued||document.hidden)return;
        this.queued=true;
        requestAnimationFrame(t=>this.animate(t));
    }
    animate(t) {
        this.queued=false;
        if(!this.ready||document.hidden)return;
        const dt=this.last?clamp((t-this.last)/1000,.001,.08333):.01666;
        this.last=t;
        if(this.ui.modal.open&&this.ui.dialog==='film'){
            this.drive.audio.quiet();return;
        }
        // Change only the triangle stream during motion. Hierarchy and picking are shared.
        if(this.quality==='auto'&&!this.small&&this.d.material!==4){
            if(!this.fastPass){
                this.stalls=clamp(this.stalls+(dt>.029?2:-.5),0,8);
                if(this.stalls>=5){this.fastPass=true;this.model.detail(true)}
            }
            if(this.fastPass){
                clearTimeout(this.idle);
                this.idle=setTimeout(()=>{
                    this.fastPass=false;this.stalls=0;
                    this.model.detail(this.small);this.request();
                },380);
            }
        }
        if(this.tour)this.show(dt);
        if(this.spin)this.cam.az-=dt*.326;
        this.draw(dt);
        if(t-this.lastSync>88){
            this.ui.sync();
            this.lastSync=t;
        }
        if(this.bench.running||this.bench.box.playing||this.bench.motor.playing&&this.bench.motor.stand||this.drive.active()||this.cam.flying||this.spin||this.tour||this.winder.loop||this.locks.loop||this.gears.move||this.lap.running)this.request();
        else {this.last=0;this.ui.sync()}
    }
    draw(dt,photo=false){
        const s=this.drive.frame(dt,this.clock);
        this.winder.frame(s,dt);this.locks.frame(s,dt);this.gears.frame(s,dt);
        this.lap.update(s,dt);this.bench.frame(s,dt);
        if(this.study){
            const level=this.studyLevel;
            s.single=level==='one'?this.study.id:null;
            s.located=level!=='one'?this.study:null;
            s.only=level==='car'?'':this.study.p.section;
            s.fit=true;s.land=0;s.hover=null;
        }
        this.mirrors.hide();
        if(s.motorStudy){
            this.cam.update(dt,s,photo);
            if(!photo)this.drive.audio.update(s,dt);
            this.renderer.toneMappingExposure=this.dark?.96:1.04;
            this.bench.motor.render(this.renderer,this.studio.texture,this.cam.camera);
            this.clock+=dt;this.frames++;
            if(!photo){
                $('#locator').hidden=true;$('#marks').hidden=true;
                viewer.classList.add('close');this.bench.map();
            }
            return;
        }
        this.mirrors.enable(s);
        this.model.assemble(s);
        this.cam.update(dt,s,photo);
        this.lap.camerawork(photo);
        const name=this.cam.name;
        if(!photo)this.drive.audio.update(s,dt);
        this.studio.render(this.cam.camera,s,this.cam.interior,name,this.lap.hall);
        this.mirrors.measure(photo);
        this.clock+=dt;
        this.frames++;
        if(!photo) {
            const here=$('#locator');
            here.hidden=!s.located||this.minimal||!!this.cam.flying;
            if(!here.hidden){
                const e=this.study;
                const pt=world(e.median.clone().applyMatrix4(e.p.matrix)).project(this.cam.camera);
                here.hidden=pt.z>1||pt.z<0||this.height*e.p.radius/this.cam.gateHeight>18;
                here.style.left=(pt.x+1)*this.width*.5+'px';
                here.style.top=(1-pt.y)*this.height*.5+'px';
            }
            viewer.classList.toggle('close',s.lap||s.land||this.cam.interior||this.cam.zoom<.861||['headlight','marker','pillar','repeater','sill','fuelR','fuelL','wheel','focus','winch','protection','basket'].includes(name));
            this.updateMarks(s);this.tape.update();this.bench.map();
        }
    }
    resize() {
        this.width=Math.max(1,viewer.clientWidth);
        this.height=Math.max(1,viewer.clientHeight);
        this.narrow=this.width<900;
        const ratio=Math.min(devicePixelRatio||1,this.small?1.52:2,Math.sqrt((this.small?2.16e6:4.94e6)/(this.width*this.height)));
        this.renderer.setPixelRatio(ratio);this.renderer.setSize(this.width,this.height,false);
        this.request();
    }
    gutters(){
        if(this.minimal)return [14,12,14,12];
        const w=this.width,h=this.height;
        if(this.narrow) {
            const bottom=this.ui.panel?this.ui.drawer.offsetHeight+99:143;
            if(h<561&&w>540)return [this.ui.panel?this.ui.drawer.offsetWidth+20:18,65,71,77];
            if(this.bench.active){
                // Derive the target from the live control bounds. This accounts
                // for both snap positions, dynamic bars and safe-area insets.
                const gap=Math.max(0,h-this.ui.drawer.offsetTop+5);
                return w<541&&h<=664?[12,67,68,gap]:[12,130,12,gap];
            }
            return [12,Math.min(126,h*.199),12,Math.min(bottom,h*.561)];
        }
        const margin=clamp(w*.024,20,48);
        const control=this.ui.panel?this.ui.drawer:$('#rail');
        const left=control.offsetWidth+margin;
        return [left,Math.min(h*.137,margin+61),margin+67,Math.min(h*.178,margin+102)];
    }
    studyPart(id,level='one'){
        if(this.lap.active||this.bench.active)this.ui.change('');
        this.ui.dismiss();
        this.deselect();this.endTour();
        this.library??=partIndex(this.model);
        this.study=this.library.all.get(Number(id));
        if(!this.study){this.ui.notice('Деталь относится к другой версии кузова');return}
        this.drive.resetPose();this.drive.stopBurst();
        this.d.only='';this.spin=false;
        if(!this.studyLevel){
            this.studyPaint=this.d.material;
            this.d.material=0;
        }
        this.studyLevel=level;
        this.ui.change('parts',false);
        this.cam.load('parts',level==='one'||this.reduced);
        this.ui.refresh();this.request();
    }
    leaveStudy(back=false){
        if(!this.study)return;
        this.study=null;this.studyLevel='';
        this.d.material=this.studyPaint||0;
        this.d.only='';this.spin=false;
        this.ui.partPage='spread';
        if(this.ui.panel==='parts')this.ui.renderPanel();
        if(back)this.cam.load('hero',true);
        this.request();
    }
    camera(key,instant=false) {
        if(!permitsView(key,this.variant))key='hero';
        if(['levers','shifter'].includes(key)){this.gears.open(key);return}
        if(this.gears.active||this.bench.active)this.ui.change('');
        if(['shield','belts','protection'].includes(key)){
            if(this.lap.active)this.ui.change('');
            this.drive.set('land',0);
            if(key==='belts')this.drive.set('Shield',1);
        }
        if(this.lap.active){
            if(['door','engine','hood','parts','fuelL','fuelR'].includes(key))this.ui.change('');
            else this.lap.follow=false;
        }
        if(this.winder.active||this.locks.active||this.mirrors.active)this.ui.change('');
        this.leaveStudy();
        if(!views[key])return;
        this.deselect();this.hover=null;this.spin=false;
        this.d.slice=0;
        if(key!=='parts'){
            this.drive.stopBurst();this.d.only='';
            this.d.cut=key==='chassis'?'chassis':'';
        }
        if(key==='parts'){
            this.drive.resetPose();
        }else if(key==='door')this.drive.set('Door_Side',1);
        else if(key==='engine'||key==='hood')this.drive.set('Cover',1);
        const prev=this.cam.name;
        if(!['shield','belts'].includes(key)&&['shield','belts'].includes(prev))this.drive.set('Shield',0);
        if(!['hood','engine'].includes(key)&&['hood','engine'].includes(prev))this.drive.set('Cover',0);
        if(key!=='door'&&prev==='door')this.drive.set('Door_Side',0);
        if(key==='shaft'&&this.d.Drive)this.drive.set('slow',1);
        this.cam.load(key,instant||this.reduced);
        if(this.ui.panel==='parts'&&this.ui.partPage==='slice'){
            this.ui.partPage='spread';
            this.ui.renderPanel();
        }
        this.ui.refresh();this.request();
    }
    cut(value) {
        this.camera(value?'chassis':'hero');
        this.d.cut=value;
        this.ui.refresh();this.request();
    }
    solo(section){
        this.deselect();
        this.drive.resetPose();
        this.d.only=section;
        this.cam.load('parts');
        this.ui.refresh();this.request();
    }
    sectionPlane(index) {
        this.deselect();this.hover=null;this.spin=false;
        this.drive.stopBurst();
        this.d.only='';this.d.cut='';this.d.slice=+index;
        this.cam.load(['hero','roof','left','front'][+index],true);
        this.ui.refresh();this.request();
    }
    explode(f) {
        this.leaveStudy();
        if(this.cam.name!=='parts')this.camera('parts');
        this.deselect();this.drive.spread(f);
        this.ui.refresh();this.request();
    }
    async toggle(key) {
        if(this.bench.power&&key.startsWith('mot')){this.bench.motor.select(key);return}
        if((this.bench.casing||this.bench.power)&&key==='Drive'){this.bench.play();return}
        if(this.bench.active&&['Drive','Motor','Lift','Roof','Sweep'].includes(key))this.ui.change('');
        if(key==='Shift'){
            if(!this.gears.active||this.gears.view!=='shifter')this.gears.open('shifter');
            else this.gears.engage(({N:'1',1:'2',2:'3',3:'4',4:'5',5:'R',R:'N'})[this.gears.gear]);
            return;
        }
        if(this.gears.active&&['Low_Range','Front_Hubs'].includes(key)){
            this.gears.select(key,key==='Low_Range'?(this.d[key]===1?0:this.d[key]+.5):1-this.d[key]);return;
        }
        if(this.gears.active&&['Drive','Motor','Lift','Roof','Sweep'].includes(key))this.ui.change('');
        if((key==='Drive'||key==='Shield')&&this.cam.name==='belts'&&this.d.Shield)this.camera('shield');
        if(this.lap.active&&key==='Drive'){this.lap.toggle();return}
        if(this.lap.active&&key==='lapRepeat'){this.lap.repeat=!this.lap.repeat;this.ui.refresh();return}
        if(this.lap.active&&key==='spin')this.lap.release();
        if(this.lap.active&&['Roof','Motor','Lift'].includes(key))this.ui.change('');
        if((this.winder.active||this.locks.active)&&['Drive','Motor','Lift','Roof','Sweep'].includes(key))this.ui.change('');
        if(this.study&&['Drive','Motor','Lift','Roof','Sweep'].includes(key))this.leaveStudy(true);
        switch(key) {
            case 'Horn':this.drive.audio.beep();break;
            case 'pierce':this.tape.flip();break;
            case 'audio':{
                try {await this.drive.audio.toggle()}
                catch {this.drive.audio.enabled=false;this.ui.notice('Браузер заблокировал звук')}
                break;
            }
            case 'dark':this.setTheme(!this.dark);break;
            case 'markers':this.showPoints=!this.showPoints;break;
            case 'spin':this.spin=!this.spin;break;
            case 'onscreen':this.reduced=!this.reduced;if(this.reduced)this.spin=false;break;
            case 'Roof':this.d.cut=this.d.cut==='roof'?'':'roof';break;
            default:{
                if(key==='Drive'&&!this.d.Drive&&!this.sceneSet&&!this.d.land&&!this.d.cut&&
                    !this.d.slice&&!this.d.only&&!this.d.explode&&['','hero'].includes(this.ui.panel)&&
                    ['hero','rear','wheel','headlight','driver','cab','cabin','front'].includes(this.cam.name))this.drive.set('land',1);
                if(key==='Drive'&&!this.d.Drive&&(this.d.explode||this.d.only))this.camera('hero');
                if(key==='Drive'&&this.cam.name==='shaft'&&!this.d.Drive)this.drive.set('slow',1);
                if(key==='Cover'&&this.cam.name==='engine'&&this.d.Cover){this.camera('cab');break}
                this.drive.toggle(key);
                break;
            }
        }
        this.ui.refresh();this.request();
    }
    setTheme(value) {
        this.dark=value;
        document.documentElement.dataset.theme=value?'dark':'light';
        $('meta[name=theme-color]').setAttribute('content',value?'#172022':'#eef0ec');
        this.ui.refresh();this.request();
    }
    qualityChange(level) {
        clearTimeout(this.idle);this.stalls=0;this.fastPass=false;
        this.quality=level;
        this.small=level==='auto'?defaultSmall():level==='quick';
        if(this.model.stream){
            this.model.stream.key=null;
            for(const chunk of this.model.stream.info.chunks)chunk.waitUntil=0;
        }
        this.model.detail(this.small);this.resize();
    }
    reset(){
        this.endTour();
        this.leaveStudy();
        for(const m of Object.values(this.mirrors.decks||{}))m.set(0,0);
        this.tape.wipe();this.tape.through=false;this.sceneSet=false;this.lastLand=1;this.filter=null;this.drive.reset();
        this.ui.bodyPage='doors';this.ui.drivePage='run';this.ui.partPage='spread';
        this.ui.change('');
        this.camera('hero');
        this.spin=false;this.showPoints=true;this.hover=null;
        this.qualityChange('auto');
        this.setTheme(false);
        this.reduced=motion.matches;
        this.ui.notice('Модель в исходном положении');
    }
    action(key) {
        const dialog=['info','settings','cameras','film','catalog','sheets'].includes(key);
        if(key!=='dismiss'&&this.ui.modal.open&&!dialog)this.ui.dismiss();
        if(dialog){
            if(key==='film'){this.drive.audio.quiet();this.spin=false}
            this.ui.showDialog(key);return;
        }
        if((this.lap.active||this.bench.active||this.locks.active)&&['explode','openDoors','closeDoors','winder','measure','locks'].includes(key))this.ui.change('');
        if(this.lap.active&&['in','out'].includes(key))this.lap.release();
        const commands={
            foldSheet:()=>this.ui.fold(!this.ui.folded),
            outside:()=>this.outside(),
            highway:()=>this.changeRoute(false),urban:()=>this.changeRoute(true),
            lap:()=>this.lap.open(),lapPlay:()=>this.lap.toggle(),lapPrev:()=>this.lap.seek(Math.round(this.lap.frame)),lapNext:()=>this.lap.seek(Math.round(this.lap.frame)+2),
            mirrors:()=>this.mirrors.open(),mirrorFocus:()=>this.mirrors.view(),mirrorReset:()=>this.mirrors.reset(),
            brakes:()=>this.bench.open('brakes'),steerRig:()=>this.bench.open('brakes','gap'),salon:()=>this.bench.open('salon'),
            motor:()=>this.bench.open('motor'),
            motNext:()=>this.bench.motor.step(1),motPrev:()=>this.bench.motor.step(-1),
            motFire:()=>this.bench.motor.next(),
            transfer:()=>this.bench.open('transfer'),
            caseNext:()=>this.bench.box.step(1),casePrev:()=>this.bench.box.step(-1),
            caseReverse:()=>{const q=this.bench.box;q.reverse=!q.reverse;this.drive.audio.play('pin',.29,q.reverse?.88:1.04)},
            benchPlay:()=>this.bench.play(),benchFocus:()=>this.bench.setView(),
            gears:()=>this.gears.open(),gearFocus:()=>this.gears.show(this.gears.view),
            locks:()=>this.locks.open(),lockPlay:()=>this.locks.operate(),lockFocus:()=>this.locks.view(),
            lockUpper:()=>this.locks.view('top'),lockLower:()=>this.locks.view('base'),
            lockOutside:()=>this.locks.view('outside'),lockPair:()=>{this.locks.view('pair');this.locks.operate(true)},
            winder:()=>this.winder.open(),
            windPlay:()=>this.winder.run(),
            windWhole:()=>this.winder.view(),
            windDrum:()=>this.winder.view('drum'),
            windClamp:()=>this.winder.view('clamp'),
            measure:()=>this.tape.open(),
            tapeReset:()=>this.tape.wipe(),
            goPart:()=>{if(this.focusHit)this.studyPart(this.focusHit.part.id)},
            backParts:()=>{this.leaveStudy();this.camera('parts')},
            goGroup:()=>{if(this.study){const group=this.study.p.section;this.leaveStudy();this.solo(group)}},
            cargo:()=>this.bench.open('salon','cargo'),
            home:()=>{this.ui.change('');this.camera('hero')},
            back:()=>this.bench.active?this.ui.change(this.bench.salon?'body':'drive'):(this.lap.active||this.mirrors.active||this.gears.active)?this.ui.change('drive'):(this.winder.active||this.locks.active)?this.ui.change('body'):this.tape.active?this.tape.open():this.ui.change(''),
            dismiss:()=>this.ui.dismiss(),
            reset:()=>this.reset(),
            screen:()=>this.compact(!this.minimal),
            theme:()=>this.toggle('dark'),
            horn:()=>this.drive.audio.beep(),
            sound:()=>this.toggle('audio'),
            spin:()=>this.toggle('spin'),
            marks:()=>this.toggle('markers'),
            photo:()=>this.photo(),
            in:()=>this.cam.dolly(.818),
            out:()=>this.cam.dolly(1/.818),
            fit:()=>{this.spin=false;if(this.bench.active)this.bench.setView();else if(this.lap.active)this.lap.view('hero');else if(this.winder.active)this.winder.view();else if(this.locks.active)this.locks.view();else if(this.mirrors.active)this.mirrors.view();else this.cam.load(this.study?'parts':this.cam.name==='focus'?'hero':this.cam.name)},
            toPaint:()=>this.ui.change('paint'),
            openDoors:()=>{this.drive.stopVehicle();for(const k of doors)this.d[k]=1},
            closeDoors:()=>this.drive.closeDoors(),
            allGlass:()=>sideGlass.forEach(k=>this.drive.set(k,1)),
            shutGlass:()=>sideGlass.forEach(k=>this.drive.set(k,0)),
            explode:()=>this.explode((this.drive.burst?this.drive.burst.end:this.d.explode)>.001?0:1),
            focus:()=>{if(this.focusHit){const {part,point}=this.focusHit;this.cam.focus(point,part);this.deselect()}},
            isolate:()=>{if(this.focusHit){const key=this.focusHit.part.section;this.ui.partPage='spread';this.ui.change('parts',false);this.solo(key)}},
            clear:()=>this.deselect(),
            tour:()=>this.tour?this.endTour():this.startTour(),
            panelReset:()=>this.resetSection()
        };
        if(commands[key])commands[key]();else if(views[key])this.camera(key);
        this.ui.refresh();this.request();
    }
    resetSection(){
        if(this.bench.active){this.bench.open(this.bench.key);return}
        if(this.lap.active){this.lap.restart();return}
        if(this.mirrors.active){this.mirrors.reset();return}
        if(this.locks.active){this.locks.open();return}
        if(this.winder.active){this.d[this.winder.key]=0;this.winder.stage=2;this.winder.switchSide(this.winder.side);return}
        if(this.tape.active){this.tape.wipe();this.tape.through=false;this.ui.refresh();return}
        this.leaveStudy();
        const fresh=defaults();
        const keys=({body:[...openings,'Sweep','cut'],light:[...optics],paint:['color','wear','material'],drive:['land','speed','freeRev','Steer','Drive','Motor','Lift','slow','Low_Range','Front_Hubs','reverseGear','Reverse','cut','steerAuto','Brake']})[this.ui.panel];
        if(keys)for(const k of keys)this.drive.set(k,fresh[k]);
        if(this.ui.panel==='parts'){
            this.d.only='';this.d.material=0;
            if(this.d.slice){this.d.depth=48;this.sectionPlane(1);return}
            this.explode(0);this.cam.load('parts');
        }
        if(this.ui.panel==='hero')this.reset();
        if(this.ui.panel==='drive'||this.ui.panel==='body')this.camera('hero');
    }
    compact(value) {
        this.minimal=value;
        $('#chrome').hidden=value;
        $('#showUI').hidden=!value;
        this.deselect();this.ui.tooltip('');
        if(value&&document.fullscreenEnabled&&!document.fullscreenElement)viewer.requestFullscreen().catch(()=>{});
        else if(!value&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
        this.request();
    }
    partAction(p,hit) {
        if(!p)return;
        if(this.bench.active){this.select(hit||{part:p,point:world(p.center.clone().applyMatrix4(p.matrix))});return}
        const key=p.action;
        if(this.mirrors.active||this.cam.name==='cab'||this.cam.name==='driver'){
            const id=this.mirrors.which(p);
            if(id){if(this.mirrors.active)this.mirrors.view(id);else this.mirrors.open(id);return}
        }
        if(this.locks.active){
            if(key.startsWith('Latch')||(this.locks.lens==='pair'&&key.startsWith('Door_R'))){this.locks.toggle(key.slice(-1));return}
            this.select(hit||{part:p,point:world(p.center.clone().applyMatrix4(p.matrix))});return;
        }
        if(this.winder.active&&[this.winder.key,'Vent'+this.winder.side].includes(key)){
            this.winder.loop=false;this.toggle(key);return;
        }
        if(this.d.explode||this.d.only||!key)this.select(hit||{part:p,point:world(p.center.clone().applyMatrix4(p.matrix))});
        else if(key==='Steer'){
            this.drive.set('Steer',this.d.Steer===0?22:this.d.Steer>0?-22:0);
            this.ui.refresh();this.request();
        }else this.toggle(key);
    }
    select(hit) {
        this.focusHit=hit;
        const p=hit.part;
        const item=$('#current');
        item.innerHTML='<button class="partLink" data-do="goPart" aria-label="Рассмотреть эту деталь отдельно"><strong></strong><small></small></button><button data-do="focus" aria-label="Приблизить деталь">'+icon('focus')+'</button><button data-do="isolate" aria-label="Показать узел отдельно">'+icon('solo')+'</button><button data-do="clear" aria-label="Убрать выделение">'+icon('x')+'</button>';
        item.querySelector('strong').textContent=p.name;
        item.querySelector('small').textContent=p.g.title;
        this.hover={p:p.i};item.hidden=this.minimal;
        this.request();
    }
    deselect(){
        this.focusHit=null;this.hover=null;
        $('#current').hidden=true;this.ui.tooltip('');
        this.request();
    }
    setupMarks(){
        // The indices in the packed scene change when an upstream assembly is rebuilt.
        const byName=new Map(this.model.parts.filter(p=>!p.mount).map(p=>[p.fullName,p]));
        const lampPin=name=>{
            const {center,box}=byName.get(name);
            return [name,[center.x,box.min.y,center.z],[0,-1,0]];
        };
        const pins=[
            ['Ручка двери',[-.975,.182,1.259],[-1,0,0]],['Ручка двери.002',[.975,.182,1.259],[1,0,0]],
            ['Ручка двери.001',[-.974,1.669,1.26],[-1,0,0]],
            lampPin('Рассеиватель фары'),lampPin('Рассеиватель фары.001'),
            ['Воздухозаборник',[0,-.939,1.091],[0,-1,0]],['Корма П',[-.235,3.271,1.251],[0,1,0]],['Корма Л',[.235,3.27,1.251],[0,1,0]],
            ['Ступица.002',[-.878,2.3,.369],[-1,0,0]],['Ступица.003',[.878,2.3,.369],[1,0,0]],
            ['Пробка бака.001',[.944,1.164,.824],[1,0,0]],['Пробка бака',[-.944,.618,.824],[-1,0,0]],
            ['Панель крыши',[0,1.33,2.085],[0,0,1]]
        ].map(([name,point,normal])=>[byName.get(name).i,point,normal]);
        // Replaced rear skins no longer own the original door markers.
        for(const [name,point] of [
            ['Перекладина лестницы.002',[-.498,3.356,1.421]],
            ['Запаска • Шина • R16',[.098,3.612,1.155]],
            ['Корма Л • Комби',[.381,3.239,1.59]],
            ['Корма П • Комби',[-.221,3.239,1.615]]
        ]){
            const part=this.model.parts.find(p=>p.mount&&p.fullName===name);
            if(part)pins.unshift([part.i,point,[0,1,0]]);
        }
        this.pins=pins.map(([id,point,normal])=>{
            const b=document.createElement('button');
            b.className='pin';b.dataset.pin=id;b.innerHTML='<b></b>';
            $('#marks').appendChild(b);
            return {b,id,p:this.model.parts[id],point:V(...point),normal:V(...normal)};
        });
    }
    updateMarks(s) {
        const cam=this.cam.camera;
        const enabled=!this.mirrors.active&&!this.locks.active&&this.showPoints&&!this.minimal&&!this.tour&&!this.drag.size&&!this.cam.flying&&!this.d.only&&s.explode<.002&&!s.slice&&!this.d.Drive&&(!s.cut||s.cut==='roof')&&
           ['hero','front','rear','left','right','roof','parts','carrier'].includes(this.cam.name)&&!this.ui.panel&&!this.spin;
        $('#marks').hidden=!enabled;
        if(!enabled)return;
        const from=local(cam.position),list=[],seen=new Set();
        const [left,top,right,bottom]=this.gutters();
        const w=this.width,h=this.height;
        for(const pin of this.pins) {
            const {b,point,normal,p}=pin;
            const key=p.action;
            const at=point.clone().applyMatrix4(p.matrix);
            const face=normal.clone().transformDirection(p.matrix);
            let good=p.visible&&V().subVectors(from,at).normalize().dot(face)>.302&&!seen.has(key);
            if(key==='Lamps'&&(from.x<0)!==(point.x<0))good=false;
            const pt=world(at).project(cam);
            const x=(pt.x+1)*w*.5,y=(1-pt.y)*h*.5;
            if(x<left+13||x>w-right-13||y<top+8||y>h-bottom||pt.z>1||pt.z<0)good=false;
            if(list.length>=(this.narrow?3:5)||list.some(([a,c])=>Math.hypot(a-x,c-y)<54))good=false;
            if(key==='Roof'&&this.cam.name!=='roof')good=false;
            b.hidden=!good;
            if(!good)continue;
            b.setAttribute('aria-label',prompt(p,this.d));
            seen.add(key);list.push([x,y]);
            b.style.left=x+'px';b.style.top=y+'px';
        }
    }
    ray(x,y,through=false) {
        const rc=new T.Raycaster();
        rc.setFromCamera(xy(x,y),this.cam.camera);
        return this.model.pick(rc.ray,through||this.cam.interior);
    }
    tap(x,y,double,through) {
        if(this.bench.power)return this.bench.motor.tap(x,y,double);
        if(this.lap.active&&!double){this.lap.toggle();return}
        if(this.lap.active)this.lap.release();
        if(this.tape.active){this.tape.tap(x,y,through);return}
        if(this.study){
            const hit=this.ray(x,y,true);
            if(hit&&this.studyLevel!=='one')this.studyPart(hit.part.id);
            return;
        }
        const hit=this.ray(x,y,through);
        if(!hit){this.deselect();return}
        if(double){
            this.deselect();this.cam.focus(hit.point,hit.part);
            this.ui.refresh();this.request();return;
        }
        this.partAction(hit.part,hit);
    }
    moveHint(e) {
        if(this.bench.power){surface.style.cursor='grab';return}
        if(this.tape.active){surface.style.cursor='crosshair';return}
        if(this.lap.active||this.study||e.pointerType==='touch'||this.minimal||this.spin||this.tour||this.focusHit||this.cam.flying||this.d.Drive||this.drive.burst)return;
        if(e.timeStamp-(this.lastHint||0)<76)return;
        this.lastHint=e.timeStamp;
        const hit=this.ray(e.clientX,e.clientY,e.altKey);
        const p=hit?.part;
        const group=this.d.explode||this.d.only||this.mirrors.active?'':p?.action;
        const hover=p?{p:p.i,group}:null;
        surface.style.cursor=p?'pointer':'grab';
        const mirror=p&&(this.mirrors.active||this.cam.name==='cab'||this.cam.name==='driver')&&this.mirrors.which(p);
        if(p)this.ui.tooltip(mirror?(this.mirrors.active?'Потянуть зеркало':'Настроить зеркало'):group?prompt(p,this.d):p.name,e.clientX,e.clientY-19);
        else this.ui.tooltip('');
        if(this.hover?.p!==hover?.p){this.hover=hover;this.request()}
    }
    bind() {
        const c=surface;
        const stop=()=>{this.spin=false;if(this.tour)this.endTour();this.ui.tooltip('');this.deselect()};
        const pair=()=>{
            const [a,b]=this.drag.values();
            return {distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:.5*(a.x+b.x),y:.5*(a.y+b.y)};
        };
        c.addEventListener('contextmenu',e=>e.preventDefault());
        c.addEventListener('pointerdown',e=>{
            if(!this.ready||this.drag.size>=2)return;
            stop();c.setPointerCapture(e.pointerId);
            this.drag.set(e.pointerId,{x:e.clientX,y:e.clientY,originX:e.clientX,originY:e.clientY,pan:e.button===2||e.button===1||e.shiftKey,tap:e.button===0});
            if(this.drag.size>1)for(const d of this.drag.values()){d.tap=false;d.crank=null}
            else if(!this.bench.power)this.drag.get(e.pointerId).crank=(this.gears.active?this.gears:this.locks.active?this.locks:this.mirrors.active?this.mirrors:this.winder).pointerDown(e.clientX,e.clientY,e.button===0&&!e.shiftKey);
            this.hover=null;this.ui.refresh();this.request();
        });
        c.addEventListener('pointermove',e=>{
            if(!this.ready)return;
            const prev=this.drag.get(e.pointerId);
            if(!prev){if(!this.drag.size)this.moveHint(e);return}
            const two=this.drag.size===2,prior=two?pair():null;
            const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
            prev.x=e.clientX;prev.y=e.clientY;
            if(Math.hypot(prev.x-prev.originX,prev.y-prev.originY)>4.47)prev.tap=false;
            if(this.lap.active&&(two||!prev.tap))this.lap.release();
            if(two){
                const after=pair();
                this.cam.dolly(prior.distance/after.distance);
                this.cam.pan(after.x-prior.x,after.y-prior.y);
            }else if(prev.crank)(prev.crank.selector?this.gears:prev.crank.lock?this.locks:prev.crank.mirror?this.mirrors:this.winder).drag(prev.crank,e.clientX,e.clientY);
            else if(prev.pan)this.cam.pan(dx,dy);
            else if(!prev.tap)this.cam.rotate(dx,dy);
            this.request();
        });
        c.addEventListener('pointerup',e=>{
            const prev=this.drag.get(e.pointerId);this.drag.delete(e.pointerId);
            if(prev?.tap){
                const x=e.clientX,y=e.clientY;
                if(this.tape.active){this.tape.tap(x,y,e.altKey);this.request();return}
                const again=this.lastTap&&e.timeStamp-this.lastTap.t<326&&Math.hypot(this.lastTap.x-x,this.lastTap.y-y)<14;
                if(again){clearTimeout(this.delayed);this.lastTap=null;this.tap(x,y,true,e.altKey)}
                else{
                    this.lastTap={x,y,t:e.timeStamp};
                    this.delayed=setTimeout(()=>{if(!this.drag.size&&!this.ui.modal.open)this.tap(x,y,false,e.altKey)},326);
                }
            }
            this.request();
        });
        for(const name of ['pointercancel','lostpointercapture'])c.addEventListener(name,e=>{if(this.drag.delete(e.pointerId))this.request()});
        c.addEventListener('pointerleave',()=>{if(!this.focusHit){this.hover=null;this.ui.tooltip('');this.request()}});
        c.addEventListener('wheel',e=>{
            e.preventDefault();stop();
            if(this.lap.active)this.lap.release();
            const unit=e.deltaMode===1?17:e.deltaMode===2?410:1;
            this.cam.dolly(Math.exp(clamp(unit*e.deltaY*(e.ctrlKey?.009:.00127),-.396,.396)));
            this.request();
        },{passive:false});
        window.addEventListener('keydown',e=>{
            if(this.ui.modal.open||e.altKey||e.ctrlKey||e.metaKey||!this.ready)return;
            if(e.target.closest('input,select,textarea')&&e.code!=='Escape')return;
            if(e.target.closest('button')&&['Space','Enter'].includes(e.code))return;
            if(e.repeat&&!e.code.startsWith('Arrow')&&!['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code))return;
            if(this.tour){this.endTour();if(e.code==='Escape'||e.code==='KeyT')return}
            if(this.lap.active&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code))this.lap.release();
            const cmd=({
                KeyY:()=>this.drive.audio.horn(true),
                KeyD:()=>this.outside(),
                KeyG:()=>this.changeRoute(this.d.land<5),
                KeyL:()=>this.lap.active?this.action('back'):this.lap.open(),
                ArrowLeft:()=>this.cam.rotate(-14,0),ArrowRight:()=>this.cam.rotate(14,0),ArrowUp:()=>this.cam.rotate(0,-14),ArrowDown:()=>this.cam.rotate(0,14),
                Space:()=>this.toggle('Drive'),KeyF:()=>this.toggle('Lamps'),KeyV:()=>this.toggle('Sweep'),KeyX:()=>this.action('explode'),
                KeyT:()=>this.action('tour'),KeyH:()=>this.action('screen'),Digit0:()=>this.action('home'),KeyR:()=>this.reset(),KeyB:()=>this.camera('cab'),KeyC:()=>this.ui.showDialog('cameras'),
                KeyJ:()=>this.mirrors.active?this.action('back'):this.mirrors.open(),
                KeyE:()=>this.bench.power?this.action('back'):this.bench.open('motor'),
                KeyU:()=>this.bench.casing?this.action('back'):this.bench.open('transfer'),
                BracketLeft:()=>{if(this.bench.casing)this.bench.box.step(-1);else if(this.bench.power)this.bench.motor.step(-1)},
                BracketRight:()=>{if(this.bench.casing)this.bench.box.step(1);else if(this.bench.power)this.bench.motor.step(1)},
                KeyN:()=>this.bench.key==='brakes'?this.action('back'):this.bench.open('brakes'),
                KeyS:()=>this.bench.salon?this.action('back'):this.bench.open('salon'),
                KeyQ:()=>this.gears.active?this.action('back'):this.gears.open(),
                KeyZ:()=>this.locks.active?this.action('back'):this.locks.open(),
                KeyW:()=>this.winder.active?this.action('back'):this.winder.open(),
                Slash:()=>this.action('catalog'),KeyK:()=>this.action('catalog'),KeyP:()=>this.action('sheets'),KeyM:()=>this.action('measure'),
                KeyO:()=>this.action(this.d.Door_FL?'closeDoors':'openDoors'),
                Escape:()=>this.minimal?this.compact(false):this.focusHit?this.deselect():this.ui.panel?this.ui.change(''):this.camera('hero'),
                Equal:()=>this.cam.dolly(.882),Minus:()=>this.cam.dolly(1.134),NumpadAdd:()=>this.cam.dolly(.882),NumpadSubtract:()=>this.cam.dolly(1.134)
            })[e.code];
            if(cmd){e.preventDefault();cmd();this.ui.refresh();this.request()}
        });
        window.addEventListener('resize',()=>this.resize());
        document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&this.minimal)this.compact(false)});
        motion.addEventListener?.('change',()=>{this.reduced=motion.matches;if(this.reduced)this.spin=false;this.request()});
        document.addEventListener('visibilitychange',()=>{
            if(document.hidden)this.drive.audio.quiet();
            else {this.resumeAudio();this.last=0;this.request()}
        });
        this.ui.modal.addEventListener('close',()=>this.resumeAudio());
        c.addEventListener('webglcontextlost',e=>{
            e.preventDefault();this.ready=false;this.drive.audio.quiet();
            this.ui.notice('Видеопамять занята. Восстанавливаем сцену');
        });
        c.addEventListener('webglcontextrestored',()=>{
            this.ready=true;
            this.model.bones.needsUpdate=this.model.extents.needsUpdate=true;
            this.qualityChange('quick');this.ui.refresh();this.resumeAudio();this.request();
        });
    }
    resumeAudio(){
        this.drive.audio.resume();this.request();
    }
    async photo() {
        if(this.saving)return;
        this.saving=true;
        const stream=this.model.stream;
        if(stream&&!stream.complete&&!this.bench.power){
            this.ui.notice('Загружаем полную сетку для снимка…');
            if(!await stream.all()){this.saving=false;return}
        }
        const w=3840,H=2160;
        const recording=document.createElement('canvas');
        try {
            recording.width=w;recording.height=H;
            const ctx=recording.getContext('2d');
            const bg=ctx.createRadialGradient(w*.49,H*.423,38,w*.49,H*.47,w*.679);
            bg.addColorStop(0,this.dark?'#364246':'#fcfcfa');bg.addColorStop(1,this.dark?'#11181a':'#dfe2e0');
            ctx.fillStyle=bg;ctx.fillRect(0,0,w,H);
            this.width=w;this.height=H;
            this.renderer.setPixelRatio(1);
            this.renderer.setSize(w,H,false);
            this.model.detail(false);
            this.draw(0,true);
            ctx.drawImage(surface,0,0);this.tape.annotate(ctx);
            recording.toBlob(blob=>{
                if(!blob){this.ui.notice('Не удалось записать изображение');return}
                const link=$('#download');
                link.download=versions[this.variant].code+'-'+this.variant+'-'+this.cam.name+'.png';
                link.href=URL.createObjectURL(blob);
                link.click();setTimeout(()=>URL.revokeObjectURL(link.href),8000);
            },'image/png');
            this.ui.notice('Сохраняем 3840 × 2160');
        }catch(e){this.ui.notice('Не удалось сохранить снимок')}
        finally{this.model.detail(this.small||this.fastPass);this.resize();this.saving=false;this.request()}
    }
    startTour() {
        this.reset();
        this.ui.notice('Автопоказ. Коснитесь модели, чтобы остановить');
        this.tour={t:0,i:-1};
        this.spin=true;
        this.request();
    }
    endTour(){
        if(!this.tour)return;
        this.tour=null;this.spin=false;
        this.drive.stopVehicle();
        this.ui.refresh();
    }
    show(dt){
        const t=this.tour;
        t.t+=dt;
        const cues=[
            [0,()=>{this.spin=true;this.d.Lamps=1}],
            [3,()=>{this.spin=false;this.d.Door_Side=1;this.d.Door_FR=1;this.d.GlassR=1}],
            [5,()=>{this.camera('door');this.d.Cabin=1}],
            [7,()=>{this.camera('cab');this.d.Sweep=1;this.d.steerAuto=1;this.d.Dash=1}],
            [9.5,()=>{this.camera('engine');this.d.Motor=1}],
            [11.75,()=>{this.camera('chassis');this.drive.set('Drive',1);this.d.Lift=1;this.d.slow=1;this.d.steerAuto=1;this.spin=true}],
            [16,()=>{this.camera('shaft');this.d.slow=1}],
            [19,()=>{this.camera('hero');this.d.GlassR=0;this.drive.set('land',1);this.d.slow=0;this.d.Lift=0;this.d.speed=34;this.d.Sweep=0;this.d.steerAuto=0;this.spin=!this.reduced}],
            [22.5,()=>{this.camera('driver');this.drive.set('land',2)}],
            [25.5,()=>{this.camera('rear');this.drive.set('land',3);this.spin=!this.reduced}],
            [29,()=>{this.camera('hero');this.drive.set('land',4);this.d.speed=27;this.cam.pitch=1.492;this.spin=!this.reduced}],
            [31.5,()=>{this.camera('wheel');this.d.slow=1}],
            [34,()=>{this.d.slow=0;this.drive.set('land',0);this.camera('parts');this.d.Lamps=this.d.Cabin=this.d.Dash=0;this.d.GlassR=0;this.spin=!this.reduced;this.drive.spread(1,4.52)}],
            [40,()=>{this.drive.spread(0,3.8)}],
            [44.5,()=>{this.camera('hero');this.d.wear=1}],
            [47,()=>{this.d.speed=16;this.d.wear=.158;this.endTour()}]
        ];
        while(t.i<cues.length-1&&t.t>=cues[t.i+1][0])cues[++t.i][1]();
    }
}
function fallback(a){
    a.ready=false;
    const load=$('#loading');
    load.className='problem';
    $('#loadName').textContent='Буханка · '+versions[a.variant].code;
    $('#loadBar').hidden=true;
    status.textContent='Для осмотра в 3D нужен WebGL 2. Можно открыть галерею модели или посмотреть фильм.';
    $('#car').inert=true;
    const galleryURL=key=>UAZ_STILLS[key];
    const screenURL='video/';
    const hosted=screenURL==='video/';
    const filmURL=()=>hosted?screenURL+location.search+'#mp4':screenURL;
    const modal=$('#modal'),body=$('#modalBody'),title=$('#modalHeading');
    const row=document.createElement('div');
    row.className='offline';
    const album=document.createElement('div');
    album.className='shots';
    const shots=[];
    const custom=a.variant!=='stock',stillViews=a.variant==='mint'?mintViews:a.expedition?expeditionViews:views;
    for(const [key,[name]] of Object.entries(stillViews)){
        if(!permitsView(key,a.variant))continue;
        const pic=$(custom?'#pic-version-'+a.variant+'-'+key:'#pic-'+key);
        if(!pic)continue;
        const img=new Image();
        img.src=previewURL(pic);
        img.alt='';
        const item=document.createElement('button');item.className='shot';
        item.dataset.camera=key;
        const label=document.createElement('span');label.textContent=name;
        item.append(img,label);album.append(item);
        const id=shots.length;
        shots.push({name,key,item,img});
        item.onclick=()=>openStill(id);
    }
    const bar=document.createElement('div');bar.className='galleryNav';
    const back=document.createElement('button');back.textContent='Все ракурсы';
    const step=(text,sign,dir)=>{
        const btn=document.createElement('button');btn.setAttribute('aria-label',text);
        btn.innerHTML=icon(sign);
        btn.onclick=()=>openStill(current+dir);
        return btn;
    };
    const position=document.createElement('span');
    position.setAttribute('aria-live','polite');
    bar.append(back,step('Предыдущий ракурс','prev',-1),position,step('Следующий ракурс','next',1));
    let current=0,touch=null;
    const frame=document.createElement('a');
    frame.className='stillLink';frame.target='_blank';frame.rel='noopener';
    frame.setAttribute('aria-label','Открыть снимок целиком');
    const full=new Image();full.className='offlineImage';full.draggable=false;
    frame.append(full);
    frame.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
    frame.addEventListener('touchend',e=>{
        if(!touch)return;
        const p=e.changedTouches[0],x=p.clientX-touch.clientX,y=p.clientY-touch.clientY;
        touch=null;
        if(Math.abs(x)>Math.max(34,Math.abs(y)*1.6)){
            if(e.cancelable)e.preventDefault();
            openStill(current+(x<0?1:-1));
        }
    },{passive:false});
    frame.addEventListener('touchcancel',()=>{touch=null});
    function present(key,label,...nodes){
        title.textContent=label;
        modal.dataset.page=key;
        if(body.firstElementChild!==nodes[0])body.replaceChildren(...nodes);
        body.scrollTop=0;
        if(!modal.open)modal.showModal();
    }
    function openStill(i){
        current=(i+shots.length)%shots.length;
        const {key,name,img}=shots[current];
        full.src=img.src;full.alt=name;frame.removeAttribute('href');
        const local=new Image();
        local.onload=()=>{if(shots[current].key===key){full.src=frame.href=local.src}};
        local.src=galleryURL(custom?a.variant+'-'+key:key);
        position.textContent=(current+1)+' / '+shots.length;
        present('still',name,frame,bar);
        // Keep keyboard focus in the dialog when the grid button is removed.
        if(!modal.contains(document.activeElement))back.focus({preventScroll:true});
    }
    function gallery(){
        present('cameras','Ракурсы',album);
    }
    back.onclick=()=>{gallery();shots[current].item.focus()};
    modal.addEventListener('keydown',e=>{
        if(modal.dataset.page!=='still'||e.altKey||e.ctrlKey||e.metaKey)return;
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
            e.preventDefault();openStill(current+(e.key==='ArrowRight'?1:-1));
        }
    });
    modal.addEventListener('click',e=>{
        if(e.target!==modal)return;
        const box=modal.getBoundingClientRect();
        if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)a.ui.dismiss();
    });
    const show=document.createElement('button');show.className='main-action';
    show.textContent='Ракурсы';show.onclick=gallery;
    const film=document.createElement('a');film.className='main-action';
    film.href=filmURL();film.textContent='Смотреть фильм';
    function watch(){
        if(hosted){location.replace(filmURL());return}
        const player=document.createElement('video');player.id='filmPlayer';player.controls=true;
        player.playsInline=true;player.preload='metadata';player.src=screenURL;
        present('film','Буханка · VFX breakdown',player);
    }
    if(!hosted)film.onclick=e=>{e.preventDefault();watch()};
    $('[data-do=dismiss]').onclick=()=>a.ui.dismiss();
    const version=document.createElement('select');
    version.setAttribute('aria-label','Версия машины');
    for(const [k,v] of Object.entries(versions))version.add(new Option(k==='stock'?v.name:v.name+' · '+v.detail.split(' · ')[0],k));
    version.value=a.variant;
    version.onchange=()=>{
        const url=new URL(location.href);
        if(version.value==='stock')url.searchParams.delete('variant');
        else url.searchParams.set('variant',version.value);
        url.hash='';location.assign(url);
    };
    row.append(version,show,film);
    $('#loadWrap').appendChild(row);
    document.documentElement.dataset.ready='failed';
    function deep(){
        const key=location.hash.slice(1);
        if(key==='film'||key==='hd'){watch();return}
        const i=shots.findIndex(s=>s.key===key);
        if(i>=0)openStill(i);
    }
    window.addEventListener('hashchange',deep);
    deep();

}
const viewerApp=new Viewer();
$('#chrome').inert=true;
if(location.hash==='#verify')window.inspectUAZ=viewerApp;
viewerApp.init().catch(e=>{
    console.error(e);
    fallback(viewerApp);
});
