/** Local single-file editions have inline payloads. Hosted editions can
 * stream independent files, with smaller texture maps on narrow devices. */
export async function readBytes(src,small=false){
    const url=(small&&src.dataset.small)||src.dataset.file;
    if(!url){
        const encoded=src.textContent.trim();
        return typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    }
    const key=src.id,bar=document.getElementById('loadBar');
    for(let i=0;i<2;++i){
        try {
            const pending=window.uazPrefetch?.get(url);
            if(pending)window.uazPrefetch.delete(url);
            const response=(pending&&await pending)||await fetch(url,{cache:i?'reload':'default',credentials:'omit'});
            if(!response.ok)throw Error('HTTP '+response.status+' · '+key);
            if((key!=='b-points'&&key!=='b-core')||!response.body||!bar)return new Uint8Array(await response.arrayBuffer());
            const total=Number(response.headers.get('Content-Length'));
            if(!Number.isFinite(total)||total<1||total>64*1024*1024||response.headers.has('Content-Encoding'))return new Uint8Array(await response.arrayBuffer());
            const bytes=new Uint8Array(total),reader=response.body.getReader();
            let pos=0;
            while(true){
                const {done,value}=await reader.read();
                if(done)break;
                bytes.set(value,pos);pos+=value.length;
                const f=Math.round(100*(.08+.40*pos/total));
                bar.firstElementChild.style.width=f+'%';
                bar.setAttribute('aria-valuenow',String(f));
                const state=document.getElementById('loadState');
                if(state)state.textContent='Геометрия · '+(pos/1048576).toFixed(1).replace('.',',')+' из '+(total/1048576).toFixed(1).replace('.',',')+' МБ';
            }
            if(pos!==total)throw Error('Incomplete file · '+key);
            return bytes;
        }catch(e){
            if(i)throw e;
            await new Promise(resolve=>setTimeout(resolve,480));
        }
    }
}
