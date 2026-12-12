import { build } from 'esbuild';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
const outdir='dev/.preview-build';
await mkdir(outdir,{recursive:true});
await build({entryPoints:['src/boyDesktopStage.ts','src/companionConfirmationPreview.ts','src/menuMain.ts'],outdir,bundle:true,format:'esm',target:'es2022',assetNames:'assets/[name]-[hash]',publicPath:'/dev/.preview-build',loader:{'.png':'file','.webp':'file','.jpg':'file','.svg':'file','.m4a':'file','.mp3':'file','.wav':'file'},define:{'import.meta.env.DEV':'false','import.meta.env.MODE':'"web-review"'},logLevel:'warning'});
for(const [src,name,entry] of [['dev/companion-confirmation-preview.html','companion-confirmation-preview.html','companionConfirmationPreview'],['dev/boy-stage.html','boy-stage.html','boyDesktopStage'],['menu.html','menu.html','menuMain']]){
 let html=await readFile(src,'utf8');
 const hasCss=await access(`${outdir}/${entry}.css`).then(()=>true,()=>false);
 html=html.replace(/<script type="module" src="\/src\/[^\"]+"><\/script>/,`${hasCss?`<link rel="stylesheet" href="/dev/.preview-build/${entry}.css">`:''}<script type="module" src="/dev/.preview-build/${entry}.js"></script>`);
 html=html.replace('/dev/boy-stage.html','/dev/.preview-build/boy-stage.html').replace('/menu.html?','/dev/.preview-build/menu.html?');
 await writeFile(`${outdir}/${name}`,html);
}
console.log('完整预览已更新：/dev/.preview-build/companion-confirmation-preview.html');
