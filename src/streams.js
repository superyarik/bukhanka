/** Hosted mesh. Same vertex numbers, groups, winding and AO as the offline model.
 * The lightweight index set itself tells us which vertices must arrive first.
 * Supply all brake-line rings up front because the rig binds to them at startup.
 * Differential detail is always relative to a vertex in the same part.
 */
export const buckets=[
    'axleF','axleR','trans shafts','frame tankL tankR pipe radiator',
    'engine cover','Wheel_FL Wheel_FR','Wheel_RL Wheel_RR spare',
    'Door_FL Door_FR','Door_RL Door_RR Door_Side back backB tailsL tailsR',
    'dashboard nose front frontB lampsL lampsR window',
    'floor seats seating','roof liner sideL sideR windowsL windowsR'
].map(s=>s.split(' '));
const bucket=Object.fromEntries(buckets.flatMap((list,id)=>list.map(name=>[name,id])));
export const tag=i=>i<0?'core':'detail-'+String(i+1).padStart(2,'0');
export const fields=[0,1,2,4,5,6,7,8,9];
export function layout(meta,rig,light){
    const mask=new Uint8Array(meta.vertices);
    for(let i=0;i<light.length;i++)mask[light[i]]=1;
    for(const id in rig.extras.hoses){
        const p=meta.parts[id];mask.fill(1,p[15],p[15]+p[4]);
    }
    const group=meta.parts.map((r,i)=>{
        const id=bucket[rig.group[r[2]]];
        if(id===undefined)throw Error('Missing stream for part '+i);
        return id;
    });
    const chunks=buckets.map((_,i)=>({id:i,parts:[],count:0}));
    const base={id:-1,parts:[],count:0};
    for(let i=0;i<group.length;i++){
        const r=meta.parts[i],end=r[15]+r[4];
        let count=0;
        for(let v=r[15];v<end;v++)count+=mask[v];
        if(!count)throw Error('Missing mobile surface '+i);
        base.parts.push(i);base.count+=count;
        if(count<r[4]){
            const out=chunks[group[i]];
            out.parts.push(i);out.count+=r[4]-count;
        }else group[i]=-1;
    }
    return {mask,meta,base,chunks,group};
}
// Records are transposed into low/high byte rows before DEFLATE.
// Word 3 is the part id, word 7 holds independent ambient occlusion bytes.
export function expand(info,slot,q,data){
    const {meta,mask}=info,{id,parts,count}=slot;
    if(data.length!==18*count+12)throw Error('Mesh block length '+id);
    const head=new DataView(data.buffer,data.byteOffset,12);
    if(head.getUint32(0)!==0x42553130||head.getInt32(4,true)!==id||head.getUint32(8,true)!==count)throw Error('Mesh block '+id);
    const core=id<0;
    let j=12;
    for(const key of parts){
        const p=meta.parts[key],start=p[15],end=start+p[4];
        let prev=-1;
        for(let v=start;v<end;v++){
            if(!!mask[v]!==core)continue;
            const o=v*10;let k=j++;
            if(!core&&v>start)prev=o-10;
            q[o+3]=key;
            for(let c=0;c<9;c++){
                const w=fields[c];
                const value=data[k]+(data[k+count]<<8);
                q[o+w]=w===7||prev<0?value:value+q[prev+w];
                k+=count*2;
            }
            prev=o;
        }
    }
    if(j!==12+count)throw Error('Mesh write count');
}


/** Refill only unreferenced vertices. A packet never changes already displayed
 * triangles. All submeshes and cameras share the original interleaved buffer. */
export class Refinement {
    constructor(info,points,get){
        this.info=info;this.q=new Uint16Array(points.buffer);
        this.get=get;this.complete=false;this.pending=0;this.queue=[];
        this.version=0;this.missing=info.chunks.length;
        this.active=false;
    }
    start(model,redraw,notice){
        this.active=true;this.model=model;this.redraw=redraw;this.notice=notice;
        this.key=null;model.applyView();
    }
    request(slot){
        if(slot.done)return Promise.resolve(true);
        if(slot.job)return slot.job;
        if(performance.now()<(slot.waitUntil||0))return Promise.resolve(false);
        slot.job=new Promise(done=>this.queue.push({slot,done}));
        this.pump();
        return slot.job;
    }
    pump(){
        while(this.queue.length&&this.pending<3){
            const {slot,done}=this.queue.shift();
            this.pending++;
            this.load(slot).then(done).finally(()=>{this.pending--;this.pump()});
        }
    }
    async load(slot){
        try {
            const payload=await this.get(tag(slot.id));
            expand(this.info,slot,this.q,payload);
            slot.done=true;
            this.complete=--this.missing===0;
            this.version++;
            const vbo=this.model.geom.attributes.position.data;
            // Keep the first render and callbacks independent. Three merges
            // adjacent ranges before calling gl.bufferSubData.
            for(const i of slot.parts){
                const p=this.info.meta.parts[i];vbo.addUpdateRange(p[15]*10,p[4]*10);
            }
            vbo.needsUpdate=true;
            this.redraw();
            if(this.complete)this.info.mask=null;
            return true;
        }catch(e){
            slot.job=null;
            slot.waitUntil=performance.now()+2400;
            this.checked=this.version;
            this.notice('Сеть недоступна. Пока видна облегчённая модель.');
            return false;
        }
    }
    ready(filtered){
        if(this.complete)return true;
        if(!this.active)return false;
        if(this.key===filtered&&this.checked===this.version&&!this.model.maskChanged)return this.prepared;
        this.key=filtered;this.checked=this.version;
        const {chunks,group}=this.info;
        if(!filtered){
            for(const chunk of chunks)if(!chunk.done&&!chunk.job)this.request(chunk);
            return this.prepared=false;
        }
        let ok=true;
        for(const p of this.model.parts){
            if(!p.visible)continue;
            const slot=chunks[group[p.i]];
            if(!slot||slot.done)continue;
            ok=false;
            if(!slot.job)this.request(slot);
        }
        return this.prepared=ok;
    }
    async all(){
        if(this.complete)return true;
        this.key=null;
        const values=await Promise.all(this.info.chunks.map(c=>this.request(c)));
        return values.every(Boolean);
    }
}

