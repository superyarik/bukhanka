import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
import {permitsView} from './src/versions.js';
import {unpack,attach} from './src/expedition.js';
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
assert.equal(meta.parts.length,6518);
const names=new Set(meta.parts.map(p=>p[0]));
for(const name of ['Щуп масла','Рукоятка щупа','Ковёр перед рычагами','Корпус печки','Рукоятка КПП','Рукоятка КПП.001','Рукоятка КПП.002'])assert.ok(names.has(name),name);
for(const legacy of ['Кольцо щупа','Накладка у переднего щита'])assert.ok(!names.has(legacy),legacy);
console.log('PASS revised cabin, three handles, heater and oil gauge');
const gearsets=Object.values(rig.extras.gears);
assert.deepEqual(['T','F','R'].map(unit=>gearsets.filter(v=>v[0]===unit).length),[179,108,108]);
for(const unit of ['T','F','R']){
    const teeth=gearsets.filter(v=>v[0]===unit&&v[4]).map(v=>v[4]).sort((a,b)=>a-b);
    assert.deepEqual(teeth,unit==='T'?[24,27,34,34,37]:[8,10,10,10,10,16,16,37]);
}
assert.deepEqual(rig.extras.layout.axleTeeth,[37,8]);
assert.equal(rig.extras.layout.finalDrive,4.625);
assert.ok(meta.sheets.length>=62);
assert.ok(rig.motors.length>=6);
assert.ok(meta.triangles>meta.mobile);
await MeshoptDecoder.ready;
const out=new Uint16Array(meta.vertices*10);
let light,full;
for(const [id,n] of [['tri',meta.triangles],['light',meta.mobile]]){
    const idx=new Uint32Array(3*n);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer),idx.length,4,data(id));
    for(let i=0;i<idx.length;i++)if(idx[i]>=meta.vertices)throw Error('Missing vertex in '+id);
    if(id==='light')light=idx;else full=idx;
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
// Check the maps actually referenced by the page. A lossy normal map causes
// block-shaped reflections, even when the mesh is correct.
const grain=bytes('Normal');
assert.equal(grain.toString('ascii',12,16),'VP8L');
assert.equal(grain[20],0x2f);
const dimension=grain.readUInt32LE(21);
assert.deepEqual([1+(dimension&16383),1+((dimension>>>14)&16383)],[1024,1024]);
assert.ok(!items['b-Normal'].small);
for(const [map,size] of [[bytes('ORM'),3072],[read('docs/'+items['b-ORM'].small),1536]]){
    assert.equal(map.toString('ascii',12,16),'VP8 ');
    assert.deepEqual([map.readUInt16LE(26),map.readUInt16LE(28)],[size,size]);
}
// Tangent on the exterior paint must follow the side sheet and the stamped
// nose. A normal averaged with the return points too far along the opening.
const signed=new Int16Array(out.buffer,out.byteOffset,out.length);
function decodedNormal(offset){
    let a=signed[offset+4]/2047,b=signed[offset+5]/2047;
    const c=1-Math.abs(a)-Math.abs(b);
    if(c<0)[a,b]=[(a<0?-1:1)*(1-Math.abs(b)),(b<0?-1:1)*(1-Math.abs(a))];
    const len=Math.hypot(a,b,c);
    return [a/len,b/len,c/len];
}
for(const compact of [false,true])for(const name of ['Кабина Л','Кабина П','Передок']){
    const p=meta.parts.find(q=>q[0]===name);
    const [indices,start,n]=compact?[light,p[13],p[14]]:[full,p[12],p[5]];
    const front=name==='Передок';
    let count=0;
    for(const i of new Set(indices.subarray(start,start+n))){
        const j=10*i;
        if(out[j+6]!==1)continue;
        const [x,y,z]=[0,1,2].map(k=>p[k+6]+out[j+k]*p[k+9]/65535);
        if(front?!(Math.abs(x)>.251&&Math.abs(x)<.453&&z>.68&&z<.95):
            !(y<-.18&&z>1.46&&z<1.835))continue;
        const [a,b]=decodedNormal(j);
        assert.ok(front?(-b>.96&&Math.abs(a)<.13):
            (Math.sign(x)*a>.98&&Math.abs(b)<.065),name+' normal at '+[x,y,z]);
        count++;
    }
    assert.ok(count>7,name+' paint sample');
}
console.log('PASS contact maps, lossless enamel, window frames and grille normals at both detail levels');
// The glass and the 4.8 mm return use separate normals. The twelve support loops
// of the rear stampings must survive the initial compact stream as well.
for(const p of meta.parts.filter(p=>p[3]===1||/^Угол [ЛП]$/.test(p[0]))){
    const glass=p[3]===1;
    assert.equal(p[5],p[14],p[0]+' compact draw');
    for(const [buffer,pos,count] of [[full,p[12],p[5]],[light,p[13],p[14]]]){
        const idx=buffer.subarray(pos,pos+count);
        const point=i=>[0,1,2].map(k=>p[k+6]+out[10*i+k]*p[k+9]/65535);
        if(glass){
            const basis=Math.min(Math.abs(p[6]),Math.abs(p[6]+p[9]))>.80&&p[9]<.1?0:1;
            const face=new Set(),edge=new Set();
            for(let i=0;i<idx.length;i+=3){
                const [a,b,c]=Array.from(idx.subarray(i,i+3),point);
                const [x,y,z]=b.map((v,k)=>v-a[k]),[X,Y,Z]=c.map((v,k)=>v-a[k]);
                const cross=[y*Z-z*Y,z*X-x*Z,x*Y-y*X];
                const rim=Math.abs(cross[basis])<.7*Math.hypot(...cross);
                for(const j of idx.subarray(i,i+3)){
                    (rim?edge:face).add(j);
                    if(!rim&&basis===0)assert.ok(Math.abs(decodedNormal(10*j)[1])<.001,p[0]+' lateral tilt');
                }
            }
            assert(face.size>edge.size&&edge.size>0,p[0]);
            for(const i of edge)assert.ok(!face.has(i),p[0]+' blended glass edge');
        }else{
            // Count all four tangent runs, excluding both the lip and the hidden inner sheet.
            const rows=[0,0,0,0];
            for(const i of new Set(idx)){
                if(out[10*i+6]!==1)continue;
                const [,y,z]=point(i),u=y-2.909,v=z-1.647;
                if(Math.abs(u)<.062&&Math.abs(Math.abs(v)-.1965)<.012)rows[+(v>0)]++;
                if(Math.abs(v)<.138&&Math.abs(Math.abs(u)-.121)<.012)rows[2+Number(u>0)]++;
            }
            assert.ok(Math.min(...rows)>60,p[0]+' sparse stamping '+rows);
        }
    }
}
assert.equal(meta.parts.filter(p=>p[3]===1).length,17);
assert.equal(meta.parts.filter(p=>/^Угол [ЛП]$/.test(p[0])).length,2);
console.log('PASS 17 independent glass rims and two formed corners at both detail levels');
// Measure the actual indexed front surface of both headlights at both resolutions.
// The coordinate system uses metres, with the nose facing -Y.
for(const [label,forward,diameter,axis] of [
    ['Чашка фары',865,211,596],['Окантовка оптики',903.8,215,596],
    ['Рассеиватель фары',921.5,172,596],['Кольцо подфарника',902.2,116.8,658],
    ['Прокладка подфарника',896.05,125.6,658],['Указатель',933.97,110.6,658],['Габарит',933.97,110.6,658]
]){
    for(const sign of [-1,1]){
        const name=label+(sign===1?'.001':'');
        const id=meta.parts.findIndex(p=>p[0]===name);
        assert.ok(id>=0,name);
        const p=meta.parts[id];
        assert.ok(Math.abs((p[6]+p[9]*.5)*1000-sign*axis)<.1,name);
        assert.ok(Math.abs(p[9]*1000-diameter)<.1,name);
        for(const [index,start,count] of [[full,p[12],p[5]],[light,p[13],p[14]]]){
            let minY=Infinity;
            for(let i=start;i<start+count;i++){
                const v=index[i]*10;
                assert.equal(out[v+3],id);
                minY=Math.min(minY,p[7]+p[10]*out[v+1]/65535);
            }
            assert.ok(Math.abs(minY*1000+forward)<.4,name+' '+minY);
        }
    }
}
console.log('PASS left and right lamp cups, bezels, lenses and marker rings, full and compact');
// Decode the actual indexed positions at both detail levels. Check the post
// against the stamped nose in XZ, including any triangles hidden by the lamp.
function vertices(name,small) {
    const p=meta.parts.find(q=>q[0]===name);
    assert.ok(p,name);
    const [indices,start,n]=small?[light,p[13],p[14]]:[full,p[12],p[5]];
    assert.ok(n>0&&n%3===0,name);
    const result=[];
    for(const i of indices.subarray(start,start+n)) {
        const xyz=3+10*i;
        assert.equal(out[xyz],p[2]);
        result.push([0,1,2].map(j=>1000*(p[6+j]+p[9+j]*out[xyz+j-3]/65535)));
    }
    return result;
}
// SGR 9.2, 9.19–20 and the 055 short-wheelbase fit. Test the actual
// streamed vertices in mm, not just the authoring file or the labels.
const {axis,tilt,takeoffR}=rig.extras.layout;
assert.ok(Math.abs(tilt*180/Math.PI-5.20132)<.001);
assert.ok(Math.hypot(axis[0],axis[1]-Math.cos(tilt),axis[2]+Math.sin(tilt))<1e-6);
assert.ok(Math.abs(takeoffR[2]-545+(takeoffR[1]+44.595)*Math.tan(tilt))<.01);
for(const small of [true,false]){
    for(const name of ['Коллектор','Щуп масла'])assert.ok(vertices(name,small).every(v=>v[0]>0),name);
    for(const name of ['Ресивер','Дроссель'])assert.ok(vertices(name,small).every(v=>v[0]<0),name);
    assert.ok(vertices('Картер двигателя',small).every(v=>v[1]>37));
    const core=vertices('Радиатор',small);
    assert.ok(core.every(v=>v[1]>-261&&v[1]<-182));
    const u=core.map(([x,y,z])=>[x,y*axis[1]+z*axis[2],z*axis[1]-y*axis[2]]);
    for(const [j,expected] of [509,44,374].entries()){
        const values=u.map(p=>p[j]);
        assert.ok(Math.abs(Math.max(...values)-Math.min(...values)-expected)<.1,'core axis '+j);
    }
}
console.log('PASS intake, exhaust, sump, driveline and radiator in both streams');
for(const small of [true,false]){
    const panel=vertices('Передок',small);
    for(const sign of [-1,1]){
        const suffix=sign<0?'':'.001';
        const post=vertices('Вкладыш стойки'+suffix,small);
        let tests=0;
        for(const [x,y,z] of new Map(post.map(p=>[p.join(),p])).values()){
            let front=Infinity;
            for(let i=0;i<panel.length;i+=3){
                const a=panel[i],b=panel[i+1],c=panel[i+2];
                if(x<Math.min(a[0],b[0],c[0])||x>Math.max(a[0],b[0],c[0])||
                    z<Math.min(a[2],b[2],c[2])||z>Math.max(a[2],b[2],c[2]))continue;
                const dx=x-a[0],dz=z-a[2],bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2];
                const det=bx*cz-bz*cx;
                if(Math.abs(det)<1e-8)continue;
                const u=(dx*cz-dz*cx)/det,v=(dz*bx-dx*bz)/det;
                if(u>=0&&v>=0&&u+v<=1)front=Math.min(front,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
            }
            if(Number.isFinite(front)){tests++;assert.ok(y-front>1,'pillar breaks hood '+[x,y,z,front])}
        }
        assert.ok(tests>7);
        const ring=vertices('Кант повторителя'+suffix,small);
        const glass=vertices('Повторитель'+suffix,small);
        const window=vertices(sign<0?'Резиновый уплотнитель.005':'Резиновый уплотнитель.001',small);
        const radial=([,y,z])=>Math.hypot(y-385,z-1859);
        const r=Math.max(...ring.map(radial));
        assert.ok(r>=35&&r<35.5);
        assert.ok(Math.max(...glass.map(p=>sign*p[0]))>858);
        assert.ok(Math.min(...window.map(radial))-r>7.);
        const trough=vertices('Герметик желоба',small);
        assert.ok(trough.every(p=>p[2]>1859+r+5.9));
        const hem=vertices(sign<0?'Загиб порога.003':'Загиб порога.007',small);
        const delta=hem.map(([,y,z])=>z-495-(y-2705)*68/374);
        assert.ok(Math.min(...delta)>-.8&&Math.max(...delta)<10);
    }
}
console.log('PASS concealed pillars, rear hems, repeaters below gutter on both sides, full and compact');
// Decode both detail levels. A kit vertex must always identify its own part.
const kit=unpack(data('expedition'),meta);
assert.equal(kit.base,meta.parts.length);
assert.equal(kit.base-kit.hide.length+kit.parts.length-kit.mint.length-kit.jubilee.length,6697);
assert.equal(kit.base-kit.hide.length+kit.parts.length-kit.mint.length-kit.classic.length,6705);
assert.equal(kit.parts.length,929);
assert.equal(kit.base+kit.mint.length,6553);
assert.equal(kit.mint.filter(i=>kit.parts[i][0].startsWith('Юбилей')).length,35);
assert.equal(meta.parts[kit.twoTone.grille][0],'Рамка решётки');
assert.equal(kit.twoTone.line,1.364);
assert.ok(kit.twoTone.white.every(v=>v>.86));
assert.equal(new Set([...kit.jubilee,...kit.classic,...kit.mint]).size,203);
assert.equal(kit.jubilee.filter(i=>kit.parts[i][0].includes('MAXXIS')).length,5);
assert.equal(kit.classic.filter(i=>kit.parts[i][0].includes('BFGOODRICH')).length,5);
assert.equal(kit.jubilee.filter(i=>kit.parts[i][0].startsWith('Юбилей')).length,8);
assert.ok(kit.paint.raptor[1]>.5&&kit.paint.raptor[0]<.02);
assert.equal(meta.materials['Внутренняя панель двери'][0],62);
assert.equal(kit.skid.length,13);
assert.equal(Object.values(kit.seat).length,28);
assert.equal(new Set(Object.values(kit.seat)).size,7);
assert.equal(kit.mount.length,kit.parts.length);
assert.equal(kit.section.length,kit.parts.length);
assert.ok(kit.paint.orange[0]>kit.paint.orange[1]&&kit.paint.green[1]>kit.paint.green[0]);
const points=new Uint8Array((meta.vertices+kit.vertices)*20);
const streams=[new Uint32Array(0),new Uint32Array(0)];
attach(kit,{...meta,parts:[...meta.parts],materials:{...meta.materials}},{group:[]},points,streams);
const words=new Uint16Array(points.buffer);
for(let tier=0;tier<2;tier++){
    const idx=streams[tier];
    for(const [i,p] of kit.parts.entries()){
        const first=p[12+tier], count=p[tier?14:5];
        assert.ok(count>0&&first+count<=idx.length);
        for(let j=first;j<first+count;j++)assert.equal(words[10*idx[j]+3],kit.base+i);
    }
}
for(const v of ['orange','green','raptor','mint']){
    assert.ok(items['pic-version-'+v].inline&&introLink(v));
}
function introLink(k){return read('README.md').toString().includes('?variant='+k)}
console.log('PASS UAZ-220695 and UAZ-390995, 6518 / 6553 / 6697 / 6705 parts, full and compact geometry');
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
assert.equal(episodes.length,19);
assert.equal(episodes[0].frame,0);
for(let i=1;i<episodes.length;i++)assert.ok(episodes[i].frame>episodes[i-1].frame);
const film=fs.readdirSync('docs').find(x=>x.endsWith('.mp4')&&index.includes(x));
assert.equal(film,'Bukhanka.mp4');
assert.ok(episodes.some(c=>c.frame===1656&&c.title.includes('103,7')));
assert.equal(createHash('sha256').update(read('docs/'+film)).digest('hex'),'a4c0ed2b54d8ab99d1bbeb5efb3ef5b16b0a7942e5c38bc2e9b705a54152f898');
assert.equal(meta.parts.find(p=>p[0]==='Радио')[5],1596);
const labels=['Обозначение.001','Обозначение.002','Обозначение.003'];
for(const name of labels)assert.ok(names.has(name),name);
for(const p of meta.parts.filter(p=>p[0]==='Радио'||/^Память(\.|$)/.test(p[0])||labels.includes(p[0])||rig.extras.levers[p[2]]))assert.equal(p[5],p[14],p[0]);
assert.ok(!index.includes('[[data:'));
console.log('PASS',meta.parts.length,'parts,',meta.triangles,'triangles,',meta.mobile,'compact,',meta.sheets.length,'drawings');
const readme=file=>read(file).toString('utf8');
const screening=readme('docs/video/index.html');
const intro=readme('README.md');
const hostedVideo='https://github.com/user-attachments/assets/f43ebde4-3862-4a92-a563-4616849f1d1c';
assert.equal(intro.split(hostedVideo).length,2);
assert.ok(intro.includes('\n\n'+hostedVideo+'\n\n'));
assert.ok(intro.indexOf(hostedVideo)<intro.indexOf('| Что посмотреть'));
assert.ok(intro.includes('raw/refs/heads/main/docs/'+film));
assert.ok(!intro.includes('<video')&&!intro.includes('<iframe'));
console.log('PASS native GitHub attachment and MP4 in docs');
assert.ok(intro.includes('https://superyarik.github.io/bukhanka/video/#mp4'));
assert.ok(intro.includes('https://superyarik.github.io/bukhanka/#film'));
assert.ok(intro.includes('/releases/download/v10.0.1/Bukhanka-FullHD.mp4'));
assert.ok(screening.includes('href="../'+film+'?v=a4c0ed2b54d8"'));
assert.ok(screening.includes('<video controls playsinline'));
assert.equal((screening.match(/<option value=/g)||[]).length,19);
assert.ok(!screening.includes('<!--player-->'));
assert.ok(read('docs/video/cover.jpg').length>25000);
assert.ok(index.includes('filmPlayer'));
for(const data of [intro,index,screening])assert.doesNotMatch(data,/<iframe|youtu[.]?be/i);
console.log('PASS native Full HD, 19 chapters, no third-party player');

const keys=Object.keys(items).filter(k=>k.startsWith('pic-')&&!k.startsWith('pic-version-')).map(k=>k.slice(4));
assert.equal(keys.length,31);
const photos=fs.readdirSync('docs/assets').filter(name=>/^view-[\w-]+\.webp$/.test(name));
assert.equal(photos.length,82);
for(const name of photos){
    const digest=createHash('sha256').update(read('docs/assets/'+name)).digest('hex').slice(0,12);
    assert.ok(index.includes('assets/'+name+'?v='+digest),name);
}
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
const extraViews=JSON.parse(read('src/expedition_views.json'));
assert.equal(Object.keys(extraViews).length,14);
const quickViews=new Set(['hero','cab','cabin','engine','shaft','bottom']);
assert.ok(!index.includes('uazPrefetch'));
assert.ok(index.includes('assets/b-expedition.bin?v='));
assert.ok(index.indexOf('id="pic-version-mint-hero"')<index.indexOf('id="loadBar"'));
assert.ok(!index.includes('<!--posters-->'));
for(const k of keys)assert.equal(items['pic-'+k].inline,quickViews.has(k),k);
let album=0,live=0;
const kitCams=[...read('src/camera.js').toString().split('export const kitViews={')[1].split('};')[0].matchAll(/^ +([A-Za-z]+):\['/gm)].map(m=>m[1]);
assert.equal(kitCams.length,8);
for(const variant of ['orange','green','raptor','mint']){
    for(const k of [...kitCams,...keys]){
        if(!permitsView(k,variant))continue;
        const id='pic-version-'+variant+'-live-'+k;
        assert.equal(items[id]?.inline,quickViews.has(k),id);
        const pic=read('docs/'+items[id].path);
        assert.equal(pic.readUInt16LE(26)&16383,352);
        assert.equal(pic.readUInt16LE(28)&16383,198);
        if(items['pic-'+k])assert.notDeepEqual(pic,read('docs/'+items['pic-'+k].path));
        live++;
    }
}
assert.equal(live,145);
const mintViews=JSON.parse(read('src/mint_views.json'));
assert.equal(Object.keys(mintViews).length,11);
for(const variant of ['orange','green','raptor','mint'])for(const [key,[,,only]] of Object.entries(variant==='mint'?mintViews:extraViews)){
    if(only&&only!==variant)continue;
    album++;
    const pic=read('docs/assets/view-'+variant+'-'+key+'.webp');
    assert.equal(pic.toString('ascii',8,12),'WEBP');
    assert.equal(pic.readUInt16LE(26)&16383,1440);
    assert.equal(pic.readUInt16LE(28)&16383,810);
    assert.equal(items['pic-version-'+variant+'-'+key].inline,key==='hero',variant+'-'+key);
}
assert.equal(album,51);
console.log('PASS',live,'variant previews and',keys.length+album,'gallery stills');

// The driving simulator is self-contained and lives outside the static viewer.
const packageVersion=JSON.parse(readme('package.json')).version;
assert.equal(JSON.parse(readme('package-lock.json')).version,packageVersion);
assert.ok(index.includes(packageVersion));
const version=packageVersion.split('.').slice(0,2).join('.');
const download='/releases/download/godot-v'+version+'/UAZ-Bukhanka-Godot-v'+version+'.zip';
assert.ok(intro.includes('godot/README.md')&&intro.includes(download+')')&&intro.includes(download+'.sha256)'));
assert.ok(readme('godot/README.md').includes(download+')'));
assert.ok(readme('godot/README.md').includes(download+'.sha256)'));
assert.ok(readme('godot/project.godot').includes('v'+version));
assert.ok(readme('godot/project.godot').includes('config/version="'+version+'"'));
for(const key of ['chassis','belts','jointF','jointR','hood'])assert.ok(intro.includes('https://superyarik.github.io/bukhanka/#'+key));
for(const key of ['steering','engine','levers','shifter','headlight','left','pillar','marker','repeater','sill','ventL','ventR','rearCornerL','rearCornerR'])assert.ok(intro.includes('https://superyarik.github.io/bukhanka/#'+key));
assert.ok(readme('godot/project.godot').includes('run/main_scene="res://test.tscn"'));
for(const f of ['test.tscn','smoke.gd','test.gd','steering.gd','steering.json','expedition.gd','expedition.gdshader','mint.gdshader','expedition.json','vehicle/UAZ-390995-Trim.glb','vehicle/UAZ-390995-Trim.glb.import','yard/range.gd','yard/mechanisms.wav','yard/mechanisms.wav.import','yard/driver.glb','pivots.json','colliders.json','Играть.command','run.sh','Play.cmd']){
    assert.ok(read('godot/'+f).length>20,f);
}
assert.match(readme('godot/steering.gd.uid').trim(),/^uid:\/\/[a-z0-9]+$/);
const linkage=JSON.parse(readme('src/steer.json'));
const physics=JSON.parse(readme('godot/steering.json'));
for(const [k,value] of Object.entries(linkage))assert.deepEqual(physics[k],value,'Steering mismatch: '+k);
assert.equal(linkage.sectorRatio,17.6);
assert.equal(physics.pivots.length,4);
for(const [n,p] of physics.pivots.entries()){
    const shafts=['F','R'].flatMap(end=>['Prop','Sleeve','Input','Output','CrossA','CrossB'].map(k=>k+'_'+end));
    for(const k of ['Pitman','Drag_Link','Steering_Link','Axle_F','Kingpin_L','Kingpin_R',...shafts])
        assert.ok(p[k]?.length===3 && p[k].every(Number.isFinite),k);
    assert.equal(Boolean(p.Leaf_F),n<3);
    if(n<2)assert.ok(p.Cross_Lower && p.Cross_Upper && p.Steer_Input);
}
assert.ok(readme('godot/test.gd').includes('res://steering.gd'));
console.log('PASS steering geometry shared between Three.js and all four Godot LODs');
for(const key of ['v10','Expedition'])for(let n=0;n<4;n++){
    const name='godot/vehicle/UAZ-'+key+'-LOD'+n+'.glb',b=read(name);
    assert.ok(b.toString('ascii',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length);
    const scene=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
    const names=new Set(scene.nodes.map(node=>node.name));
    for(const k of Object.keys(physics.pivots[n]))assert.ok(names.has(k),name+' missing '+k);
    assert.ok(read('godot/vehicle/LOD'+n+'-Mint.png').length>1000);
    assert.ok(read(name+'.import').length>0 && read('godot/vehicle/LOD'+n+'-Lights.png').length>1000);
}
assert.ok(!fs.existsSync('docs/godot'));
console.log('PASS Godot project, both bodies at four LODs, driver, audio, launchers and standalone archive link');
