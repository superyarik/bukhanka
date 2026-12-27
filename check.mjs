import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
import {tag,layout,expand} from './src/streams.js';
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
assert.ok(meta.triangles>meta.mobile);
await MeshoptDecoder.ready;
const out=new Uint16Array(meta.vertices*10);
let light;
for(const [id,n] of [['tri',meta.triangles],['light',meta.mobile]]){
    const idx=new Uint32Array(3*n);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer),idx.length,4,data(id));
    for(let i=0;i<idx.length;i++)if(idx[i]>=meta.vertices)throw Error('Missing vertex in '+id);
    if(id==='light')light=idx;
}
const plan=layout(meta,rig,light);
const record=JSON.parse(read('src/stream.json'));
assert.equal(plan.base.count,record.compact);
expand(plan,plan.base,out,data('core'));
for(const [id,p] of meta.parts.entries()){
    for(let i=p[13];i<p[13]+p[14];i++)assert.equal(out[light[i]*10+3],id);
}
for(const chunk of [...plan.chunks].reverse())expand(plan,chunk,out,data(tag(chunk.id)));
assert.equal(createHash('sha256').update(out).digest('hex'),record.original);
console.log('PASS',plan.base.count,'initial vertices,',plan.chunks.length,'packets reconstitute the complete offline vertex buffer');
const engine=data('motor');
assert.equal(engine.toString('ascii',0,4),'ZMZ1');
const start=8+engine.readUInt32LE(4);
const {instances,nodes,meshes,timing}=JSON.parse(engine.subarray(8,start));
assert.equal(instances.length,1574);
assert.equal(Object.keys(nodes).length,215);
assert.deepEqual(timing.fire,[0,540,180,360]);
assert.deepEqual(timing.links,[72,92]);
let tris=0;
for(const [,n,count,,,offset] of meshes) {
    const ix=start+offset+10*n;
    assert.ok(n>0&&n<=65536&&count%3===0);
    for(let i=ix;i<ix+2*count;i+=2)assert.ok(engine.readUInt16LE(i)<n);
}
for(const [mesh,,,node] of instances){
    assert.ok(Object.hasOwn(nodes,node));
    tris+=meshes[mesh][2]/3;
}
assert.equal(tris,902488);
const episodes=JSON.parse(read('src/chapters.json')).chapters;
assert.equal(episodes.length,15);
assert.equal(episodes[0][0],0);
for(let i=1;i<episodes.length;i++)assert.ok(episodes[i][0]>episodes[i-1][0]);
const film=fs.readdirSync('docs').find(x=>x.endsWith('.mp4')&&index.includes(x));
assert.equal(film,'Bukhanka.mp4');
assert.ok(fs.statSync('docs/'+film).size>500000);
assert.ok(!index.includes('[[data:'));
console.log('PASS',meta.parts.length,'parts,',meta.triangles,'triangles,',meta.mobile,'compact,',meta.sheets.length,'drawings');
const clip='URph8tUsNZQ';
const readme=file=>read(file).toString('utf8');
const screening=readme('docs/video/index.html');
const intro=readme('README.md');
const hostedVideo='https://github.com/user-attachments/assets/6d97ae99-594a-4208-b851-aa3a97cb8430';
assert.equal(intro.split(hostedVideo).length,2);
assert.ok(intro.includes('\n\n'+hostedVideo+'\n\n'));
assert.ok(intro.indexOf(hostedVideo)<intro.indexOf('| Что посмотреть'));
assert.ok(intro.includes('raw/refs/heads/main/docs/'+film));
assert.ok(!intro.includes('<video')&&!intro.includes('<iframe'));
console.log('PASS native GitHub attachment and MP4 in docs');
assert.ok(readme('README.md').includes('](https://youtu.be/'+clip+')'));
assert.ok(!readme('README.md').includes('](docs/video/cover.jpg)'));
assert.ok(readme('README.md').includes('https://superyarik.github.io/bukhanka/video/'));
assert.ok(screening.includes('src="https://www.youtube-nocookie.com/embed/'+clip+'?'));
assert.ok(screening.includes('href="https://youtu.be/'+clip+'"'));
assert.ok(screening.includes('href="../'+film+'"'));
assert.ok(!screening.includes('autoplay=1'));
assert.ok(screening.includes('data-kind="mp4"'));
assert.ok(screening.includes("createElement('video')"));
assert.equal((screening.match(/<option value=/g)||[]).length,15);
assert.ok(!screening.includes('<!--player-->'));
assert.ok(readme('README.md').includes('https://superyarik.github.io/bukhanka/video/#mp4'));
assert.ok(read('docs/video/cover.jpg').length>25000);
console.log('PASS YouTube',clip,'and local Full HD link');
assert.ok(index.includes('youtube-nocookie.com'));
assert.ok(index.includes('https://www.youtube.com/iframe_api'));
assert.ok(index.includes('youtubePlayer')&&index.includes('filmPlayer'));
assert.ok(readme('README.md').includes('https://superyarik.github.io/bukhanka/#film'));
console.log('PASS model with YouTube and chaptered MP4 players');

const keys=Object.keys(items).filter(k=>k.startsWith('pic-')).map(k=>k.slice(4));
assert.equal(keys.length,26);
for(const key of keys){
    const pic=read('docs/assets/view-'+key+'.webp');
    assert.equal(pic.toString('ascii',8,12),'WEBP');
    assert.equal(pic.toString('ascii',12,16),'VP8 ');
    assert.equal(pic.readUInt16LE(26)&16383,1440);
    assert.equal(pic.readUInt16LE(28)&16383,810);
}
for(const key of ['chassis','axles','hood','tunnel','fuelR','fuelL'])assert.ok(keys.includes(key));
for(const key of ['jointF','jointR'])assert.ok(readme('README.md').includes('https://superyarik.github.io/bukhanka/#'+key));
assert.ok(readme('src/app.js').includes("const screenURL='video/'"));
assert.ok(!readme('src/app.js').includes('../stills/'));
console.log('PASS',keys.length,'camera stills, no-WebGL video route and both driveshaft rulers');
