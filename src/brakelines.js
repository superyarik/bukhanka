/** Four 8-sided rubber hoses. Preserve the same six control points and
 * the automatic Bézier handles used by Blender's Hook modifiers. Each of
 * the 51 cross sections owns a separate frame in the tail of partPose. */
import {Matrix4,Quaternion,Vector3,Box3} from 'three';
const samples=10;
const point=()=>new Vector3();
const vec=(a,b)=>point().subVectors(b,a);
function trace(p){
    const axes=[],c=[];
    for(let i=0;i<6;i++){
        const a=vec(p[Math.max(0,i-1)],p[Math.max(1,i)]),b=vec(p[Math.min(4,i)],p[Math.min(5,i+1)]);
        const u=a.length(),v=b.length();
        const t=a.normalize().add(b.normalize()).normalize().multiplyScalar(1/2.5614);
        axes.push([p[i].clone().addScaledVector(t,-Math.min(u,5*v)),p[i].clone().addScaledVector(t,Math.min(v,5*u))]);
    }
    for(let j=0;j<=5*samples;j++){
        const k=Math.min(4,Math.floor(j/samples)),t=j/samples-k,h=1-t;
        const a=p[k],b=axes[k][1],d=axes[k+1][0],e=p[k+1];
        const o=point().addScaledVector(a,h*h*h).addScaledVector(b,3*t*h*h).addScaledVector(d,3*t*t*h).addScaledVector(e,t*t*t);
        const dir=vec(a,b).multiplyScalar(h*h).addScaledVector(vec(b,d),2*t*h).addScaledVector(vec(d,e),t*t).normalize();
        c.push({o,dir});
    }
    return c;
}
export function lineRig(asset){
    const {parts,meta,raw,poseData}=asset,lines=[];
    let offset=parts.length;
    for(const [id,q] of Object.entries(asset.rig.extras.hoses||{})){
        const p=parts[+id],rec=meta.parts[+id];
        const clamp=parts.find(e=>e.brake?.[0]===q.corner&&e.brake[1]==='inlet');
        const beam=parts.find(e=>e.gear?.[0]===q.corner[0]&&e.gear[1]==='still');
        if(!clamp||!beam)continue;
        const path=q.knots.map(v=>point().fromArray(v)),rest=trace(path);
        const stations=rest.map(()=>new Matrix4());
        const hose=p.hose={p,clamp,beam,path,rest,offset,stations,active:false,bounds:new Box3(),corner:q.corner};
        const size=p.box.getSize(point());
        const hits=new Array(51).fill(0);
        // Vertex reordering is independent of the order of the rings.
        // Match by position in the rest tube, including both flat end caps.
        for(let v=rec[15];v<rec[15]+rec[4];v++){
            const k=v*10;
            const x=point().fromArray(raw,k).multiplyScalar(1/65535).multiply(size).add(p.box.min);
            let d=Infinity,at=-1;
            for(let i=0;i<rest.length;i++){
                const v=x.distanceToSquared(rest[i].o);
                if(v<d){d=v;at=i}
            }
            raw[k+8]=at;
            hits[at]++;
        }
        if(hits.some((n,i)=>n!==(i===0||i===50?16:8)))throw new Error('Brake line topology '+q.corner+' '+hits.join(','));
        lines.push(hose);
        offset+=rest.length;
    }
    if(offset*16>poseData.length)throw Error('Missing hose frames');
    const rot=new Quaternion();
    return s=>{
        for(const q of lines){
            const key=q.corner[0];
            q.active=!s.explode&&!!(s['Bank'+key]||s['Lift'+key]||key==='F'&&(s.Steer||s.Brake));
            if(!q.active||!q.p.visible)continue;
            const coords=q.path.map((v,i)=>i>2?v:v.clone().applyMatrix4((i<2?q.clamp:q.beam).matrix));
            const now=trace(coords);
            q.bounds.makeEmpty();
            poseData[q.p.i*16+11]=q.offset;
            for(let i=0;i<now.length;i++){
                const r=q.rest[i],n=now[i],m=q.stations[i];
                m.makeRotationFromQuaternion(rot.setFromUnitVectors(r.dir,n.dir));
                m.setPosition(vec(r.o.clone().applyMatrix4(m),n.o));
                m.toArray(poseData,(q.offset+i)*16);
                q.bounds.expandByPoint(n.o);
            }
            q.bounds.expandByScalar(.00452);
        }
    };
}

