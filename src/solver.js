/**
 * Coupled constraints evaluated in the original metric Blender basis. Single-input
 * curves alone cannot represent the intersection between heave, roll and steering.
 * All frames are expressed at the centre of the pin, not at a mesh centroid.
 */
import {Matrix4,Quaternion,Vector3} from 'three';
import spec from './steer.json' with {type:'json'};
const {sin,cos,hypot,atan2,acos,PI}=Math;
const v=(...args)=>new Vector3(...args);
const mat=()=>new Matrix4();
const x=v(1,0,0),y=v(0,1,0),z=v(0,0,1);
const rad=PI/180;
const offset=(a,point)=>point.clone().applyMatrix4(a);
const diff=(a,b)=>a.clone().sub(b);
const cross=(a,b)=>v().crossVectors(a,b).normalize();
const fromTo=(a,b)=>mat().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(a,b));
const origin=d=>v().setFromMatrixPosition(d);
function joint(parent,axis,toward) {
    // Equivalent to Damped Track, including the direction inherited from the parent.
    const start=origin(parent);
    const q=fromTo(axis.clone().transformDirection(parent),diff(toward,start).normalize());
    return q.multiply(parent).setPosition(start);
}
function tieRod(frames,s){
    const t=Math.abs(s.Steer||0)*rad;
    const {axis,lead,out,tip:[u,w,g],arm:[axr,ayr,azr],pitman:[px,py,pz]}=spec;
    const ax=2*axis+out*cos(t)+lead*sin(t),ay=out*sin(t)-lead*cos(t);
    const l=hypot(ax,ay),a=hypot(lead,out);
    const outer=atan2(ay,ax)-acos((l*l+a*a-(2*(axis+out))**2)/(2*a*l))+atan2(lead,-out);
    const h=(s.Steer||0)<0?-outer:t;
    const tip=v(axis+u*cos(h)-w*sin(h),u*sin(h)+w*cos(h),g).applyMatrix4(frames.axleF);
    const d=diff(tip,v(px,py,pz+azr));
    const k=hypot(axr,ayr),distance2=(axis+u-px-axr)**2+(w-py-ayr)**2+(.369+g-pz-azr)**2;
    const rotation=atan2(d.y,d.x)-acos((d.lengthSq()+k*k-distance2)/(2*k*hypot(d.x,d.y)))-atan2(ayr,axr);
    const arm=frames.Pitman=mat().makeRotationZ(rotation).setPosition(px,py,pz);
    frames.Drag_Link=joint(arm.clone().setPosition(offset(arm,v(axr,ayr,azr))),y,tip);
}
function shaft(frames,s,key){
    const front=key==='F';
    const axle=frames['axle'+key];
    const a=front?v(-.212394644388809,.735,.4073504879272357):v(0,1.302,.415);
    const b=offset(axle,front?v(-.221,.227,0):v(0,-.227,0));
    const sg=front?-1:1;
    const input=frames['Input_'+key]=mat().makeRotationX(-sg*PI/2).multiply(mat().makeRotationZ(sg*(s['Shaft'+key]||0)*4.625/.369)).setPosition(a);
    const longitudinal=diff(b,a).normalize();
    const pin=x.clone().transformDirection(input);
    // Opposite trunnions are orthogonal. Project each on the plane normal
    // to the local tube, then orthogonalise once to avoid accumulating drift.
    const Y=cross(longitudinal,pin);
    const X=cross(Y,longitudinal);
    const link=frames['Shaft_'+key]=mat().makeBasis(X,Y,longitudinal).setPosition(a);
    frames['Sleeve_'+key]=link.clone().setPosition(b);
    const normal=v(0,sg,0);
    const U=cross(Y,normal);
    frames['Output_'+key]=mat().makeBasis(U,cross(normal,U),normal).setPosition(b);
}
function shocks(frames,key,sign){
    const tag=key+(sign>0?'L':'R');
    const axle=frames['axle'+key];
    const {shockTop:h,shockFoot:b}=spec;
    const upper=v(sign*h[0],(key==='F'?0:2.30)+h[1],h[2]);
    const lower=offset(axle,v(sign*b[0],b[1],b[2]));
    frames['Piston_'+tag]=joint(axle.clone().setPosition(lower),z,upper);
    frames['Damper_'+tag]=joint(mat().setPosition(upper),z,lower);
}
function between(source,to,nominal){
    return joint(source,y,to).scale(v(1,diff(to,origin(source)).length()/nominal,1));
}
function stabilizers(out,s){
    const {barReach:r,barSaddle:f,barLink,barPivot}=spec;
    const roll=mat().makeRotationX(Math.atan((s.LiftF||0)*.001/r[1])).setPosition(...barPivot);
    for(const sign of [-1,1]){
        const a=offset(roll,v(sign*r[0],r[1],r[2])),b=offset(out.axleF,v(sign*f[0],f[1],f[2]));
        out['Stabilizer_Link_'+(sign>0?'L':'R')]=between(roll.clone().setPosition(a),b,barLink);
    }
    out.Valve_Rod=between(mat().setPosition(.341,2.123,.421),offset(out.axleR,v(.274,-.061,-.002)),.213);
}
export function frames(s) {
    const out={};
    for(const key of ['F','R']){
        out['axle'+key]=mat().makeRotationY((s['Bank'+key]||0)*rad).setPosition(0,key==='F'?0:2.3,.369+(s['Lift'+key]||0)*.001);
        shaft(out,s,key);
        shocks(out,key,1);shocks(out,key,-1);
    }
    tieRod(out,s);
    stabilizers(out,s);
    return out;
}
export function solver(rig,parts){
    const basis=frames({});
    const groups=[];
    for(const [key,indices] of Object.entries(rig.pins||{})){
        if(!basis[key])throw Error('Missing coupling '+key);
        groups.push({key,inv:basis[key].invert(),objects:indices.map(i=>parts[i])});
    }
    return state=>{
        if(!state.Steer&&!state.LiftF&&!state.LiftR&&!state.BankF&&!state.BankR&&!state.ShaftF&&!state.ShaftR)return;
        const now=frames(state);
        for(const {key,inv,objects} of groups){
            const result=now[key].multiply(inv);
            for(const p of objects)p.matrix.copy(result);
        }
    };
}
