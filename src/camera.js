import * as T from 'three';
import {V,world,local,clamp,tau,ease,lerp} from './asset.js';
// Direct links to the glazing and the blind rear pressing. The gallery keeps
// its existing contact sheets. The same close-ups work on all five variants.
const bodyDetails={
    ventR:['Правая форточка',[-2.086,-.291,1.679],[-.835,-.208,1.661],25.5],
    ventL:['Левая форточка',[2.086,-.291,1.679],[.835,-.208,1.661],25.5],
    rearCornerR:['Правая задняя стойка',[-2.065,3.717,1.603],[-.835,2.852,1.628],24.9],
    rearCornerL:['Левая задняя стойка',[2.065,3.717,1.603],[.835,2.852,1.628],24.9]
};
export const kitViews={
    mintBadge:['Знак «1958»',[1.230,.513,1.323],[.931,.608,1.254],29],
    badge:['Знак «65 лет»',[1.276,.506,1.255],[.933,.608,1.214],25],
    ledge:['Дверь изнутри',[.235,.227,1.535],[.855,-.12,1.235],51,true],
    winch:['Лебёдка',[.54,-1.84,.951],[.025,-1.053,.759],30],
    protection:['Защита тяг',[.548,-1.90,.052],[.026,-.553,.354],30],
    basket:['Багажник',[3.21,5.93,6.83],[0,1.50,1.89],31],
    stitch:['Обивка',[-.274,1.521,1.308],[.015,1.974,1.036],31,true],
    carrier:['Лестница и калитка',[.67,7.352,1.545],[0,3.175,1.219],37]
};
export const views={
    ...kitViews,...bodyDetails,
    hero:['Снаружи',[-5.65,-4.78,2.77],[0,1.14,.91],26],
    front:['Спереди',[0,-7.347,1.038],[0,1.094,1.038],21],
    rear:['Сзади',[4.917,7.605,2.684],[0,1.182,.923],26.5],
    left:['Левый борт',[8.019,1.176,1.013],[0,1.176,1.013],23],
    right:['Правый борт',[-8.019,1.176,1.013],[0,1.176,1.013],23],
    wheel:['Колесо',[-2.028,-.799,.584],[-.764,0,.393],42],
    headlight:['Фара',[-1.16,-1.774,1.215],[-.531,-.906,1.017],27],
    marker:['Подфарник',[-1.064,-1.112,.851],[-.655,-.887,.799],30],
    pillar:['Передняя стойка',[1.251,-1.192,1.389],[.851,-.699,1.293],27],
    repeater:['Повторитель',[1.38,.543,1.910],[.825,.405,1.849],26],
    sill:['Задняя кромка',[1.743,3.084,.417],[.874,2.908,.565],28],
    cab:['Кабина',[.4,.221,1.68],[.075,-.967,1.113],69,true],
    driver:['За рулём',[.47,.167,1.688],[.402,-2.047,1.472],54,true],
    dash:['Приборы',[.051,.095,1.46],[-.105,-.507,1.193],27,true],
    radio:['Радио',[.112,-.127,1.277],[.195,-.497,1.168],31,true],
    cabin:['Салон',[.145,.628,1.617],[-.031,2.598,1.203],68,true],
    door:['Вход в салон',[-1.815,1.42,1.416],[.164,1.352,1.188],61,true],
    hood:['Капот',[-.129,.649,1.473],[-.016,-.035,1.334],63,true],
    tunnel:['Туннель КПП',[-.057,1.369,.863],[-.008,.686,.682],44,true],
    engine:['Двигатель',[-.142,.403,1.728],[-.001,.005,.947],49,true],
    levers:['Рычаги раздатки',[-.592,-.194,1.368],[-.190,-.409,1.002],38,true],
    shifter:['Рычаг КПП',[.063,-.102,1.429],[.254,-.381,1.092],43,true],
    shield:['Щиток двигателя',[.064,-.243,-.956],[-.025,-.544,.394],33],
    belts:['Привод снизу',[-.032,-.374,.350],[-.03,-.386,.542],52,true],
    roof:['Крыша',[0.,1.175,9.534],[.0,1.175,1.04],23],
    bottom:['Днище',[0.,1.179,-7.546],[0,1.179,.483],25.3],
    chassis:['Шасси',[-5.58,-4.66,2.66],[0,.918,.405],25.6],
    shaft:['Кардан',[.346,1.34,.075],[0,1.818,.34],58,true],
    axles:['Передний мост',[-1.16,-1.923,-.531],[.031,.163,.319],35],
    fuelR:['Правый бак',[-1.754,.211,1.063],[-.903,.623,.843],29],
    fuelL:['Левый бак',[1.654,1.53,1.021],[.896,1.156,.835],29],
    parts:['Разборка',[-6.32,-5.41,3.98],[0,1.178,.998],26]
};
const sph=new T.Spherical(),Y=V(0,1,0),xAxis=V(),yAxis=V();
const temp=V(),center=V();
export class CameraRig {
    constructor(app) {
        this.app=app;
        this.camera=this.lens=new T.PerspectiveCamera(26,1,.005,128);
        this.plan=new T.OrthographicCamera(-1,1,1,-1,.005,128);
        this.look=V();
        this.offset=V();
        this.slide=V();
        this.flying=null;
        this.auto=false;
        this.name='';
        this.load('hero',true);
    }
    load(key,instant=false,custom) {
        const view=custom||views[key]||views.hero;
        const eye=world(V(...view[1])),at=world(V(...view[2]));
        if(!instant&&!this.app.reduced&&this.name){
            const camera=this.camera;
            this.flying={t:0,eye:camera.position.clone(),q:camera.quaternion.clone(),angle:camera.fov||this.fov};
        }else this.flying=null;
        this.name=key;this.interior=!!view[4];
        this.look.copy(this.interior?eye:at);
        this.fov=view[3];
        this.zoom=1;
        this.offset.subVectors(eye,at);
        sph.setFromVector3(this.offset);
        this.distance=sph.radius;this.az=sph.theta;this.pitch=sph.phi;
        if(['roof','bottom'].includes(key)){
            this.az=this.app.width>this.app.height?-Math.PI*.5:key==='roof'?Math.PI:0;this.pitch=key==='roof'?1.e-7:Math.PI-1.e-7;
        }
        this.slide.set(0,0,0);
    }
    rotate(dx,dy) {
        const speed=this.interior?Math.min(1,this.fov*this.zoom/67)*.00365:.0061;
        this.az-=dx*speed;
        this.pitch=clamp(this.pitch-dy*speed,.009,Math.PI-.009);
        this.flying=null;
    }
    dolly(by) {
        this.zoom=clamp(this.zoom*by,this.interior?.148:.016,this.interior?98/this.fov:3.88);
        this.flying=null;
    }
    pan(dx,dy) {
        if(this.interior){this.rotate(dx,dy);return}
        const k=this.gateHeight/Math.max(1,this.app.height);
        this.slide.addScaledVector(temp.setFromMatrixColumn(this.camera.matrixWorld,0),-dx*k);
        this.slide.addScaledVector(temp.setFromMatrixColumn(this.camera.matrixWorld,1),dy*k);
        this.slide.clampLength(0,19);
        this.flying=null;
    }
    focus(point,part){
        const back=this.camera.getWorldDirection(V()).negate();
        const r=clamp(.346+part.radius*1.35,.27,2.3);
        const eye=point.clone().addScaledVector(back,r);
        this.load('focus',false,['Деталь',local(eye).toArray(),local(point).toArray(),34]);
    }
    eyeDistance(){return this.distance*this.zoom}
    /** Exact gate including doors and each separated carrier, in the camera basis. */
    fit(dir,origin,fw,fh){
        const id=this.app.model;
        xAxis.crossVectors(Y,dir).normalize();
        yAxis.crossVectors(dir,xAxis).normalize();
        const dx=local(xAxis),dy=local(yAxis),dz=local(dir),at=local(origin);
        let z=this.app.study?.0008:.05;
        const d=V(),b=V();
        for(const p of id.parts){
            if(!p.visible)continue;
            const parts=p.matrix.elements;
            const e=b.subVectors(p.box.max,p.box.min).multiplyScalar(.5);
            d.copy(p.center).applyMatrix4(p.matrix).sub(at);
            const extent=k=>Math.abs(k.x*parts[0]+k.y*parts[1]+k.z*parts[2])*e.x+Math.abs(k.x*parts[4]+k.y*parts[5]+k.z*parts[6])*e.y+Math.abs(k.x*parts[8]+k.y*parts[9]+k.z*parts[10])*e.z;
            z=Math.max(z,d.dot(dz)+Math.max((Math.abs(d.dot(dx))+extent(dx))*fw,(Math.abs(d.dot(dy))+extent(dy))*fh)+extent(dz)*.55);
        }
        return z;
    }
    outsideFit(dir,origin,fw,fh,plan){
        xAxis.crossVectors(Y,dir).normalize();
        yAxis.crossVectors(dir,xAxis).normalize();
        const point=V(),dx=local(xAxis),dy=local(yAxis),dz=local(dir),at=local(origin);
        let z=this.app.study?.0008:.05;
        for(const {part,points} of this.app.model.support) {
            if(!part.visible)continue;
            for(let i=0;i<points.length;i+=3){
                point.fromArray(points,i).applyMatrix4(part.matrix).sub(at);
                const depth=plan?0:point.dot(dz);
                z=Math.max(z,depth+Math.max(Math.abs(point.dot(dx))*fw,Math.abs(point.dot(dy))*fh));
            }
        }
        return z;
    }
    update(dt,s,whole=false) {
        const {height:h,width:w,model}=this.app;
        const scene=this.name;
        const plan=['roof','bottom'].includes(scene)||((!s.land||s.slice)&&['left','right','front'].includes(scene));
        const cam=this.camera=plan?this.plan:this.lens;
        const [left,top,right,bottom]=whole?[0,0,0,0]:this.app.gutters();
        const bench=s.only==='salon'||s.only==='brakes'||s.only==='transfer'||s.only==='motor';
        const cw=Math.max(w*.323,w-left-right),ch=Math.max(bench?83:h*.31,h-top-bottom);
        if(s.only==='salon'&&this.pitch<.001)this.az=cw>ch?Math.PI*.5:Math.PI;
        const offsetX=(left-right)*.5-(!whole&&!this.app.narrow&&scene==='hero'?Math.min(w*.0213,30):0),offsetY=(top-bottom)*.5;
        const dir=V().setFromSpherical(sph.set(1,this.pitch,this.az));
        const eye=V(),at=V();
        let fov=this.fov;let span=0;
        const cabin=this.interior;
        if(cabin){
            fov=clamp(this.fov*this.zoom*Math.max(1,Math.min(1.38,h/w)),10,103);
            if(scene==='mirror')fov=clamp(this.app.mirrors.fov(h,cw,ch)*this.zoom,3,111);
            eye.copy(this.look);
            at.copy(eye).addScaledVector(dir,-this.distance);
        }else {
            let factor=Math.max(.768,1.196*h/cw,.729*h/ch);
            if(scene==='front')factor=Math.max(.891,.813*h/cw,.754*h/ch);
            if(Object.hasOwn(bodyDetails,scene)||Object.hasOwn(kitViews,scene)||['wheel','headlight','marker','pillar','repeater','sill','fuelR','fuelL','axles','focus','shield'].includes(scene))factor=Math.max(.933,.867*h/cw,.835*h/ch);
            // The broad wings extend 80 mm either side of the centre, with the left tip nearer the lens.
            if(scene==='mintBadge')factor=Math.max(factor,1.08*h/cw);
            // Keep the entire front door hinge inside the portrait crop.
            if(scene==='pillar')factor=Math.max(factor,1.102*h/cw);
            if(!whole&&scene==='hero'&&!this.app.narrow)factor*=1.078;
            let d=this.distance*factor;
            at.copy(this.look);
            if(scene==='pillar'&&cw<ch)at.addScaledVector(V(.78,0,-.63),.045*(1-cw/ch));
            if(model.isCombi&&['hero','front','rear','left','right'].includes(scene))at.y+=.12;
            if((s.only||s.explode>0||scene==='parts')&&scene!=='focus'){
                const box=model.bounds.getCenter(center);
                at.copy(world(box));
                const denom=1.062*h/Math.tan(fov*Math.PI/360);
                const fitted=this.fit(dir,at,denom/cw,denom/ch);
                d=s.only?fitted:Math.max(d,fitted);
            }
            if(['hero','front','rear','left','right','bottom','roof'].includes(scene)&&!s.only&&!s.explode){
                const m=h/Math.tan(fov*Math.PI/360);
                const fit=this.outsideFit(dir,at,m*1.092/cw,m*1.073/ch,plan);
                if(plan)d=fit;else d=Math.max(d,fit);
            }
            if(bench){
                if(s.only==='salon'&&this.pitch<.001){
                    at.copy(world(V(-.2,1.38,1.09)));
                    const size=cw>ch?Math.max(4.73/cw,2.38/ch):Math.max(2.38/cw,4.73/ch);
                    d=size*h*.5/Math.tan(fov*Math.PI/360);
                }else if(s.only==='transfer'||s.only==='motor'){
                    const dia=s.only==='motor'?s.motorStudy.diameter:s.caseStudy.diameter;
                    d=dia*h/Math.min(cw,ch)*.5/Math.tan(fov*Math.PI/360);
                }else if(s.only==='brakes'){
                    if(s.layer==='pistons')at.copy(world(V(s.corner==='FL'?.664:-.664,.117,.367)));
                    const dia=({disc:.34,pistons:.21,wheel:.837,open:.416,back:.41,drum:.361})[s.layer];
                    d=dia*h/Math.min(cw,ch)*.5/Math.tan(fov*Math.PI/360);
                }
            }
            if(scene==='mirror-ext'&&this.app.mirrors.mode==='front'){
                const scale=Math.min((cw-18)/2.30,Math.max(98,ch-(ch>=168?48:10))/2.18);
                d=.5*h/Math.tan(fov*Math.PI/360)/Math.max(36,scale);
                at.y=1.031+(ch>=168?15:0)/scale;
            }
            at.add(this.slide);
            span=2*d*this.zoom*Math.tan(fov*Math.PI/360);
            eye.copy(at).addScaledVector(dir,plan?14:d*this.zoom);
            cam.near=s.single!=null?clamp(.05*eye.distanceTo(at),.00003,.007):clamp(eye.distanceTo(at)-3.588,.007,.41);
            if(s.explode||s.only)cam.near=bench?.001:.066;
            // Keep the 0.1 mm graphite coating distinct from the machined skirt
            // also on displays with a 16-bit depth buffer.
            if(s.motorStudy)cam.near=clamp(eye.distanceTo(at)*.14,.001,.278);
        }
        if(cabin)cam.near=.005;
        cam.position.copy(eye);cam.lookAt(at);
        if(this.flying) {
            const a=this.flying;
            a.t+=dt;
            const k=ease(a.t/.38);
            cam.position.lerp(a.eye,1-k);
            cam.quaternion.slerp(a.q,1-k);
            fov=lerp(a.angle,fov,k);
            cam.near=s.single!=null?.00003:.006;
            if(k===1)this.flying=null;
        }
        cam.far=s.motorStudy?Math.max(1.43,eye.distanceTo(at)+1.2):s.land?480:128;
        cam.aspect=w/h;
        this.gateHeight=span||2*this.distance*Math.tan(fov*Math.PI/360);
        if(plan){
            const r=span/2;
            cam.top=r;cam.bottom=-r;cam.left=-r*w/h;cam.right=r*w/h;
        }else cam.fov=fov;
        const stretch=whole?0:cabin&&scene!=='mirror'?.3:1;
        cam.setViewOffset(w,h,-offsetX*stretch,-offsetY*stretch,w,h);
        cam.updateMatrixWorld();
    }
}
