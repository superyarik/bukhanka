/** A mirror is an off-axis camera behind the plane of the actual glass.
 * No baked sky, rear video or second copy of the vehicle is used for this pass.
 * The model pose and the live environment are shared with the main viewport.
 */
import * as T from 'three';
import {V,world,clamp,mat} from './asset.js';
import {rim} from './mirror-width.js';

const eye=V(.47,.167,1.688);
const up=V(0,0,1);
const rad=Math.PI/180;


function rot(x,y,z){return mat().makeRotationFromEuler(new T.Euler(x,y,z,'ZYX'))}
function axes(n) {
    const x=V().crossVectors(n,up).normalize();
    return [x,n,V().crossVectors(x,n).normalize()];
}
function aim(id) {
    if(id==='C')return {
        pivot:V(0,-.381,1.776),surface:V(.003,-.361,1.776),basis:rot(.1,0,-.15),
        names:['Зеркало салона','Стекло зеркала'],width:.221,height:.068,round:.0034,
        goal:V(.038,3.151,1.644),relief:.00421,optic:15
    };
    const s=id==='L'?1:-1,e=s===1?'.001':'';
    const pivot=V(s*1.038,-.446,1.55);
    return {
        pivot:V(s*1.038,-.446,1.434),surface:pivot.clone(),basis:rot(.06,s*.03,s*.327),
        names:['Зеркало'+e,'Кант зеркала'+e,'Отражающая вставка'+e],
        width:.131,height:.239,round:.04,goal:V(1.065*s,4.73,1.327),relief:.0302,optic:s>0?24:14
    };
}
function pane(w,h,r) {
    const path=new T.Shape(),x=.5*w,y=.5*h;
    path.moveTo(-x+r,-y);
    path.lineTo(x-r,-y);path.absarc(x-r,-y+r,r,-Math.PI/2,0);
    path.lineTo(x,y-r);path.absarc(x-r,y-r,r,0,Math.PI/2);
    path.lineTo(-x+r,y);path.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);
    path.lineTo(-x,-y+r);path.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5);
    path.closePath();
    const geometry=new T.ShapeGeometry(path,6);
    const {position,uv}=geometry.attributes;
    for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getX(i)/w,.5+position.getY(i)/h);
    return geometry;
}
class Glass{
    constructor(id,model,scene,small,high){
        this.id=id;this.spec=aim(id);
        const {pivot,goal,surface,relief,basis,names,width:w,height:h,round}=this.spec;
        const map=new Map(model.parts.map(p=>[p.fullName,p]));
        this.parts=names.map(n=>map.get(n));
        if(this.parts.some(p=>!p))throw new Error('Missing mirror '+id);
        this.glass=this.parts.at(-1);
        // Neutral angle bisects the rays to the driver and a point behind the car.
        // Recompute the pane position about the mounting point.
        this.source=surface.clone().addScaledVector(V().setFromMatrixColumn(basis,1),relief);
        this.center=this.source.clone();
        // The driver leans towards the centre aisle to see through the right-hand quarter glass.
        // The posts pivot inside their mounting pads. The heads swivel about the lower stud.
        this.viewpoint=id==='R'?V(.291,.304,1.69):id==='L'?V(.49,.182,1.69):eye.clone();
        this.mount=pivot.clone();
        this.arms=[];
        if(id!=='C'){
            this.sign=id==='R'?-1:1;
            this.base=V(.896*this.sign,-.453,1.443);
            this.swing=id==='L'?26.67911995725736:31.77790658266775;
            this.arm=mat();
            this.arms=['Дуга зеркала','Ось зеркала'].map(name=>map.get(name+(id==='L'?'.001':'')));
            // The compact mobile index omits some vertices that define the outside dimension.
            this.outer=rim[id].map(p=>V(...p));
            this.pivotArm(0);
        }
        const inverse=basis.clone().invert();
        let normal;
        for(let z=0;z<6;z++){
            normal=this.viewpoint.clone().sub(this.center).normalize().add(goal.clone().sub(this.center).normalize()).normalize();
            const r=mat().makeBasis(...axes(normal)).multiply(inverse);
            this.center.copy(this.source).sub(pivot).applyMatrix4(r).add(this.mount);
        }
        this.yaw=Math.atan2(-normal.x,normal.y);
        this.tilt=Math.asin(normal.z);
        this.calibration=V();
        this.size=[w,h];
        this.inverse=inverse;
        this.set(0,0);

        this.camera=new T.PerspectiveCamera();
        this.camera.name='Отражение • '+this.glass.fullName;
        const span=small?400:720;
        const large=Math.max(w,h);
        this.quality=[Math.round(span*w/large),Math.round(span*h/large)];
        this.format=high?T.HalfFloatType:T.UnsignedByteType;
        const plane=this.mesh=new T.Mesh(pane(w,h,round),new T.MeshBasicMaterial({
            side:T.DoubleSide,color:new T.Color(.844,.888,.895),depthWrite:true,polygonOffset:true,
            polygonOffsetFactor:-.5,polygonOffsetUnits:-1
        }));
        plane.matrixAutoUpdate=false;
        plane.frustumCulled=false;plane.visible=false;plane.name='Стекло • '+id;
        scene.add(plane);
        this.bounds=new T.Sphere(V(),.5*Math.hypot(w,h));
        this.test={visible:false,renders:0};
    }
    pivotArm(extra){
        const h=this.base;
        this.arm.makeRotationZ(this.sign*(this.swing-extra)*rad);
        this.arm.setPosition(h.clone().sub(h.clone().applyMatrix4(this.arm)));
        this.mount.copy(this.spec.pivot).applyMatrix4(this.arm);
    }
    set(h,v) {
        this.calibration.set(h,v,0);
        // Beyond the first five degrees the second joint swings forward as well.
        // This leaves room for the entire sweep of the opening quarter glass.
        if(this.arm)this.pivotArm(1.5*Math.max(0,-v-5)+.75*Math.max(0,Math.abs(h)-5));
        const a=this.yaw+h*rad,b=this.tilt+v*rad;
        const n=V(-Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));
        const R=mat().makeBasis(...axes(n)).multiply(this.inverse);
        const p=this.spec.pivot;
        this.delta=R.setPosition(this.mount.clone().sub(p.clone().applyMatrix4(R)));
        this.center.copy(this.source).applyMatrix4(this.delta);
        if(this.outer){
            const q=V();
            this.extent=0;
            for(const p of this.outer)this.extent=Math.max(this.extent,this.sign*q.copy(p).applyMatrix4(this.delta).x);
        }
    }
    orient() {
        for(const p of this.parts)p.matrix.premultiply(this.delta);
        for(const p of this.arms)p.matrix.premultiply(this.arm);
    }
    project(view,frustum) {
        const {camera:cam,mesh:plane,glass,spec:{basis,width:w,height:h}}=this;
        if(!glass.visible||view.isOrthographicCamera)return false;
        const P=world(this.source.clone().applyMatrix4(glass.matrix));
        this.bounds.center.copy(P);
        if(!frustum.intersectsSphere(this.bounds))return false;
        const axis=i=>world(V().setFromMatrixColumn(basis,i).transformDirection(glass.matrix));
        const X=axis(0),N=axis(1),Z=axis(2);
        // The driver-side and virtual eyes are equally far from the reflecting plane.
        const d=view.position.clone().sub(P).dot(N);
        if(d<=.06)return false;
        const virtual=view.position.clone().addScaledVector(N,-2*d);
        const ray=P.clone().sub(virtual);
        const z=ray.dot(N);
        const near=cam.near=z+.003;
        const ratio=near/z;
        const x=ray.dot(X),y=ray.dot(Z);
        cam.position.copy(virtual);
        cam.quaternion.setFromRotationMatrix(mat().makeBasis(X,Z,N.clone().negate()));
        cam.far=480;
        cam.projectionMatrix.makePerspective((x-w/2)*ratio,(x+w/2)*ratio,(y+h/2)*ratio,(y-h/2)*ratio,near,cam.far);
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        cam.updateMatrixWorld(true);
        // PlaneGeometry looks towards +Z. Positive local X here projects into +u.
        plane.matrix.makeBasis(X,Z,N.clone().negate()).setPosition(P);
        plane.matrixWorldNeedsUpdate=true;
        const expected=view.position.clone().sub(P).normalize().negate().reflect(N);
        const screen=P.clone().project(view);
        const hit=new T.Raycaster();
        hit.setFromCamera(new T.Vector2(0,0),cam);
        this.test={visible:true,point:P.toArray(),normal:N.toArray(),target:expected.toArray(),
            eye:view.position.toArray(),uv:screen.toArray(),error:expected.distanceTo(hit.ray.direction),
            renders:this.test.renders};
        return true;
    }
    pass(renderer,scene) {
        if(!this.target){
            this.target=new T.WebGLRenderTarget(...this.quality,{type:this.format});
            this.mesh.material.map=this.target.texture;
            this.mesh.material.needsUpdate=true;
        }
        renderer.setRenderTarget(this.target);
        renderer.clear();
        renderer.render(scene,this.camera);
        this.test.renders++;
    }
}
export class RearView {
    constructor(app) {
        this.rule=document.getElementById('mirrorRule');
        this.a=app;this.id='C';this.mode='eye';this.decks=null;this.frustum=new T.Frustum();
    }
    get active(){return this.a.ui.panel==='mirrors'}
    get current(){return this.decks?.[this.id]}
    get span(){return this.decks?Math.round((this.decks.L.extent+this.decks.R.extent)*1000):0}
    get doorsClosed(){return !['Door_FL','Door_FR'].some(k=>this.a.d[k]||this.a.drive.live[k])}
    get horizontal(){return this.current?.calibration.x||0}
    get vertical(){return this.current?.calibration.y||0}
    prepare(){
        if(this.decks)return;
        const a=this.a,m=a.model;
        this.decks={};
        const high=!!a.renderer.extensions.get('EXT_color_buffer_float');
        for(const id of ['L','C','R'])this.decks[id]=new Glass(id,m,a.studio.scene,a.small,high);
        // A reflection uses the compact index stream. Only parts whose bounding
        // spheres can intersect that mirror's frustum are submitted to the GPU.
        this.projection=new T.Matrix4();this.localBasis=mat().makeRotationX(-Math.PI/2);
        this.reflectFrustum=new T.Frustum();this.sphere=new T.Sphere();
        this.stream=m.indexStreams[1].faces.array;
        this.proxy=new T.BufferGeometry();
        this.sequence=[...m.parts].sort((a,b)=>a.light-b.light);
        for(const [name,attr] of Object.entries(m.geom.attributes))this.proxy.setAttribute(name,attr);
        this.proxy.setIndex(new T.BufferAttribute(new Uint32Array(this.stream.length),1).setUsage(T.DynamicDrawUsage));
        this.leaves=new Set(m.leaves);
    }
    limit(mirror){
        const {projection:p,reflectFrustum:gate,sphere,proxy,stream}=this,cam=mirror.camera;
        gate.setFromProjectionMatrix(p.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(this.localBasis));
        const attrib=proxy.index,indices=attrib.array;
        proxy.clearGroups();
        let k=0,group=0,origin=0,visible=0;
        for(const piece of this.sequence){
            if(!piece.visible)continue;
            sphere.center.copy(piece.center).applyMatrix4(piece.matrix);
            sphere.radius=piece.radius*piece.matrix.getMaxScaleOnAxis()+(this.leaves.has(piece)?.156:.0004);
            if(!gate.intersectsSphere(sphere))continue;
            if(piece.layer!==group){
                if(k>origin)proxy.addGroup(origin,k-origin,group);
                group=piece.layer;origin=k;
            }
            indices.set(stream.subarray(piece.light,piece.light+piece.nl),k);
            k+=piece.nl;visible++;
        }
        if(k>origin)proxy.addGroup(origin,k-origin,group);
        attrib.clearUpdateRanges();
        if(k){attrib.addUpdateRange(0,k);attrib.needsUpdate=true}
        mirror.test.triangles=k/3;mirror.test.parts=visible;
    }
    enable(s){
        const a=this.a;
        const outside=this.active&&a.cam.name==='mirror-ext';
        if(s.only||s.explode||s.slice||s.single!=null||s.located||s.mode)return;
        if(!outside&&(!a.cam.interior||!['driver','cab','dash','mirror'].includes(a.cam.name)))return;
        this.prepare();
        Object.defineProperty(s,'rearView',{value:this});
    }
    orient(){
        for(const d of Object.values(this.decks))d.orient();
    }
    pass(scene,camera,car) {
        const r=this.a.renderer;
        this.frustum.setFromProjectionMatrix(mat().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        const live=[];
        for(const mirror of Object.values(this.decks)){
            mirror.test.visible=false;
            mirror.mesh.visible=false;
            if(this.a.expedition&&mirror===this.decks.C)continue;
            if(mirror.project(camera,this.frustum))live.push(mirror);
        }
        if(!live.length)return;
        const save=r.getRenderTarget(),bg=scene.background,full=car.geometry;
        if(!bg&&!this.a.model.state.land)scene.background=new T.Color(this.a.dark?0x1b2024:0xd9dddd);
        car.geometry=this.proxy;
        try{
            for(const mirror of live){this.limit(mirror);mirror.pass(r,scene)}
        }finally{
            car.geometry=full;r.setRenderTarget(save);scene.background=bg;
        }
        for(const mirror of live)mirror.mesh.visible=true;
    }
    hide(){for(const mirror of Object.values(this.decks||{}))mirror.mesh.visible=false}
    measure(photo){
        const {cam,width:w,height:h}=this.a,rule=this.rule;
        const show=!photo&&!this.a.minimal&&this.active&&this.doorsClosed&&this.mode==='front'&&cam.name==='mirror-ext'&&
            !cam.flying&&Math.abs(Math.sin(cam.az))<.006&&Math.cos(cam.az)>0&&Math.abs(cam.pitch-Math.PI/2)<.006;
        if(!show){if(!rule.hidden)rule.hidden=true;return}
        const [l,t,r,b]=this.a.gutters();
        const point=(x,z)=>world(V(x,-.38,z)).project(cam.camera);
        const x1=.5*w*(1+point(-this.decks.R.extent,1.665).x);
        const x2=.5*w*(1+point(this.decks.L.extent,1.665).x);
        const y=.5*h*(1-point(0,2.073).y)-22;
        const drop=.5*h*(1-point(0,1.666).y)-y-16;
        rule.hidden=x2-x1<111||y<t+9||x1<l+3||x2>w-r-3||drop<4||h-b-t<160;
        if(rule.hidden)return;
        const style=rule.style;
        style.left=Math.round(x1)+'px';style.top=Math.round(y)+'px';style.width=Math.round(x2-x1)+'px';
        style.setProperty('--drop',Math.round(drop)+'px');
        const text=this.span.toLocaleString('ru-RU',{useGrouping:'always'})+' мм';
        if(rule.children[1].textContent!==text)rule.children[1].textContent=text;
    }
    open(id='C',mode='eye'){
        const a=this.a;
        if(a.expedition&&id==='C')id='L';
        a.endTour();a.leaveStudy();a.deselect();a.spin=false;a.hover=null;
        if(a.ui.panel)a.ui.change('');
        a.drive.stopBurst();
        for(const key of ['Door_FL','Door_FR','Cover','Door_Side'])a.d[key]=a.drive.live[key]=0;
        Object.assign(a.d,{cut:'',only:'',slice:0,material:0});
        this.prepare();this.id=id;this.mode=mode;
        a.ui.drivePage='run';
        a.ui.change('mirrors',false);this.view(id,true);
    }
    leave(){
        this.rule.hidden=true;
        if(this.mode==='eye')this.a.cam.load('driver',true);else this.a.cam.load('hero',true);
        this.mode='eye';
    }
    setMode(mode){
        this.mode=mode;
        this.view(mode!=='eye'&&this.id==='C'?'L':this.id);
    }
    view(id=this.id,instant=false) {
        const a=this.a;
        this.id=id;
        if(id==='C')this.mode='eye';
        a.deselect();a.spin=false;
        const m=this.current,s=m.sign;
        if(this.mode==='eye'){
            a.cam.load('mirror',instant||a.reduced,['Зеркала',m.viewpoint.toArray(),m.center.toArray(),m.spec.optic,true]);
        } else {
            const spec=this.mode==='front'?['По зеркалам',[0,-10.65,1.18],[0,-.418,1.18],13.97]:
                ['Опора зеркала',[s*1.578,-.874,1.718],[s*.954,-.373,1.527],29.4];
            a.cam.load('mirror-ext',instant||a.reduced,spec);
        }
        a.ui.refresh();a.request();
    }
    fov(h,cw,ch) {
        const cur=this.current;
        const {width:w,height:t,basis}=cur.spec;
        const axis=i=>world(V().setFromMatrixColumn(basis,i).transformDirection(cur.delta));
        const forward=world(cur.center.clone().sub(cur.viewpoint));
        const right=V().crossVectors(forward,V(0,1,0)).normalize();
        const above=V().crossVectors(right,forward).normalize();
        const to=forward.clone().normalize();
        let k=.02;
        for(const dx of [-1,1])for(const dy of [-1,1]){
            const p=forward.clone().addScaledVector(axis(0),dx*w*.5).addScaledVector(axis(2),dy*t*.5);
            k=Math.max(k,Math.max(Math.abs(p.dot(right))*h/cw,Math.abs(p.dot(above))*h/ch)/p.dot(to));
        }
        return Math.atan(k*(cur.id==='C'?1.24:1.168))*360./Math.PI;
    }
    set(x,y){
        this.current.set(clamp(x,-12,12),clamp(y,-10,10));
        this.a.ui.refresh();this.a.request();
    }
    reset(){
        this.set(0,0);this.view();
    }
    pointerDown(x,y,tap){
        if(!this.active||!tap||this.a.cam.flying)return;
        const id=this.which(this.a.ray(x,y,true)?.part);
        if(id===this.id)return {mirror:true,angle:this.horizontal,tilt:this.vertical,x,y};
    }
    drag(turn,x,y){
        const k=18/Math.min(this.a.width,.7*this.a.height);
        const round=v=>Math.round(v*2)*.5;
        this.set(round(turn.angle-(x-turn.x)*k),round(turn.tilt+(y-turn.y)*k));
    }
    which(part) {
        for(const m of Object.values(this.decks||{}))if(m.parts.includes(part))return m.id;
        return '';
    }
}
