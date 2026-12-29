// Publish an explicit asset allowlist; native game packages and extraction dumps never enter this build.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {preservePreviousPageAssets} from './pages-asset-retention.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),out=path.join(root,'dist-pages'),app=path.join(out,'play');
const manifest=JSON.parse(await fs.readFile(path.join(root,'public/generated/manifest.json'),'utf8'));
// Chapters that run on their own compiled battle code name their tracks.
const compiledMusic=[];
for(const ch of [3,4,5])try{const m=await import(pathToFileURL(path.join(root,`public/generated/remake/ch${ch}/battle.js`)).href);compiledMusic.push(...m.music);}catch(error){if(error.code!=='ERR_MODULE_NOT_FOUND')throw error;}
const records=JSON.parse(await fs.readFile(path.join(root,'src/bosses/catalog.json'),'utf8'));
const theater=['0:spr_maincharad','0:ut_wordmark','1:IMAGE_LOGO','1:spr_krisd_dark','2:spr_cutscene_16_remote_control','3:spr_dw_tv_curtain','3:spr_tenna_spotlight'];
const names=new Set([...theater,...records.flatMap(r=>r.enemies.map(e=>r.chapter+':'+e.sprite)),...['spr_krisb_idle','spr_susieb_idle','spr_ralseib_idle'].map(n=>'1:'+n),'2:spr_noelleb_idle']);
const sprites=Object.fromEntries(Object.entries(manifest.sprites).filter(([key])=>names.has(key)).map(([key,s])=>[key,theater.includes(key)?s:{...s,frames:s.frames.slice(0,1)}]));
const published={version:1,sprites,font:manifest.font,utFont:manifest.utFont,music:[...new Set(['berdly_chase','mansion',...compiledMusic.filter(n=>manifest.music.includes(n)),'rakuichi_buster_wip','cyber_battle','cyber_battle_end','queen_boss','berdly_battle_heartbeat_true','joker','lancerfight','battle','checkers','kingboss','lancer_susie','spamton_neo_mix_ex_wip','spamton_neo_meeting','spamton_battle','rouxls_battle','boxing_boss','spamton_happy','knight','tenna_battle','tenna_battle_guitar','board_4_challenge','nightmare_boss_heavy','rudebuster_boss','gerson_theme_intro','ch4_extra_boss','pumpkin_boss','titan_battle','titan_spawn','ch4_battle','mus_knightthought','oldman_helps_out',...(manifest.menuMusic??[]),...['AUDIO_DRONE','AUDIO_DEFEAT','AUDIO_DARKNESS','mus_gameover'].filter(n=>manifest.music.includes(n))])],menuMusic:manifest.menuMusic??[],sourcePackages:[]};
const urls=new Set([...Object.values(sprites).flatMap(s=>s.frames.map(f=>f.url)),published.font.url,...(published.utFont?[published.utFont.url]:[]),...published.music.map(n=>'/generated/music/'+n+'.ogg')]);
for(const url of urls){
 const rel=url.replace(/^\//,''),source=path.resolve(root,'public',rel),target=path.resolve(app,rel);
 if(!source.startsWith(path.join(root,'public')+path.sep)||!target.startsWith(app+path.sep))throw Error('Asset escapes build root: '+url);
 await fs.mkdir(path.dirname(target),{recursive:true});await fs.copyFile(source,target);
}
// When UNDERTALE is not extracted on this machine, carry its theater art, font and menu/game-over music from origin/gh-pages.
const carryUndertale=async()=>{
 const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:16*1024*1024,stdio:['ignore','pipe','ignore']});
 let prev;try{prev=JSON.parse(git('show','origin/gh-pages:play/generated/manifest.json').toString('utf8'));}catch{return 0;}
 const carried=new Set();
 if(!published.utFont&&prev.utFont){published.utFont=prev.utFont;carried.add(prev.utFont.url);}
 for(const key of ['0:spr_maincharad','0:ut_wordmark'])if(!published.sprites[key]&&prev.sprites?.[key]){published.sprites[key]=prev.sprites[key];for(const f of prev.sprites[key].frames)carried.add(f.url);}
 if(!published.menuMusic.length&&prev.menuMusic?.length){published.menuMusic=[...prev.menuMusic];for(const n of prev.menuMusic){if(!published.music.includes(n))published.music.push(n);carried.add('/generated/music/'+n+'.ogg');}}
 if(!published.music.includes('mus_gameover')&&prev.music?.includes('mus_gameover')){published.music.push('mus_gameover');carried.add('/generated/music/mus_gameover.ogg');}
 for(const url of carried){
  const rel=url.replace(/^\//,''),target=path.resolve(app,rel);
  if(!target.startsWith(app+path.sep))throw Error('Carried asset escapes build root: '+url);
  await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,git('show','origin/gh-pages:play/'+rel));
 }
 return carried.size;
};
const carriedCount=await carryUndertale();
if(carriedCount)console.log(`Carried ${carriedCount} UNDERTALE asset(s) from origin/gh-pages.`);
await fs.copyFile(path.join(root,'public/generated/equipment.json'),path.join(app,'generated/equipment.json'));
await fs.writeFile(path.join(app,'generated/manifest.json'),JSON.stringify(published));
await fs.cp(path.join(root,'public/generated/remake/ch1'),path.join(app,'generated/remake/ch1'),{recursive:true});
await fs.cp(path.join(root,'public/generated/remake/ch2'),path.join(app,'generated/remake/ch2'),{recursive:true});
await fs.cp(path.join(root,'public/generated/remake/ch3'),path.join(app,'generated/remake/ch3'),{recursive:true});
await fs.cp(path.join(root,'public/generated/remake/ch4'),path.join(app,'generated/remake/ch4'),{recursive:true});
await fs.cp(path.join(root,'public/generated/remake/ch5'),path.join(app,'generated/remake/ch5'),{recursive:true});
await fs.copyFile(path.join(root,'public/favicon.svg'),path.join(app,'favicon.svg'));
await fs.copyFile(path.join(root,'public/leaderboard-config.json'),path.join(app,'leaderboard-config.json'));
await fs.copyFile(path.join(root,'site/index.html'),path.join(out,'index.html'));await fs.copyFile(path.join(root,'site/preview.png'),path.join(out,'preview.png'));await fs.writeFile(path.join(out,'.nojekyll'),'');
// The not-found page sends any case of a page's path (/UnderRune/PLAY) to the page: it lists them all.
const pages=[];
const walk=async dir=>{for(const e of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,e.name),url='/'+path.relative(out,full).split(path.sep).join('/');if(e.isDirectory())await walk(full);else if(e.name.endsWith('.html')&&e.name!=='404.html'){pages.push(url);if(e.name==='index.html')pages.push(url.slice(0,-'index.html'.length));}}};
await walk(out);
await fs.writeFile(path.join(out,'404.html'),(await fs.readFile(path.join(root,'site/404.html'),'utf8')).replace('__PAGES__',JSON.stringify(pages.sort())));
console.log(`Pages: theater, ${Object.keys(sprites).length} menu sprites, equipment catalog, and every Chapter 1–5 boss. Native files excluded.`);
console.log(`Retained ${await preservePreviousPageAssets(root,out)} previous release assets for open tabs.`);
