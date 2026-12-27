/**
 * Coupled constraints evaluated in the original metric Blender basis. Single-input
 * curves alone cannot represent the intersection between heave, roll and steering.
 * All frames are expressed at the centre of the pin, not at a mesh centroid.
 */
import {Matrix4,Quaternion,Vector3} from 'three';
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
    const ax=1.242-.063*cos(t)-.153*sin(t),ay=.153*cos(t)-.063*sin(t);
    const l=hypot(ax,ay),a=hypot(.153,.063);
    const outer=atan2(ay,ax)+acos((l*l+a*a-1.116**2)/(2*a*l))-atan2(.153,.063);
    const h=(s.Steer||0)<0?-outer:t;
    const tip=v(.621-.154*cos(h)+.134*sin(h),-.154*sin(h)-.134*cos(h),.014).applyMatrix4(frames.axleF);
    const d=diff(tip,v(.302,-.535,.388));
    const k=hypot(.145,.024),distance2=.020**2+.377**2+.005**2;
    const rotation=atan2(d.y,d.x)-acos((d.lengthSq()+k*k-distance2)/(2*k*hypot(d.x,d.y)))-atan2(.024,.145);
    const arm=frames.Pitman=mat().makeRotationZ(rotation).setPosition(.302,-.535,.372);
    frames.Drag_Link=joint(arm.clone().setPosition(offset(arm,v(.145,.024,.016))),y,tip);
}
function shaft(frames,s,key){
    const front=key==='F';
    const axle=frames['axle'+key];
    const a=front?v(-.228,.735,.383):v(0,1.302,.393);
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
    const upper=v(sign*.408,(key==='F'?0:2.30)+.254,.545);
    const lower=offset(axle,v(sign*.499,.033,-.059));
    frames['Piston_'+tag]=joint(axle.clone().setPosition(lower),z,upper);
    frames['Damper_'+tag]=joint(mat().setPosition(upper),z,lower);
}
function between(source,to,nominal){
    return joint(source,y,to).scale(v(1,diff(to,origin(source)).length()/nominal,1));
}
function stabilizers(out,s){
    const roll=mat().makeRotationX(Math.atan((s.LiftF||0)/256)).setPosition(0,-.286,.331);
    for(const sign of [-1,1]){
        const a=offset(roll,v(sign*.384,.256,0)),b=offset(out.axleF,v(sign*.385,-.064,.042));
        out['Stabilizer_Link_'+(sign>0?'L':'R')]=between(roll.clone().setPosition(a),b,.087);
    }
    out.Valve_Rod=between(mat().setPosition(.341,2.123,.421),offset(out.axleR,v(.274,.015,-.002)),.213);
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
