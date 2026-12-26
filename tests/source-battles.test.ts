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
import {climbBot,dashBot,makeBot} from './support/source-bot';
import {createPracticeBattle,practicePatterns} from '../src/remake/host/practice';

/** Pink and Flowery on Chapter 5's own compiled code. Needs the local build (npm run prepare:linux). */
const root=path.resolve('public/generated/remake/ch5'),ready=fs.existsSync(path.join(root,'battle.js'))&&fs.existsSync(path.join(root,'bundle.json'))&&fs.existsSync('extracted/chapter5_windows/sprites.json');
const gear={id:0,name:'Default',description:'',attack:0,defense:0,magic:0,allowed:[1,2,3]},equipment:EquipmentSource={weapons:[gear],armors:[gear],items:[],bagCapacity:12};
let code:ChapterCode,bundle:{sprites:{name:string}[];sounds:Record<string,unknown>;text:Record<string,string>};
const start=(id:string,seed:number,options:Record<string,unknown>={})=>new EngineBattle(loadSprites(5),equipment,defaultLoadout(),id,seed,{chapterCode:code,...options});
/** A renderer that only checks: sprites the bundle lacks and numbers that are not. */
const checkedGraphics=(missing:Set<string>)=>{const names=new Set(bundle.sprites.map(s=>s.name));return new Proxy({},{has:()=>true,get:(_t,k)=>k==='textWidth'?(_f:string,t:string)=>t.length*8:k==='textHeight'?()=>16:(...a:unknown[])=>{if(/^sprite(?!Delete|Offset)/.test(String(k))&&!String(a[0]).startsWith('__')&&!names.has(String(a[0])))missing.add(String(a[0]));for(const v of a)if(typeof v==='number'&&!Number.isFinite(v))missing.add(`${String(k)} gets ${v}`);}}) as any;};
const objects=(b:EngineBattle)=>(b as any).source.chapter.objects;

describe.skipIf(!ready)('Chapter 5 source battles',()=>{
 beforeAll(async()=>{GmInstance.strict=true;code=await import(/* @vite-ignore */pathToFileURL(path.join(root,'battle.js')).href);bundle=JSON.parse(fs.readFileSync(path.join(root,'bundle.json'),'utf8'));setSourceText(bundle.text);});
 afterAll(()=>{GmInstance.strict=false;});
 for(const [id,seed,limit] of [['ch5-224',11,16000],['ch5-225',11,16000]] as const)it(`${id} plays from its opening to victory without a fault or a missing asset`,()=>{
  const b=start(id,seed,{scoring:true}),g=b.rt.globals,bot=makeBot(b.rt,objects(b),{pink:id==='ch5-224',acts:[id==='ch5-224'?2:1]}),missing=new Set<string>(),rooms=new Set<string>(),climb=climbBot(b.rt,objects(b)),dash=dashBot(b.rt);
  b.rt.gfx=checkedGraphics(missing);
  let most=0;
  for(let f=0;f<limit&&!b.outcome;f++){const room=b.rt.room.name;rooms.add(room);if(!room.endsWith('dash'))for(let c=1;c<4;c++)g.hp[c]=g.maxhp[c];g.tension=g.maxtension;(room.endsWith('climb')?climb:room.endsWith('dash')?dash:bot)(f);b.step();b.rt.draw();most=Math.max(most,b.rt.instances.length);}
  expect(b.outcome).toBe('victory');expect([...missing]).toEqual([]);expect(most).toBeLessThan(700);expect(b.result?.encounter_id).toBe(id);
  // Flowery's battle goes on up the tower and in the last dash.
  if(id==='ch5-225')expect([...rooms]).toEqual(['room_dw_fcastle_flowery','room_dw_fcastle_flowerclimb','room_dw_fcastle_flowerydash']);
 },240000);
 for(const id of ['ch5-224','ch5-225'])it(`${id} practice plays every attack to its end`,()=>{
  const patterns=practicePatterns(id);expect(patterns.length).toBeGreaterThan(14);
  for(const [n,{name}] of patterns.entries()){
   // The second and third DATE are long talks; the full battle plays them.
   if(/(Second|Third) DATE/.test(name))continue;
   const p=createPracticeBattle(loadSprites(5),equipment,defaultLoadout(),id,n,11,{chapterCode:code}),rt=p.rt,g=rt.globals,O=new Proxy({} as Record<string,any>,{get:(_t,k)=>rt.instances.find(i=>i.object.name===k)?.object??{name:'absent',index:-1}}),climb=climbBot(rt,O),dash=dashBot(rt),missing=new Set<string>();
   rt.gfx=checkedGraphics(missing);
   for(let f=0;f<5000&&!p.outcome;f++){const room=rt.room.name;if(!room.endsWith('dash'))for(let c=1;c<4;c++)g.hp[c]=g.maxhp[c];(room.endsWith('climb')?climb:dash)(f);p.step();rt.draw();}
   expect([name,p.outcome,[...missing]]).toEqual([name,'survived',[]]);
  }
 },240000);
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
  const played:string[]=[];start('ch5-225',1,{attach:(rt:any)=>{rt.sourceAudio={effect:()=>1,music:(n:string)=>{played.push(n);return n;},volume(){},free(){},loop(){},pause(){},resume(){},position(){},playing:()=>true};}});
  expect(played).toContain('Flowerman_Arrangement');
 });
});
