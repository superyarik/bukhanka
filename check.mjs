import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
const read=f=>fs.readFileSync(f);
const index=read('docs/index.html').toString();
const items=JSON.parse(read('src/files.json'));
const bytes=id=>read('docs/'+items['b-'+id].path);
const data=id=>gunzipSync(bytes(id));
for(const [id,item] of Object.entries(items)){
    for(const rel of [item.path,item.small].filter(Boolean)){
        const buf=read('docs/'+rel);
        assert.ok(buf.length>20);
        if(id==='preview'||item.inline)assert.ok(index.includes(buf.toString('base64')),id);
        else assert.ok(index.includes(rel+'?v='+createHash('sha256').update(buf).digest('hex').slice(0,12)),id);
        if(rel.endsWith('.bin'))assert.ok(gunzipSync(buf).length>0);
    }
}
const {meta,rig}=JSON.parse(data('model'));
assert.ok(meta.parts.length>=6640);
const gearsets=Object.values(rig.extras.gears);
assert.deepEqual(['T','F','R'].map(unit=>gearsets.filter(v=>v[0]===unit).length),[199,112,112]);
assert.deepEqual(rig.extras.layout.axleTeeth,[37,8]);
assert.equal(rig.extras.layout.finalDrive,4.625);
assert.ok(meta.sheets.length>=62);
assert.ok(rig.motors.length>=6);
assert.equal(data('solo').length,meta.vertices);
assert.ok(meta.triangles>meta.mobile);
await MeshoptDecoder.ready;
const out=new Uint8Array(meta.vertices*20);
MeshoptDecoder.decodeVertexBuffer(out,meta.vertices,20,data('points'));
for(const [id,n] of [['tri',meta.triangles],['light',meta.mobile]]){
    const idx=new Uint32Array(3*n);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer),idx.length,4,data(id));
    for(let i=0;i<idx.length;i++)if(idx[i]>=meta.vertices)throw Error('Missing vertex in '+id);
}
const episodes=JSON.parse(read('src/chapters.json')).chapters;
assert.equal(episodes[0][0],0);
for(let i=1;i<episodes.length;i++)assert.ok(episodes[i][0]>episodes[i-1][0]);
const film=fs.readdirSync('docs').find(x=>x.endsWith('.mp4')&&index.includes(x));
assert.ok(film&&fs.statSync('docs/'+film).size>500000);
assert.ok(!index.includes('[[data:'));
console.log('PASS',meta.parts.length,'parts,',meta.triangles,'triangles,',meta.mobile,'compact,',meta.sheets.length,'drawings');
