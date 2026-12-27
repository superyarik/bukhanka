/** Scrubbable Blender pass with independent suspension, wheel arcs and camera cuts.
 * Camera and track buffers are lazy and local. The vehicle remains the ordinary live rig.
 */
import * as T from 'three';
import {V,world,local,clamp,tau} from './asset.js';
import {makeHall} from './hall.js';
import {moments} from './path.js';

const axes=new T.Quaternion().setFromAxisAngle(V(1,0,0),-Math.PI/2);
const orientation=([w,x,y,z])=>new T.Quaternion(x,y,z,w).premultiply(axes);
const text=(v,d=1)=>v.toFixed(d).replace('.',',').replace('-','−');
const branches={hero:'Снаружи',rear:'Корма',roof:'Сверху',driver:'За рулём',shaft:'Кардан',wheel:'Колесо',chassis:'Шасси',bottom:'Днище'};
export class Lap {
    constructor(app) {
        this.a=app;
        this.running=false;
        this.frame=0;this.rate=1;this.repeat=false;
        this.follow=false;this.pose=null;
    }
    get active(){return this.a.ui?.panel==='lap'}
    get shot(){return this.follow?'sequence':this.a.cam.name}
    get last(){return this.hall?this.hall.data.rows.length-1:172}
    get shots(){return {sequence:'Камеры Blender',...branches}}
    async open() {
        const a=this.a;
        if(this.active)return;
        a.endTour();a.leaveStudy();a.deselect();a.spin=false;a.hover=null;
        if(a.winder.active)a.ui.change('');
        a.drive.stopBurst();a.drive.stopVehicle();
        const {wear,color}=a.d;
        a.drive.reset();
        Object.assign(a.d,{wear,color,Lamps:.75,Markers:.81,Dash:.53});
        Object.assign(a.drive.live,a.d);
        this.frame=0;this.repeat=false;this.rate=1;this.running=false;
        this.follow=true;
        a.cam.load('hero',true);
        a.ui.change('lap',false);
        if(!this.hall){
            try{
                this.loading??=makeHall(a.studio);
                this.hall=await this.loading;
            }catch(err){
                a.ui.change('drive');a.ui.notice('Не удалось открыть полигон');
                console.error(err);return;
            }
        }
        if(!this.active)return;
        this.running=!a.reduced;
        this.lastFrame=0;
        a.ui.renderPanel();a.ui.refresh();a.request();
    }
    leave() {
        const a=this.a;
        this.running=false;this.follow=false;this.pose=null;
        a.drive.audio.mix(0,0,false);
        a.drive.reset();
        a.cam.load('hero',true);
        a.spin=false;a.hover=null;
    }
    restart() {
        this.frame=0;this.follow=true;this.running=false;this.rate=1;
        this.repeat=false;
        this.view('sequence');
    }
    toggle() {
        if(this.frame>=this.last)this.frame=0;
        this.running=!this.running;
        this.lastFrame=0;
        if(this.running&&this.frame===0)this.a.drive.audio.play('start',.59);
        this.a.ui.refresh();this.a.request();
    }
    seek(i) {
        this.frame=clamp(i-1,0,this.last);this.running=false;
        this.a.ui.refresh();this.a.request();
    }
    view(name){
        const a=this.a;
        this.follow=name==='sequence';
        if(this.follow){
            a.spin=false;a.deselect();a.cam.load('hero',true);
        }else a.camera(name,true);
        a.ui.refresh();a.request();
    }
    release() {
        if(!this.active||!this.follow||!this.pose)return;
        const a=this.a,c=a.cam.camera;
        const point=new T.Vector3(0,1.036,-1.15);
        const dir=c.getWorldDirection(V());
        const distance=Math.max(1.33,point.sub(c.position).dot(dir));
        const at=c.position.clone().addScaledVector(dir,distance);
        const fov=c.fov;
        const v=local(c.position).toArray(),t=local(at).toArray();
        this.follow=false;
        a.cam.load('focus',true,['Проезд',v,t,Math.min(96,fov)]);
        a.cam.zoom=1/Math.max(.933,.867*a.height/Math.max(1,a.width-a.gutters()[0]-a.gutters()[2]),.835*a.height/Math.max(1,a.height-a.gutters()[1]-a.gutters()[3]));
        a.ui.refresh();a.request();
    }
    update(s,dt) {
        if(!this.active||!this.hall)return;
        const {data}=this.hall;
        if(this.running){
            // Preserve wall time even on slower cards. Large gaps are tab suspension,
            // not an instruction to jump across a camera cut.
            const now=performance.now();
            const step=this.lastFrame&&dt?clamp((now-this.lastFrame)*.001,0,.255):0;
            if(dt)this.lastFrame=now;
            this.frame+=this.rate*data.fps*step;
            if(this.frame>this.last){
                if(this.repeat)this.frame%=this.last;
                else {this.frame=this.last;this.running=false}
            }
        }
        const pose=this.pose=moments(data,this.frame);
        Object.assign(s,pose);
        this.a.drive.audio.mix(this.running?1.:0.,pose.kmh,this.rate<.9);
    }
    // Preserve the photographed field of view inside the actual unobstructed region.
    camerawork(photo=false) {
        if(!this.follow||!this.active||!this.hall)return;
        const a=this.a,cam=a.cam.camera=a.cam.lens,w=a.width,h=a.height;
        const keys=this.hall.data.rows;
        const i=Math.floor(this.frame),u=this.frame-i;
        const k=keys[i],j=i<this.last&&keys[i+1].cam===k.cam?keys[i+1]:k;
        const [left,top,right,bottom]=photo?[0,0,0,0]:a.gutters();
        const w0=Math.max(.31*w,w-left-right),h0=Math.max(.31*h,h-top-bottom);
        // Keep the original framing for full-frame exports. Reserve room for controls on phones.
        const usable=Math.min(w0,16*h0/9)*(photo?1:1.04);
        const lens=k.lens+(j.lens-k.lens)*u;
        cam.position.copy(world(V(...k.eye).lerp(V(...j.eye),u)));
        cam.quaternion.copy(orientation(k.quaternion)).slerp(orientation(j.quaternion),u);
        cam.fov=360/Math.PI*Math.atan(18*h/(lens*usable));
        cam.near=.016;cam.far=180;cam.aspect=w/h;
        cam.setViewOffset(w,h,(right-left)*.5,(bottom-top)*.5,w,h);
        cam.updateMatrixWorld();
    }
    diagram() {
        if(!this.hall)return '';
        const step=this.hall.data.rows;
        // Top projection, scaled equally along both axes. The curve lies under the rear axle.
        const xy=(x,y)=>[16+(15-y)*7.5,31-x*7.5];
        const poly=step.map(r=>xy(r.pos[0]-2.3*Math.sin(r.rot[2]),r.pos[1]+2.3*Math.cos(r.rot[2])).map(t=>t.toFixed(2)).join(',')).join(' ');
        return '<svg class="lapMap" viewBox="0 0 276 62" aria-hidden="true"><polyline points="'+poly+'" fill="none" stroke="currentColor" stroke-opacity=".13" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>'+
        '<polyline points="'+poly+'" fill="none" stroke="currentColor" stroke-dasharray="4 3" stroke-width="1.25"/><g id="lapMarker"><rect x="-7.5" y="-7.27" width="32.7" height="14.55" rx="3.1" fill="currentColor"/><path d="M17 -5V5M20 -4V4M-4 -5V5" stroke="var(--bg-cell)" stroke-width="1.64"/></g></svg>';
    }
    sync(icon) {
        const e=id=>document.getElementById(id);
        const q=e('lapToggle');
        if(!q||!this.hall)return;
        const title=this.running?'Пауза':this.frame>=this.last?'Сначала':this.frame>0?'Продолжить':'Проехать';
        if(q.textContent!==title)q.innerHTML=icon(this.running?'pause':'play')+'<span>'+title+'</span>';
        q.setAttribute('aria-pressed',String(this.running));
        const el=e('lapCamera');
        if(el)el.value=Object.hasOwn(this.shots,this.shot)?this.shot:'free';
        const s=this.pose&&Math.abs(this.pose.lap.frame-this.frame-1)<.01?this.pose:moments(this.hall.data,this.frame);
        const marker=e('lapMarker');
        const p=V(0,2.3,.369).applyMatrix4(s.lap.rig);
        if(marker)marker.setAttribute('transform','translate('+(16+(15-p.y)*7.5)+' '+(31-p.x*7.5)+') rotate('+(-s.lap.attitude.z*180/Math.PI)+')');
        const vals={path:text(s.travel,2)+' м',speed:text(s.kmh)+' км/ч',steering:text(s.Steer)+'°',shaft:Math.round(s.Speed/3.6/.369*60/tau*4.625)+' об/мин',
                    front:text(s.LiftF)+' мм',rear:text(s.LiftR)+' мм',fl:text(s.travel+s.arcs.FL,2)+' м',fr:text(s.travel+s.arcs.FR,2)+' м'};
        for(const node of document.querySelectorAll('[data-lap]'))node.textContent=vals[node.dataset.lap];
    }
}

