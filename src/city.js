/**
 * Заводская улица. A 384 m loop, expressed in the same right hand traffic
 * coordinates as the northern road. Geometry and lettering are local.
 * Building fronts, stores and props are a fictional composite, not a city survey.
 */
import * as T from 'three';
import {bakeStreetShade} from './street_light.js';
const pi=Math.PI,tau=pi*2;
const centre=1.785,curb=5.28,pavement=.134;
const dusk='#18313a',drain='#383f43',aluminium='#879496',chalk='#e2dccc',white='#ebe9e2',metal='#536361';
const colors=new Map();
function shade(c,a=1){
    if(typeof c==='string'){
        if(!colors.has(c))colors.set(c,new T.Color(c).toArray());
        c=colors.get(c);
    }
    return a===1?c:[c[0]*a,c[1]*a,c[2]*a];
}
const labels=[
    ['КНИГИ','#1b5548','#fff3c9'],['ПЕКАРНЯ','#842e21','#ffe0ac'],['ПОЧТА','#2d5178','#e7eff6'],
    ['ЦВЕТЫ','#c9dfcb','#195140'],['ГАСТРОНОМ','#dbcdb2','#843b2c'],['ФОТО','#20242b','#ebc888'],
    ['МАСТЕРСКАЯ','#244344','#f4e3ba'],['ЗАПЧАСТИ','#6c3029','#e9dcb6'],
    ['АПТЕКА','#126b5c','#edf0e3'],['КОФЕ','#a94837','#fff0d4'],['ОПТИКА','#4b6457','#fffbea'],
    ['ЧАСЫ','#eee0bb','#323430'],['КИНО','#5b2524','#f9dc97'],['АТЕЛЬЕ','#2c444d','#f2ddb5'],
    ['СВЯЗЬ','#215381','#f0ece9'],['МЕБЕЛЬ','#844329','#ffdbb3']
];
function canvasMap(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const t=new T.CanvasTexture(canvas);
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
    return [t,canvas.getContext('2d')];
}
function letters(){
    const [t,c]=canvasMap(2048,2048);
    c.textAlign='center';c.textBaseline='middle';
    function line(s,y,w,h,track){
        c.font='700 '+h+'px -apple-system, system-ui, sans-serif';
        const len=c.measureText(s).width+(s.length-1)*track;
        c.save();c.translate(512,y);c.scale(Math.min(w/len,1.22),1);
        let x=-len*.5;
        for(const v of s){const dw=c.measureText(v).width;c.fillText(v,x+dw*.5,0);x+=dw+track}
        c.restore();
    }
    for(let i=0;i<32;i++){
        c.save();
        c.translate(i%2*1024,Math.floor(i/2)*128);
        if(i<16){
            const [text,bg,fg]=labels[i];
            c.fillStyle=bg;c.fillRect(0,0,1024,128);
            c.fillStyle=fg;line(text,65,963,92,text.length<6?55:29);
        }else if(i<24){
            c.fillStyle='#153253';c.fillRect(0,0,1024,128);c.fillStyle='#f9ebce';c.strokeStyle=c.fillStyle;
            c.lineWidth=4;c.strokeRect(12,9,1000,110);
            line('ул. Заводская    '+(i*2-15),65,890,69,6.6);
        }else if(i<27){
            c.fillStyle=['#243534','#6f362e','#333943'][i-24];c.fillRect(0,0,1024,128);
            c.fillStyle='#f4dd97';line(['ВХОД','КИНОЗАЛ','КАССА'][i-24],65,770,84,38);
        }else if(i===27){
            c.fillStyle='#345479';c.fillRect(0,0,1024,128);
            c.fillStyle='#f8eed8';line('ЗАВОДСКАЯ',66,944,81,35);
        }else{
            c.fillStyle='#264664';c.fillRect(0,0,1024,128);
            c.fillStyle='#fbf7da';line(['ВЫЕЗД','ПРОХОДНАЯ','ВОКЗАЛ  →','ПАРК  ←'][i-28],65,943,79,31);
        }
        c.restore();
    }
    t.needsUpdate=true;
    return t;
}
// One transparent tree crown atlas drawn from twigs. The visible trunks
// and principal branches are separate beams, with crowns arranged in volume.
function foliage(rand){
    const [t,c]=canvasMap(768,768);
    c.translate(384,384);
    const branch=(x,y,len,bearing,level)=>{
        const x1=x+Math.sin(bearing)*len,y1=y-Math.cos(bearing)*len;
        if(level>1){
            c.lineCap='round';c.lineWidth=level*.94;c.strokeStyle='#5e5036';
            c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.stroke();
        }
        if(level>0){
            for(let j=0;j<3;j++)
                branch(x1,y1,(.60+rand()*.16)*len,bearing+(j-1)*.924+(rand()-.5)*.802,level-1);
        }
        if(level<2){
            for(let j=0;j<19;j++){
                const v=rand()*tau,d=rand()**.59*36.;
                const k=rand();
                const light=24-y1*.032+31*k;
                c.fillStyle='hsl('+(65+rand()*25)+' '+(24+rand()*26)+'% '+light+'%)';
                const size=4.+rand()*6.67;
                c.beginPath();c.ellipse(x1+d*Math.cos(v),y1+d*Math.sin(v),size,size*.517,v*.858,0,tau);c.fill();
            }
        }
    };
    for(let i=0;i<8;i++)branch(0,0,91+rand()*17,i/8*tau,4);
    t.needsUpdate=true;return t;
}
function geometry(small){
    const p=[],t=[],normal=[],meta=[],tone=[],index=[],pin=[];
    const V=(...a)=>new T.Vector3(...a);
    let anchor=[0,0,0],id=90484;
    const rand=()=>((id=Math.imul(id,1664525)+1013904223>>>0)/4294967296);
    const at=(x,z,r=0)=>{anchor=[x,z,r]};
    const mix=(a,b,t)=>a+(b-a)*t;
    const pick=a=>a[Math.floor(rand()*a.length)];
    const quad=(a,b,c,d,paint,k=0,user=0,light=0)=>{
        const first=p.length/3,ink=shade(paint);
        const n=V().subVectors(b,a).cross(V().subVectors(d,a)).normalize();
        for(const v of [a,b,c,d]){
            p.push(v.x,v.y,v.z);
            t.push(+(v===b||v===c),+(v===c||v===d));
            normal.push(n.x,n.y,n.z);
            tone.push(...ink);meta.push(k,user,light);
            pin.push(...anchor);
        }
        index.push(first,first+1,first+2,first,first+2,first+3);
    };
    // Coordinates in a wall plane. U increases to the observer's right,
    // V points up, D points out of the wall.
    const wall=(org,right,up=V(0,1,0))=>{
        const out=V().crossVectors(right,up).normalize();
        const pt=(x,y,d)=>org.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(out,d);
        function face(x,y,d,w,h,col,k=0,user=0,lit=0){
            const l=x-w*.5,r=x+w*.5;
            quad(pt(l,y,d),pt(r,y,d),pt(r,y+h,d),pt(l,y+h,d),col,k,user,lit);
        }
        function box(x,y,d,w,h,f,col,k=0,opt=0,lit=0,back=false){
            const l=x-w*.5,r=x+w*.5,T=y+h,b=d-f;
            const a0=pt(l,y,d),a1=pt(r,y,d),a2=pt(r,T,d),a3=pt(l,T,d),
                c0=pt(l,y,b),c1=pt(r,y,b),c2=pt(r,T,b),c3=pt(l,T,b);
            quad(a0,a1,a2,a3,col,k,opt,lit);
            quad(a1,c1,c2,a2,col,k,opt,lit);quad(c0,a0,a3,c3,col,k,opt,lit);
            quad(a3,a2,c2,c3,col,k,opt,lit);quad(c0,c1,a1,a0,shade(col,.61),0);
            if(back)quad(c1,c0,c3,c2,col,k,opt,lit);
        }
        return {pt,face,box};
    };
    function beam(a,b,r,top,col,k=0,sides=6){
        const ax=V().subVectors(b,a).normalize();
        const x=V().crossVectors(ax,Math.abs(ax.x)<.45?V(1,0,0):V(0,1,0)).normalize();
        const y=V().crossVectors(ax,x);
        const v=j=>x.clone().multiplyScalar(Math.cos(tau*j/sides)).addScaledVector(y,Math.sin(tau*j/sides));
        let p=v(0);
        for(let i=1;i<=sides;i++){
            const q=v(i);
            quad(a.clone().addScaledVector(p,r),a.clone().addScaledVector(q,r),b.clone().addScaledVector(q,top),b.clone().addScaledVector(p,top),col,k);
            p=q;
        }
    }
    const panel=(f,x,y,z,w,h,color,store=false)=>{
        const shade0=rand()*(store?.84:1.);
        const inset=store?.083:.057;
        // Recesses with a shadow apron, reveals, sill and drip edge.
        f.face(x,y-.062,z+.006,w+.251,h+.211,'#544b44',1);
        f.box(x,y-.039,z+inset,w+.126,h+.127,inset-.009,color,0);
        f.face(x,y,z+inset+.003,w,h,store?'#9cb6ba':'#adc3cd',store?8:7,shade0,rand());
        f.box(x,y-.07,z+.19,w+.252,.077,.207,store?metal:chalk);
    };
    function balcony(f,x,y,big,k){
        const w=big?3.11:2.735,h=1.054;
        f.box(x,y,1.112,w+.18,.176,1.248,'#9b9486',2);
        f.box(x,y+.13,1.105,w,h-.113,.072,pick(['#63736f','#7c7870','#82929a','#a49580']),10);
        f.box(x,y+h+.192,1.16,w+.084,.043,.075,metal);
        for(let i=-2;i<=2;i++)f.box(x+i*.246*w,y+.163,1.155,.037,h,.043,drain);
        for(const q of [-1,1]){
            f.box(x+q*w*.5,y+.148,1.087,.047,h-.114,1.087,'#888c85',10);
            f.box(x+q*w*.5,y+h+.192,1.12,.047,.05,1.14,metal);
        }
        if(k%3===0){
            f.box(x,y+h+.173,1.076,w*.717,.161,.236,'#955640',1);
            f.face(x,y+h+.314,1.011,w*.863,.594,'#6d8738',12,.78);
        }
    }
    const blocks=[
        ['#dfcea7','#b8a27a','#eee4d0','#918268'],
        ['#b2c3bd','#7a918d','#dce3db','#767b79'],
        ['#dad4bf','#aeaa99','#ede8da','#78746d'],
        ['#ae7459','#91452e','#d1b08a','#6a5751'],
        ['#ddba93','#b98965','#eddbc6','#92806e'],
        ['#c5c6b3','#9fa792','#eee6d4','#696457']
    ];
    function building(s,j){
        const slot=j*48-12,z=slot+(rand()-.5)*3.11;
        const code=(j+5+(s===-1?3:0))%8;
        const brick=code===2||code===6;
        const cinema=code===0;
        const house=brick?3:([0,5,3,1,2,0,3,4][code]);
        const [paint,rust,cornice,stone]=blocks[house];
        const store=code!==3&&code!==7;
        const cols=brick?11:cinema?8:12;
        const width=cols*3.+1.81,H=brick?3.75:3.021;
        const floors=[2,4,2,4,3,3,2,4][code];
        const foot=store?4.324:3.676,top=foot+H*floors;
        const x=centre+s*(10.876+(brick?1.32:0)+rand()*1.14);
        const f=wall(V(x,0,z),V(0,0,s)),rim=width/2;
        const street=wall(V(centre+s*curb,0,z),V(0,0,s));
        at(x,z,-width*.48);
        const finish=brick?3:1;
        f.box(0,.01,0,width,top-.01,12.37,paint,finish,code,0,true);
        f.box(0,.03,.118,width+.14,.71,12.59,stone,4);
        f.box(0,foot-.17,.253,width+.383,.213,12.84,cornice);
        f.box(0,top-.48,.126,width+.219,.281,12.54,cornice);
        f.box(0,top-.17,.476,width+.891,.244,13.314,cornice);
        f.box(0,top+.051,.521,width+1.049,.101,13.418,metal);
        const roofH=brick?1.27:2.41;
        quad(f.pt(-rim-.434,top+.136,.413),f.pt(rim+.434,top+.136,.413),
            f.pt(rim-.533,top+roofH,-6.113),f.pt(-rim+.533,top+roofH,-6.113),'#74716e',5);
        quad(f.pt(-rim+.533,top+roofH,-6.113),f.pt(rim-.533,top+roofH,-6.113),
             f.pt(rim+.434,top+.136,-12.891),f.pt(-rim-.434,top+.136,-12.891),'#757375',5);
        for(const side of [-1,1]){
            const a=side*(rim+.43),b=side*(rim-.53);
            quad(f.pt(a,top+.126,-12.891),f.pt(a,top+.126,.413),f.pt(b,top+roofH,-6.108),f.pt(b,top+roofH,-6.121),'#78716b',5);
            const g=wall(f.pt(side*rim,0,-6.18),V(side*s,0,0));
            for(let k=0;k<floors;k++)for(let m=-1;m<=1;m++)panel(g,m*3.,foot+.625+k*H,0,1.437,1.824,cornice);
            f.box(side*(rim-.34),.68,.176,.591,top-.73,.202,rust,2);
            for(let k=0;k<floors+1;k++)f.box(side*(rim-.34),foot-.362+k*H,.236,.713,.118,.251,cornice);
            const a0=f.pt(side*(rim-.73),.52,.184),b0=f.pt(side*(rim-.73),top-.11,.184);
            beam(a0,b0,.087,.087,'#77827e');
            beam(a0,f.pt(side*(rim-.73),.387,.383),.087,.094,'#838883');
            f.box(side*(rim*.57),top+1.211,-4.76,1.38,1.733,1.218,'#99725b',3);
            f.box(side*(rim*.57),top+2.831,-4.641,1.621,.211,1.468,'#888787',2);
        }
        for(let k=0;k<floors;k++){
            const floor=foot+k*H;
            for(let n=0;n<cols;n++){
                const u=3.*(n-(cols-1)/2);
                const platform=!brick&&!cinema&&k<floors-1&&[1,4,7,10].includes(n);
                if(cinema&&k===1)continue;
                const y=floor+(platform?.243:.616);
                const h=platform?2.176:cinema?4.637:brick?2.466:1.689;
                const w=cinema?1.678:brick?2.08:(n%3===1?1.991:1.538);
                panel(f,u,y,0,w,h,brick?'#344345':pick([white,cornice,'#b4b1a6']));
                if(k===floors-1||brick)f.box(u,y+h+.133,.146,w+.425,.129,.167,cornice);
                if(platform)balcony(f,u,floor+.022,n===4,k+n);
                else if(!small&&(n+k*12+code)%11===0){
                    f.box(u+.281,y-.521,.418,.742,.434,.423,'#c7c9c4');
                    f.face(u+.107,y-.492,.424,.328,.329,metal,13);
                }
            }
        }
        if(store){
            for(let q=0;q<2;q++){
                const atX=(q-.5)*width*.494;
                const w=width*.495-.89;
                f.box(atX,.517,.049,w,3.54,.063,stone,2);
                const count=Math.floor(w/2.79),step=w/(count+.05);
                for(let l=0;l<count;l++) {
                    const u=atX+(l-(count-1)*.5)*step;
                    const entry=l===Math.floor(count*.5);
                    panel(f,u,entry?.24:.74,.067,step-.277,entry?2.473:1.97,entry?dusk:'#dbdbd1',true);
                    if(entry){
                        f.box(u,.239,.371,.086,2.526,.173,metal);
                        for(let side of [-1,1])f.box(u+side*.151,1.136,.401,.045,.367,.09,chalk);
                        f.box(u,.111,.73,step+.203,.127,.827,'#aba499',2);
                    }
                }
                const num=(code*2+q+(s===-1?3:0))%16;
                f.box(atX,2.868,.367,7.539,.987,.352,dusk);
                f.face(atX,2.891,.379,7.438,.941,white,11,num,.51);
                const ox=atX+(q?.5:-.5)*w*.67;
                f.box(ox,2.796,1.102,4.294,.134,1.133,labels[num][1]);
                f.face(ox,2.559,1.106,4.294,.238,labels[num][1],14);
            }
        }else{
            for(let n=0;n<cols;n++) {
                const x=3.*(n-(cols-1)/2);
                if(n!==2&&n!==9)panel(f,x,.953,0,1.53,1.76,cornice);
                else{
                    f.box(x,.188,.14,2.189,2.663,.184,metal);
                    panel(f,x,.231,.164,1.46,2.24,metal,true);
                    f.box(x,2.775,1.774,2.447,.214,1.779,stone);
                    f.box(x,.094,1.556,2.437,.233,1.622,'#999d98');
                }
            }
        }
        f.box(-rim+1.67,3.,.293,2.421,.43,.327,dusk);
        f.face(-rim+1.67,3.017,.301,2.344,.382,white,11,16+(j+4)%8,.05);
        // Darker, taller blocks behind courtyards, visible through the gaps.
        const g=wall(V(x+s*24.8,0,z+17),V(0,0,s));
        g.box(0,0,0,42.,16.+code*1.56,14.75,'#939589',15,code,0,true);
        street.box(0,.071,-4.619,width-.141,.61,.568,'#918770',4);
        for(let side of [-1,1]){
            street.box(side*(rim+1.77),0,-5.22,2.86,1.76,.326,'#878378',2);
            street.box(side*(rim+1.77),1.72,-5.148,3.04,.126,.51,'#aa9d87');
        }
    }


    function tree(s,z,height,bush=false){
        const x=centre+s*(curb+(bush?3.994:.742));
        const base=V(x,.13,z);
        at(x,z,bush?.517:1.817);
        const hue=pick(['#b9bf98','#b4c88c','#e1bf76','#9db881','#d3cfa4']);
        const stem=pick(['#585342','#4e453b','#c1b9a2']);
        const sway=s*(rand()-.5)*.436;
        const tip=V(x+sway,height*.96,z+(rand()-.5)*.451);
        if(!bush){
            beam(base,tip,height*.015,.028,stem,16,7);
            const pit=wall(base,V(0,0,s));
            pit.box(0,-.013,.683,1.31,.021,1.366,drain,13);
            for(const a of [-1,1])pit.box(a*.672,-.031,.714,.042,.054,1.441,metal);
        }
        const count=bush?2:(small?7:10);
        for(let i=0;i<count;i++){
            const t=bush?.5:((i+.171)/count);
            const dir=i*2.39+z;
            const size=height*(bush?.758:.205-.073*t)*(.953+rand()*.332);
            const r=(.081+.123*Math.sin(pi*(t+.104)))*height;
            const c=V(x+sway*t+r*Math.cos(dir),height*(bush?.66:.447+t*.526),z+r*Math.sin(dir));
            if(!bush){
                const origin=base.clone().lerp(tip,.182+t*.721);
                const bend=origin.clone().lerp(c,.42);bend.y-=.034*height;
                beam(origin,bend,.053,.041,stem,16,4);
                beam(bend,c,.042,.013,stem,16,4);
            }
            const tone=shade(hue,(.746+.55*t+rand()*.48)*(bush?.846:1));
            for(let k=0;k<3;k++){
                const m=dir+k*1.085;
                const f=V(Math.cos(m),0,Math.sin(m)).multiplyScalar(size);
                const h=V(-.096*Math.sin(m),1.,.092*Math.cos(m));
                if(k===2)h.set(Math.sin(m),.273,-Math.cos(m));
                h.multiplyScalar(size*(bush?.824:1.21));
                quad(c.clone().sub(f).sub(h),c.clone().add(f).sub(h),
                     c.clone().add(f).add(h),c.clone().sub(f).add(h),tone,12,t,rand());
            }
        }
    }
    function lamp(s,z){
        const x=centre+s*(curb+.44);
        at(x,z,.631);
        const p=(u,y,v)=>V(x-s*u,y,z+v);
        beam(p(0,.122,0),p(0,1.042,0),.193,.157,drain,0,9);
        beam(p(0,1.042,0),p(0,7.445,0),.123,.067,metal,0,8);
        beam(p(0,6.127,0),p(1.151,7.398,0),.035,.035,drain);
        beam(p(0,7.173,0),p(1.991,7.564,0),.061,.043,drain);
        const f=wall(V(x,0,z),V(0,0,s));
        f.box(0,7.467,2.733,.436,.148,.923,drain,0,0,0,true);
        f.box(0,7.372,2.706,.391,.099,.847,'#f8f2d3',9,.96,1,true);
        f.box(0,.934,.135,.268,.078,.271,'#b4b8af',0,0,0,true);
        for(let j=0;j<10;j++){
            const q=t=>p(0,7.247-4*t*(1-t)*.732,24*t);
            beam(q(j/10),q((j+1)/10),.011,.011,'#25272b',0,3);
        }
    }
    function stop(s,z){
        const x=centre+s*(curb+2.553);
        at(x,z,3.575);
        const f=wall(V(x,0,z),V(0,0,s));
        const blue='#37545d';
        f.box(0,2.751,1.943,6.834,.184,2.358,blue,0,0,0,true);
        f.box(0,2.727,1.876,6.545,.025,2.294,'#e2edf2',9,.57,.45);
        f.box(0,.831,.051,6.352,1.792,.124,'#c7cdbc',14,1.2,0,true);
        f.box(0,2.279,1.893,4.35,.482,.065,blue);
        f.face(0,2.296,1.898,4.261,.447,chalk,11,27,.281);
        for(let i=0;i<5;i++){
            const u=(-2+i)*1.579;
            f.box(u,.122,.136,.122,2.67,.217,blue);
            f.box(u,.161,.182,.194,.373,.296,drain);
        }
        for(const v of [-3.165,3.165]){
            f.box(v,.129,1.545,.123,2.643,.118,blue,0,0,0,true);
            f.box(v,.842,1.432,.059,1.127,1.31,blue,10);
            f.box(v,.129,1.546,.162,.282,.127,drain);
        }
        for(let i=0;i<4;i++)f.box(-.463,.534,.924-i*.142,4.295,.064,.125,'#85533b',1);
        for(let i=0;i<3;i++)f.box(-.465,.792+i*.143,.384,4.295,.129,.054,'#8f5e3d',1);
        for(let k of [-1,1])f.box(-.467+k*1.694,.122,.91,.12,.43,.518,drain);
        f.box(2.36,1.034,.225,1.16,1.296,.088,dusk);
        f.face(2.36,1.072,.231,1.079,1.214,chalk,17);
        const line=V(x-s*1.836,0,z-4.635*s);
        at(line.x,line.z,.67);
        beam(line,line.clone().add(V(0,3.177,0)),.053,.053,metal);
        const frame=wall(line,V(0,0,s));
        frame.box(0,2.271,.117,.733,1.069,.165,'#14549a',0,0,0,true);
        frame.face(0,2.296,.127,.684,1.021,white,18);
    }
    function crossing(s,z){
        const x=centre+s*(curb+.374);
        at(x,z,.53);
        const a=V(x,.131,z),b=V(x,3.196,z);
        beam(a,b,.042,.041,aluminium);
        for(let q of [-1,1]){
            const f=wall(V(x,0,z),V(q,0,0));
            f.box(0,2.295,.098,.925,.925,.101,'#badd41');
            f.face(0,2.399,.103,.714,.714,'#194e99',19);
        }
        const g=wall(a,V(0,0,s));
        for(let q of [-1,1]){
            for(let i=0;i<4;i++){
                const u=q*(3.073+i*1.796);
                g.box(u,.0,.201,.055,.816,.061,metal);
                for(const y of [.107,.741])g.box(u,.0+y,.189,1.806,.053,.056,metal);
                for(const r of [-1,1])beam(g.pt(u-r*.884,.126,.159),g.pt(u+r*.884,.756,.159),.016,.016,metal,0,4);
            }
        }
    }
    for(const s of [-1,1]){
        for(let j=-4;j<4;j++)building(s,j);
        const x=centre+s*curb;
        for(let j=-8;j<8;j++){
            const z=j*24.;
            at(x,z);
            const f=wall(V(x,0,z),V(0,0,s));
            f.box(0,-.062,-.241,24.,.196,4.344,'#aea69b',6,0,0,true);
            f.box(0,-.042,0,24.,.181,.242,'#bcb6af',4,0,0,true);
            f.box(0,-.066,-4.59,24.,.122,1.07,'#777c41',2);
            lamp(s,z-4.473);
            if((j+8)%4===1)stop(s,z+1.414);
            else{
                for(let k=0;k<5;k++)tree(s,z+k*1.257-.814,.915+rand()*.42,true);
            }
            if(j%2===0)crossing(s,z+7.86);
            for(let k=0;k<3;k++){
                const u=z+(k-1)*7.15+(rand()-.5)*1.75-1.42;
                if((j+8)%4===1&&k===1||Math.abs(u-z+4.473)<1.76)continue;
                tree(s,u,6.823+rand()*3.867);
            }
        }
    }
    const geo=new T.BufferGeometry();
    for(const [key,dat,size] of [['position',p,3],['uv',t,2],['tone',tone,3],['normal',normal,3],['blockInfo',meta,3],['origin',pin,3]])
        geo.setAttribute(key,new T.Float32BufferAttribute(dat,size));
    geo.setIndex(index);
    return {geo,leaves:foliage(rand),words:letters()};
}


export const cityPaving=`
if(urban>.5) {
    // All markings are in world metres. At crossings, interrupt both centre and margin lines.
    float w=abs(lane);
    float crossStreet=abs(mod(p.y+14.25,48.)-24.);
    float inWalk=stripe(crossStreet,1.79)*(1.-smoothstep(4.811,5.13,w));
    float bars=inWalk*stripe(fract((lane+.032)*1.12)-.5,.279);
    float whiteMark=max(stripe(lane,.066)*stripe(fract(p.y/6.)-.5,.238),stripe(w-4.457,.077));
    whiteMark=whiteMark*smoothstep(2.718,3.719,crossStreet);
    float apron=smoothstep(4.683,5.277,w);
    float dust0=apron*.823+smoothstep(.0,.137,abs(grain))*.054;
    vec3 pavement=vec3(.119,.121,.126)*(.974-.09*tire-.17*cracks)+.133*grain+.047*field;
    pavement=mix(pavement,sand*.65,dust0);
    // Stagger utility covers, expansion joints and gutter inlets.
    vec2 uf=vec2(lane-.984,mod(p.y+12.7,32.)-16.);
    float r=length(uf);
    float ring=stripe(r-.402,.037);
    float ridges=stripe(fract((uf.x+uf.y)*16.)-.5,.107)+stripe(fract((uf.x-uf.y)*16.)-.5,.107);
    vec3 cover=vec3(.101,.084,.063)*(.76+.337*ridges+.317*grain+.267*stripe(fract(r*6.37)-.5,.114));
    pavement=mix(pavement,cover,max(stripe(r,.344),ring));
    float inlet=stripe(w-5.027,.185)*stripe(fract((p.y-3.891)/12.)-.5,.0446);
    float slots=stripe(fract(p.y*11.47)-.5,.294)*stripe(w-5.027,.132);
    pavement=mix(pavement,vec3(.061,.053,.041)*(1.-.864*slots),inlet);
    vec3 paint=vec3(.843,.826,.735);
    if(bars>.05&&fract((lane+.031)*.56)<.5)paint=vec3(.992,.604,.12);
    pavement=mix(pavement,paint,sat(max(whiteMark,bars))*(.757+.413*grain-.269*cracks));
    float roadJoint=stripe(w-5.214,.037);
    float moss=smoothstep(5.36,5.667,w);
    pavement=mix(pavement,grass*.566,moss);
    pavement*=1.-.325*roadJoint;
    pavement=mix(pavement,vec3(.893,.929,.937)+.194*grain,sky.z*(1.-.638*tire)*sat(.616+.828*field+.377*grain+apron*.618));
    float darkening=1.-.516*apron;
    albedo=pavement*darkening;
    wet=sky.y*sat(.742+1.702*field+.294*rough-.169*tire);
}
`;
export const cityLight=`
if(urban>.5){
    vec2 sidewalk=vec2(abs(lane),p.y);
    float toPost=mod(p.y+4.473+12.,24.)-12.;
    float cone=exp(-sq(toPost*.173)-sq((sidewalk.x-3.8)*.194));
    float shapes=.766+.284*smoothstep(0.,.26,field+.232*(rough+.533*grain));
    if(sky.x<.5&&sidewalk.x<13.){
        float shade=shadeAt(vec3(p.x,0.,p.y));
        vec2 st=.5+vec2(-loc.x,-loc.z-1.169)*.125;
        float body=texture2D(imprint,st).b;
        shade=max(shade,body);
        rgb*=mix(vec3(1.055,1.016,.983),vec3(.443,.54,.633),shade*(1.-.823*max(sky.y,sky.z)));
    }
    rgb+=sky.x*cone*albedo*vec3(1.34,.887,.451)*shapes;
    // Reflections of the same buildings and vehicle rendered from the current viewpoint.
    if(sky.y>.5&&abs(lane)<5.345){
        vec2 rr=gl_FragCoord.xy/max(screenPixels,vec2(1.));
        vec2 wr=vec2(.0043*grain+.0064*field,.018*(rough-.38*grain)+.0035*noise.b);
        vec4 under=texture2D(vanMirror,clamp(rr+wr,vec2(.001),vec2(.999)));
        float size=sat(.079+.674*fresnel+.168*sky.x);
        vec3 layer=mix(fogColor(reflected)*.61,under.rgb,under.a);
        rgb=mix(rgb*.734,layer*.764,sat(size*wet));
        float highlight=exp(-sq((abs(lane)-3.449)*1.085)-sq(toPost*.341));
        rgb+=highlight*vec3(1.439,1.018,.569)*sky.x*(.354+grain);
    }
}
`;
const vCity=`
varying vec3 loc;
varying vec3 block;
varying vec2 tex;
varying vec3 tint;
varying vec3 wallPoint;
varying vec3 norm;
varying float reveal;
attribute vec3 tone;
attribute vec3 blockInfo;
attribute vec3 origin;
uniform float below;
void main(){
    vec3 p=position;
    p.z+=mod(origin.y-road.x+192.,384.)+road.x-192.-origin.y;
    block=blockInfo;
    tint=tone;
    tex=uv;
    wallPoint=p;
    norm=normal;
    float kind=blockInfo.x;
    float reach=length(cameraPosition.xz+vec2(.0,1.15));
    vec3 pivot=drive(vec3(origin.x,0.,p.z+origin.y-position.z));
    vec2 chase=(cameraPosition.xz+vec2(.0,1.15))/max(reach,.041);
    vec2 ref=pivot.xz+vec2(.0,1.15);
    float along=dot(ref,chase);
    float off=abs(dot(ref,vec2(chase.y,-chase.x)));
    float w=origin.z;
    reveal=1.;
    if(w>0.){
        float cover=smoothstep(.43,1.372,along)*(1.-smoothstep(reach+w+1.175,reach+w+3.71,along));
        cover*=1.-smoothstep(w+2.617,w+4.917,off);
        reveal=1.-smoothstep(2.671,3.425,reach)*cover;
    }else if(w<0.){
        float side=sign(origin.x-1.785);
        reveal=1.-smoothstep(abs(origin.x)-1.973,abs(origin.x)-.086,cameraPosition.x*side)*
                (1.-smoothstep(-w+1.,-w+13.,abs(pivot.z-cameraPosition.z)));
    }
    if(reveal<.001||abs(p.z+origin.y-position.z-road.x)>187.){gl_Position=vec4(0.,0.,3.,1.);return;}
    if(kind>11.5&&kind<12.5)p.x+=.053*sin(road.w*1.41+p.z*1.364+p.x)*uv.y;
    loc=drive(p);
    if(below>.5)loc.y=-.036-loc.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(loc,1.);
}`;
const fCity=`
varying vec3 loc;
varying vec3 block;
varying vec2 tex;
varying vec3 tint;
varying vec3 wallPoint;
varying vec3 norm;
varying float reveal;
uniform sampler2D letters;
uniform sampler2D leaves;
uniform float below;
float aa(float v,float w) {
    float fw=max(.0004,min(.31,fwidth(v)))*.713;
    return 1.-smoothstep(w-fw,w+fw,abs(v));
}
float border(vec2 uv,vec2 inset){
   return max(aa(abs(uv.x-.5)-.5,inset.x),aa(abs(uv.y-.5)-.5,inset.y));
}
vec3 glass(vec2 p,vec3 n,vec3 pos,vec3 ray,bool shop){
    // Parallax on an inset pane, warm, independently lit interiors and recessed frames.
    vec3 eye=vec3(ray.x,below>.5?-ray.y:ray.y,ray.z);
    vec2 r=vec2(dot(eye,vec3(n.z,0.,-n.x)),eye.y)/max(.37,abs(dot(eye,n)));
    vec2 inner=p+r*(shop?.151:.186);
    vec3 refl=reflect(eye,n);
    float id=block.y,t=block.z;
    float street=.5+.5*step(.4,fract(pos.z*.19));
    float curb=smoothstep(-.14,.229,refl.y+.04*sin((pos.z+3.*refl.z)*.78));
    float flecks=1.-smoothstep(.392,.441,abs(fract(inner.x*3.928+id)-.5));
    float cutout=smoothstep(.162,.221,min(inner.x,1.-inner.x));
    float slats=1.-.199*aa(fract(inner.y*27.3)-.5,.057);
    float curtain=.79+.141*(.55*sin(inner.x*59.)+sin(inner.x*31.+t));
    float inside=shop?.36+flecks*.139+slats*.349:mix(curtain,.31+slats*.156,cutout*step(.296,id));
    float lit=step(shop?.18:.57,id);
    vec3 room=mix(vec3(.051,.064,.076),vec3(.397,.273,.156),t*.71);
    vec3 warm=mix(vec3(1.133,.562,.212),vec3(.929,.779,.611),t);
    vec3 roomColor=room*inside*(1.-.928*sky.x)+warm*sky.x*inside*lit*(shop?1.13:.817);
    float highlight=aa(inner.y-.829,.036)*aa(inner.x-.5,.291);
    if(shop)roomColor+=warm*highlight*lit*(.473+sky.x);
    vec3 earth=vec3(.034,.058,.066)*(.764+.373*street);
    vec3 window=mix(earth,fogColor(refl)*.534,curb);
    float incidence=sq(1.-sat(abs(dot(eye,n))));
    window=mix(roomColor,window,sat(.342+incidence*.63+.262*curb-.298*sky.x));
    float style=step(.343,t);
    float m=shop?.012:.0186;
    float vertical=max(aa(p.x-.5,m),style*.91*aa(p.x-.744,.009));
    float head=aa(p.y-.743,m)*max(step(id,.633),float(shop));
    float mullion=max(max(head,vertical),border(p,vec2(.038,.037)));
    vec3 bars=mix(vec3(.71,.702,.591),vec3(.103,.158,.147),step(.76,id));
    if(shop)bars=vec3(.213,.247,.221);
    float ao=.57+.43*smoothstep(0.,.21,min(p.x,min(1.-p.x,1.-p.y)));
    return mix(window*ao,bars*(.92-.847*sky.x),mullion);
}
void main(){
    if(reveal<.999&&reveal<=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
    vec3 pos=wallPoint;
    vec3 n=normalize(norm);
    vec3 eye=normalize(loc-cameraPosition);
    int k=int(floor(.5+block.x));
    vec2 uv=vec2(abs(n.z)>.65?pos.x:pos.z,pos.y);
    if(abs(n.y)>.65)uv=pos.xz;
    vec3 marks=texture2D(gravel,uv*.215).rgb;
    float weather=texture2D(gravel,uv*.057).g;
    float grain=marks.r-.5;
    float mottling=(weather-.5)*.371+(marks.g-.5)*.218+grain*.226;
    vec3 c=tint;
    vec3 emission=vec3(.0);
    if(k==1||k==2||k==3||k==4||k==5||k==6||k==15){
        c*=.98+mottling;
        if(k==3){
            vec2 brick=uv*vec2(3.887,12.866);
            brick.x+=step(.5,fract(brick.y*.5))*.5;
            float bw=fwidth(brick.y);
            float joint=border(fract(brick),vec2(.024,.043));
            float tint=.84+.273*fract(sin(dot(floor(brick),vec2(23.61,17.73)))*4968.);
            c=mix(c,mix(c*tint,vec3(.466,.404,.337),joint*.56),1.-smoothstep(.43,1.763,bw));
        }else if(k==4||k==6||k==2){
            vec2 grid=uv/(k==6?vec2(.773,.481):k==4?vec2(1.,.276):vec2(2.396,1.533));
            float v=border(fract(grid),vec2(.007,.009));
            c*=1.-.213*v;
            if(k==6){
                float j=abs(abs(pos.x-1.785)-5.86);
                c*=.873+.131*smoothstep(0.,.83,j);
            }
        }else if(k==5){
            float ribs=aa(fract(pos.z*2.83)-.5,.052);
            c*=1.-.311*ribs;
        }else if(k==15){
            vec2 repeats=fract(uv/vec2(3.11,3.14));
            c=mix(c,vec3(.039,.071,.089),1.-border(repeats,vec2(.193,.233)));
        }
    }else if(k==9){
        emission=vec3(2.612,1.898,.893)*block.z*sky.x;
    }else if(k==10){
        c*=.78+.221*abs(cos(uv.x*38.))+mottling;
    }else if(k==11){
        vec2 id=vec2(mod(block.y,2.),15.-floor(block.y/2.));
        c=texture2D(letters,(id+.012+.976*tex)*vec2(.5,.0625)).rgb;
        emission=c*sky.x*block.z;
    }else if(k==12){
        vec4 leaf=texture2D(leaves,tex);
        if(leaf.a<.32)discard;
        c*=leaf.rgb*1.697;
        c*=.883+.354*tex.y;
        n=normalize(vec3(n.x,.38+.636*tex.y,n.z));
        float frost=smoothstep(.207,.75,.73*tex.y+.42*weather+leaf.g*.38-.146);
        c=mix(c,vec3(.618,.709,.743)*(.481+1.056*leaf.g+grain*.11),sky.z*(.277+.619*frost));
    }else if(k==13){
        float rings=aa(fract(length((tex-.5))*11.)-.5,.217);
        c*=.37+.635*rings;
    }else if(k==14){
        c=mix(c,vec3(.772,.784,.737),.765*step(.5,fract(tex.x*16.)));
    }else if(k==16){
        c*=.537+.597*weather-.36*aa(marks.b*.31+fract(uv.y*4.293)-.31,.04)+.281*grain;
    }else if(k==17){
        vec2 paper=tex*vec2(1.,3.);
        c=tex.y>.864?vec3(.123,.292,.283):vec3(.637,.663,.593)*(1.-.59*aa(fract(paper.y*15.)-.5,.094)*aa(tex.x-.47,.39));
    }else if(k==18){
        vec2 v=(tex-.5)*vec2(.701,1.);
        if(max(abs(v.x)*3.947,abs(v.y)*2.65)<1.){
            c=vec3(.87,.86,.784);
            if((abs(v.x)<.186&&abs(v.y)<.22)||length(vec2(abs(v.x)-.132,v.y+.211))<.047)c=vec3(.033,.043,.049);
            if(abs(v.x)<.166&&abs(v.y-.084)<.096)c=vec3(.826,.844,.853);
        }else c=vec3(.017,.107,.316);
    }else if(k==19){
        vec2 q=tex-.5;
        float cy=q.y+.1;
        float sign0=step(-.347,q.y)*step(q.y,.394-abs(q.x)*1.74);
        c=mix(tint,vec3(.898),sign0);
        float man=max(aa(q.x-.036+cy*.33,.039)*aa(cy-.105,.117),aa(length(q-vec2(-.024,.175)),.048));
        float legs=aa(abs(q.x-.043)-max(-cy,0.)*.731,.029)*aa(cy+.078,.108);
        c=mix(c,vec3(.031),max(man,legs));
    }
    float light=max(dot(n,sun),.0);
    float overcast=max(sky.y,sky.z);
    float diffuse=mix(.55+.97*light,.623+.21*n.y,overcast);
    float ao=.47+.53*smoothstep(.115,1.595,pos.y);
    if(abs(n.y)>.51)ao=1.;
    float cone=exp(-sq((mod(pos.z+16.473,24.)-12.)*.171)-sq((abs(pos.x-1.785)-4.673)*.223));
    vec3 ambient=mix(vec3(1.10,1.013,.928)*diffuse,vec3(.128,.173,.253)+cone*vec3(1.39,.891,.516)*exp(-sq((pos.y-2.85)*.224)),sky.x);
    if(n.y>.4&&k!=12)c=mix(c,vec3(.891,.917,.932),sky.z*.811);
    if(sky.x<.5&&abs(pos.x-1.785)<17.79&&k!=12&&n.y>-.31){
        float shade=shadeAt(pos);
        ambient*=mix(vec3(1.),vec3(.479,.557,.676),shade*(1.-.836*overcast));
    }
    vec3 col=ambient*c*ao+emission;
    if(k==7||k==8)col=glass(tex,n,pos,eye,k==8);
    if(below<.5)col=applyHeadlamp(col,loc);
    gl_FragColor=vec4(aerial(col,loc),1.);
`;
export function town(mesh,small,uniforms,vertexCommon,common,finish,sky,paint,renderer){
    const {geo,leaves,words}=geometry(small);
    const depth=bakeStreetShade(renderer,geo,leaves,small);
    paint.u.streetSun.value=uniforms.streetSun.value=depth.texture;
    uniforms.letters={value:words};uniforms.leaves={value:leaves};uniforms.below={value:0};
    const obj=mesh(geo,vertexCommon+vCity,common+fCity+finish+'}');
    obj.name='Заводская улица';
    const material=new T.ShaderMaterial({vertexShader:vertexCommon+vCity,fragmentShader:common+fCity+'}',
        uniforms:{...uniforms,below:{value:1}},side:T.DoubleSide,toneMapped:false});
    const mirror=new T.Mesh(geo,material);
    mirror.frustumCulled=false;
    mirror.name='Отражение улицы';
    obj.visible=mirror.visible=false;
    // Camera-independent probe of the actual street, excluding the moving vehicle.
    // Keep the six images off the main scene to avoid sampling their own target.
    const cube=new T.WebGLCubeRenderTarget(small?96:192,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    const eye=new T.CubeCamera(.094,216.,cube);
    eye.position.set(0,1.32,-1.15);
    const bank=new T.Scene(),skyline=new T.Mesh(geo,obj.material),vault=new T.Mesh(sky.geometry,sky.material);
    skyline.frustumCulled=vault.frustumCulled=false;vault.renderOrder=10;
    const floor=new T.Mesh(new T.PlaneGeometry(333,333),new T.MeshBasicMaterial({color:0x56595a,toneMapped:false}));
    floor.rotation.x=-Math.PI*.5;floor.position.y=-.018;
    bank.add(skyline,vault,floor);
    let z=-1.e6,yaw=2,variant=-1,side=2,casts=0;
    function probe(renderer,s){
        const k=s.land+(s.dark?10:0);
        const t=s.travel||0,a=s.yaw||0,x=s.lateral||0;
        if(variant!==k||Math.abs(t-z)>(small?.378:.232)||Math.abs(yaw-a)>.022||Math.abs(side-x)>.117){
            floor.material.color.set(s.dark?0x18202e:s.land===7?0xc1cad3:s.land===6?0x344351:0x56595a);
            eye.update(renderer,bank);
            variant=k;z=t;yaw=a;side=x;casts++;
        }
        paint.u.streetMap.value=cube.texture;
    }
    return {obj,mirror,probe,depth,get casts(){return casts}};
}

