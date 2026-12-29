// Compiles a chapter's own battle code (controller, party, enemies and everything they create) from the maintainer's
// local extraction into public/generated/remake/ch<N>/battle.js, a git-ignored build artifact like the sprites.
// Which objects and scripts take part is worked out from tools/gml-compiler/chapter<N>.json (entry points and cuts).
// Usage: node tools/compile-chapter.mjs <chapter> [--report]
import {gameDir} from './game-dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from './gml-compiler/parser.mjs';
import {Codegen,field} from './gml-compiler/codegen.mjs';
import {CONSTANTS} from './gml-compiler/constants.mjs';

const root=path.resolve(import.meta.dirname,'..'),chapter=Number(process.argv[2]),report=process.argv.includes('--report');
if(![3,4,5].includes(chapter))throw Error('Usage: node tools/compile-chapter.mjs <chapter 3-5>');
const config=JSON.parse(fs.readFileSync(path.join(root,`tools/gml-compiler/chapter${chapter}.json`),'utf8'));
const base=path.join(root,'extracted',`chapter${chapter}_windows`),codeDir=path.join(base,'code');
const index=JSON.parse(fs.readFileSync(path.join(base,'index.json'),'utf8')),objects=JSON.parse(fs.readFileSync(path.join(base,'object-parents.json'),'utf8'));
const read=file=>fs.readFileSync(path.join(codeDir,file),'utf8'),files=fs.readdirSync(codeDir);
const byName=new Map(objects.map(o=>[o.name,o]));
const EVENTS={PreCreate_0:'preCreate',Create_0:'create',Destroy_0:'destroy',CleanUp_0:'cleanup',Step_0:'step',Step_1:'beginStep',Step_2:'endStep',Draw_0:'draw',Draw_76:'preDraw',Draw_77:'postDraw',Draw_64:'drawGui',Draw_72:'beginDraw',Draw_73:'endDraw',Other_0:'outsideRoom',Other_4:'roomStart',Other_5:'roomEnd',Other_7:'animationEnd',Other_8:'pathEnd',Other_40:'outsideView0'};
for(let i=0;i<12;i++)EVENTS['Alarm_'+i]='alarm'+i;for(let i=0;i<16;i++)EVENTS['Other_'+(10+i)]='user'+i;
const objectEvents=new Map(),skippedEvents=new Set();
for(const file of files){
 const m=/^gml_Object_(.+?)_((?:Create|Destroy|CleanUp|Step|Draw|Other|Alarm|KeyPress|KeyRelease|Keyboard|Mouse|PreCreate|Collision)_\w+)\.gml$/.exec(file);if(!m||!byName.has(m[1]))continue;
 const list=objectEvents.get(m[1])??objectEvents.set(m[1],[]).get(m[1]);
 if(m[2].startsWith('Collision_'))list.push({file,collision:m[2].slice(10)});else if(EVENTS[m[2]])list.push({file,event:EVENTS[m[2]]});else skippedEvents.add(m[1]+' '+m[2]);
}
// Global scripts: every top-level function, and the file's other top-level statements (asset tables, enums).
const scripts=new Map(),scriptFiles=new Map(),enums=new Map(),cache=new Map();
const ast=file=>{let a=cache.get(file);if(!a)cache.set(file,a=parse(read(file)));return a;};
for(const file of files)if(file.startsWith('gml_GlobalScript_')){
 const body=ast(file);scriptFiles.set(file,body);
 for(const n of body)if(n.k==='function')scripts.set(n.name,{file,node:n});
}
/** Shader names in resource order, from the installed package's SHDR chunk (the code also names them by number). */
function readShaders(){
 const game=gameDir(),b=fs.readFileSync(path.join(game,`chapter${chapter}_windows/data.win`));
 for(let at=8;at<b.length;at+=8+b.readUInt32LE(at+4))if(b.toString('latin1',at,at+4)==='SHDR')return Array.from({length:b.readUInt32LE(at+8)},(_,i)=>{const p=b.readUInt32LE(b.readUInt32LE(at+12+4*i));return b.toString('latin1',p,b.indexOf(0,p));});
 return [];
}
const shaders=readShaders();
const overrides=new Set(config.overrides);
const sceneFile=path.join(base,'scene-data.json');
const scene=fs.existsSync(sceneFile)?JSON.parse(fs.readFileSync(sceneFile,'utf8')):{rooms:{},tilesets:{},curves:[],paths:[]};
const paths=scene.paths??[],pathIndex=new Map(paths.map((p,i)=>[p.name,i]));
const assets=new Map([...index.sprites.map(s=>[s.name,'sprite']),...index.sounds.map(s=>[s,'sound']),...index.rooms.map(r=>[r,'room']),...index.fonts.map(f=>[f.name,'font']),...shaders.map(s=>[s,'shader']),...paths.map(p=>[p.name,'path']),...objects.map(o=>[o.name,'object'])]);
const cut=new Set(config.cutScripts),cutObject=name=>!config.keep.includes(name)&&(config.cutObjects.includes(name)||config.cutPatterns.some(p=>new RegExp(p).test(name))&&!config.keepPatterns.some(p=>new RegExp(p).test(name)));
// Objects that are only tested for (instance_exists, with, comparisons) keep an identity, without code.
const TESTS=new Set(['instance_exists','i_ex','instance_number','instance_find','instance_nearest','instance_furthest','place_meeting','instance_place','instance_position','position_meeting','collision_rectangle','collision_circle','collision_line','collision_point','collision_ellipse','object_is_ancestor','distance_to_object','collision_rectangle_list','instance_place_list','object_get_name','object_get_sprite','object_get_depth']);
const OBJECT_ARGUMENT={instance_exists:0,instance_number:0,instance_find:0,instance_nearest:2,instance_furthest:2,place_meeting:2,instance_place:2,instance_place_list:2,instance_position:2,position_meeting:2,collision_rectangle:4,collision_rectangle_list:4,collision_line:4,collision_ellipse:4,collision_circle:3,collision_point:2,distance_to_object:0};
const usedObjects=new Set(),mentioned=new Set(),usedScripts=new Set(),queue=[];
let scanning='';const cutUses=new Map();
const useObject=name=>{mentioned.add(name);if(usedObjects.has(name))return;if(cutObject(name)){(cutUses.get(name)??cutUses.set(name,new Set()).get(name)).add(scanning);return;}usedObjects.add(name);queue.push(['object',name]);};
const useScript=name=>{if(usedScripts.has(name)||!scripts.has(name))return;usedScripts.add(name);if(!cut.has(name)&&!overrides.has(name))queue.push(['script',name]);};
function scan(n,value){
 if(!n||typeof n!=='object')return;if(Array.isArray(n)){for(const x of n)scan(x,value);return;}
 if(n.k==='id'){if(assets.get(n.name)==='object'){mentioned.add(n.name);if(value)useObject(n.name);}else useScript(n.name);return;}
 if(n.k==='call'){
  const name=n.f.k==='id'?n.f.name:'';scan(n.f,false);const makes=!TESTS.has(name);for(const a of n.args)scan(a,makes);
  // Tests name objects by number too: they need an identity.
  if(TESTS.has(name)&&!/^(object_|i_ex)/.test(name))for(const [i,a] of n.args.entries())if(a.k==='lit'&&Number.isInteger(a.v)&&a.v>=100&&objects[a.v]&&i===OBJECT_ARGUMENT[name])mentioned.add(objects[a.v].name);
  if(/^instance_create(_depth|_layer)?$/.test(name)){const o=n.args[name==='instance_create'?2:3];if(o?.k==='lit'&&typeof o.v==='number'&&objects[o.v])useObject(objects[o.v].name);}
  return;
 }
 if(n.k==='with'){scan(n.target,false);scan(n.body,false);return;}
 if(n.k==='dot'){scan(n.o,false);return;}
 if(n.k==='bin'){scan(n.a,false);scan(n.b,false);return;}
 if(n.k==='switch'){scan(n.value,false);for(const c of n.cases){scan(c.test,false);scan(c.body,false);}return;}
 if(n.k==='assign'){scan(n.left,false);scan(n.right,true);return;}
 if(n.k==='var'||n.k==='static'){for(const v of n.list)scan(v.value,true);return;}
 if(n.k==='function'){if(n.parent)useScript(n.parent.name);for(const a of n.args)scan(a.value,true);scan(n.body,false);return;}
 if(n.k==='array'||n.k==='struct'||n.k==='return'||n.k==='cond'){for(const v of Object.values(n))scan(v,true);return;}
 for(const v of Object.values(n))if(v&&typeof v==='object')scan(v,false);
}
config.objects.forEach(useObject);config.scripts.forEach(useScript);
// Rooms the fight moves through: their instances, each with the variables the room editor gave it (Pre-Create code).
const layouts=(config.rooms??[]).length?JSON.parse(fs.readFileSync(path.join(base,'room-layout.json'),'utf8')):[];
const rooms=(config.rooms??[]).map(name=>{const room=layouts.find(r=>r.name===name);if(!room)throw Error('No room '+name);if(!room.layers)throw Error('room-layout.json has no layers: export it again (tools/prepare-linux.mjs --extract-only)');return room;});
for(const room of rooms)for(const i of room.instances){useObject(i.name);if(cutObject(i.name))throw Error(`${room.name} places ${i.name}, which the configuration cuts`);}
const usedFiles=new Set();
while(queue.length){
 const [kind,name]=queue.shift();scanning=name;
 if(kind==='object'){
  for(const e of objectEvents.get(name)??[]){scan(ast(e.file),false);if(e.collision)mentioned.add(e.collision);}
  // Parents run their events through their children even when nothing else names them.
  for(let p=byName.get(name).parent;p;p=byName.get(p).parent){mentioned.add(p);if(!usedObjects.has(p)){usedObjects.add(p);queue.push(['object',p]);}}
 }else{
  const {file,node}=scripts.get(name);scan({...node,k:'block',list:node.args,body:node.body.body},false);for(const a of node.args)scan(a.value,true);if(node.parent)useScript(node.parent.name);
  if(!usedFiles.has(file)){usedFiles.add(file);for(const n of scriptFiles.get(file))if(n.k!=='function')scan(n,false);}
 }
}
// Enums (decompiled members keep their numeric names).
const collectEnums=nodes=>{for(const n of nodes)if(n.k==='enum'){const values=enums.get(n.name)??{};let next=0;for(const m of n.members){next=m.value?(m.value.k==='un'?-m.value.e.v:m.value.v):next;values[m.name]=next++;}enums.set(n.name,values);}};
for(const name of usedObjects)for(const e of objectEvents.get(name)??[])collectEnums(ast(e.file));
for(const file of usedFiles)collectEnums(scriptFiles.get(file));
// Names that some code sets are variables holding methods; other unknown calls are engine functions.
const written=new Set(),calledNames=new Map();
const names=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(names);return;}
 if(n.k==='assign'){if(n.left.k==='id'||n.left.k==='dot')written.add(n.left.name);if(n.left.k==='idx'){let r=n.left;while(r.k==='idx')r=r.o;if(r.name)written.add(r.name);}}
 if(n.k==='function'&&n.name)written.add(n.name);if(n.k==='struct')for(const f of n.fields)written.add(f.name);if(n.k==='static')for(const v of n.list)written.add(v.name);
 if(n.k==='call'&&n.f.k==='id')calledNames.set(n.f.name,(calledNames.get(n.f.name)??0)+1);
 for(const v of Object.values(n))if(v&&typeof v==='object')names(v);};
const units=[];
for(const name of usedObjects)for(const e of objectEvents.get(name)??[])units.push(ast(e.file));
for(const name of usedScripts)if(!cut.has(name)&&!overrides.has(name))units.push(scripts.get(name).node.body.body);
for(const room of rooms)for(const i of room.instances)if(i.preCreate)units.push(ast(i.preCreate+'.gml'));
for(const file of usedFiles)units.push(scriptFiles.get(file).filter(n=>n.k!=='function'));
units.forEach(names);
const engine=new Set([...calledNames.keys()].filter(n=>!scripts.has(n)&&(!written.has(n)||config.functions.includes(n))&&!config.methods.includes(n)));
const env={assets,pathIndex,functions:new Set(config.functions),scripts:new Set(scripts.keys()),constants:CONSTANTS,enums,engine,used:new Set(),usedScripts:new Set(),reads:new Map(),writes:written,globals:new Set(),calls:new Map(),unknownCalls:new Map()};
const gen=new Codegen(env),out=[];
const available=name=>!cut.has(name)&&!overrides.has(name)&&usedScripts.has(name);
for(const name of [...usedScripts].filter(available).sort()){const {node}=scripts.get(name);out.push(`S.${name}=R.script(${JSON.stringify(name)},${gen.func(node,name)}${node.ctor?',true':''});`);}
const initial=[];
for(const file of [...usedFiles].sort()){const rest=scriptFiles.get(file).filter(n=>n.k!=='function'&&n.k!=='enum');if(rest.length)initial.push(`(s,o)=>{${gen.body(rest,{owner:file}).code}}`);}
const defs=[];
for(const name of [...usedObjects].sort((a,b)=>byName.get(a).index-byName.get(b).index)){
 const events=[],collisions=[];
 for(const e of objectEvents.get(name)??[]){
  const code=`(s,o)=>{const H=[${JSON.stringify(name)},${JSON.stringify(e.event??'collision:'+e.collision)}];${gen.body(ast(e.file),{owner:name}).code}}`;
  if(e.event)events.push(`${JSON.stringify(e.event)}:${code}`);else collisions.push(`${JSON.stringify(e.collision)}:${code}`);
 }
 defs.push(`${name}:{events:{${events.join(',\n')}},collisions:{${collisions.join(',\n')}}}`);
}
for(const name of env.used)if(assets.get(name)==='object')mentioned.add(name);
for(const name of [...mentioned,...usedObjects])for(let p=byName.get(name)?.parent;p;p=byName.get(p).parent)mentioned.add(p);
usedObjects.forEach(n=>mentioned.add(n));
const depthSource=read('gml_GlobalScript___global_object_depths.gml');
const depths=new Map([...depthSource.matchAll(/global\.__objectDepths\[(\d+)\]\s*=\s*(-?\d+);/g)].map(m=>[m[1],Number(m[2])]));
const depthOf=new Map([...depthSource.matchAll(/global\.__objectNames\[(\d+)\]\s*=\s*"([^"]+)";/g)].map(m=>[m[2],depths.get(m[1])]));
const table=objects.filter(o=>mentioned.has(o.name)).map(o=>[o.index,o.name,o.parent??0,o.sprite??0,o.mask??0,depthOf.get(o.name)??0,o.visible?1:0,o.persistent?1:0]);
const roomTable=rooms.map(room=>{
 const depths=new Map(room.layers.flatMap(l=>(l.instances??[]).map(id=>[id,l.depth])));
 const layerOf=new Map(room.layers.flatMap(l=>(l.instances??[]).map(id=>[id,l.name])));
 return `${JSON.stringify(room.name)}:{width:${room.width},height:${room.height},tiles:${JSON.stringify(scene.rooms[room.name]??[])},instances:[${room.instances.map(i=>`[O.${i.name},${i.x},${i.y},${depths.get(i.id)??0},${i.scaleX},${i.scaleY},${i.rotation},${i.color&0xffffff},${i.imageIndex},${i.imageSpeed},${i.preCreate?`(s,o)=>{${gen.body(ast(i.preCreate+'.gml'),{owner:i.name}).code}}`:'undefined'},${JSON.stringify(layerOf.get(i.id)??'')}]`).join(',\n')}]}`;
});
// Assets named by number (the decompiler leaves them where it cannot tell the type): integers assigned to or passed
// for something sprite-like. The asset build packs these with the sprites the code names.
const numbered=new Set(),numberedSounds=new Set(),spriteLike=/spr|sprite|mask|face|img|icon|portrait/i,soundLike=/snd|sound|voice|clip/i;
/** Functions whose parameters become sprites: name -> parameter positions. */
const spriteParameters=new Map();
const findParameters=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(findParameters);return;}
 const fn=n.k==='function'&&n.name?[n.name,n]:n.k==='assign'&&n.right?.k==='function'?[n.left.name,n.right]:null;
 if(fn){const at=new Set(),args=fn[1].args.map(a=>a.name),mark=e=>{if(e?.k==='id'&&args.includes(e.name))at.add(args.indexOf(e.name));};
  const look=x=>{if(!x||typeof x!=='object')return;if(Array.isArray(x)){x.forEach(look);return;}
   if(x.k==='call'&&/^(draw_)?sprite_/.test(x.f.name??''))mark(x.args[0]);if(x.k==='assign'&&/^(sprite|mask)_index$/.test(x.left.name??''))mark(x.right);if(x.k==='struct')for(const f of x.fields)if(f.name==='sprite_index')mark(f.value);
   Object.values(x).forEach(v=>{if(v&&typeof v==='object')look(v);});};
  look(fn[1].body);if(at.size&&fn[0])spriteParameters.set(fn[0],at);}
 for(const v of Object.values(n))if(v&&typeof v==='object')findParameters(v);};
units.forEach(findParameters);for(const name of usedScripts)if(!cut.has(name))findParameters([scripts.get(name).node]);
/** Variables whose values become sprites elsewhere (sprite_index = flowers[n], or draw_sprite_ext(head, ...)). */
const spriteSources=new Set();
const findSources=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(findSources);return;}
 if(n.k==='assign'&&(n.left.name==='sprite_index'||n.left.name==='mask_index')){let r=n.right;while(r?.k==='idx')r=r.o;if((r!==n.right||r?.k==='id')&&r?.name&&!assets.has(r.name))spriteSources.add(r.name);}
 if(n.k==='call'&&/^(draw_sprite|sprite_get_)/.test(n.f.name??'')){let r=n.args[0];while(r?.k==='idx')r=r.o;if(r?.k==='id'&&r.name&&r.name.length>2&&!assets.has(r.name))spriteSources.add(r.name);}
 for(const v of Object.values(n))if(v&&typeof v==='object')findSources(v);};
units.forEach(findSources);
const collect=(n,like)=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){for(const x of n)collect(x,like);return;}
 // `like` is the name the value goes to; assets are also looked up by their names in text.
 if(n.k==='lit'){
  if(typeof n.v==='string'){if(assets.get(n.v)==='sprite')numbered.add(n.v);if(assets.get(n.v)==='sound')numberedSounds.add(n.v);}
  else if(like&&Number.isInteger(n.v)&&n.v>=20){if((spriteLike.test(like)||spriteSources.has(like))&&index.sprites[n.v])numbered.add(index.sprites[n.v].name);if(soundLike.test(like)&&index.sounds[n.v])numberedSounds.add(index.sounds[n.v]);}
  return;
 }
 if(n.k==='assign'){let r=n.left;while(r.k==='idx')r=r.o;collect(n.right,r.name??'');collect(n.left,false);return;}
 if(n.k==='var'){for(const v of n.list)collect(v.value,v.name);return;}
 if(n.k==='call'){const name=n.f.name??'';collect(n.f,false);if(name==='choose'){collect(n.args,like);return;}const indirect=name==='c_customfunc'?1:name==='scr_script_delayed'?2:0;if(indirect&&n.args[0]?.k==='id'&&soundLike.test(n.args[0].name)&&n.args[indirect]?.k==='lit'&&Number.isInteger(n.args[indirect].v)&&index.sounds[n.args[indirect].v])numberedSounds.add(index.sounds[n.args[indirect].v]);n.args.forEach((a,i)=>{if(spriteParameters.get(name)?.has(i))collect(a,'sprite');});for(const a of n.args)collect(a,/instance_create|make_colou?r|set_colou?r/.test(name)?false:/marker|anim|actor/i.test(name)?'sprite':name);return;}
 if(n.k==='bin'&&/^(==|!=|<|>|<=|>=|&&|\|\|)$/.test(n.op)){collect(n.a,n.b.name??false);collect(n.b,n.a.name??false);return;}
 for(const v of Object.values(n))if(v&&typeof v==='object')collect(v,['array','cond','struct','bin','un'].includes(n.k)&&like);};
units.forEach(u=>collect(u,false));
// Events this runtime does not raise, apart from the debug keys and platform callbacks listed in the configuration.
const unraised=[...skippedEvents].filter(s=>usedObjects.has(s.split(' ')[0])&&!config.ignoredEvents.includes(s));
if(unraised.length)throw Error('Events without a counterpart: '+unraised.join(', '));
const missingScripts=[...usedScripts].filter(n=>cut.has(n)).sort();
const music=[...new Set([...(out.join('')+defs.join('')).matchAll(/"([\w ]+)\.ogg"/g)].map(m=>m[1]))].sort();
const text=`// Generated by tools/compile-chapter.mjs from the maintainer's own installation. Do not commit or edit.
export const chapter=${chapter};
export const objects=${JSON.stringify(table)};
export const engine=${JSON.stringify([...env.calls.keys()].sort())};
export const usedSprites=${JSON.stringify([...new Set([...env.used].filter(n=>assets.get(n)==='sprite').concat([...numbered]))].sort())};
export const music=${JSON.stringify(music)};
export const usedSounds=${JSON.stringify([...new Set([...env.used].filter(n=>assets.get(n)==='sound').concat([...numberedSounds]))].sort())};
export const tilesets=${JSON.stringify(scene.tilesets)};
export const curves=${JSON.stringify(scene.curves)};
export const paths=${JSON.stringify(paths)};
export const cutScripts=${JSON.stringify(missingScripts)};
export const overrides=${JSON.stringify([...usedScripts].filter(n=>overrides.has(n)).sort())};
export const spriteNames=${JSON.stringify(index.sprites.map(s=>s.name))};
export const soundNames=${JSON.stringify(index.sounds)};
export const shaderNames=${JSON.stringify(shaders)};
export const objectNames=${JSON.stringify(objects.map(o=>o.name))};
export const roomNames=${JSON.stringify(index.rooms)};
export function install(R,G,S,O,B){
const E=${JSON.stringify(Object.fromEntries(enums))};
${out.join('\n')}
return {initial:[${initial.join(',\n')}],rooms:{${roomTable.join(',\n')}},objects:{${defs.join(',\n')}}};
}
`;
const dir=path.join(root,'public/generated/remake',`ch${chapter}`);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'battle.js'),text);
fs.mkdirSync(path.join(root,'.tools'),{recursive:true});
console.log(`chapter ${chapter}: ${usedObjects.size} objects, ${[...usedScripts].filter(available).length} scripts, ${(text.length/1e6).toFixed(2)} MB, ${env.calls.size} engine functions`);
if(report){
 const unread=[...env.reads.keys()].filter(n=>!written.has(n));
 console.log('engine:',[...env.calls].sort((a,b)=>b[1]-a[1]).map(([n,c])=>n+':'+c).join(' '));
 console.log('methods called:',[...env.unknownCalls.keys()].join(' '));
 console.log('read but never set:',unread.join(' '));
 console.log('cut scripts used:',missingScripts.join(' '));
 console.log('objects:',[...usedObjects].join(' '));
 console.log('cut, but used as values:',[...cutUses].map(([n,by])=>`${n}(${[...by].join(',')})`).join(' '));
 console.log('mentioned only:',[...mentioned].filter(n=>!usedObjects.has(n)).join(' '));
 console.log('events not mapped:',[...skippedEvents].filter(s=>usedObjects.has(s.split(' ')[0])).join(', '));
}
