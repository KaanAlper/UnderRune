import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {describe,expect,it,beforeAll,afterAll} from 'vitest';
import {EngineBattle} from '../src/remake/host/engine';
import {GmInstance} from '../src/remake/gm/runtime';
import {defaultLoadout,type EquipmentSource} from '../src/game/loadout';
import {setSourceText} from '../src/remake/host/text';
import {deviceChoice} from '../src/remake/deltarune/battle-end';
import {KEY} from '../src/remake/deltarune/keys';
import type {ChapterCode} from '../src/remake/source/chapter';
import {loadSprites} from './parity/reference';
import {climbBot,dashBot,eramBot,ghostHouseBot,makeBot,makeChapter3Bot,makeChapter4Bot,makeChapter5Bot,susiezillaBot} from './support/source-bot';
import {createPracticeBattle,practicePatterns} from '../src/remake/host/practice';

/** Chapter 5 battles on the chapter's own compiled code. Needs the local build (npm run prepare:linux). */
const root=path.resolve('public/generated/remake/ch5'),ready=fs.existsSync(path.join(root,'battle.js'))&&fs.existsSync(path.join(root,'bundle.json'))&&fs.existsSync('extracted/chapter5_windows/sprites.json');
const gear={id:0,name:'Default',description:'',attack:0,defense:0,magic:0,allowed:[1,2,3]},equipment:EquipmentSource={weapons:[gear],armors:[gear],items:[],bagCapacity:12};
let code:ChapterCode,bundle:{sprites:{name:string}[];sounds:Record<string,unknown>;text:Record<string,string>};
const start=(id:string,seed:number,options:Record<string,unknown>={})=>new EngineBattle(loadSprites(5),equipment,defaultLoadout(),id,seed,{chapterCode:code,...options});
/** Audio spy that records started music and flags any sound effect missing from the chapter bundle. */
const checkedAudioFor=(b:{sounds:Record<string,unknown>},played:string[],missingSounds:Set<string>)=>{const names=new Set(Object.keys(b.sounds));return (rt:any)=>{rt.sourceAudio={effect:(n:string)=>{if(!names.has(n))missingSounds.add(n);return 1;},music:(n:string)=>{played.push(n);return n;},volume(){},free(){},loop(){},pause(){},resume(){},position(){},playing:()=>true,pitch(){},level:()=>1};};};
const checkedGraphicsFor=(b:{sprites:{name:string}[]},missing:Set<string>)=>{const names=new Set(b.sprites.map(s=>s.name));return new Proxy({},{has:()=>true,get:(_t,k)=>k==='textWidth'?(_f:string,t:string)=>t.length*8:k==='textHeight'?()=>16:(...a:unknown[])=>{if(/^sprite(?!Delete|Offset)/.test(String(k))&&!String(a[0]).startsWith('__')&&!names.has(String(a[0])))missing.add(String(a[0]));for(const v of a)if(typeof v==='number'&&!Number.isFinite(v))missing.add(`${String(k)} gets ${v}`);}}) as any;};
const checkedGraphics=(missing:Set<string>)=>checkedGraphicsFor(bundle,missing);
const checkedAudio=(played:string[],missingSounds:Set<string>)=>checkedAudioFor(bundle,played,missingSounds);
const chapterOf=(b:EngineBattle)=>(b as any).source.chapter;
const objects=(b:EngineBattle)=>chapterOf(b).objects;

const CHAPTER5_BATTLES:[string,number,number][]=[
 ['ch5-206',11,8000],['ch5-207',11,8000],['ch5-220',11,8000],['ch5-221',11,10000],
 ['ch5-222',11,12000],['ch5-223',11,12000],['ch5-224',11,16000],['ch5-225',11,16000],['ch5-229',11,6000],
];

describe.skipIf(!ready)('Chapter 5 source battles',()=>{
 beforeAll(async()=>{GmInstance.strict=true;code=await import(/* @vite-ignore */pathToFileURL(path.join(root,'battle.js')).href);bundle=JSON.parse(fs.readFileSync(path.join(root,'bundle.json'),'utf8'));setSourceText(bundle.text);});
 afterAll(()=>{GmInstance.strict=false;});
 for(const [id,seed,limit] of CHAPTER5_BATTLES)it(`${id} plays from its opening to victory without a fault or a missing asset`,()=>{
  const played:string[]=[],missingSounds=new Set<string>(),missing=new Set<string>(),rooms=new Set<string>();
  const b=start(id,seed,{scoring:true,attach:checkedAudio(played,missingSounds)}),g=b.rt.globals;
  const bot=id==='ch5-224'||id==='ch5-225'?makeBot(b.rt,objects(b),{pink:id==='ch5-224',acts:[id==='ch5-224'?2:1]}):makeChapter5Bot(b.rt,chapterOf(b),id);
  const climb=climbBot(b.rt,objects(b)),dash=dashBot(b.rt);
  b.rt.gfx=checkedGraphics(missing);
  let most=0;
  for(let f=0;f<limit&&!b.outcome;f++){const room=b.rt.room.name;rooms.add(room);if(room!=='room_dw_fcastle_flowerydash')for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];g.tension=g.maxtension;(room==='room_dw_fcastle_flowerclimb'?climb:room==='room_dw_fcastle_flowerydash'?dash:bot)(f);b.step();b.rt.draw();most=Math.max(most,b.rt.instances.length);}
  expect(b.outcome).toBe('victory');expect([...missing]).toEqual([]);expect([...missingSounds]).toEqual([]);expect(most).toBeLessThan(700);expect(b.result?.encounter_id).toBe(id);expect(played.length).toBeGreaterThan(0);
  // Flowery's battle goes on up the tower and in the last dash.
  if(id==='ch5-225')expect([...rooms]).toEqual(['room_dw_fcastle_flowery','room_dw_fcastle_flowerclimb','room_dw_fcastle_flowerydash']);
 },240000);
 for(const [id] of CHAPTER5_BATTLES)it(`${id} practice plays every attack to its end`,()=>{
  const patterns=practicePatterns(id);expect(patterns.length).toBeGreaterThanOrEqual(4);
  for(const [n,{name}] of patterns.entries()){
   // The second and third DATE are long talks; the full battle plays them.
   if(/(Second|Third) DATE/.test(name))continue;
   const missing=new Set<string>(),missingSounds=new Set<string>(),played:string[]=[];
   const p=createPracticeBattle(loadSprites(5),equipment,defaultLoadout(),id,n,11,{chapterCode:code,attach:checkedAudio(played,missingSounds)}),rt=p.rt,g=rt.globals,O=new Proxy({} as Record<string,any>,{get:(_t,k)=>rt.instances.find(i=>i.object.name===k)?.object??{name:'absent',index:-1}}),climb=climbBot(rt,O),dash=dashBot(rt);
   rt.gfx=checkedGraphics(missing);
   for(let f=0;f<5000&&!p.outcome;f++){const room=rt.room.name;if(room!=='room_dw_fcastle_flowerydash')for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];(room==='room_dw_fcastle_flowerclimb'?climb:dash)(f);p.step();rt.draw();}
   expect([name,p.outcome,[...missing],[...missingSounds]]).toEqual([name,'survived',[],[]]);
  }
 },240000);
 it('keeps global.encounterno after scr_gamestart so multi-encounter bosses select their variant',()=>{
  const sethAqua=start('ch5-223',1);expect(sethAqua.rt.globals.encounterno).toBe(223);
  expect(sethAqua.rt.first(objects(sethAqua).obj_aqua_enemy)?.fight_type).toBe('seth');
  const foxhunt=start('ch5-229',1);expect(foxhunt.rt.globals.encounterno).toBe(229);
  expect(foxhunt.rt.first(objects(foxhunt).obj_netskie_enemy)?.aquabattle).toBe(true);
 });
 it('goes to the game over on defeat and keeps the story counters for a retry',()=>{
  const b=start('ch5-224',3,{gameOvers:0}),bot=makeBot(b.rt,objects(b),{pink:true,acts:[2],random:true});
  for(let f=0;f<20000&&!b.ending;f++){bot(f);b.step();b.rt.draw();}
  expect(b.ending).toBe('defeat');expect(b.rt.room.name).toBe('room_gameover');
  for(let f=0;f<4000&&!b.outcome;f++){if(b.rt.exists(deviceChoice)&&f%8===0)b.rt.input.pressed.add(KEY.left);else if(f%4===0)b.rt.input.pressed.add(KEY.z);b.step();b.rt.draw();}
  expect(b.outcome).toBe('defeat');expect(b.afterDefeat).toBe('retry');
  const again=start('ch5-224',4,{gameOvers:1,session:b.session()});expect(again.rt.globals.tempflag[3]).toBe(1);for(let f=0;f<60;f++)again.step();
 },120000);
 it('reports the items a turn uses',()=>{
  const loadout=defaultLoadout();loadout.items=[1,...loadout.items.slice(1)];
  const items=[{id:1,name:'Darker Candy',description:'',usable:true,target:1,replaceable:0}];
  const b=new EngineBattle(loadSprites(5),{...equipment,items} as EquipmentSource,loadout,'ch5-224',5,{chapterCode:code,scoring:true}),g=b.rt.globals,used=(b.scoring as any).used;
  for(let f=0;f<1500&&!used.length;f++){if(f%5===0){if(g.myfight===0&&g.charturn<3&&g.bmenuno===0)g.bmenucoord[0][g.charturn]=g.charturn===0?2:4;b.rt.input.pressed.add(KEY.z);}b.step();b.rt.draw();}
  expect(used).toEqual([1]);
 },60000);
 it('starts its music and loops on the connected host, before the first frame',()=>{
  for(const [id,track] of [['ch5-206','rakuichi_buster_wip'],['ch5-207','rakuichi_buster_wip'],['ch5-220','miniboss_new_section_idea_wip'],['ch5-221','miniboss_new_section_idea_wip'],['ch5-222','miniboss_new_section_idea_wip'],['ch5-223','miniboss_new_section_idea_wip'],['ch5-224','pink'],['ch5-225','Flowerman_Arrangement'],['ch5-229','rakuichi_buster_wip']] as const){
   const played:string[]=[];start(id,1,{attach:checkedAudio(played,new Set())});
   expect(played,id).toContain(track);
  }
 });
});

const ch4Root=path.resolve('public/generated/remake/ch4'),ch4Ready=fs.existsSync(path.join(ch4Root,'battle.js'))&&fs.existsSync(path.join(ch4Root,'bundle.json'))&&fs.existsSync('extracted/chapter4_windows/sprites.json');
const CHAPTER4_BATTLES:[string,number,number][]=[
 ['ch4-174',11,8000],['ch4-175',11,16000],['ch4-177',11,4000],['ch4-178',11,10000],['ch4-183',11,10000],
];
let ch4Code:ChapterCode,ch4Bundle:{sprites:{name:string}[];sounds:Record<string,unknown>;text:Record<string,string>};
const start4=(id:string,seed:number,options:Record<string,unknown>={})=>new EngineBattle(loadSprites(4),equipment,defaultLoadout(),id,seed,{chapterCode:ch4Code,...options});

describe.skipIf(!ch4Ready)('Chapter 4 source battles',()=>{
 beforeAll(async()=>{GmInstance.strict=true;ch4Code=await import(/* @vite-ignore */pathToFileURL(path.join(ch4Root,'battle.js')).href);ch4Bundle=JSON.parse(fs.readFileSync(path.join(ch4Root,'bundle.json'),'utf8'));setSourceText(ch4Bundle.text);});
 afterAll(()=>{GmInstance.strict=false;});
 for(const [id,seed,limit] of CHAPTER4_BATTLES)it(`${id} plays from its opening to victory without a fault or a missing asset`,()=>{
  const played:string[]=[],missingSounds=new Set<string>(),missing=new Set<string>();
  const b=start4(id,seed,{scoring:true,attach:checkedAudioFor(ch4Bundle,played,missingSounds)}),g=b.rt.globals;
  const bot=makeChapter4Bot(b.rt,chapterOf(b),id);
  b.rt.gfx=checkedGraphicsFor(ch4Bundle,missing);
  let most=0;
  for(let f=0;f<limit&&!b.outcome;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];g.tension=g.maxtension;bot(f);b.step();b.rt.draw();most=Math.max(most,b.rt.instances.length);}
  expect(b.outcome).toBe('victory');expect([...missing]).toEqual([]);expect([...missingSounds]).toEqual([]);expect(most).toBeLessThan(1200);expect(b.result?.encounter_id).toBe(id);expect(played.length).toBeGreaterThan(0);
  if(id==='ch4-175')expect(played).toEqual(expect.arrayContaining(['titan_battle','mus_knightthought','oldman_helps_out']));
 },240000);
 for(const [id] of CHAPTER4_BATTLES)it(`${id} practice plays every attack to its end`,()=>{
  const patterns=practicePatterns(id);expect(patterns.length).toBeGreaterThanOrEqual(3);
  for(const [n,{name}] of patterns.entries()){
   const missing=new Set<string>(),missingSounds=new Set<string>(),played:string[]=[];
   const p=createPracticeBattle(loadSprites(4),equipment,defaultLoadout(),id,n,11,{chapterCode:ch4Code,attach:checkedAudioFor(ch4Bundle,played,missingSounds)}),rt=p.rt,g=rt.globals;
   const nav=id==='ch4-174'?ghostHouseBot(rt):dashBot(rt);
   rt.gfx=checkedGraphicsFor(ch4Bundle,missing);
   for(let f=0;f<5000&&!p.outcome;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];nav(f);p.step();rt.draw();}
   expect([name,p.outcome,[...missing],[...missingSounds]]).toEqual([name,'survived',[],[]]);
  }
 },240000);
 it('ends ch4-178 Dojo defeat cleanly without entering room_gameover',()=>{
  const b=start4('ch4-178',7),g=b.rt.globals;
  b.rt.gfx=checkedGraphicsFor(ch4Bundle,new Set());
  for(let f=0;f<6000&&!b.outcome;f++){
   // Set party HP to 1 during bullet phase so the Dojo rematch defeats the party cleanly.
   if(g.mnfight===2)for(let c=1;c<4;c++)if(g.hp[c]>1)g.hp[c]=1;
   if(f%5===0)b.rt.input.pressed.add(KEY.z);
   b.step();b.rt.draw();
  }
  expect(b.outcome).toBe('defeat');expect(g.flag[36]).toBe(1);expect(b.rt.room.name).toBe('room_dw_castle_dojo');
 },60000);
 it('starts its music on the connected host, before the first frame',()=>{
  for(const [id,track] of [['ch4-174','pumpkin_boss'],['ch4-175','titan_battle'],['ch4-177','titan_spawn'],['ch4-178','battle'],['ch4-183','ch4_battle']] as const){
   const played:string[]=[];start4(id,1,{attach:checkedAudioFor(ch4Bundle,played,new Set())});
   expect(played,id).toContain(track);
  }
 });
});

const ch3Root=path.resolve('public/generated/remake/ch3'),ch3Ready=fs.existsSync(path.join(ch3Root,'battle.js'))&&fs.existsSync(path.join(ch3Root,'bundle.json'))&&fs.existsSync('extracted/chapter3_windows/sprites.json');
const CHAPTER3_BATTLES:[string,number,number][]=[
 ['ch3-114',11,18000],['ch3-121',11,22000],['ch3-133',11,4000],['ch3-134',11,10000],
 ['ch3-135',11,10000],['ch3-141',11,12000],['ch3-mantle',11,14000],['ch3-susiezilla',11,14000],
];
const CHAPTER3_PRACTICE=['ch3-114','ch3-121','ch3-133','ch3-134','ch3-135','ch3-141'] as const;
let ch3Code:ChapterCode,ch3Bundle:{sprites:{name:string}[];sounds:Record<string,unknown>;text:Record<string,string>};
const start3=(id:string,seed:number,options:Record<string,unknown>={})=>new EngineBattle(loadSprites(3),equipment,defaultLoadout(),id,seed,{chapterCode:ch3Code,...options});

describe.skipIf(!ch3Ready)('Chapter 3 source battles',()=>{
 beforeAll(async()=>{GmInstance.strict=true;ch3Code=await import(/* @vite-ignore */pathToFileURL(path.join(ch3Root,'battle.js')).href);ch3Bundle=JSON.parse(fs.readFileSync(path.join(ch3Root,'bundle.json'),'utf8'));setSourceText(ch3Bundle.text);});
 afterAll(()=>{GmInstance.strict=false;});
 for(const [id,seed,limit] of CHAPTER3_BATTLES)it(`${id} plays from its opening to victory without a fault or a missing asset`,()=>{
  const played:string[]=[],missingSounds=new Set<string>(),missing=new Set<string>();
  const b=start3(id,seed,{scoring:true,attach:checkedAudioFor(ch3Bundle,played,missingSounds)}),g=b.rt.globals,ch=chapterOf(b),O=ch.objects;
  const bot=id==='ch3-mantle'?eramBot(b.rt,O):id==='ch3-susiezilla'?susiezillaBot(b.rt,O):makeChapter3Bot(b.rt,ch,id);
  b.rt.gfx=checkedGraphicsFor(ch3Bundle,missing);
  let most=0;
  for(let f=0;f<limit&&!b.outcome;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];g.tension=g.maxtension;bot(f);b.step();b.rt.draw();most=Math.max(most,b.rt.instances.length);}
  expect(b.outcome).toBe('victory');expect([...missing]).toEqual([]);expect([...missingSounds]).toEqual([]);expect(most).toBeLessThan(1200);expect(b.result?.encounter_id).toBe(id);expect(played.length).toBeGreaterThan(0);
  if(id==='ch3-114')expect(played).toEqual(expect.arrayContaining(['rouxls_battle','mus_confession']));
  if(id==='ch3-121')expect(played).toEqual(expect.arrayContaining(['tenna_battle','tenna_battle_guitar']));
  if(id==='ch3-mantle')expect(played).toEqual(expect.arrayContaining(['nightmare_boss_heavy','nightmare_nes']));
 },240000);
 for(const id of CHAPTER3_PRACTICE)it(`${id} practice plays every attack to its end`,()=>{
  const patterns=practicePatterns(id);expect(patterns.length).toBeGreaterThanOrEqual(1);
  for(const [n,{name}] of patterns.entries()){
   const missing=new Set<string>(),missingSounds=new Set<string>(),played:string[]=[];
   const p=createPracticeBattle(loadSprites(3),equipment,defaultLoadout(),id,n,11,{chapterCode:ch3Code,attach:checkedAudioFor(ch3Bundle,played,missingSounds)}),rt=p.rt,g=rt.globals,dash=dashBot(rt);
   rt.gfx=checkedGraphicsFor(ch3Bundle,missing);
   for(let f=0;f<5000&&!p.outcome;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];dash(f);p.step();rt.draw();}
   expect([name,p.outcome,[...missing],[...missingSounds]]).toEqual([name,'survived',[],[]]);
  }
 },240000);
 it('persists shadow_mantle_losses across ERAM defeat and retry',()=>{
  const b=start3('ch3-mantle',11,{attach:checkedAudioFor(ch3Bundle,[],new Set())}),rt=b.rt,g=rt.globals,O=objects(b);
  rt.gfx=checkedGraphicsFor(ch3Bundle,new Set());
  for(let f=0;f<3000&&!b.outcome;f++){
   const kris=rt.first(O.obj_mainchara_board),boss=rt.first(O.obj_shadow_mantle_enemy);
   if(kris&&kris.myhealth>1)kris.myhealth=1;
   rt.input.held.clear();
   if(kris&&boss){
    if(boss.x>kris.x+4)rt.input.held.add(39);else if(boss.x<kris.x-4)rt.input.held.add(37);
    if(boss.y>kris.y+4)rt.input.held.add(40);else if(boss.y<kris.y-4)rt.input.held.add(38);
   }
   if(f%5===0)rt.input.pressed.add(KEY.z);
   b.step();rt.draw();
  }
  expect(b.outcome).toBe('defeat');expect(g.shadow_mantle_losses).toBeGreaterThanOrEqual(1);
  const retry=start3('ch3-mantle',12,{session:b.session(),attach:checkedAudioFor(ch3Bundle,[],new Set())});
  expect(retry.rt.globals.shadow_mantle_losses).toBe(g.shadow_mantle_losses);
  for(let f=0;f<60;f++){retry.step();retry.rt.draw();}
 },60000);
 it('reports Susiezilla defeat cleanly when the statue falls before the boss',()=>{
  const missing=new Set<string>(),missingSounds=new Set<string>();
  const b=start3('ch3-susiezilla',11,{attach:checkedAudioFor(ch3Bundle,[],missingSounds)}),rt=b.rt,g=rt.globals,O=objects(b);
  rt.gfx=checkedGraphicsFor(ch3Bundle,missing);
  for(let f=0;f<3000&&!b.outcome;f++){
   const st=rt.first(O.obj_susiezilla_statue);
   if(st&&st.hp>1)st.hp=1;
   if(f%5===0)rt.input.pressed.add(KEY.z);
   b.step();rt.draw();
  }
  expect(b.outcome).toBe('defeat');expect(g.flag[1081]).toBe(0);expect([...missing]).toEqual([]);expect([...missingSounds]).toEqual([]);
 },60000);
 it('starts its music on the connected host, before the first frame',()=>{
  for(const [id,track] of [['ch3-114','rouxls_battle'],['ch3-121','tenna_battle'],['ch3-133','board_4_challenge'],['ch3-134','board_4_challenge'],['ch3-135','board_4_challenge'],['ch3-141','battle']] as const){
   const played:string[]=[];start3(id,1,{attach:checkedAudioFor(ch3Bundle,played,new Set())});
   expect(played,id).toContain(track);
  }
 });
});
