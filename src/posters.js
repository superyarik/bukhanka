/** Shared by the portable and hosted builds. Display the selected paint before parsing the mesh or Three.js. */
import {versions} from './versions.js';

function showCover(labels) {
    const key=new URLSearchParams(location.search).get('variant');
    const picture=document.getElementById('preview');
    const name=document.getElementById('loadName');
    if(key && Object.hasOwn(labels,key)){
        const photo=document.getElementById('pic-version-'+key+'-hero');
        if(photo){
            picture.style.backgroundImage='url(data:image/webp;base64,'+photo.textContent.trim()+')';
            picture.classList.add('expedition');
            name.textContent=labels[key];
        }
    }
    picture.hidden=name.hidden=false;
}

export function coverMarkup(chunks) {
    const labels={},photos=[];
    for(const [key,v] of Object.entries(versions)){
        if(key==='stock')continue;
        const id='id="pic-version-'+key+'-hero"';
        const i=chunks.findIndex(row=>row.slice(0,104).includes(id));
        if(i<0)continue; // first preview capture runs before the stills exist
        photos.push(chunks.splice(i,1)[0]);
        labels[key]=v.code+' · '+v.name;
    }
    const names=JSON.stringify(labels).replaceAll('<','\\u003c');
    return photos.join('\n')+'\n<script>('+showCover.toString()+')('+names+');</script>';
}
