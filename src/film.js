/** The movie and the model use a single editorial clock. The video itself stays
 * separate, so the complete 3D viewer can still be saved as one offline HTML file. */
import source from './chapters.json';
import {prepareFilm} from './seek.js';
const edit={chapters:source.chapters.map(({frame,title})=>[frame/source.fps,title])};
const src='Bukhanka.mp4?v=a4c0ed2b54d8';
const tc=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
export function playerHTML(icon) {
    const chapters=edit.chapters.map(([t,title])=>'<option value="'+t+'">'+tc(t)+'　'+title+'</option>').join('');
    return '<video id="filmPlayer" src="'+src+'" aria-label="Буханка. VFX breakdown" controls autoplay playsinline preload="metadata"></video>'+
        '<div id="filmBar"><label class="filmChapters">'+icon('layer')+'<select aria-label="Главы фильма" id="filmChapters">'+chapters+'</select></label>'+
        '<button class="main-action" id="fromFilm">'+icon('parts')+'Открыть в 3D</button>'+
        '<a href="'+src+'" download aria-label="Скачать фильм в Full HD">'+icon('download')+'<span>Скачать HD</span></a></div>';
}
const at=(t,cues)=>cues.reduce((a,[start,shot])=>start<=t?shot:a,null);
const run=(view,land,speed,dark=false,extra={})=>({view,land,speed,dark,driving:true,extra});
export function preset(t) {
    // All coordinates are editorial times in seconds. Sets are lightweight real-time
    // alternatives to the film's Cycles locations. The film never supplies 3D geometry.
    const wire={panel:'paint',extra:{material:4}};
    const lamp={view:'headlight',panel:'light',dark:true,extra:{Lamps:1,Markers:1}};
    const shaft={...run('shaft',0,17,false,{slow:1,Lift:1}),panel:'drive',tech:true};
    const gate={panel:'body',extra:{Door_FL:1,Door_FR:1,Door_Side:1,Door_RL:1,Door_RR:1}};
    const drive={...run('chassis',0,16,false,{slow:1,steerAuto:1,Lift:1}),panel:'drive',tech:true};
    const tour=land=>({...run('hero',land,33),spin:true});
    const glass={view:'dash',panel:'light',dark:true,extra:{Dash:1,Markers:1,Left:1}};
    const aging=wear=>({view:'fuelR',panel:'paint',extra:{wear}});
    return at(t+.0005,[
        [0,{view:'wheel'}],[2.5,{view:'front'}],[4,wire],[6,lamp],[8,{}],
        [10,{view:'chassis'}],[10.5,{view:'wheel'}],[11,{panel:'body'}],[11.75,{view:'roof'}],
        [12,lamp],[12.5,{view:'driver'}],[12.75,{view:'front'}],
        [13,drive],[13.25,{view:'cab'}],[13.5,{view:'cabin'}],[13.75,{panel:'paint'}],[14,{}],
        [14.5,gate],[14.75,{view:'cabin'}],[15,{view:'engine',extra:{Motor:1}}],
        [15.5,{panel:'paint'}],[15.75,drive],[16,{view:'chassis'}],[16.25,{view:'front'}],[16.5,lamp],
        [17,{}],[17.25,glass],[17.5,aging(1)],[18,shaft],[18.5,drive],[19,{}],
        [19.5,{study:'winder'}],[20,{view:'rear',panel:'light',extra:{Markers:1}}],[20.5,{study:'locks'}],
        [21,{view:'belts',panel:'body',extra:{Shield:1,Motor:1}}],
        [21.5,{view:'levers'}],[21.75,{view:'hood',panel:'body',extra:{Cover:1}}],
        [22,{inspect:['brakes','gap']}],[22.5,{inspect:['salon','rear']}],
        [23,{inspect:['brakes','open']}],[23.5,{inspect:['transfer','R']}],
        [24,{slice:1,panel:'parts'}],[28,wire],[28+16/24,{panel:'paint',extra:{material:1}}],
        [28+32/24,{panel:'paint',extra:{material:3}}],[30,{panel:'paint',extra:{material:2}}],
        [30+16/24,{view:'parts',panel:'parts',amount:.68}],[31+8/24,{panel:'paint'}],
        [32,aging(0)],[32+16/24,aging(.5)],[32+32/24,aging(1)],[34,wire],[36,drive],
        [38,shaft],[39,{inspect:['transfer','T']}],[40,gate],[44,{view:'parts',panel:'parts',amount:1}],
        [1418/24,{view:'parts',panel:'parts',amount:1,returning:true}],
        [69,{...glass,view:'radio'}],[70,{view:'rear',panel:'light',extra:{Markers:1,Brake:1}}],
        [73.5,lamp],[75,{view:'rear',extra:{Markers:1,Motor:1}}],[75.75,glass],
        [76.75,run('rear',2,45,true)],[79.25,run('driver',2,44,true)],
        [81.5,run('rear',2,43,true)],[83,run('hero',1,59)],[85.5,run('hero',1,24,false,{Lift:1})],
        [89,tour(1)],[91,tour(2)],[93,{...tour(2),dark:true}],[95,tour(3)],
        [97,run('driver',3,29,false,{Sweep:1})],[98.75,run('rear',3,31)],[101,run('hero',3,30,false,{Lamps:1})],
        [105,run('driver',4,17,false,{Sweep:1})],[105+40/24,run('headlight',4,16,false,{Lamps:1})],
        [105+80/24,shaft],[112,run('hero',4,26)],[112+64/24,run('wheel',4,24,false,{slow:1})],
        [117,{land:1,view:'hero',extra:{Lamps:1,Markers:1}}],[121,{}]
    ]);
}
export function enterShot(a,seconds) {
    const p=preset(seconds);
    a.ui.dismiss();
    a.endTour();a.leaveStudy();a.deselect();
    const paint=a.d.color;
    a.drive.reset();
    a.sceneSet=false;
    a.spin=false;a.hover=null;
    a.ui.partPage=p.slice?'slice':'spread';
    a.ui.bodyPage='doors';a.ui.drivePage=p.tech?'tech':'run';
    a.ui.showOverview();
    a.camera(p.view||'hero',true);
    if(p.dark!==undefined)a.setTheme(p.dark);
    if(p.land)a.drive.set('land',p.land);
    if(p.speed)a.d.speed=p.speed;
    if(p.driving)a.drive.set('Drive',1);
    if(p.land===4&&p.driving){
        // The 3D viewer opens mid-ford, including the wet tyre tracks and
        // dirt that have already accumulated during the movie shot.
        Object.assign(a.drive.clocks,{kmh:p.speed,road:17.44,mire:.91,t:2});
    }
    a.d.color=paint;
    Object.assign(a.d,p.extra||{});
    if(p.slice){a.d.depth=45;a.sectionPlane(p.slice)}
    if(p.amount){
        if(p.returning){
            a.d.explode=a.drive.live.explode=1;
            if(!a.reduced)a.drive.spread(0,4.2);
        }else a.drive.spread(p.amount,3.8);
    }
    a.spin=!!p.spin&&!a.reduced;
    if(p.panel)a.ui.change(p.panel,false);
    if(p.inspect)a.bench.open(...p.inspect);
    if(p.study==='winder'){
        a.winder.open('L');
        a.d.GlassL=a.drive.live.GlassL=.347;
    }else if(p.study==='locks'){
        a.locks.open();a.locks.view('inside',true);
        a.d.LatchR=a.drive.live.LatchR=.652;
    }
    a.ui.refresh();a.request();
    document.getElementById('car').focus({preventScroll:true});
}
export function attachFilm(ui,body){
    const player=body.querySelector('video');
    const select=body.querySelector('#filmChapters');
    const action=body.querySelector('#fromFilm');
    const clean=prepareFilm(player,message=>{
        body.querySelector('#filmHelp')?.remove();
        if(!message)return;
        const hint=document.createElement('p');
        hint.id='filmHelp';hint.setAttribute('role','status');hint.textContent=message;body.append(hint);
    });
    ui.closeFilm=()=>{
        if(player.readyState&&!player.seeking)ui.filmTime=player.ended?0:player.currentTime;
        player.pause();clean();ui.closeFilm=null;
    };
    const update=()=>{
        if(!player.isConnected||player.readyState===0||player.seeking)return;
        const cur=player.currentTime;
        const i=at(cur+.0005,edit.chapters.map(([t])=>[t,t]));
        if(select.value!==String(i))select.value=String(i);
        ui.filmTime=player.ended?0:cur;
    };
    const seek=t=>{
        if(player.readyState<1){ui.pendingFilm=t;return}
        player.currentTime=Math.max(0,Math.min(player.duration-.04,t));
    };
    select.addEventListener('change',()=>seek(+select.value));
    action.addEventListener('click',e=>{
        e.stopPropagation();
        const t=player.currentTime||ui.pendingFilm||0;
        ui.filmTime=player.ended?0:t;
        enterShot(ui.a,t);
    });
    player.addEventListener('loadedmetadata',()=>{
        const t=ui.pendingFilm??ui.filmTime;
        ui.pendingFilm=null;
        if(t&&t<player.duration-.2)seek(t);
        update();
    },{once:true});
    for(const ev of ['timeupdate','seeked','ended','pause'])player.addEventListener(ev,update);
    player.addEventListener('error',()=>{
        if(!player.isConnected)return;
        body.innerHTML='<p>Не удалось загрузить фильм. Проверьте соединение и откройте его снова.</p>';
    });
}
