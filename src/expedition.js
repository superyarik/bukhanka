/** Passenger and Combi bodies, independent anniversary trim. Coordinates in Blender metres. */
import * as T from 'three';
import {MeshoptDecoder} from 'meshoptimizer/decoder';

import {versions,permitsView,isCombi} from './versions.js';
export {versions,permitsView,isCombi};
// Quick views are embedded. A gallery file is requested only when its picture is displayed.
export const previewURL=pic=>pic.dataset.file||'data:image/webp;base64,'+pic.textContent.trim();
export function cameraPreview(key,variant='stock'){
    const id=variant==='stock'?'pic-'+key:'pic-version-'+variant+'-live-'+key;
    const pic=document.getElementById(id);
    // The staged preview build has no live stills yet. Never substitute a different vehicle.
    if(!pic)return '';
    return previewURL(pic);
}
export function unpack(bytes,meta){
    if(!bytes)return null;
    const length=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
    const kit=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+length)));
    if(kit.version!==11||kit.base!==meta.parts.length)throw Error('Несовместимая версия комплекта');
    let at=4+length;
    kit.buffers=kit.bytes.map(n=>{const b=bytes.subarray(at,at+n);at+=n;return b});
    if(at!==bytes.length)throw Error('Повреждён комплект');
    return kit;
}
export function attach(kit,meta,rig,points,indices){
    if(!kit)return;
    const [positions,...tri]=kit.buffers;
    MeshoptDecoder.decodeVertexBuffer(points.subarray(meta.vertices*20),kit.vertices,20,positions);
    for(const p of kit.parts){
        p[12]+=indices[0].length;p[13]+=indices[1].length;p[15]+=meta.vertices;
    }
    for(let i=0;i<2;++i){
        const src=indices[i],count=kit.indices[i],result=new Uint32Array(src.length+count);
        result.set(src);
        MeshoptDecoder.decodeIndexBuffer(new Uint8Array(result.buffer,src.byteLength),count,4,tri[i]);
        for(let j=src.length;j<result.length;++j)result[j]+=meta.vertices;
        indices[i]=result;
    }
    Object.assign(meta.materials,kit.materials);
    meta.parts.push(...kit.parts);rig.group.push(...kit.section);
    delete kit.buffers;
    meta.kit=kit;
}
export function mountKit(asset){
    const kit=asset.meta.kit;
    if(!kit)return;
    const hidden=new Set(kit.hide);
    const jubilee=new Set(kit.jubilee),classic=new Set(kit.classic),mint=new Set(kit.mint);
    const refs={};
    for(const p of asset.parts){
        if(p.i>=kit.base)break;
        if(p.name==='Шина • R16'&&p.group.startsWith('Wheel_'))refs[p.group]=p;
        if(p.name==='Корма Л'||p.name==='Корма П')refs[p.group]=p;
        p.standardOnly=hidden.has(p.i);
    }
    const hinges={},children=[],move=[];
    for(const [id,delta] of Object.entries(kit.move))move.push([asset.parts[id],new T.Vector3(...delta)]);
    for(const key of ['Carrier','Ladder']){
        const pivot=new T.Vector3(...kit.pivots[key]);
        hinges[key]={matrix:new T.Matrix4(),pivot,delta:new T.Vector3(),axis:key==='Ladder'?new T.Vector3(1,0,0):new T.Vector3(0,0,1)};
    }
    kit.mount.forEach((mount,i)=>{
        const p=asset.parts[kit.base+i];
        p.mount=mount;
        p.anniversaryOnly=jubilee.has(i);
        p.launchOnly=classic.has(i);
        p.mintOnly=mint.has(i);
        if(kit.seat[i])p.seat=kit.seat[i];
        p.guard=kit.skid.includes(i);
        if(p.guard)p.action='Shield';
        if(mount==='Body')return;
        const parent=hinges[mount]||refs[mount];
        if(!parent)throw Error('Узел без привязки '+mount);
        if(hinges[mount])p.action='Exp_'+mount;
        if(mount.startsWith('Door_'))p.action=mount;
        if(mount.startsWith('Wheel_'))p.trim=parent.trim;
        children.push([p,parent]);
    });
    asset.expeditionPose=s=>{
        const rear=Math.max(s.Door_RL||0,s.Door_RR||0);
        const manual=s.Exp_Carrier||0;
        for(const key of ['Ladder','Carrier']){
            const [a,b]=kit.interval[key],h=hinges[key];
            const request=key==='Ladder'?Math.max(s.Exp_Ladder||0,manual*4):(manual-.25)/.75;
            const t=Math.max(0,Math.min(1,Math.max(request,(rear-a)/(b-a))));
            h.matrix.makeRotationAxis(h.axis,t*kit.angles[key]);
            h.delta.copy(h.pivot).applyMatrix4(h.matrix).sub(h.pivot).negate();
            h.matrix.setPosition(h.delta);
        }
        // Copy the fully solved suspension, hub, steered tyre and inclined door matrices.
        for(const [part,parent] of children)part.matrix.copy(parent.matrix);
        for(const [part,v] of move)part.matrix.setPosition(v);
    };
}
export function activate(asset,key){
    const active=!!asset.meta.kit&&isCombi(key);
    if(asset.variant===key)return;
    asset.variant=key;
    asset.isCombi=active;
    let triangles=0,mobile=0,count=0;
    for(const g of Object.values(asset.sections)){g.activeCount=0;g.box.makeEmpty()}
    for(const p of asset.parts){
        p.enabled=active?!p.standardOnly&&!p.mintOnly&&!(key==='raptor'?p.launchOnly:p.anniversaryOnly)
            :!p.mount||!!(key==='mint'&&p.mintOnly);
        if(!p.enabled)continue;
        count++;triangles+=p.ni;mobile+=p.nl;
        p.g.activeCount++;p.g.box.union(p.box);
    }
    for(const g of Object.values(asset.sections))g.box.getCenter(g.center);
    asset.stats={parts:count,triangles:triangles/3,mobile:mobile/3};
    asset.filtered=null;asset.maskChanged=true;
}
const readKey=()=>new URLSearchParams(location.search).get('variant');
export const currentVersion=()=>Object.hasOwn(versions,readKey())?readKey():'stock';
export function versionControls(app){
    const wrap=document.getElementById('versions'),button=document.getElementById('versionPick'),menu=document.getElementById('versionList');
    const card=key=>'<button data-variant="'+key+'" aria-pressed="false"><img alt="" width="92" height="52" src="'+photo(key)+'"><span><strong>'+
        versions[key].name+'</strong><small>'+versions[key].detail+'</small></span><i aria-hidden="true"></i></button>';
    function photo(key){return 'data:image/webp;base64,'+document.getElementById('pic-version-'+key).textContent.trim()}
    menu.innerHTML=Object.keys(versions).map(card).join('');
    const cards=[...menu.children];
    function close(refocus=false){
        menu.hidden=true;button.setAttribute('aria-expanded','false');
        if(refocus)button.focus({preventScroll:true});
    }
    function sync(){
        const key=app.variant,info=versions[key],v=key!=='stock';
        document.documentElement.dataset.version=key;
        document.getElementById('versionId').textContent=info.code;
        const full=info.name+' · '+info.detail;
        document.title='Буханка · '+info.code+(v?' · '+full:'');
        button.querySelector('span').textContent=key==='raptor'?'65 лет':key==='mint'?'Mint':key==='stock'?'Версия':'Экспедиция';
        document.getElementById('viewer').setAttribute('aria-label','Трёхмерная модель '+info.code+' · '+full);
        button.setAttribute('aria-label','Сменить версию. Сейчас '+full);
        for(const c of cards)c.setAttribute('aria-pressed',String(c.dataset.variant===key));
        for(const b of document.querySelectorAll('[data-view]')){
            const q=b.querySelector('img');
            if(q)q.src=cameraPreview(b.dataset.view,key);
        }
    }
    button.onclick=()=>{
        if(!menu.hidden){close();return}
        app.ui.notice('');app.ui.tooltip('');
        button.setAttribute('aria-expanded','true');menu.hidden=false;
        cards.find(c=>c.dataset.variant===app.variant)?.focus({preventScroll:true});
    };
    for(const c of cards)c.onclick=()=>{app.setVersion(c.dataset.variant);close(true)};
    document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!wrap.contains(e.target))close()},true);
    wrap.addEventListener('focusout',e=>{if(e.relatedTarget&&!wrap.contains(e.relatedTarget))close()});
    wrap.addEventListener('keydown',e=>{
        if(menu.hidden)return;
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();e.stopPropagation();
            cards[(cards.indexOf(document.activeElement)+cards.length+(e.key==='ArrowDown'?1:-1))%cards.length].focus();
        }
    });
    sync();
    return {sync,close};
}
export function shareVersion(key){
    const url=new URL(location.href);
    if(key==='stock')url.searchParams.delete('variant');
    else url.searchParams.set('variant',key);
    if(/^#(part-|walk$|salon$|cargo$|locks$|mirrors?$)/.test(url.hash)||!permitsView(url.hash.slice(1),key))url.hash='';
    try{history.replaceState(null,'',url)}catch{/* file:// on some mobile browsers disallows this. */}
}
