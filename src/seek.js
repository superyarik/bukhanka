/** A plain file server can omit Range support. In this case only, give the
 * player a seekable blob. Pages and file:// retain native MP4 playback. */
export function prepareFilm(v,notice){
    const stop=new AbortController(), options={signal:stop.signal};
    let tempURL;
    async function metadata(event){
        const ranges=v.seekable, src=v.currentSrc;
        if(!/^https?:/.test(src)||new URL(src).origin!==location.origin||
           (ranges.length&&ranges.end(ranges.length-1)+.25>=v.duration))return;
        event.stopImmediatePropagation();
        const auto=v.autoplay;
        v.autoplay=false;v.pause();v.removeAttribute('src');v.load();
        notice('Подготовка видео для перехода по главам…');
        try{
            const response=await fetch(src,{...options,credentials:'omit'});
            if(!response.ok)throw Error('HTTP '+response.status);
            const bytes=await response.blob();
            if(stop.signal.aborted)return;
            tempURL=URL.createObjectURL(bytes);
        }catch{if(stop.signal.aborted)return}
        notice('');
        v.autoplay=auto;v.src=tempURL||src;
    }
    v.addEventListener('loadedmetadata',metadata,{...options,once:true});
    return ()=>{
        stop.abort();
        if(tempURL)URL.revokeObjectURL(tempURL);
    };
}
