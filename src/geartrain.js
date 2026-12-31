/** Constant-mesh steps and spur selections. Distances are never wrapped at
 * the input of a compound pair. One revolution of an 8-tooth pinion moves the
 * 37-tooth crown by 8 teeth rather than returning the cage to its rest pose.
 */
import {Matrix4,Vector3} from 'three';
const R=.369,rad=Math.PI/180,unit=.001;
const m=()=>new Matrix4(),deg=(s,k)=>(s[k]||0)*rad;
const point=(x,y,z)=>new Vector3(x,y,z);
const at=(r,axis,origin,a)=>r.makeRotationAxis(axis,a).setPosition(origin.clone().applyMatrix4(r).sub(origin).negate());
const Y=point(0,1,0),X=point(1,0,0),Z=point(0,0,1);

export function distances(s){
    const road=s.travel??s.Travel_m??s.Tyres??s.ShaftR??0;
    const front=s.frontTravel??(s.travel!=null||s.Travel_m!=null?road*(s.Front_Hubs??1):s.ShaftF??road);
    return {road,front};
}
export function angles(s,d){
    const {front,road}=distances(s);
    const back=road*d.finalDrive/R,drive=front*d.finalDrive/R;
    const low=s.Low_Range||0;
    return {input:s.feedPhase??(back*(low<.29?1:low>.61?d.ratio:0)),
            rear:back,front:drive,mid:-drive*d.driveTeeth[0]/d.driveTeeth[1]};
}
export function geartrain(rig,parts){
    const d=rig.extras.layout;
    if(!d)return ()=>{};
    const groups={T:{},F:{},R:{}};
    for(const p of parts){
        if(!p.gear)continue;
        const [u,k]=p.gear;
        (groups[u][k]??=[]).push(p);
    }
    const ctr=d.stations?d.stations.map(p=>point(...p).multiplyScalar(unit)):
                         d.centres.map(([a,b])=>point(a*unit,0,b*unit));
    const axis=d.axis?point(...d.axis).normalize():Y;
    const anchors={};
    for(const k of ['F','R']){
        const front=k==='F',origin=point(...d['origin'+k]).multiplyScalar(unit);
        anchors[k]={origin,planet:origin.clone().addScaledVector(X,d.planetX*unit*(front?-1:1)),
                    beam:point(0,origin.y,origin.z)};
    }
    const T=m(),newAxle=m(),diff=m(),turn=m(),pose=m();
    const put=(list,matrix)=>{for(const p of list)p.matrix.copy(matrix)};
    return (s,anglesAtAxles)=>{
        const {front,road}=distances(s);
        if(!road&&!front&&!s.Low_Range&&(s.Front_Hubs??1)===1&&!s.BankR&&!s.BankF&&!s.LiftF&&!s.LiftR&&!s.Split_F&&!s.Split_R&&!s.arcs&&!s.feedPhase)return;
        const a=angles(s,d);
        const fk=(s.Low_Range||0)*d.directShift*unit;
        const sf=(1-(s.Front_Hubs??1))*d.hubShift*unit;
        for(const [key,angle,which,slide] of [
            ['feed',a.input,0,0],['low',a.input,0,fk],['forkRange',0,0,fk],
            ['back',a.rear,0,0],['front',a.front,2,0],
            ['mid',a.mid,1,0],['select',a.mid,1,sf],['forkAxle',0,1,sf]]){
            at(T,axis,ctr[which],angle);
            T.elements[12]+=axis.x*slide;
            T.elements[13]+=axis.y*slide;
            T.elements[14]+=axis.z*slide;
            put(groups.T[key],T);
        }
        for(const k of ['F','R']){
            const group=groups[k],{origin,planet,beam}=anchors[k];
            const bank=deg(s,'Bank'+k);
            const residual=anglesAtAxles?.['pinion'+k]||0;
            const theta=(k==='F'?front:road)/R+(residual-bank)/d.finalDrive;
            const delta=((s.arcs?.[k+'L']||0)-(s.arcs?.[k+'R']||0))/(2*R)+deg(s,'Split_'+k);
            at(newAxle,Y,beam,bank);newAxle.elements[14]+=(s['Lift'+k]||0)*unit;
            put(group.still,newAxle);
            // The pinion is on Output_F/R itself, using both Cardan joints.
            // Applying the casing's frame to it again would double the roll.
            at(diff,X,origin,theta).premultiply(newAxle);
            put(group.gear,diff);
            for(const sign of [-1,1]){
                at(turn,X,origin,sign*delta*(k==='F'?-1:1));
                put(sign>0?group.left:group.right,pose.multiplyMatrices(diff,turn));
            }
            for(let j=0;j<4;j++){
                const inv=k==='F'&&j%2===0?-1:1;
                at(turn,j%2?Z:Y,planet,inv*(j<2?-1:1)*delta*d.diffTeeth[0]/d.diffTeeth[1]);
                put(group['sat'+j],pose.multiplyMatrices(diff,turn));
            }
        }
    };
}

