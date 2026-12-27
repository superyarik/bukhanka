/** Pose a frame from the Blender road take. All channel keys in this clip are linear.
 * Travel is always interpolated before multiplying any transmission ratio. */
import * as T from 'three';
import {clamp,tau,wrap,lerp,V,mat} from './asset.js';

const axes=mat().makeRotationX(-Math.PI*.5);
const rot=(x,y,z)=>new T.Euler(x,y,z,'ZYX');
const asArray=(a,b,u)=>a.map((v,i)=>lerp(v,b[i],u));
const crank=r=>r.Engine_deg*Math.PI/180+r.Crank_From_Road*r.Travel_m*4.625/.369*r.Gear_Ratio*(r.Low_Range>.61?37*34/(24*27):r.Low_Range<.29?1:0);
export function moments(data,playhead) {
    const {rows,channels,fps}=data;
    const time=clamp(playhead,0,rows.length-1);
    const i=Math.min(rows.length-2,Math.floor(time)),u=time-i;
    const a=rows[i],b=rows[i+1];
    const r={};
    for(const k of channels)r[k]=lerp(a[k],b[k],u);
    const seat=V(...asArray(a.pos,b.pos,u));
    const attitude=rot(...asArray(a.rot,b.rot,u));
    const rig=mat().makeRotationFromEuler(attitude).setPosition(seat);
    // Geometry is modelled in Blender world coordinates. Keep the vehicle in
    // rig space, so camera picking and optical depth continue to work down to 1 mm.
    const environment=axes.clone().multiply(rig.clone().invert());
    const perWheel=Object.fromEntries(['FL','FR','RL','RR'].map(tag=>[tag,r['Arc_'+tag]]));
    const arc=r.Travel_m,phase=wrap(arc*4.625/(tau*.369))*tau*.369/4.625;
    const cmd={
        arcs:perWheel,frontTravel:arc,Low_Range:r.Low_Range,Steer:r.Steer,Speed:r.Speed_kmh,kmh:r.Speed_kmh,travel:arc,engine:crank(r),
        rpm:(crank(b)-crank(a))*fps*60/tau,
        Tyres:wrap(arc/(tau*.369))*tau*.369,ShaftF:phase,ShaftR:phase,
        LiftF:r.Axle_F_mm,LiftR:r.Axle_R_mm,BankF:r.Roll_F,BankR:r.Roll_R,
        Brake:r.Brake,Clutch:r.Clutch,Throttle:r.Throttle,Front_Hubs:1,
        lap:{environment,rig,seat,attitude,frame:time+1},
        tourTime:time/fps,
    };
    return cmd;
}

