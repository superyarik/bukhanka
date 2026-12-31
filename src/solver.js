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
function tieRod(frames,s,readout){
    const t=Math.abs(s.Steer||0)*rad;
    const {axis,lead,out,tip:[u,w,g],arm:[axr,ayr,azr],pitman:[px,py,pz]}=spec;
    const ax=2*axis+out*cos(t)+lead*sin(t),ay=out*sin(t)-lead*cos(t);
    const l=hypot(ax,ay),a=hypot(lead,out);
    const outer=atan2(ay,ax)-acos((l*l+a*a-(2*(axis+out))**2)/(2*a*l))+atan2(lead,-out);
    const h=(s.Steer||0)<0?-outer:t;
    const tip=v(axis+u*cos(h)-w*sin(h),u*sin(h)+w*cos(h),g).applyMatrix4(frames.axleF);
    // The sector exits on the driver's side. Its arm moves in a vertical
    // plane. Intersect its circle with a sphere centred on the knuckle.
    const d=diff(tip,v(px+axr,py,pz));
    const k=hypot(ayr,azr),distance2=(axis+u-px-axr)**2+(w-py-ayr)**2+(.369+g-pz-azr)**2;
    const c=(d.lengthSq()+k*k-distance2)/(2*k*hypot(d.y,d.z));
    const rotation=atan2(d.z,d.y)-acos(Math.min(1,Math.max(-1,c)))-atan2(azr,ayr);
    const arm=frames.Pitman=mat().makeRotationX(rotation).setPosition(px,py,pz);
    frames.Drag_Link=joint(arm.clone().setPosition(offset(arm,v(axr,ayr,azr))),y,tip);
    const r=(s.Steer||0)<0?-t:outer;
    const eye=(sign,f)=>offset(frames.axleF,v(sign*(axis+out*cos(f))+lead*sin(f),sign*out*sin(f)-lead*cos(f),spec.toeZ-.027));
    frames.Steering_Link=joint(frames.axleF.clone().setPosition(eye(-1,r)),z,eye(1,h));

    // The two in-phase forks share the intermediate shaft. This form of
    // atan2 keeps the angular corrections continuous over multiple turns.
    const {sectorRatio,shaftTilts:[head,middle,input],columnPivots:[wheel,high,low]}=spec;
    const spin=-sectorRatio*rotation, ratio=cos(input-middle);
    const corrected=k=>spin+atan2((k-1)*sin(spin)*cos(spin),1+(k-1)*sin(spin)**2);
    const phase=corrected(ratio);
    const shaftAt=(tilt,u,centre)=>mat().makeRotationAxis(v(0,sin(tilt),cos(tilt)),u).setPosition(...centre);
    const pin=(source,tilt,centre)=>source.clone().multiply(mat().makeRotationX(
        Math.asin(cos(phase)*sin(tilt-middle))-(tilt-middle))).setPosition(...centre);
    frames.Steer_Input=shaftAt(input,spin,low);
    frames.Steer_Middle=shaftAt(middle,phase,low);
    frames.Steer_Head=shaftAt(head,corrected(ratio/cos(head-middle)),wheel);
    frames.Steering=frames.Steer_Head.clone();
    if(readout){
        readout.wheel=corrected(ratio/cos(head-middle))/rad;
        readout.arm=rotation/rad;
    }
    frames.Cross_Lower=pin(frames.Steer_Input,input,low);
    frames.Cross_Upper=pin(frames.Steer_Head,head,high);
}
function shaft(frames,s,key,layout,readout){
    const front=key==='F';
    const axle=frames['axle'+key];
    const mm=p=>v(...p).multiplyScalar(.001);
    const a=layout?mm(layout['takeoff'+key]):front?v(-.212394644388809,.735,.4073504879272357):v(0,1.302,.415);
    const local=layout?.['pinion'+key];
    const b=offset(axle,local?mm(local):front?v(-.221,.227,0):v(0,-.227,0));
    const sg=front?-1:1;
    const turn=(s['Shaft'+key]||0)*4.625/.369;
    const input=frames['Input_'+key]=mat().makeRotationX(-sg*PI/2-(layout?.tilt||0)).multiply(mat().makeRotationZ(sg*turn)).setPosition(a);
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
    if(layout?.axis){
        // The intermediate yokes are in phase. Each cross has one
        // trunnion on the flange and one on the telescopic shaft.
        frames['CrossA_'+key]=mat().makeBasis(pin,Y,cross(pin,Y)).setPosition(a);
        frames['CrossB_'+key]=mat().makeBasis(U,Y,cross(U,Y)).setPosition(b);
        const error=atan2(-U.z,U.x)-turn;
        if(readout)readout['pinion'+key]=atan2(sin(error),cos(error));
    }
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
    const roll=mat().setPosition(...barPivot);
    for(const sign of [-1,1]){
        const a=offset(roll,v(sign*r[0],r[1],r[2])),b=offset(out.axleF,v(sign*f[0],f[1],f[2]));
        out['Stabilizer_Link_'+(sign>0?'L':'R')]=between(roll.clone().setPosition(a),b,barLink);
    }
    out.Valve_Rod=between(mat().setPosition(.341,2.123,.421),offset(out.axleR,v(.274,-.061,-.002)),.213);
}
export function frames(s,readout=null,layout=null) {
    const out={};
    for(const key of ['F','R']){
        out['axle'+key]=mat().makeRotationY((s['Bank'+key]||0)*rad).setPosition(0,key==='F'?0:2.3,.369+(s['Lift'+key]||0)*.001);
        shaft(out,s,key,layout,readout);
        shocks(out,key,1);shocks(out,key,-1);
    }
    tieRod(out,s,readout);
    stabilizers(out,s);
    return out;
}
export function solver(rig,parts){
    const layout=rig.extras?.layout;
    const basis=frames({},null,layout);
    const groups=[];
    for(const [key,indices] of Object.entries(rig.pins||{})){
        if(!basis[key])throw Error('Missing coupling '+key);
        groups.push({key,inv:basis[key].invert(),objects:indices.map(i=>parts[i])});
    }
    const readout={wheel:0,arm:0};
    return state=>{
        if(!state.Steer&&!state.LiftF&&!state.LiftR&&!state.BankF&&!state.BankR&&!state.ShaftF&&!state.ShaftR){
            readout.pinionF=readout.pinionR=readout.wheel=readout.arm=0;return readout;
        }
        const now=frames(state,readout,layout);
        for(const {key,inv,objects} of groups){
            const result=now[key].multiply(inv);
            for(const p of objects)p.matrix.copy(result);
        }
        return readout;
    };
}
