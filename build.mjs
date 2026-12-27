/** Rebuild the static viewer from the exported Blender assets in docs/assets. */
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const file=(name,encoding='utf8')=>fs.readFileSync(path.join(root,name),encoding);
const assets=JSON.parse(file('src/files.json'));
const app=await build({entryPoints:[path.join(root,'src/app.js')],platform:'browser',format:'iife',target:'es2022',bundle:true,treeShaking:true,minify:true,legalComments:'inline',write:false});
const rows=[],hints=[];
for(const [id,{path:url,inline,small}] of Object.entries(assets)){
    if(id==='preview')continue;
    const tag='<script type="application/octet-stream" id="'+id+'"';
    function version(name){
        const data=file('docs/'+name,null);
        const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
        return name+'?v='+hash;
    }
    if(['b-core','b-light','b-tri','b-model'].includes(id))hints.push(version(url));
    const body=inline?'>'+file('docs/'+url,'base64'):' data-file="'+version(url)+'"'+(small?' data-small="'+version(small)+'"':'')+'>';
    rows.push(tag+body+'</script>');
}
const notices=['three/LICENSE','meshoptimizer/LICENSE.md','lucide/LICENSE'].map(p=>p.split('/')[0]+'\n'+file('node_modules/'+p));
notices.push('apple-design-skill\n'+file('src/LICENSE-apple-design-skill.txt'));
const legal=notices.join('\n\n').replaceAll('</','<\\/');
const markup=file('src/app.html')
    .replace('<meta charset="utf-8">','<meta charset="utf-8">\n<script>window.uazPrefetch=new Map('+JSON.stringify(hints)+'.map(u=>[u,fetch(u,{credentials:"omit"}).catch(()=>null)]));</script>')
    .replace('[[data:startup.webp]]',()=>file('docs/'+assets.preview.path,'base64'))
    .replace('<!--skin-->',()=>'<style>'+file('src/system.css')+'\n'+file('src/style.css')+'</style>')
    .replace('<!--thumbs-->','')
    .replace('</head>',()=>'<script type="text/plain" id="licenses">'+legal+'</script>\n</head>')
    .replace('<!--code-->',()=>rows.join('\n')+'\n<script>'+app.outputFiles[0].text.replaceAll('</script>', '<\\/script>')+'</script>');
fs.writeFileSync(path.join(root,'docs/index.html'),markup);
console.log('docs/index.html · '+(Buffer.byteLength(markup)/1048576).toFixed(2)+' MiB');
