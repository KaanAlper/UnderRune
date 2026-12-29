// Linux counterpart of prepare-game.ps1 + setup-source.ps1: downloads the pinned UndertaleModTool CLI, reads the
// installed game (never saves it) into extracted/, then builds the local assets. No native runtime is needed.
// Usage: DELTARUNE_DIR=... node tools/prepare-linux.mjs [--extract-only]
import {gameDir} from './game-dir.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const game=gameDir();
const VERSION='0.9.2.0',ARCHIVE_SHA256='d182f00c0e5ced8d9252aa1f796374cfee077a3889a658e70b68685f9cd559c7';
const URL_=`https://github.com/UnderminersTeam/UndertaleModTool/releases/download/${VERSION}/UTMT_CLI_v${VERSION}-Ubuntu.zip`;
const tools=path.join(root,'.tools'),cliDir=path.join(tools,`utmt-${VERSION}-linux`),cli=path.join(cliDir,'UndertaleModCli');
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const exists=file=>fs.access(file).then(()=>true,()=>false);
function run(command,args,env={}){
 const result=spawnSync(command,args,{cwd:root,env:{...process.env,DELTARUNE_DIR:game,...env},stdio:['ignore','inherit','inherit']});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(`${path.basename(command)} ${args.at(-1)} failed (${result.status})`);
}
async function setupCli(){
 if(await exists(cli))return;
 const response=await fetch(URL_);if(!response.ok)throw Error(`UTMT download failed: ${response.status}`);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(sha256(bytes)!==ARCHIVE_SHA256)throw Error('UTMT archive hash mismatch');
 await fs.mkdir(cliDir,{recursive:true});
 const archive=path.join(tools,'utmt-linux.zip');await fs.writeFile(archive,bytes);
 run('unzip',['-q','-o',archive,'-d',cliDir]);await fs.chmod(cli,0o755);
}
async function extract(id){
 const source=path.join(game,id,'data.win'),output=path.join(root,'extracted',id);
 await fs.mkdir(output,{recursive:true});
 const before=await fs.readFile(source),hash=sha256(before);
 const script=(name,env={})=>run(cli,['load',source,'--scripts',path.join(root,'tools/utmt',name)],{LL_EXPORT_DIR:output,...env});
 script('export-index.csx',{LL_EXPORT_TEXTURES:'1'});
 script('export-code.csx',{LL_CODE_PATTERN:'.'});
 script('export-sprites.csx');script('export-object-parents.csx');script('export-room-layout.csx');
 if(id==='chapter3_windows')script('export-scene-data.csx',{LL_TILE_ROOMS:'room_shadowmantle,room_dw_susiezilla'});
 if(id==='chapter4_windows')script('export-scene-data.csx',{LL_TILE_ROOMS:''});
 if(id==='chapter5_windows')script('export-scene-data.csx',{LL_TILE_ROOMS:'room_dw_fcastle_flowerydash'});
 if(sha256(await fs.readFile(source))!==hash)throw Error(`${id}: installed data.win changed`);
 return {id,relativePath:id+'/data.win',sha256:hash,bytes:before.length,unchanged:true};
}
await setupCli();
const records=[];
for(let chapter=1;chapter<=5;chapter++)records.push(await extract(`chapter${chapter}_windows`));
await fs.writeFile(path.join(root,'extracted/source-manifest.json'),JSON.stringify(records,null,2));
if(!process.argv.includes('--extract-only')){
 run('node',['tools/audit-source.mjs']);
 for(const chapter of ['3','4','5'])run('node',['tools/compile-chapter.mjs',chapter]);
 run('node',['tools/build-assets.mjs']);run('node',['tools/build-equipment.mjs']);
 for(const chapter of ['1','2','3','4','5'])run('node',['tools/build-remake-assets.mjs',chapter]);
}
