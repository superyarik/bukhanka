/** GitHub Pages only. The offline project imports film.js directly.
 * Insert the iframe only when someone explicitly requests the movie.
 * Native playback remains usable without the YouTube player or its JS API.
 */
import {playerHTML as localHTML,attachFilm as attachLocal,enterShot} from './film.js';
const clip='URph8tUsNZQ';
const host='https://www.youtube-nocookie.com';
let library;
function loadAPI(){
    if(window.YT?.Player)return Promise.resolve(window.YT);
    if(library)return library;
    library=new Promise((resolve,reject)=>{
        const tag=document.createElement('script');
        const ready=window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady=()=>{
            resolve(window.YT);
            if(typeof ready==='function')ready();
        };
        tag.async=true;tag.src='https://www.youtube.com/iframe_api';
        tag.onerror=()=>{
            tag.remove();window.onYouTubeIframeAPIReady=ready;library=null;
            reject(new Error('YouTube API unavailable'));
        };
        document.head.appendChild(tag);
    });
    return library;
}
export function playerHTML(icon){
    // The local video inside a template has no browsing context or downloads.
    return '<template id="nativeTemplate">'+localHTML(icon)+'</template>';
}
function formatTime(value){return Math.max(0,Number.isFinite(value)?value:0)}
export function attachFilm(ui,body){
    const header=document.querySelector('#modalHeading');
    const template=body.querySelector('template');
    const tabs=document.createElement('div');
    tabs.id='filmSource';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Видеоплеер');
    tabs.innerHTML='<button data-source="youtube">YouTube</button><button data-source="mp4">MP4</button>';
    header.textContent='Фильм';header.after(tabs);
    let release,disposed=false;
    const show=source=>{
        release?.();
        ui.filmSource=source;
        for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.source===source));
        const markup=template.content.cloneNode(true);
        const bar=markup.querySelector('#filmBar');
        if(source==='mp4'){
            const video=markup.querySelector('video');
            let objectURL='';
            const stop=new AbortController();
            // Python's basic development server ignores byte ranges. Chromium
            // reports [0,0] as seekable. Firefox reports a short initial range.
            // In both cases an early chapter selection is otherwise truncated.
            // Keep normal range playback on Pages. Give a non-seekable response
            // one local blob URL, then let the same chapter/3D handler take over.
            video.addEventListener('loadedmetadata',async event=>{
                const ranges=video.seekable;
                if(ranges.length&&ranges.end(ranges.length-1)+.25>=video.duration)return;
                const src=video.currentSrc;
                if(!src.startsWith(location.origin+'/'))return;
                event.stopImmediatePropagation();
                video.autoplay=false;video.pause();video.removeAttribute('src');video.load();
                const status=document.createElement('p');status.id='filmHelp';status.setAttribute('role','status');
                status.textContent='Подготовка видео для перехода по главам…';body.append(status);
                try{
                    const file=await fetch(src,{signal:stop.signal,credentials:'omit'});
                    if(!file.ok)throw Error('HTTP '+file.status);
                    const bytes=await file.blob();
                    if(stop.signal.aborted)return;
                    objectURL=URL.createObjectURL(bytes);
                }catch{if(stop.signal.aborted)return}
                status.remove();
                video.autoplay=true;video.src=objectURL||src;
            },{once:true});
            body.replaceChildren(markup);
            attachLocal(ui,body);
            release=()=>{
                if(video.readyState>0&&!video.seeking)ui.filmTime=video.ended?0:video.currentTime;
                video.pause();
                video.remove();video.removeAttribute('src');video.load();
                stop.abort();
                if(objectURL)URL.revokeObjectURL(objectURL);
            };
            return;
        }
        const frame=document.createElement('iframe');
        const start=formatTime(ui.pendingFilm??ui.filmTime);
        ui.pendingFilm=null;
        const url=new URL('/embed/'+clip,host);
        url.search=new URLSearchParams({enablejsapi:'1',playsinline:'1',rel:'0',origin:location.origin});
        if(start>=1)url.searchParams.set('start',Math.floor(start));
        frame.id='youtubePlayer';frame.title='УАЗ «Буханка» в 3D · Фильм на YouTube';
        frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';frame.src=url.href;
        // A newly inserted iframe has an initial about:blank document.
        // Delay the API handshake until its origin has actually changed.
        const loaded=new Promise(done=>frame.addEventListener('load',done,{once:true}));
        body.replaceChildren(frame,bar);
        const chapters=bar.querySelector('select');
        const go=bar.querySelector('#fromFilm');
        const times=Array.from(chapters.options,opt=>+opt.value);
        let player,ready=false,live=true,at=start,seeking=null,timer;
        const mark=t=>{
            at=t;ui.filmTime=t;
            let index=0;
            while(index+1<times.length&&times[index+1]<=t+.0005)index++;
            if(chapters.selectedIndex!==index)chapters.selectedIndex=index;
        };
        mark(start);
        const sample=()=>{
            if(!live||!ready||!frame.isConnected)return;
            const state=player.getPlayerState?.();
            if(state===0){ui.filmTime=0;return}
            if(state!==1&&state!==2&&state!==3)return;
            const t=player.getCurrentTime?.();
            if(!Number.isFinite(t))return;
            if(seeking!==null&&Math.abs(t-seeking)>1.3)return;
            seeking=null;
            mark(t);
        };
        const hint=()=>{
            if(!live||!frame.isConnected||body.querySelector('#filmHelp'))return;
            const note=document.createElement('p');note.id='filmHelp';note.setAttribute('role','status');
            note.textContent='Если YouTube недоступен, выберите MP4. Главы и переход в 3D сохранятся.';
            body.append(note);
        };
        const deadline=setTimeout(hint,14000);
        const seek=t=>{
            mark(t);
            if(ready&&typeof player?.seekTo==='function'){
                seeking=t;
                player.seekTo(t,true);
            }else{
                ui.pendingFilm=t;
                show('mp4');
            }
        };
        chapters.addEventListener('change',()=>seek(+chapters.value));
        go.onclick=e=>{e.stopPropagation();sample();enterShot(ui.a,at)};
        const onReady=ev=>{
            if(!live)return;
            player=ev.target;
            clearTimeout(deadline);
            ready=true;frame.dataset.ready='true';
            body.querySelector('#filmHelp')?.remove();
            timer=setInterval(sample,213);
        };
        const onError=()=>{ready=false;frame.dataset.ready='false';hint()};
        Promise.all([loadAPI(),loaded]).then(([YT])=>{
            if(!live||!frame.isConnected)return;
            player=new YT.Player(frame,{host,events:{onReady,onError,onStateChange:sample}});
        }).catch(hint);
        release=()=>{
            sample();
            live=false;
            clearInterval(timer);clearTimeout(deadline);
            try{player?.destroy?.()}catch{}
            frame.remove();body.querySelector('#filmHelp')?.remove();
        };
    };
    tabs.addEventListener('click',e=>{
        const choice=e.target.closest('button')?.dataset.source;
        if(!choice||choice===ui.filmSource||disposed)return;
        e.stopPropagation();show(choice);
    });
    ui.closeFilm=()=>{
        if(disposed)return;
        disposed=true;
        release?.();tabs.remove();ui.closeFilm=null;
    };
    show(ui.filmSource||'youtube');
}
