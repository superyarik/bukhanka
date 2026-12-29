import {version} from '../package.json';
import {lockViews} from './locks.js';
import {gauges} from './measure.js';
import {playerHTML,attachFilm} from './film.js';
import {sheetsHTML,attachBook} from './drawings.js';
import {
    Ruler,Search,DraftingCompass,CarFront,DoorOpen,Gauge,Lightbulb,Boxes,Brush,Plus,Minus,Scan,Orbit,Volume2,VolumeX,Settings2,
    Camera,Sun,Moon,CircleDot,Info,Play,Pause,ChevronLeft,ChevronRight,RotateCcw,Expand,Shrink,Trees,Warehouse,
    PanelLeft,Layers3,Grid2x2,X,Eye,EyeOff,CirclePlay,RefreshCw,Move3d,Download,Route,
    Megaphone,Wind,SlidersHorizontal,Power,ArrowUpRight,Focus,PaintBucket,ArrowDown,ArrowUp,ScanEye,Rotate3d,AlignHorizontalJustifyCenter
} from 'lucide';
import {views,kitViews} from './camera.js';
import {cameraPreview,permitsView,versions} from './expedition.js';
import {attachSearch} from './catalog.js';
import {doors,sideGlass,ports,optics,paint} from './drive.js';
const icons={search:Search,hero:CarFront,body:DoorOpen,drive:Gauge,light:Lightbulb,parts:Boxes,paint:PaintBucket,plus:Plus,minus:Minus,fit:Scan,orbit:Orbit,sound:Volume2,soundOff:VolumeX,settings:Settings2,cam:Camera,sun:Sun,moon:Moon,point:CircleDot,info:Info,play:Play,pause:Pause,prev:ChevronLeft,next:ChevronRight,reset:RotateCcw,large:Expand,small:Shrink,hide:PanelLeft,layer:Layers3,cams:Grid2x2,x:X,eye:Eye,noeye:EyeOff,film:CirclePlay,refresh:RefreshCw,move:Move3d,download:Download,route:Route,wind:Wind,config:SlidersHorizontal,power:Power,arrow:ArrowUpRight,focus:Focus,brush:Brush,up:ArrowUp,down:ArrowDown,look:ScanEye,spin:Rotate3d,solo:AlignHorizontalJustifyCenter};
const edition=version.split('.').slice(0,2).join('.');
export const $=s=>document.querySelector(s);
icons.horn=Megaphone;icons.plan=DraftingCompass;icons.rule=Ruler;
icons.trees=Trees;icons.studio=Warehouse;
export const all=s=>Array.from(document.querySelectorAll(s));
const el=s=>document.getElementById(s);
const thumb=k=>cameraPreview(k,document.documentElement.dataset.version);
export function icon(name){
    if(!icons[name])throw Error('Missing icon '+name);
    return '<svg viewBox="0 0 24 24" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name].map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).filter(([a])=>a!=='key').map(([a,b])=>a+'="'+b+'"').join(' ')+'/>').join('')+'</svg>';
}
export const sections={motor:'Двигатель в разрезе',transfer:'Шестерни в разрезе',salon:'Салон',brakes:'Тормоза',gears:'Рычаги',mirrors:'Зеркала',locks:'Задние замки',lap:'Слалом',winder:'Стеклоподъёмник',measure:'Линейка',hero:'Обзор',body:'Кузов',drive:'Механика',light:'Свет',parts:'Разборка',paint:'Покрытие'};
export const titles={
    Exp_Carrier:'Отвести запаску',Exp_Ladder:'Поднять лестницу',
    Door_FL:'Водительская',Door_FR:'Передняя правая',Door_Side:'Боковая',Door_RL:'Задняя левая',Door_RR:'Задняя правая',
    LatchL:'Левый замок',LatchR:'Правый замок',
    GlassL:'Стекло водителя',GlassR:'Стекло пассажира',VentL:'Левая форточка',VentR:'Правая форточка',
    SlideL2:'Среднее слева',SlideR2:'Среднее справа',SlideL3:'Заднее слева',SlideR3:'Заднее справа',
    Vent:'Люк воздухозаборника',TankL:'Крышка левого бака',TankR:'Крышка правого бака',Cover:'Капот двигателя',Shield:'Откинуть нижний щиток',
    Lamps:'Фары',Brake:'Тормоз и стоп-сигналы',Left:'Левый поворот',Right:'Правый поворот',Hazards:'Аварийная сигнализация',Markers:'Габариты',Reverse:'Фонарь заднего хода',Fog:'Задняя противотуманная фара',Dash:'Приборы',Cabin:'Свет в салоне',Sweep:'Стеклоочистители',
    Motor:'Двигатель',Drive:'Движение',Lift:'Ход подвески',slow:'Замедлить в 11 раз',steerAuto:'Поворачивать руль',reverseGear:'Задний ход',
    Steer:'Поворот колёс',Low_Range:'Понижающая передача',Front_Hubs:'Передний мост',Roof:'Снять крышу'
};
export function prompt(p,d) {
    if(!p)return '';
    const key=p.action;
    if(!key)return p.name;
    if(key==='Exp_Ladder')return d.Exp_Ladder||d.Exp_Carrier||d.Door_RL||d.Door_RR?'Опустить лестницу':'Поднять лестницу';
    if(key==='Exp_Carrier')return d.Exp_Carrier||d.Door_RL||d.Door_RR?'Вернуть запаску':'Отвести запаску';
    if(key==='Horn')return 'Подать сигнал (Y)';
    if(key==='Steer')return 'Повернуть руль';
    if(key==='Drive')return d.Drive?'Остановить':'Поехать';
    if(key==='Roof')return d.cut==='roof'?'Вернуть крышу':'Снять крышу';
    if(key.startsWith('Latch'))return d[key]?'Вернуть ручку':'Отпереть створку';
    if(key.startsWith('Door_'))return (d[key]?'Закрыть дверь':'Открыть дверь');
    if(key.startsWith('Glass'))return d[key]?'Поднять стекло':'Опустить стекло';
    if(key.startsWith('Slide'))return d[key]?'Закрыть окно':'Сдвинуть стекло';
    if(key.startsWith('Tank'))return d[key]?'Закрыть бак':'Открыть бак';
    if(key==='Sweep')return d.Sweep?'Выключить щётки':'Включить щётки';
    if(key==='Lamps')return d.Lamps?'Выключить фары':'Включить фары';
    if(key==='Motor')return d.Motor?'Заглушить двигатель':'Запустить двигатель';
    if(key==='Vent')return d.Vent?'Закрыть люк':'Открыть люк';
    if(key==='Shift')return 'Переключить передачу';
    if(key==='Front_Hubs')return d.Front_Hubs?'Отключить передний мост':'Включить передний мост';
    if(key==='Low_Range')return 'Переключить раздатку';
    if(key==='Shield')return d.Shield?'Поднять щиток':'Откинуть щиток';
    if(key==='Cover')return d.Cover?'Закрыть капот':'Открыть капот';
    return d[key]?'Закрыть форточку':'Открыть форточку';
}
function btn(act,title,sign='',css='') {
    return '<button class="'+css+'" data-do="'+act+'">'+(sign?icon(sign):'')+'<span>'+title+'</span></button>';
}
const horn=()=>'<button class="row hornKey" data-do="horn" aria-pressed="false" aria-keyshortcuts="Y">'+icon('horn')+'<span>Сигнал</span><kbd>Y</kbd></button>';
const nav=(k,mobile=false)=>'<button class="navItem" data-section="'+k+'">'+icon(k)+'<span>'+(mobile&&k==='drive'?'Ход':sections[k])+'</span></button>';
const h=t=>'<h3>'+t+'</h3>';
const note=t=>'<p class="note">'+t+'</p>';
const g=(...a)=>'<div class="group">'+a.join('')+'</div>';
const together=(...a)=>'<div class="sectionCtl">'+a.join('')+'</div>';
const control=(key,title,sign)=>'<button class="rowSwitch" data-toggle="'+key+'" role="switch" aria-checked="false">'+(sign?icon(sign):'')+'<span>'+(title||titles[key])+'</span></button>';
const list=keys=>g(keys.map(k=>control(k)).join(''));
const link=(op,text,sign)=>'<button class="link" data-do="'+op+'">'+icon(sign)+'<span>'+text+'</span>'+icon('next')+'</button>';
const cameraLink=(k,title,sign='cam')=>'<button class="link" data-view="'+k+'">'+icon(sign)+'<span>'+(title||views[k][0])+'</span>'+icon('next')+'</button>';
function ruler(k,text,min,max,step=1,unit='') {
    return '<label class="ruler"><span>'+text+'<output data-value="'+k+'"></output></span><input aria-label="'+text+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" data-field="'+k+'" data-unit="'+unit+'"></label>';
}
const sites={0:'Студия',1:'Трасса',2:'Дождь',3:'Снег',4:'Бездорожье',5:'Город',6:'Город в дождь',7:'Город в снегу'};
const choose=(k,text,items)=>'<label class="down"><span>'+text+'</span><select data-select="'+k+'">'+Object.entries(items).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select></label>';
const segmented=(name,labels)=>'<div class="seg" role="group" aria-label="'+({steerView:'Рулевой привод',steerShield:'Защита рулевых тяг',motStyle:'Цвет деталей',motRate:'Скорость вращения',caseUnit:'Узел трансмиссии',caseLayer:'Глубина разреза',caseTint:'Условные цвета',caseRate:'Скорость стенда',caseMode:'Режим раздатки',brakeAxle:'Выбор моста',brakeSide:'Сторона по ходу движения',salonView:'Обзор салона',gearPage:'Рычаги',Low_Range:'Передача раздаточной коробки',mirrorSide:'Выбор зеркала',mirrorMode:'Ракурс зеркала',lapRate:'Темп воспроизведения',windSide:'Дверь кабины',studyLevel:'Масштаб осмотра',bodyPage:'Настройки кузова',wear:'Состояние покрытия',material:'Поверхность',cut:'Показать',partsScale:'Степень разборки',partPage:'Устройство машины',slice:'Сторона сечения',lampSet:'Освещение',drivePage:'Трансмиссия и управление'}[name]||'Выбор')+'">'+Object.entries(labels).sort((a,b)=>name==='lapRate'||name==='Low_Range'?+a[0]-b[0]:0).map(([id,label])=>'<button data-choose="'+name+'" data-option="'+id+'">'+label+'</button>').join('')+'</div>';
const meter=(name,desc,unit='')=>'<div><small>'+desc+'</small><b data-count="'+name+'" data-suffix="'+unit+'">0</b></div>';
const go=()=>'<button class="main-action" data-toggle="Drive">'+icon('play')+'<span>Поехать</span></button>';
const versionSelect=()=>h('Версия машины')+g(choose('version','Модель',{stock:'Пассажирская',orange:'Оранжевая',green:'Защитная',raptor:'65 лет · Раптор',mint:'60 лет · Mint'}));
const sectionsList=(vehicle)=>Object.fromEntries([['','Вся машина'],...Object.entries(vehicle.sections).map(([k,v])=>[k,v.title])]);
const materials={0:'Эмаль',1:'Глина',2:'Нормали',3:'Затенение',4:'Сетка'};
const storedCamera=['hero','cab','cabin','engine','shaft','bottom'];
function shortCam(key) {
    return '<button class="sceneBtn" data-view="'+key+'"><img alt="" src="'+thumb(key)+'"><span>'+views[key][0]+'</span></button>';
}

export class UI {
    constructor(app) {
        this.a=app;
        this.bodyPage='doors';this.drivePage='run';this.partPage='spread';
        this.section='';this.panel='';this.dialog='';
        this.drawer=el('drawer');this.modal=el('modal');
        for(const node of all('[data-icon]'))node.innerHTML=icon(node.dataset.icon);
        el('sections').innerHTML=['hero','body','drive','light','parts'].map(k=>nav(k)).join('');
        el('tabs').innerHTML=['hero','body','drive','light','parts'].map(k=>nav(k,true)).join('');
        el('toolsFoot').innerHTML='<div class="line"></div>'+nav('paint')+'<button class="navItem" data-do="outside" aria-keyshortcuts="D">На улицу</button>'+go();
        this.places=all('[data-do="outside"]');
        el('views').innerHTML=storedCamera.map(shortCam).join('')+'<button class="sceneBtn" data-do="cameras"><i class="moreIcon">'+icon('cams')+'</i><span>Все виды</span></button>';
        this.modal.addEventListener('close',()=>{
            if(this.modal.open)return;
            this.closeFilm?.();
            const player=el('filmPlayer');
            if(player){player.pause();player.removeAttribute('src');player.load()}
            this.dialog='';
            el('modalBody').innerHTML='';
            if(this.a.ready)this.a.request();
        });
        document.addEventListener('click',e=>this.click(e));
        document.addEventListener('input',e=>this.input(e));
        this.content=el('contents');
        let y;
        this.folded=false;
        for(const bar of [el('drawerTop'),$('.grip')]){
            bar.addEventListener('pointerdown',e=>{
                if(e.target.closest('button'))return;
                y=e.clientY;
                bar.setPointerCapture(e.pointerId);
            });
            bar.addEventListener('pointerup',e=>{
                if(!bar.hasPointerCapture(e.pointerId)||y==null)return;
                const d=e.clientY-y;
                if(d>33){
                    if(this.a.bench.active&&!this.folded&&el('foldSheet').offsetWidth)this.fold(true);
                    else this.change('');
                }else if(d<-27&&this.folded)this.fold(false);
                y=null;
            });
        }
        new ResizeObserver(()=>{if(this.a.ready)this.a.request()}).observe(this.drawer);
        document.addEventListener('pointerover',e=>{
            const b=e.target.closest('button[aria-label]');
            if(b&&e.pointerType!=='touch'&&!b.closest('dialog')&&!b.matches('#wordmark,#film,#versionPick,.sample')) {
                clearTimeout(this.ht);
                this.ht=setTimeout(()=>{
                    const r=b.getBoundingClientRect();
                    if(r.width)this.tooltip(b.getAttribute('aria-label'),r.left+r.width*.5,r.top>90?r.top-15:r.bottom+48);
                },b.classList.contains('pin')?47:386);
            }
        });
        document.addEventListener('pointerout',e=>{if(e.target.closest('button'))this.tooltip('')});
        this.showOverview();
        this.refresh();
    }
    get d(){return this.a.drive.to}
    value(k){
        const a=this.a;
        if(k==='version')return a.variant;
        if(k==='Exp_Ladder')return +(this.d.Exp_Ladder||this.d.Exp_Carrier||this.d.Door_RL||this.d.Door_RR);
        if(k==='Exp_Carrier')return +(this.d.Exp_Carrier||this.d.Door_RL||this.d.Door_RR);
        if(k?.startsWith('mot'))return a.bench.motor.value(k);
        if(k?.startsWith('case')){
            const q=a.bench.box;
            return ({caseUnit:q.unit,caseMode:q.gear,caseView:q.view,caseLayer:q.layer,caseTint:q.tint?'flow':'metal',caseRate:q.speed,
                caseBias:q.bias,caseRoll:q.arc,caseAngle:Math.round((q.split-Math.round(q.split))*360)})[k];
        }
        return ({salonView:a.bench?.salonView,walkAt:Math.round(a.bench?.where*100),brakeAxle:a.bench?.axle,brakeLayer:a.bench?.layer,brakeSide:a.bench?.side,steerView:a.bench?.steerView,steerShield:a.bench?.steerShield,axleLift:a.bench?.axleLift,axleBank:a.bench?.axleBank,pressure:Math.round(a.bench?.press*100),rotor:Math.round(a.bench?.rev*360),wheelAngle:Math.round(a.bench?.steer),gearPage:a.gears?.view,shift:a.gears?.gear,mirrorSide:a.mirrors?.id,mirrorMode:a.mirrors?.mode,mirrorYaw:a.mirrors?.horizontal,mirrorTilt:a.mirrors?.vertical,lockView:a.locks?.lens,lapRate:a.lap?.rate,lapFrame:Math.round(a.lap?.frame||0)+1,lapCamera:a.lap?.shot,lapRepeat:a.lap?.repeat,windSide:a.winder?.side,windLayer:a.winder?.stage,windView:a.winder?.lens,gauge:a.tape?.mode,pierce:a.tape?.through,studyLevel:a.studyLevel,bodyPage:this.bodyPage,drivePage:this.drivePage,partPage:this.partPage,partsScale:this.d.explode<.002?'whole':this.d.explode<=.684?'groups':'all',lampSet:(this.d.Left?'left':this.d.Right?'right':this.d.Hazards?'all':'off'),
          dark:a.dark,audio:a.drive.audio.enabled,volume:a.drive.audio.level,spin:a.spin,markers:a.showPoints,tour:!!a.tour,compact:a.small,quality:a.quality,onscreen:a.reduced,
          wear:Math.round(this.d.wear*100),explode:Math.round(this.d.explode*100),Roof:this.d.cut==='roof'})[k]??this.d[k];
    }
    fold(value){
        this.folded=!!value;
        const b=el('foldSheet');
        b.setAttribute('aria-expanded',String(!value));
        b.setAttribute('aria-label',value?'Развернуть панель':'Свернуть панель');
        b.innerHTML=icon(value?'up':'down');
        this.drawer.classList.toggle('folded',this.folded);
        this.content.scrollTop=0;this.a.request();
    }
    showOverview(){
        this.panel='';this.section='hero';this.drawer.hidden=true;
        el('rail').hidden=false;this.content.innerHTML='';
        el('viewer').classList.remove('panel');
    }
    change(name,alter=true){
        const a=this.a;
        if(a.bench.active&&this.panel!==name)a.bench.leave();
        if(this.panel!==name&&this.folded)this.fold(false);
        el('viewer').classList.toggle('benchOpen',['motor','transfer','brakes','salon'].includes(name));
        el('viewer').classList.toggle('motorView',name==='motor');
        if(this.panel==='lap'&&name!=='lap')a.lap.leave();
        if(this.panel==='mirrors'&&name!=='mirrors')a.mirrors.leave();
        if(this.panel==='gears'&&name!=='gears')a.gears.leave();
        if(this.panel==='locks'&&name!=='locks')a.locks.leave();
        if(this.panel==='winder'&&name!=='winder')a.winder.leave();
        a.deselect();
        if(a.study&&name!=='measure'&&(name!=='parts'||alter))a.leaveStudy(true);
        if(!name){this.showOverview()}
        else{
            el('rail').hidden=true;
            this.drawer.hidden=false;this.panel=this.section=name;
            el('viewer').classList.add('panel');
            el('sectionName').textContent=sections[name];
            if(alter){
                if(name==='parts'){
                    if(this.d.slice)this.partPage='slice';
                    else {this.partPage='spread';a.camera('parts')}
                }
                if(name==='body'&&(a.cam.interior||this.d.cut||this.d.only||this.d.explode))a.camera('hero');
                if(name==='light'&&(this.d.cut||this.d.only||this.d.explode||a.cam.name==='engine'))a.camera('hero');
                if(name==='drive'&&(this.d.only||this.d.explode))a.camera('hero');
            }
            this.renderPanel();
        }
        this.refresh();a.request();
    }
    renderPanel(){
        const d=this.d,a=this.a;
        let t='';
        if(this.panel==='hero'){
            t=versionSelect()+g(link('cameras','Все ракурсы','cams'),link('tour','Автопоказ','film'),link('salon',a.expedition?'Салон и грузовой отсек':'Салон и проход','body'),link('steerRig','Рулевой привод','orbit'),link('brakes','Тормоза','point'),link('motor','Двигатель в разрезе','drive'),link('transfer','Шестерни в разрезе','layer'),link('gears','Рычаги и КПП','config'),link('catalog','Найти деталь','search'),link('sheets','Чертежи деталей','plan'),link('measure','Линейка','rule'),link('toPaint','Покрытие и сетка','paint'),control('markers','Метки на модели','point'),control('spin','Вращать камеру','orbit'))+
            g(link('settings','Параметры','settings'),link('info','О модели','info'))+btn('home','Вернуть общий вид','fit','main-action');
        }
        if(this.panel==='salon'){
            const q=a.bench;
            if(a.expedition)t=g(choose('salonView','Ракурс',{plan:'План сверху',entry:'От входа',inside:'Задний ряд',table:'У столика',cargo:'Грузовой отсек'}))+
                '<div class="dataGrid group"><div><small>Кабина</small><b>2 места</b></div><div><small>За кабиной</small><b>5 мест</b></div></div>'+
                note('УАЗ-390995-04 «Комби». Два кресла у стола обращены назад. За последним рядом находится сплошная перегородка.')+
                g(q.salonView==='cargo'?link('salon','План салона','plan'):link('cargo','Открыть грузовой отсек','body'))+btn('back','К кузову','body','main-action');
            else t=g(choose('salonView','Ракурс',{plan:'План сверху',entry:'От входа',inside:'К корме',table:'У столика',rear:'К кабине',walk:'По проходу'}))+
                together(btn('benchPlay','Пройти','play'),btn('benchFocus','В центр','fit'))+
                g(ruler('walkAt','Путь по салону',0,100,1,' %'))+
                '<div class="dataGrid group"><div><small>У кресла справа</small><b>321 мм</b></div><div><small>Сзади</small><b>315 мм</b></div></div>'+
                note('УАЗ-220695-04 · 8 пассажиров и водитель. При входе поверните к корме. После одиночного кресла проход смещается к центру.')+
                note('Указана ширина прохода в модели. Кресла расставлены по рисунку 1.6 из руководства СГР 2024 года.')+
                btn('back','К кузову','body','main-action');
        }
        if(this.panel==='motor'){
            const q=a.bench.motor;
            const fire=[1,3,4,2].map(n=>'<button id="motC'+(n-1)+'" data-choose="motCylinder" data-option="'+n+'"><b>'+n+'</b><i aria-hidden="true"></i><small></small></button>').join('');
            t=together(btn('benchPlay','Вращать','play'),btn('benchFocus','В центр','fit'))+
                g(choose('motView','Ракурс',q.views),ruler('motAngle','Коленвал',0,720,1,'°'))+
                '<div id="motCycle" role="group" aria-label="Цилиндры в порядке работы">'+fire+'</div>'+
                together(btn('motPrev','−1°','prev'),btn('motFire','Такт','refresh'),btn('motNext','+1°','next'))+
                segmented('motRate',{6:'6 об/мин',15:'15 об/мин',40:'40 об/мин'})+
                '<div class="dataGrid group motGrid"><div><small>Поршень от ВМТ</small><b id="motStroke"></b></div><div><small>Распредвал</small><b id="motCam"></b></div><div><small>Впуск</small><b id="motIn"></b></div><div><small>Выпуск</small><b id="motEx"></b></div></div>'+
                '<p class="note" id="motRead"></p>'+
                segmented('motStyle',{cycle:'Такты',metal:'Металл',one:'Цилиндр'})+
                g(control('motBlock','Половина блока'),control('motShaft','Промежуточный вал'),control('motPulley','Шкив 60−2'))+
                note('Нажмите на деталь, чтобы узнать её название. Двойное касание приближает её и ведёт за ней камеру.')+
                note('Цилиндры стоят в порядке работы. «Такт» переводит следующий поршень в верхнюю мёртвую точку. Две цепи на 72 и 92 звена вращают распредвалы вдвое медленнее коленвала.')+
                note('Учебный разрез по руководству ЗМЗ. Объём смеси показан цветом. Движение замедлено, звук двигателя дан в масштабе обычных оборотов.')+
                g(cameraLink('engine','Под капотом','cam'),link('transfer','Шестерни в разрезе','layer'))+
                btn('back','К механике','config','main-action');
        }
        if(this.panel==='transfer'){
            const q=a.bench.box;
            const both=q.unit==='A';
            t=segmented('caseUnit',{T:'Раздатка',F:'Передний',R:'Задний',A:'Все'})+
              together(btn('benchPlay','Вращать','play'),btn('benchFocus','В центр','fit'))+
              segmented('caseMode',{'2H':'2H','4H':'4H',N:'N','4L':'4L'})+
              segmented('caseLayer',q.axle?{closed:'В сборе',half:'Без крышки',open:'До зубьев'}:{closed:'В сборе',open:'В разрезе'})+
              (both?'':g(choose('caseView','Ракурс',q.views)))+
              g(ruler('caseRoll','Оборот кардана',0,360,1,'°'))+
              together(btn('casePrev','−1 зуб','prev'),btn('caseReverse','Реверс','refresh'),btn('caseNext','+1 зуб','next'))+
              segmented('caseRate',{lo:'Очень медленно',mid:'Медленно',hi:'Быстро'});
            if(q.axle)t+=g(ruler('caseBias','Разница полуосей',-100,100,1,' %'),ruler('caseAngle','Поворот полуоси',-180,180,1,'°'));
            t+='<div class="dataGrid group"><div><small>Обороты кардана</small><b id="caseCount"></b></div><div><small>'+(q.axle?'Обороты венца':'Обороты входа')+'</small><b id="casePair"></b></div></div>'+
              note(q.description)+segmented('caseTint',{metal:'Металл',flow:'Выделить цветом'})+
              note(q.axle?'Синим выделены хвостовик и полуоси, золотым венец, зелёным сателлиты.':'Синим выделены карданы и выходы, золотым вход, зелёным промежуточный вал.')+
              note('Стенд для наглядной анимации. Шаг соответствует одному зубу '+(q.axle?'хвостовика.':q.view==='low'?'шестерни понижения.':'выходного вала.'))+
              g(link('gears','Рычаги в кабине','config'))+btn('back','К механике','config','main-action');
        }
        if(this.panel==='brakes'){
            const q=a.bench;
            el('sectionName').textContent=q.gap?'Рулевой привод':sections.brakes;
            t=(q.gap?'':segmented('brakeAxle',{F:'Спереди',R:'Сзади'})+
               g(choose('brakeLayer','Показать',q.layers)))+
               together(btn('benchPlay',q.gap?'Крутить руль':'Вращать','play'),btn('benchFocus','В центр','fit'));
            if(q.gap){
                t+=segmented('steerView',{rods:'Тяги',pitman:'Сошка',shafts:'Валы'})+
                   (a.expedition&&q.steerView==='rods'?segmented('steerShield',{on:'С защитой',off:'Без защиты'}):'')+
                   g(ruler('wheelAngle','Поворот колёс',-26,26,1,'°'),
                     ruler('axleLift','Ход моста',-54,18,1,' мм'),
                     ruler('axleBank','Крен моста',-2,2,.1,'°'))+
                   '<div class="dataGrid group"><div><small>Угол руля</small><b id="wheelSpin"></b></div><div><small>Угол сошки</small><b id="armSpin"></b></div></div>'+
                   note(q.steerView==='shafts'?'Кожухи сняты. Две крестовины передают вращение от руля на вход редуктора. Передаточное число редуктора 17,6.':
                        q.steerView==='pitman'?'Сошка качается на поперечном валу редуктора. Продольная тяга передаёт движение верхнему рычагу левого кулака.':
                        'Продольная тяга идёт вдоль левой рессоры. Поперечная соединяет кулаки перед мостом. Меняйте ход и крен моста, чтобы проверить зазоры.');
            }else{
                t+=g(ruler('pressure','Нажатие педали',0,100,1,' %'),q.shoes?'':ruler('rotor','Поворот ступицы',0,360,1,'°'))+
                   '<div class="dataGrid group"><div><small>'+(q.front?'Диск':'Барабан внутри')+'</small><b>'+(q.front?'294 × 23':'Ø 268')+' мм</b></div><div><small>Ход поршня</small><b id="pistonTravel">0 мм</b></div></div>'+
                   note(q.front?'Два поршня подводят внутреннюю колодку. Подвижная скоба прижимает наружную. Каналы в диске отводят тепло.':'Снимите барабан, чтобы увидеть колодки. Поршни разводят их вокруг нижних осей, пружина возвращает назад.')+
                   note('Ход поршней и рабочие зазоры заданы для анимации.');
            }
            t+=(!q.gap||q.steerView==='rods'?segmented('brakeSide',{L:'Слева',R:'Справа'}):'')+
               (q.gap?g(choose('brakeLayer','Показать',q.layers)):'')+btn('back','К механике','config','main-action');
        }
        if(this.panel==='gears'){
            const q=a.gears;
            t=segmented('gearPage',{levers:'Раздатка',shifter:'КПП'});
            if(q.view==='levers'){
                t+=g(control('Front_Hubs','Передний мост'))+
                   h('Ряд раздаточной коробки')+
                   segmented('Low_Range',{'0':'Прямой','0.5':'N','1':'Низкий'})+
                   note('Потяните рукоятку или нажмите на неё. Рычаг у кожуха подключает передний мост. Второй переключает ряд.')+
                   g(link('transfer','Заглянуть в раздатку','layer'))+
                   '<div class="dataGrid group"><div><small>Привод</small><b id="gearAxle"></b></div><div><small>Передача</small><b id="gearRatio"></b></div></div>';
            }else{
                t+='<div class="gearGate" role="group" aria-label="Передачи коробки">'+['1','3','5','N','2','4','R'].map(k=>'<button data-choose="shift" data-option="'+k+'" aria-label="'+(k==='N'?'Нейтраль':k==='R'?'Задняя передача':'Передача '+k)+'">'+k+'</button>').join('')+'</div>'+
                  note('Выберите передачу на схеме или потяните ручку в кабине. При переходе между рядами рычаг проходит через нейтраль.');
            }
            t+=together(btn('gearFocus','В центр','fit'),btn('back','К механике','config'));
        }
        if(this.panel==='measure'){
            const mode=a.tape.mode,manual=mode==='custom',cardan=mode.startsWith('joint');
            const ends='<div id="rulerPanel" class="group">'+
              '<b id="rulerValue">Отметьте точку А</b><div id="delta">'+
              ['x','y','z'].map(k=>'<div><small>'+k.toUpperCase()+'</small><b id="span'+k+'">—</b></div>').join('')+
              '</div>'+(cardan?'<div class="shaftReadout"><span>Наклон <b id="shaftAngle">—</b></span><span>Изменение <b id="shaftDelta">—</b></span></div>':'')+
              '<div id="end0"></div><div id="end1"></div></div>';
            const motion=cardan?g(control('Lift'),control('slow'),control('Drive','Движение')):
                mode==='side'?g(control('Door_Side','Открыть дверь')):
                mode==='glass'?g(ruler('GlassL','Стекло водителя',0,100,1,'%')):
                mode==='base'||mode.startsWith('track')?g(control('Lift')):'';
            const tip=cardan?'Длина между центрами крестовин. Наклон измеряется от горизонтали. Включите ход подвески, чтобы увидеть изменение длины относительно исходного положения.':mode==='side'?'Отрезок соединяет начальное и текущее положение ручки.':mode==='glass'?'Замер по прямой от верхнего положения стекла до текущего.':manual?'Коснитесь двух поверхностей. Поворачивайте машину между нажатиями. Новое касание после замера начинает следующий.':'Расстояние между центрами ступиц в текущей позе.';
            t=g(choose('gauge','Замер',gauges))+ends+motion+(manual?g(control('pierce','Сквозь стёкла')):'')+
              '<div class="sectionCtl"><button id="rulerReset" data-do="tapeReset">'+icon('reset')+'<span>Заново</span></button>'+btn('photo','Кадр 4K','cam')+'</div>'+
              note(tip+' Оси модели даны в миллиметрах. Размеры реконструкции приблизительны.');
        }
        if(this.panel==='mirrors'){
            t=segmented('mirrorSide',a.expedition?{L:'Левое',R:'Правое'}:{L:'Левое',C:'В салоне',R:'Правое'})+
              segmented('mirrorMode',{eye:'Отражение',mount:'Опора',front:'Спереди'})+
              g(ruler('mirrorYaw','Поворот',-12,12,.5,'°'),ruler('mirrorTilt','Наклон',-10,10,.5,'°'))+
              together(btn('mirrorReset','Сбросить','reset'),btn('mirrorFocus','В центр','fit'))+
              '<div class="dataGrid group"><div><small>По зеркалам</small><b id="mirrorSpan"></b></div><div><small>Без зеркал</small><b>1 940 мм</b></div></div>'+
              '<div id="mirrorClose" hidden>'+g(link('closeDoors','Закрыть двери','body'))+'</div>'+
              g(control('VentL','Форточка слева'),control('VentR','Форточка справа'))+
              go()+g(choose('land','Сцена',sites),control('dark','Ночь','moon'))+
              g(control('Door_RR','Правая створка'),control('Door_RL','Левая створка'),control('Cabin','Свет в салоне'),cameraLink('driver','За руль'))+
              note('Потяните зеркало или сдвиньте ползунок. Чтобы рассмотреть кронштейн, выберите «Опора». При больших углах поворачивается и рычаг. Ширина указана для закрытых дверей.');
        }
        if(this.panel==='locks'){
            const pair=a.locks.lens==='pair';
            t=g(choose('lockView','Ракурс',lockViews),
                ruler(pair?'Door_RL':'LatchL',pair?'Левая створка':'Левый замок',0,100,1,'%'),
                ruler(pair?'Door_RR':'LatchR',pair?'Правая створка':'Правый замок',0,100,1,'%'))+
               together(btn('lockPlay','Запустить','play'),btn('lockFocus','В центр','fit'))+
               h('Ход сверху и снизу, мм')+
               '<div class="dataGrid group"><div><small>Слева</small><b id="lockL">0,0 / 0,0</b></div><div><small>Справа</small><b id="lockR">0,0 / 0,0</b></div></div>'+
               g(link('lockPair','Открыть обе створки','body'),link('lockLower','Гнёзда в пороге','focus'),link('lockUpper','Засовы у крыши','focus'),link('lockOutside','Снаружи','cam'),link('sheets','Сечения замка','plan'))+
               note(pair?'Нажмите на створку или потяните ползунок. Первые 10 % хода отводят язычки. Затем начинает поворачиваться дверь.':'Потяните ручку по дуге. Выберите «Открытые замки», чтобы увидеть ход тяг. Стороны указаны по ходу движения. Размеры оценочные.');
        }
        if(this.panel==='winder'){
            const w=a.winder;
            t=segmented('windSide',{L:'Водитель',R:'Пассажир'})+
               g(ruler(w.key,'Опустить стекло',0,100,1,'%'),choose('windLayer','Разборка',{0:'В сборе',1:'Без обивки',2:'Открыт привод',3:'Без ручки'}))+
               together(btn('windPlay','В движении','play'),btn('windWhole','Вся дверь','fit'))+
               '<div class="dataGrid group"><div><small>Ход по высоте</small><b id="glassStroke">0 мм</b></div><div><small>Рукоятка</small><b id="drumAngle">0 об.</b></div></div>'+
               g(link('windDrum','Барабан и трос','focus'),link('windClamp','Зажим троса','focus'),control('Vent'+w.side,'Открыть форточку'))+
               note('Вращайте ручку по кругу или двигайте ползунок. Размеры приблизительные.');
        }
        if(this.panel==='body'){
            t=segmented('bodyPage',{doors:'Двери',glass:'Стёкла',ports:'Лючки'});
            if(this.bodyPage==='doors'&&a.expedition)t+=h('Экспедиция')+
                g(cameraLink('rear','Посмотреть сзади'),control('Exp_Ladder'),control('Exp_Carrier'),link('cargo','Грузовой отсек','body'))+
                note('При открытии задних дверей лестница поднимается, а калитка с запаской отходит в сторону.');
            if(this.bodyPage==='doors')t+=g(a.expedition?'':cameraLink('rear','Посмотреть сзади'),link('salon',a.expedition?'Салон и грузовой отсек':'Салон и проход','body'),link('locks','Задние замки','config'))+list(doors)+together(btn('openDoors','Открыть все'),btn('closeDoors','Закрыть все'))+g(control('Sweep'),control('Roof'),cameraLink('door','Заглянуть в салон'));
            if(this.bodyPage==='glass')t+=g(link('winder','Стеклоподъёмник','config'))+h('Кабина')+g(ruler('GlassL','Стекло водителя',0,100,1,'%'),ruler('GlassR','Стекло пассажира',0,100,1,'%'),control('VentL'),control('VentR'))+
                h('Сдвижные окна салона')+list(sideGlass.slice(4,a.expedition?6:8))+together(btn('allGlass','Открыть все'),btn('shutGlass','Закрыть все'));
            if(this.bodyPage==='ports')t+=list(ports)+(a.expedition?note('Перед открытием нижнего щитка снимается защита рулевых тяг. При закрытии она вернётся на место.'):'')+
                g(ruler('Cover','Ход капота',0,100,1,'%'))+h('Крупный план')+g(cameraLink('fuelL','Левая горловина'),cameraLink('fuelR','Правая горловина'),cameraLink('engine','Под капотом'),cameraLink('hood','Крышка и упор'),cameraLink('shield','Щиток снизу'),cameraLink('belts','Ремни двигателя'));
        }
        if(this.panel==='lap'){
            const q=a.lap;
            const item=(key,caption)=>'<div><small>'+caption+'</small><b data-lap="'+key+'">—</b></div>';
            if(q.hall)t='<div class="lapKeys"><button data-do="lapPrev" aria-label="Предыдущий кадр">'+icon('prev')+'</button><button class="main-action" id="lapToggle" data-do="lapPlay"></button><button data-do="lapNext" aria-label="Следующий кадр">'+icon('next')+'</button></div>'+
              g(choose('lapCamera','Ракурс',{...q.shots,free:'Свободный'}).replace('<select ','<select id="lapCamera" '),
                q.diagram(),ruler('lapFrame','Кадр',1,q.last+1,1,' / '+(q.last+1)))+
              segmented('lapRate',{'0.1':'×0,1','0.25':'×0,25','1':'×1'})+
              '<div class="dataGrid group">'+item('speed','Скорость')+item('path','Путь')+item('front','Ход спереди')+item('rear','Ход сзади')+item('steering','Поворот колёс')+item('shaft','Кардан')+item('fl','Левое переднее')+item('fr','Правое переднее')+'</div>'+
              g(control('lapRepeat','Повторять','refresh'),control('Lamps','Фары','light'),control('spin','Вращать камеру','orbit'))+
              g(link('photo','Сохранить кадр 4K','cam'))+
              note('Снято в Route.blend. Нажмите на машину для паузы. Для свободного обзора потяните машину мышью или пальцем. Угол показан для внутреннего колеса, пробег передних колёс учитывает повороты.');
            else t=note('Подготавливаем полосу испытаний…');
        }
        if(this.panel==='drive'){
            t=go()+segmented('drivePage',{run:'Движение',tech:'Трансмиссия'});
            if(this.drivePage==='run')t+=g(link('lap','Слалом по кадрам','route'),link('motor','Двигатель в разрезе','drive'),link('transfer','Шестерни в разрезе','layer'),link('gears','Рычаги и КПП','config'),link('steerRig','Рулевой привод','orbit'),link('brakes','Тормоза','point'),link('mirrors','Зеркала','eye'))+g(choose('land','Сцена',sites),control('dark','Ночь','moon'))+g(ruler('speed','Скорость',1,72,1,' км/ч'),ruler('Steer','Поворот колёс',-26,26,1,'°'),control('steerAuto'),control('reverseGear'))+
              g(control('Motor'),ruler('freeRev','Газ на нейтрали',0,100,1,' %'),horn(),control('Brake'),control('Lift'),control('slow'))+g(cameraLink('driver','Сесть за руль'),cameraLink('shaft','Смотреть кардан'));
            else t+=g(link('motor','Двигатель в разрезе','drive'),link('transfer','Шестерни в разрезе','layer'),link('gears','Рычаги и КПП','config'),link('steerRig','Рулевой привод','orbit'),link('brakes','Тормоза','point'),control('Front_Hubs'),control('Low_Range'),control('Lift'),control('slow'))+
              g(cameraLink('shield','Щиток двигателя'),control('Shield'),cameraLink('belts','Ремни и шкивы'),control('Motor'))+
              h('Показать')+segmented('cut',{'':'Кузов',chassis:'Шасси',drive:'Привод'})+
              g(cameraLink('shaft','Кардан крупно'),cameraLink('axles','Передний мост'),cameraLink('engine','Двигатель сверху'),cameraLink('hood','Крышка и упор'),link('measure','Линейка','rule'))+
              '<div class="dataGrid group">'+meter('wheel','Колесо',' об/мин')+meter('shaft','Задний вал',' об/мин')+meter('front','Передний вал',' об/мин')+meter('rpm','Мотор',' об/мин')+'</div>';
        }
        if(this.panel==='light'){
            t=g(control('dark','Ночная студия','moon'),control('Lamps'),control('Markers'),control('Brake'))+h('Указатели поворота')+segmented('lampSet',{off:'Выкл.',left:'Левый',right:'Правый',all:'Оба'})+
              g(control('Reverse'),control('Fog'),control('Dash'),control('Cabin'),horn())+together(btn('front','Спереди'),btn('rear','Сзади'),btn('cab','Кабина'));
        }
        if(this.panel==='parts'&&a.study){
            const e=a.study;
            el('sectionName').textContent='Деталь '+e.key;
            const code=a.model.meta.sheets?.find(([id,,related])=>id===e.id||related?.includes(e.id))?.[1];
            t=g(link('catalog','Найти деталь','search'),code?link('sheets','Сечения '+code,'plan'):'',link('measure','Измерить деталь','rule'))+
            '<div class="partInfo group"><h3></h3><span></span></div>'+
            segmented('studyLevel',{one:'Отдельно',section:'В узле',car:'В машине'})+
            '<div class="partInfo group">'+(e.p.catalog?'<small>По каталогу 2001 года</small><b>'+e.p.catalog+'</b>':'')+'<small>Габариты в модели</small><b>'+e.dims+'</b><small>Треугольников</small><b>'+e.count.toLocaleString('ru-RU')+'</b></div>'+
            g(control('spin','Вращать камеру','orbit'),link('goGroup','Разобрать узел','parts'),link('backParts','К разборке машины','prev'))+
            note('Размеры даны в осях собранной модели. Цветная подсветка показывает положение детали сквозь другие элементы.');
        }else if(this.panel==='parts'){
            el('sectionName').textContent=sections.parts;
            t=segmented('partPage',{spread:'Детали',slice:'Сечение'});
            if(this.partPage==='slice')t+=segmented('slice',{1:'Сверху',2:'Слева',3:'Спереди'})+
              g(ruler('depth','Глубина среза',0,100,1,'%'))+go()+
              g(control('steerAuto'),control('Lift'),control('slow'),control('spin','Вращать камеру','orbit'))+
              g(choose('material','Вид',materials))+
              note('Сдвигайте плоскость сечения. Включите движение, чтобы рассмотреть трансмиссию в работе.');
            else t+=btn('explode','Разобрать','parts','main-action')+
              g(ruler('explode','Разборка',0,100,1,'%'))+segmented('partsScale',{whole:'В сборе',groups:'По узлам',all:'По деталям'})+
              g(link('catalog','Найти деталь','search'),link('sheets','Чертежи деталей','plan'),link('measure','Линейка','rule'))+h('Изолировать узел')+g(choose('only','Узел',sectionsList(a.model)),control('spin','Вращать камеру','orbit'))+
              h('Режим')+g(choose('material','Вид',materials))+
              '<div class="dataGrid group">'+meter('pieceCount','Деталей')+meter('zones','Узлов')+'</div>';
        }
        if(this.panel==='paint'){
            t=versionSelect()+(a.variant==='mint'?note('Mint · 60 лет. Мятный кузов, белый верх и диски, эмблема «1958» за дверью водителя.'):a.expedition?note(a.variant==='raptor'?'Юбилейная серия «65 лет». Зелёное покрытие «Раптор», шины Maxxis AT980 225/75 R16 и знак на левом борту.':'Экспедиция · '+(a.variant==='orange'?'оранжевая':'защитная')+' эмаль, чёрные стальные диски и шины 225/75 R16.'):h('Цвет кузова')+'<div class="group"><div class="palette">'+paint.map(([name,color],i)=>'<button data-choose="color" data-option="'+i+'" style="--paint:'+color+'" aria-label="'+name+'" class="sample"></button>').join('')+'</div><div class="row" id="paintName"></div></div>')+
              h('Состояние')+segmented('wear',{0:'Новая',50:'В работе',100:'Старая'})+g(ruler('wear','Износ',0,100,1,'%'))+h('Визуализация')+
              g(choose('material','Покрытие',materials),control('dark','Ночная студия','moon'))+g(control('spin','Вращать камеру','orbit'));
        }
        this.content.innerHTML=t;
        if(a.study&&this.panel==='parts'){
            this.content.querySelector('.partInfo h3').textContent=a.study.p.fullName;
            this.content.querySelector('.partInfo span').textContent=a.study.section;
        }
        this.content.scrollTop=0;
        this.refresh();
    }
    showDialog(key){
        const a=this.a,modal=this.modal;
        this.closeFilm?.();
        this.dialog=key;
        let caption='',body='';
        if(key==='catalog'){
            caption='Поиск деталей';
            body='<label class="findBox">'+icon('search')+'<input autocomplete="off" type="search" autofocus id="partQuery" placeholder="Название или номер в модели" aria-label="Название или номер в модели"></label>'+
                g(choose('filterGroup','Узел',sectionsList(a.model)))+
                '<p class="note" role="status" id="found"></p><div id="results" class="group" role="group" aria-label="Найденные детали"></div>';
        }
        if(key==='cameras'){
            caption='Ракурсы';
            const grid=entries=>'<div class="shots">'+entries.map(([k,row])=>'<button class="shot" data-view="'+k+'"><img src="'+thumb(k)+'" alt=""><span>'+row[0]+'</span></button>').join('')+'</div>';
            body=(a.variant!=='stock'?h(versions[a.variant].name)+grid(Object.entries(kitViews).filter(([k])=>permitsView(k,a.variant)))+h('Машина'):'')+grid(Object.entries(views).filter(([k])=>el('pic-'+k)));
        }
        if(key==='info'){
            caption='Буханка';
            body=(a.expedition?'<p>УАЗ-390995-04 · '+versions[a.variant].name+' · версия '+edition+'</p><p>Семиместный «Комби» с багажником, лестницей, силовыми бамперами, лебёдкой и запаской на калитке. За пассажирскими креслами расположен отдельный грузовой отсек.</p>'+
              '<div class="dataGrid group"><div><small>Длина</small><b>4 865 мм</b></div><div><small>Ширина без зеркал</small><b>1 940 мм</b></div><div><small>Высота</small><b>2 284 мм</b></div><div><small>Колёсная база</small><b>2 300 мм</b></div></div>':
              (a.variant==='mint'?'<p>УАЗ-220695 · Mint · 60 лет · версия '+edition+'</p><p>Девятиместный микроавтобус в двухцветном исполнении 2018 года. Белые стойки и крыша, стальные диски и окантовка решётки. На левом борту юбилейный знак с годом начала производства.</p>':'<p>УАЗ-220695 · версия '+edition+'</p><p>Пассажирский фургон с двумя ведущими мостами и девятью сиденьями. Кузов восстановлен по фотографиям и схемам. Геометрия рассчитана на съёмку и игры.</p>')+
              '<div class="dataGrid group"><div><small>Длина</small><b>4 363 мм</b></div><div><small>Ширина без зеркал</small><b>1 940 мм</b></div><div><small>Высота</small><b>2 064 мм</b></div><div><small>Колёсная база</small><b>2 300 мм</b></div></div>')+
              h('Как осматривать')+'<p>Потяните машину, чтобы повернуть её. Прокрутите колесо или сведите пальцы для изменения масштаба. Правая кнопка и два пальца сдвигают камеру.</p>'+
              '<p>Нажмите на дверь, стекло, фару или колесо. Двойное нажатие приближает деталь. В кабине можно осмотреться и приблизить приборы.</p>'+
              '<p>Кнопка «На улицу» выводит машину на трассу. В разделе «'+(a.narrow?'Ход':'Механика')+'» можно выбрать погоду и скорость. Нажмите «В студию», чтобы убрать дорогу.</p>'+
              h('Быстрые клавиши')+'<p>E — разрез двигателя · U — шестерни в разрезе · D — улица или студия · G — город или трасса · Пробел — движение · F — свет · Y — сигнал · V — щётки · X — разборка · H — интерфейс · K — поиск деталей · P — сечения панелей · M — линейка · J — зеркала · Q — рычаги · Z — задние замки · W — стеклоподъёмник · L — слалом · T — автопоказ · 0 — общий вид · Escape — назад.</p>'+
              g(link('tour','Запустить показ','film'),link('home','Вернуться к началу','reset'));
        }
        if(key==='settings'){
            caption='Просмотр';
            body=g(control('dark','Тёмная тема','moon'),control('audio','Звук механизмов','sound'),ruler('volume','Громкость',0,100,1,' %'),control('markers','Метки на машине','point'),control('onscreen','Сократить анимацию','move'))+
            note('Звук включается после касания. Нажмите на центр руля или удерживайте Y, чтобы подать сигнал.')+h('Детализация')+g(choose('quality','Геометрия',{auto:'Авто',fine:'Полная',quick:'Облегчённая'}))+
            note('В полной модели '+a.model.stats.triangles.toLocaleString('ru-RU')+' треугольников, в облегчённой '+a.model.stats.mobile.toLocaleString('ru-RU')+'. При осмотре отдельной детали всегда доступна полная сетка.')+
            g(link('toPaint','Цвет и покрытие','paint'),link('photo','Сохранить кадр 4K','cam'),link('screen','Скрыть интерфейс','large'),link('tour','Автопоказ','film'),link('info','О модели и управлении','info'))+
            btn('reset','Сбросить всё','reset','main-action');
        }
        if(key==='film'){
            caption='Буханка · VFX breakdown';
            body=playerHTML(icon);
        }
        if(key==='sheets'){
            caption='Чертежи деталей';
            body=sheetsHTML(icon);
        }
        modal.dataset.page=key;
        el('modalHeading').textContent=caption;
        el('modalBody').innerHTML=body;
        if(!modal.open)modal.showModal();
        this.refresh();
        if(key==='catalog')attachSearch(a,el('modalBody'));
        if(key==='film')attachFilm(this,el('modalBody'));
        if(key==='sheets')attachBook(a,el('modalBody'));
    }
    dismiss(){
        if(!this.modal.open)return;
        const player=$('#modalBody video');if(player)player.pause();
        this.modal.close();
    }
    setLabel(id,state,name,title=null) {
        const node=$('[data-do="'+id+'"]');
        if(!node)return;
        if(name&&node.dataset.icon!==name){node.dataset.icon=name;node.innerHTML=icon(name)}
        if(state!==null)node.setAttribute('aria-pressed',String(!!state));
        if(title)node.setAttribute('aria-label',title);
    }
    showPlace() {
        const state=this.a.onRoad();
        const area=state?this.d.land:0;
        if(area===this.lastArea)return;
        this.lastArea=area;
        const routes=el('routes');
        routes.hidden=!state;
        el('viewer').classList.toggle('onRoute',state);
        routes.firstElementChild.setAttribute('aria-pressed',String(area>0&&area<4));
        routes.lastElementChild.setAttribute('aria-pressed',String(area>=5));
        const t=state?'В студию':'На улицу';
        for(const b of this.places){
            b.innerHTML=icon(state?'studio':'trees')+'<span>'+t+'</span>';
            b.setAttribute('aria-label',t+' (D)');
        }
    }
    refresh() {
        const a=this.a,d=this.d;
        if(!a.cam)return;
        this.showPlace();
        const active=this.section||'hero';
        for(const b of all('[data-section]')) {
            if(b.dataset.section===active||b.closest('#tabs')&&active==='paint'&&b.dataset.section==='hero')b.setAttribute('aria-current','page');
            else b.removeAttribute('aria-current');
        }
        for(const b of all('[data-view]')) {
            if(b.dataset.view===a.cam.name)b.setAttribute('aria-current','true');
            else b.removeAttribute('aria-current');
        }
        for(const b of all('[data-toggle]')) {
            const key=b.dataset.toggle,ok=!!this.value(key);
            if(key==='Drive'){
                b.innerHTML=icon(ok?'pause':'play')+'<span>'+(ok?'Остановить':'Поехать')+'</span>';
                b.setAttribute('aria-label',ok?'Остановить движение':'Начать движение');
            }
            if(key==='Exp_Ladder'||key==='Exp_Carrier')b.querySelector('span').textContent=prompt({action:key},d);
            b.setAttribute(b.getAttribute('role')==='switch'?'aria-checked':'aria-pressed',String(ok));
        }
        for(const i of all('[data-select]'))if(i.dataset.select!=='filterGroup')i.value=this.value(i.dataset.select);
        const sample=el('paintName');if(sample)sample.textContent=paint[d.color][0];
        this.setLabel('theme',null,a.dark?'sun':'moon',a.dark?'Светлая тема':'Тёмная тема');
        this.setLabel('sound',a.drive.audio.enabled,a.drive.audio.enabled?'sound':'soundOff',a.drive.audio.enabled?'Выключить звук':'Включить звук');
        this.setLabel('marks',a.showPoints);
        this.setLabel('spin',a.spin);
        this.sync();
    }
    sync(){
        const a=this.a,d=this.d,c=a.drive.clocks;
        this.showPlace();
        if(this.panel==='winder'&&el('glassStroke')){
            const m=a.winder.measure,op=$('[data-do=windPlay]'),loop=a.winder.loop;
            el('glassStroke').textContent=m[0];el('drumAngle').textContent=m[1];
            const title=loop?'Пауза':'В движении';
            if(op.textContent!==title)op.innerHTML=icon(loop?'pause':'play')+'<span>'+title+'</span>';
            op.setAttribute('aria-pressed',String(loop));
        }
        if(this.panel==='gears'&&el('gearAxle')){
            el('gearAxle').textContent=d.Front_Hubs?'4 × 4':'4 × 2';
            el('gearRatio').textContent=['1,00','N','1,94'][2*d.Low_Range];
        }
        if(a.bench.active)a.bench.sync(icon);
        if(this.panel==='locks')a.locks.sync(icon);
        if(this.panel==='mirrors'&&el('mirrorSpan')){
            const closed=a.mirrors.doorsClosed;
            el('mirrorClose').hidden=closed;
            el('mirrorSpan').textContent=closed?a.mirrors.span.toLocaleString('ru-RU',{useGrouping:'always'})+' мм':'—';
        }
        if(this.panel==='lap')a.lap.sync(icon);
        const burst=a.drive.burst;
        for(const i of all('[data-field]')){
            const name=i.dataset.field;
            const key=/^(Glass|Latch|Door_R|Cover)/.test(name)?Math.round(d[name]*100):name==='Steer'&&d.steerAuto?Math.round(a.drive.live.Steer):this.value(name);
            const val=Number(key),line=(val-Number(i.min))/(Number(i.max)-Number(i.min))*100;
            if(name==='freeRev')i.disabled=!!d.Drive;
            if(+i.value!==val)i.value=val;
            i.style.setProperty('--value',line+'%');
            const out=$('[data-value="'+name+'"]');
            if(out)out.value=name==='freeRev'&&d.Drive?'Авто':name==='speed'&&d.reverseGear?Math.min(val,d.Low_Range?16:31)+' км/ч':val+i.dataset.unit;
        }
        for(const b of all('[data-choose]'))b.setAttribute('aria-pressed',String(String(this.value(b.dataset.choose))===b.dataset.option));
        const op=$('[data-do=explode]');
        if(op){
            const assemble=burst?burst.end>0:d.explode>.006;
            const label=assemble?'Собрать':'Разобрать';
            if(op.textContent!==label)op.innerHTML=icon(assemble?'layer':'parts')+'<span>'+label+'</span>';
        }
        const hud=el('hud');
        hud.hidden=!a.ready||!(d.Drive||d.Motor||d.Lift||Math.abs(c.kmh)>.06)||a.minimal;
        if(!hud.hidden){
            const speed=Math.round(Math.abs(c.kmh)),str='<b>'+(c.kmh<0?'−':'')+speed+' км/ч</b><span>'+(c.gear<0?'R':c.gear||'N')+' · '+(d.Front_Hubs?'4×4':'4×2')+(d.Low_Range?' · L':'')+(d.slow?' · ×0,09':'')+'</span>';
            if(hud.innerHTML!==str)hud.innerHTML=str;
        }
        const counts=all('[data-count]');
        if(counts.length&&a.model){
            const wheel=Math.abs(c.kmh/3.6/.369*60/(2*Math.PI)),shaft=wheel*4.625;
            const nums={wheel,shaft,front:d.Front_Hubs?shaft:0,rpm:a.drive.live.rpm||0,zones:d.only?1:41,pieceCount:d.only?a.model.sections[d.only].activeCount:a.model.stats.parts};
            for(const b of counts)b.textContent=Math.round(nums[b.dataset.count]).toLocaleString('ru')+(b.dataset.suffix||'');
        }
    }
    tooltip(text,x,y) {
        clearTimeout(this.ht);
        const el0=el('hint');
        el0.hidden=!text||this.a.minimal;
        if(el0.hidden)return;
        el0.textContent=text;
        el0.style.left=Math.max(9,Math.min(innerWidth-el0.offsetWidth-9,x-el0.offsetWidth*.5))+'px';
        el0.style.top=Math.max(8,Math.min(innerHeight-el0.offsetHeight-8,y-el0.offsetHeight))+'px';
    }
    notice(text) {
        const status=el('status');clearTimeout(this.noting);
        status.textContent=text;status.hidden=!text;
        if(text)this.noting=setTimeout(()=>{status.hidden=true},2050);
    }
    click(e){
        const a=this.a;
        if(!a.ready)return;
        if(e.target===this.modal){
            const r=this.modal.getBoundingClientRect();
            if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dismiss();
        }
        const b=e.target.closest('button');
        if(!b)return;
        this.tooltip('');
        const {section,key,do:op,view,choose,option,toggle,pin}=b.dataset;
        if(a.tour&&op!=='tour')a.endTour();
        if(view) {
            if(this.modal.open)this.dismiss();
            if(a.narrow&&this.panel&&!['measure','lap'].includes(this.panel))this.change('');
            a.camera(view);
        }else if(op==='horn'&&e.detail>0)return;
        else if(op)a.action(op);
        else if(pin)a.partAction(a.model.parts[+pin]);
        else if(section) {
            if(section==='hero'&&this.panel){this.change('');return}
            this.change(this.panel===section?'':section);
        }
        else if(toggle)a.toggle(toggle);
        else if(choose) {
            if(choose.startsWith('mot'))a.bench.motor.select(choose,option);
            else if(choose.startsWith('case'))a.bench.box.select(choose,option);
            else if(['brakeAxle','brakeSide','steerView','steerShield'].includes(choose))a.bench.choose(choose,option);
            else if(choose==='gearPage')a.gears.show(option);
            else if(choose==='shift')a.gears.engage(option);
            else if(choose==='Low_Range')a.gears.select('Low_Range',+option);
            else if(choose==='mirrorSide')a.mirrors.view(option);
            else if(choose==='mirrorMode')a.mirrors.setMode(option);
            else if(choose==='lapRate')a.lap.rate=+option;
            else if(choose==='windSide')a.winder.switchSide(option);
            else if(choose==='studyLevel')a.studyPart(a.study.id,option);
            else if(choose==='bodyPage'||choose==='drivePage'){
                this[choose]=option;this.renderPanel();
            }else if(choose==='partPage'){
                this.partPage=option;
                if(option==='slice')a.sectionPlane(1);
                else a.camera('parts');
                this.renderPanel();
            }else if(choose==='slice')a.sectionPlane(+option);
            else if(choose==='partsScale')a.explode({whole:0,groups:.68,all:1}[option]);
            else if(choose==='cut')a.cut(option);
            else if(choose==='lampSet'){
                for(const k of ['Hazards','Left','Right'])a.drive.set(k,0);
                if(option!=='off')a.drive.set(({all:'Hazards',left:'Left',right:'Right'})[option],1);
            }else a.drive.set(choose,choose==='wear'?+option/100:+option);
        }
        this.refresh();a.request();
    }
    input(e){
        const a=this.a,i=e.target;
        if(!a.ready||i.closest('#atlas')||i.id==='filmChapters'||i.id==='partQuery'||i.dataset.select==='filterGroup')return;
        const field=i.dataset.field,select=i.dataset.select;
        if(a.tour)a.endTour();
        if(field==='volume'){a.drive.audio.setLevel(+i.value);this.refresh();a.request();return}
        if(select==='motView'||field==='motAngle'){a.bench.motor.select(select||field,i.value);return}
        if(select==='caseView'){a.bench.box.select(select,i.value);return}
        if(select==='version'){a.setVersion(i.value);return}
        if(select==='brakeLayer'||select==='salonView'){a.bench.choose(select,i.value);return}
        if(a.bench.active&&field){a.bench.field(field,+i.value);return}
        if(field==='mirrorYaw'){a.mirrors.set(+i.value,a.mirrors.vertical);return}
        if(field==='mirrorTilt'){a.mirrors.set(a.mirrors.horizontal,+i.value);return}
        if(field==='lapFrame'){a.lap.seek(+i.value);return}
        if(select==='lapCamera'){if(i.value==='free'){if(a.lap.follow)a.lap.release();else {a.cam.name='focus';a.ui.refresh();a.request()}}else a.lap.view(i.value);return}
        if(select==='lockView'){a.locks.view(i.value);return}
        if(field&&a.locks.active&&/^(Latch|Door_R)/.test(field)){a.locks.set(field.slice(-1),+i.value/100);return}
        if(field){
            if(a.winder.active&&field.startsWith('Glass'))a.winder.loop=false;
            if(field==='explode'&&a.cam.name!=='parts')a.camera('parts');
            const value=+i.value/(field==='wear'||field==='explode'||field==='Cover'||field.startsWith('Glass')?100:1);
            if(field==='Cover'){
                if(!['hood','engine'].includes(a.cam.name))a.camera('hood');
                if(a.d.Drive)a.drive.stopVehicle();
                a.d.Cover=a.drive.live.Cover=value;
            }else a.drive.set(field,value);
            if(field==='Steer')a.drive.to.steerAuto=0;
        }
        if(select==='windLayer')a.winder.setStage(i.value);
        if(select==='gauge')a.tape.preset(i.value);
        if(select==='land'){a.place(+i.value);return}
        if(select==='quality')a.qualityChange(i.value);
        if(select==='material')a.drive.set(select,+i.value);
        if(select==='only')a.solo(i.value);
        this.refresh();a.request();
    }
}
