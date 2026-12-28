/** One entry for each individually selectable mesh from the Blender rig. */
import * as T from 'three';
import {boneCode} from './finish.js';
import {V} from './asset.js';

const norm=text=>String(text).toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const indexKey=id=>String(Number(id)+1).padStart(4,'0');
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const rank=(e,terms)=>{
    if(!terms.length)return -e.keyOrder;
    if(terms.length===1&&terms[0].match(/^\d+$/)&&+terms[0]===e.id+1)return 100;
    let score=0;
    for(const word of terms){
        if(!e.index.includes(word))return -Infinity;
        if(e.label===word)score+=16;
        else if(e.label.startsWith(word))score+=8;
        else if(e.label.includes(word))score+=3;
        else if(e.area.includes(word))score+=1;
    }
    return score;
};
export function partIndex(model) {
    const all=new Map();
    const groupCounts=new Map();
    for(const p of model.parts){
        if(p.enabled===false)continue;
        const id=p.id;
        let item=all.get(id);
        if(!item){
            const name=p.name,section=p.g.title;
            const keyOrder=groupCounts.get(p.section)||0;
            groupCounts.set(p.section,keyOrder+1);
            item={id,key:indexKey(id),p,name,section,label:norm(name),area:norm(section),keyOrder,
                index:norm([p.fullName,p.group,section,indexKey(id),p.catalog,p.catalog.replace(/[^0-9]/g,'')].join(' ')),
                count:0, bounds:new T.Box3(),pieces:[]};
            all.set(id,item);
        }
        item.count+=p.ni/3;
        item.bounds.union(p.box);
        item.pieces.push(p);
    }
    for(const e of all.values()){
        const dim=e.bounds.getSize(V()).toArray();
        e.dims=dim.map(d=>fmt.format(1000*d)).join(' × ')+' мм';
        e.dimensions=dim;
        e.median=e.bounds.getCenter(V());
    }
    return {all,groupCounts};
}
export function attachSearch(app,body) {
    const data=app.library??=partIndex(app.model);
    const input=body.querySelector('input'),group=body.querySelector('select');
    const station=body.querySelector('#found'),list=body.querySelector('#results');
    const terms=app.filter??={query:'',section:''};
    input.value=terms.query;group.value=terms.section;
    let results,shown;
    const batch=()=>{
        list.querySelector('.nextResults')?.remove();
        const top=shown;
        for(const [e] of results.slice(top,top+40)){
            const node=document.createElement('button');
            node.dataset.part=e.id;
            node.innerHTML='<small></small><span><b></b><small></small></span><i></i>';
            const [number,section]=node.querySelectorAll('small');
            number.textContent=e.key;section.textContent=e.section;
            node.querySelector('b').textContent=e.name;
            node.querySelector('i').textContent='›';
            node.setAttribute('aria-current',String(e.id===app.study?.id));
            node.onclick=()=>app.studyPart(e.id);
            list.append(node);shown++;
        }
        if(shown<results.length){
            const more=document.createElement('button');
            more.className='nextResults';
            more.textContent='Ещё '+Math.min(40,results.length-shown);
            more.onclick=()=>{const i=shown;batch();list.children[i].focus()};
            list.append(more);
        }
    };
    const refresh=()=>{
        terms.section=group.value;terms.query=input.value;
        const words=norm(input.value).split(/\s+/).filter(Boolean);
        results=[];
        for(const e of data.all.values()){
            if(group.value&&e.p.section!==group.value)continue;
            const n=rank(e,words);
            if(Number.isFinite(n))results.push([e,n]);
        }
        results.sort((a,b)=>b[1]-a[1]||a[0].id-b[0].id);
        list.replaceChildren();list.scrollTop=0;shown=0;
        station.textContent=results.length?'Найдено '+fmt.format(results.length)+' из '+fmt.format(data.all.size):'Ничего не найдено. Измените запрос или выберите другой узел.';
        batch();
    };
    input.oninput=refresh;
    group.onchange=refresh;
    input.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key==='ArrowDown'){
            e.preventDefault();
            const top=list.querySelector('button');
            if(e.key==='Enter')top?.click();else top?.focus();
        }
    });
    list.onkeydown=e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();
            (e.key==='ArrowDown'?e.target.nextElementSibling:(e.target.previousElementSibling||input))?.focus();
        }
    };
    refresh();
    if(!app.narrow)input.select();
}
// An independent depth pass keeps even a bolt hidden by a fender identifiable.
// It borrows the exact same VBO as the vehicle, including per-part transforms.
export function highlighter(renderer,model){
    const scene=new T.Scene();
    const shader=new T.ShaderMaterial({
        uniforms:{partPose:{value:model.bones},extents:{value:model.extents}},
        vertexShader:boneCode+`
varying vec3 n;
void main(){
    mat4 p=memberPose(memberIndex);
    vec3 x=(p*vec4(restCoord(position),1.)).xyz;
    n=normalize(normalMatrix*mat3(p)*unpackUnitNormal(normal.xy));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(x,1.);
}`,
        fragmentShader:`
varying vec3 n;
void main(){
    vec3 dir=normalize(n);
    if(!gl_FrontFacing)dir*=-1.;
    float k=max(0.,dot(dir,normalize(vec3(-.6,.7,.42))));
    vec3 c=mix(vec3(.69,.192,.047),vec3(1.,.684,.148),k);
    c=mix(c,vec3(1.,.952,.736),pow(1.-abs(dir.z),2.1)*.92);
    gl_FragColor=vec4(c,1.);
}`,side:T.DoubleSide
    });
    const layers=[];
    return (camera,state)=>{
        const e=state.located;
        if(!e)return;
        let i=0;
        for(const m of layers)m.visible=false;
        for(const p of e.pieces){
            let m=layers[i++];
            if(!m){
                const mesh=new T.BufferGeometry();
                for(const key of ['position','normal','memberIndex','surfaceInfo'])
                    mesh.setAttribute(key,model.geom.getAttribute(key));
                m=new T.Mesh(mesh,shader);
                m.frustumCulled=false;m.rotation.x=-Math.PI*.5;
                layers.push(m);
                scene.add(m);
            }
            m.visible=true;
            m.geometry.setIndex(model.geom.index);
            m.geometry.setDrawRange(model.filtered?p.indexOffset:model.compact?p.lp:p.hp,model.compact?p.nl:p.ni);
        }
        const clear=renderer.autoClear;
        renderer.autoClear=false;
        renderer.clearDepth();
        renderer.render(scene,camera);
        renderer.autoClear=clear;
    };
}
