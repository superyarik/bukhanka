/** Interactive cross sections measured on the production Blender mesh.
 * The 1,466 stations are decompressed only on first open.
 * Page codes and the positive direction of each axis match the A3 album.
 */
import {archive} from './asset.js';

const num=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2,minimumFractionDigits:0});
const fmt=q=>num.format(q*.01);
const mm=q=>fmt(q)+' мм';
const dims=r=>r.dims.map(fmt).join(' × ')+' мм';
const axes=r=>r.axes?r.axes.map(j=>(j<0?'−':'+')+'XYZ'[Math.abs(j)-1]).join('  '):'в осях детали';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const number=x=>Math.round(x*100)/100;
let promise;
export function getBook() {
    return promise??=archive('blue').then(data=>JSON.parse(new TextDecoder().decode(data)));
}
export function sheetsHTML(icon){
    return '<div id="atlas"><div class="pageTools">'+
        '<div class="sheetList"><button id="prevSheet" aria-label="Предыдущий лист">'+icon('prev')+'</button>'+
        '<select aria-label="Чертёж детали" id="sheetList"></select>'+
        '<button id="nextSheet" aria-label="Следующий лист">'+icon('next')+'</button></div>'+
        '<button id="saveSheet" aria-label="Скачать проекцию и сечение в SVG">'+icon('download')+'<span>SVG</span></button>'+
        '<button class="main-action" id="atlasModel">'+icon('parts')+'Открыть в 3D</button></div>'+
        '<div id="paper" role="img"></div>'+
        '<div class="cutTools group"><div class="seg" role="group" aria-label="Направление сечения">'+
        '<button id="cutA" aria-label="Сечение по горизонтали">А – А</button><button id="cutB" aria-label="Сечение по вертикали">Б – Б</button></div>'+
        '<label><span id="fromEdge"></span><output id="station"></output><input type="range" id="scan" step="1" min="0" max="1" aria-label="Секущая плоскость"></label></div>'+
        '<div id="sheetNote"><div><b id="envelope"></b><span id="sheetNumber"></span></div>'+
        '<p>Размеры цифровой модели в осях листа. Реконструкция для 3D-графики.</p></div></div>';
}
const colors=dark=>dark?
    {surface:'#2c3535',label:'#f2f6f3',ink:'#91d5b3',tint:'#344943',line:'#749b8b',grid:'#475451',axis:'#c3ceca',trace:'#ffc483'}:
    {surface:'#ffffff',label:'#18201e',ink:'#175744',tint:'#e4eee8',line:'#709689',grid:'#e5ebe8',axis:'#4c5852',trace:'#a94c0d'};

function sheet(r,axis,cut,w,h,dark,exporting=false){
    const c=colors(dark),thin=w<462,fs=thin?12:14;
    const mark=axis===1?'А':'Б';
    const a=mark+' – '+mark;
    const colLabel=axis===1?'V':'U';
    const [u,v,z]=r.dims;
    const label='УАЗ-220695 • '+r.code+' • '+r.name+' • '+a+' • '+mm(cut.station);
    const head=exporting?54:0,foot=exporting?51:0;
    let out='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+
      '<title>'+label+'</title><rect width="100%" height="100%" fill="'+c.surface+'"/>'+
      '<g font-family="-apple-system, system-ui, Segoe UI, sans-serif" font-variant-numeric="tabular-nums">';
    const text=(x,y,t,style=c.label,anchor='middle',size=fs,weight=550,spin=false)=>{
        out+='<text x="'+number(x)+'" y="'+number(y)+'" fill="'+style+'" text-anchor="'+anchor+
        '" font-size="'+size+'" font-weight="'+weight+'"'+(spin?' transform="rotate(-90 '+number(x)+' '+number(y)+')"':'')+'>'+t+'</text>';
    };
    const line=(x,y,X,Y,stroke=c.line,width=1,dash='')=>{
        out+='<path d="M'+number(x)+' '+number(y)+'L'+number(X)+' '+number(Y)+'" fill="none" stroke="'+stroke+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
    };
    const poly=(lines,bx,by,k,stroke,fill,width,closed=true)=>{
        let d='';
        for(const row of lines){
            for(let i=0;i<row.length;i+=2)d+=(i?'L':'M')+number(bx+k*row[i])+' '+number(by-k*row[i+1]);
            if(closed)d+='Z';
        }
        out+='<path d="'+d+'" stroke="'+stroke+'" fill="'+fill+'" fill-rule="evenodd" stroke-width="'+width+'" stroke-linejoin="round"/>';
    };
    if(exporting){
        text(24,33,label,c.ink,'start',18,675);
        text(w-24,33,'v10.0   /   '+String(r.page).padStart(2,'0'),c.axis,'end',16,612);
        line(24,47,w-24,47,c.grid);
        line(24,h-foot+4,w-24,h-foot+4,c.grid);
        text(24,h-18,dims(r)+'     ·     U V W    '+axes(r),c.label,'start',15,594);
        text(w-24,h-18,'Размеры цифровой реконструкции. Для 3D-графики.',c.axis,'end',14,480);
    }
    const margin=thin?14:22,clampH=clamp(.238*(h-head-foot),82,134);
    const art=Number(h)-head-foot-clampH;
    const width=w-margin*2-56,height=art-67;
    const k=Math.min(width/u,height/v);
    const X=(w-u*k)*.5+7,Y=head+(art+v*k)*.5-6;
    const right=X+u*k,upper=Y-v*k;
    const grid=k*10000;
    let gap=grid;
    while(gap<17)gap*=2;
    while(gap>60)gap*=.5;
    for(let i=0;i<=Math.floor((w-2*margin)/gap);i++){
        const x=margin+(w-margin*2)%gap*.5+i*gap;
        line(x,head+14,x,head+art-9,c.grid,.55);
    }
    for(let i=0;i<(art-25)/gap;i++){
        const y=head+15+i*gap;
        line(margin,y,w-margin,y,c.grid,.55);
    }
    poly(r.outline,X,Y,k,c.ink,c.tint,r.trace?1.2:1.66);
    if(r.trace)poly(r.trace,X,Y,k,c.ink,'none',1.05,false);
    // Outer dimensions, slashes denote witness lines. Keep text readable on tall phone displays.
    const bottom=Y+15,side=X-13;
    for(const x of [X,right]){
        line(x,Y+3,x,bottom+5);line(x-3,bottom+3,x+3,bottom-3,c.ink,1.33);
    }
    line(X,bottom,right,bottom);
    text(X+u*k/2,bottom+fs+3,mm(u));
    for(const y of [Y,upper]){
        line(side-5,y,X-3,y);line(side-3,y+3,side+3,y-3,c.ink,1.33);
    }
    line(side,upper,side,Y);
    text(side-6,upper+v*k*.5,mm(v),c.label,'middle',fs,550,true);
    const y0=Y-cut.station*k,x0=X+cut.station*k;
    if(axis){
        line(X-6,y0,right+14,y0,c.trace,1.4,'6 4');
        text(right+18,y0+4,mark,c.trace,'start',fs,686);
    }else{
        line(x0,upper-12,x0,Y+8,c.trace,1.4,'6 4');
        text(x0,upper-15,mark,c.trace,'middle',fs,686);
    }
    const limit=axis?u:v,ze=head+art;
    line(margin,ze,w-margin,ze,c.grid,1.27);
    const short=thin?a:a+'    ·    '+colLabel+' = '+mm(cut.station);
    text(margin,ze+21,short,c.trace,'start',fs,667);
    text(w-margin,ze+21,mm(cut.x)+' × '+mm(cut.z),c.axis,'end',fs);
    const kt=Math.min((w-2*margin-6)/limit,(clampH-45)/z);
    const tx=(w-kt*limit)*.5,ty=ze+(clampH+kt*z)*.5+12;
    line(tx,ty,w-tx,ty,c.line,.88,'3 4');
    poly(cut.lines,tx,ty,kt,c.ink,c.tint,1.66);
    return {svg:out+'</g></svg>',X,Y,k,label};
}

export async function attachBook(a,body) {
    const pages=await getBook();
    const get=s=>body.querySelector('#'+s);
    const holder=get('paper');
    if(!holder)return;
    const choice=get('sheetList'),slider=get('scan');
    const name=a.study?.id??a.focusHit?.part?.id;
    let i=pages.findIndex(p=>(p.id===name||p.related?.includes(name))&&!p.revised);
    if(a.locks.active)i=pages.findIndex(p=>p.code===({top:'L14',base:'L15',inside:'L05',outside:'L04',pair:'L12'}[a.locks.lens]||'L03'));
    if(i<0)i=a.sheetIndex??18;
    let axis=1,rec,geometry,station,cuts;
    for(const p of pages)choice.add(new Option(p.code+'　'+p.name,p.code));
    const refresh=()=>{
        if(!holder.isConnected)return;
        station=cuts[+slider.value];
        slider.style.setProperty('--value',(+slider.value/Math.max(1,+slider.max)*100)+'%');
        slider.setAttribute('aria-valuetext',mm(station.station));
        get('station').value=mm(station.station);
        const w=Math.max(190,holder.clientWidth),h=Math.max(234,holder.clientHeight);
        geometry=sheet(rec,axis,station,w,h,a.dark);
        holder.innerHTML=geometry.svg;
        holder.setAttribute('aria-label',geometry.label);
    };
    const resetSide=side=>{
        axis=side;
        cuts=rec.ranges[side];
        get('cutA').setAttribute('aria-pressed',String(!!side));
        get('cutB').setAttribute('aria-pressed',String(!side));
        get('fromEdge').textContent=side?'От нижней кромки':'От левой кромки';
        slider.max=cuts.length-1;
        slider.value=cuts.findIndex(c=>c.main);
        holder.style.cursor=side?'ns-resize':'ew-resize';
        refresh();
    };
    const page=j=>{
        i=(j+pages.length)%pages.length;
        rec=pages[i];a.sheetIndex=i;
        choice.selectedIndex=i;
        get('envelope').textContent=dims(rec);
        const book=({M:'Приводы',L:'Замки'})[rec.code[0]]||'Кузов';
        get('sheetNumber').textContent=book+'  ·  Лист '+rec.page+'  ·  U V W   '+axes(rec);
        const note=body.querySelector('#sheetNote p');
        note.textContent=rec.trace?'ID '+(rec.id+1)+(rec.catalog?'  ·  '+rec.catalog:'')+
            (rec.related.includes(name)&&name!==rec.id?'  ·  В 3D откроется парная деталь '+(name+1)+'.':'  ·  Размеры модели в покое. Для 3D-графики.'):
            rec.revised&&rec.code[0]==='G'?'Цельное стекло мастер-модели. В 3D откроется подвижная часть '+rec.revised+'.':
            rec.revised?'Панель мастер-модели. В 3D откроется вариант '+rec.revised+' с каналом для стекла.':
            'Размеры цифровой модели в осях листа. Реконструкция для 3D-графики.';
        resetSide(axis);
    };
    const seek=e=>{
        const bounds=holder.getBoundingClientRect();
        const q=(axis?geometry.Y-(e.clientY-bounds.top):e.clientX-bounds.left-geometry.X)/geometry.k;
        let best=0;
        for(let t=1;t<cuts.length;t++)if(Math.abs(cuts[t].station-q)<Math.abs(cuts[best].station-q))best=t;
        if(+slider.value!==best){slider.value=best;refresh()}
    };
    get('prevSheet').onclick=()=>page(i-1);
    get('nextSheet').onclick=()=>page(i+1);
    choice.onchange=()=>page(choice.selectedIndex);
    get('cutA').onclick=()=>resetSide(1);
    get('cutB').onclick=()=>resetSide(0);
    slider.oninput=refresh;
    holder.onpointerdown=e=>{if(e.isPrimary){holder.setPointerCapture(e.pointerId);seek(e)}};
    holder.onpointermove=e=>{if(holder.hasPointerCapture(e.pointerId))seek(e)};
    get('atlasModel').onclick=e=>{e.stopPropagation();a.studyPart(rec.related?.includes(name)?name:rec.id)};
    get('saveSheet').onclick=()=>{
        const pic=sheet(rec,axis,station,1040,747,false,true);
        const blob=new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n',pic.svg],{type:'image/svg+xml;charset=utf-8'});
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);
        link.download='UAZ-220695-'+rec.code+'-'+(axis?'A':'B')+'-'+(station.station/100)+'mm.svg';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    };
    page(i);
    const observer=new ResizeObserver(()=>holder.isConnected?refresh():observer.disconnect());
    observer.observe(holder);
}
