import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {describe,expect,it} from 'vitest';
import {EngineBattle} from '../src/remake/host/engine';
import {availableEncounters,sourceEncounter} from '../src/remake/host/encounters';
import {isNeoEncounter} from '../src/remake/host/routes';
import {resolveSourceSetup} from '../src/remake/host/source-battle';
import {installChapter2BossHost} from '../src/remake/host/chapter2-bosses';
import {installChapter3BossHost} from '../src/remake/host/chapter3-bosses';
import {installChapter4BossHost} from '../src/remake/host/chapter4-bosses';
import {installNeoHost} from '../src/remake/host/neo';
import {setSourceText} from '../src/remake/host/text';
import {isGameOverRoom} from '../src/remake/deltarune/battle-end';
import {KEY} from '../src/remake/deltarune/keys';
import {GmRandom} from '../src/remake/gm/random';
import {defaultLoadout,type EquipmentSource,type Loadout} from '../src/game/loadout';
import type {ChapterCode} from '../src/remake/source/chapter';
import {loadSprites} from './parity/reference';

/** Every public battle under random play: menus, items, spells, ACTs, equipment and dodging, with and without healing.
 * Slow, so opt-in: SOAK=1, with SOAK_IDS (a pattern), SOAK_SEEDS and SOAK_FRAMES to split the work. */
const on=process.env.SOAK==='1',ids=new RegExp(process.env.SOAK_IDS??'.'),seeds=(process.env.SOAK_SEEDS??'1,2').split(',').map(Number),frames=Number(process.env.SOAK_FRAMES??4000);
const encounters=[...[1,2,3,4,5].flatMap(availableEncounters),...['ch2-61-weird','ch2-82-weird'].map(id=>sourceEncounter(id)!)].filter(e=>ids.test(e.id));
/** Frames without any change of state, under constant input, that count as a freeze (60 seconds). */
const STUCK=1800;
const publicFile='dist-pages/play/generated/manifest.json';

function randomLoadout(source:EquipmentSource,rng:GmRandom):Loadout{
 const loadout=defaultLoadout(),pick=<T,>(list:readonly T[])=>list[rng.irandom(list.length-1)];
 for(const c of [1,2,3,4]){
  const weapons=source.weapons.filter(w=>w.id!==0&&w.allowed.includes(c)),armors=source.armors.filter(a=>a.id===0||a.allowed.includes(c));
  loadout.characters[c]={weapon:weapons.length?pick(weapons).id:0,armor:[pick(armors).id,pick(armors).id]};
 }
 const usable=source.items.filter(i=>i.usable&&i.id!==0);
 for(let i=0;i<source.bagCapacity;i++)loadout.items.push(pick(usable).id);
 return loadout;
}

describe.skipIf(!on)('battle soak',()=>{
 for(const encounter of encounters)for(const seed of seeds)it(`${encounter.id} seed ${seed}`,async()=>{
  const {id,chapter}=encounter,dir=path.resolve(`public/generated/remake/ch${chapter}`),problems=new Set<string>();
  const bundle=JSON.parse(fs.readFileSync(path.join(dir,'bundle.json'),'utf8')),equipment=JSON.parse(fs.readFileSync('public/generated/equipment.json','utf8')).chapters[chapter] as EquipmentSource;
  const music=new Set<string>(JSON.parse(fs.readFileSync(publicFile,'utf8')).music),sounds=new Set(Object.keys(bundle.sounds)),sprites=new Set(bundle.sprites.map((s:{name:string})=>s.name));
  setSourceText(bundle.text);
  const chapterCode=resolveSourceSetup(id)?await import(/* @vite-ignore */pathToFileURL(path.join(dir,'battle.js')).href) as ChapterCode:undefined;
  const rng=new GmRandom(seed*7919+1),god=seed%2===0,loadout=randomLoadout(equipment,rng);
  let battle:EngineBattle|undefined;
  const effect=(name:string)=>{if(typeof name==='string'&&!sounds.has(name))problems.add(`missing sound ${name}`);return 1;};
  const attach=(rt:any)=>{
   rt.sound=effect;rt.soundLoop=effect;rt.soundStop=()=>{};
   rt.sourceAudio={effect,music:(name:string)=>{if(!isGameOverRoom(rt.room.name)&&!music.has(name)&&!sounds.has(name))problems.add(`missing music ${name}`);return name;},volume(){},free(){},loop:(h:unknown)=>h,pause(){},resume(){},position(){},playing:()=>true,pitch(){},level:()=>1};
  };
  battle=new EngineBattle(loadSprites(chapter),equipment,loadout,id,seed,{neoHost:isNeoEncounter(id)?installNeoHost:undefined,chapterCode,attach,scoring:true,
   chapterHost:chapterCode||isNeoEncounter(id)?undefined:chapter===4?installChapter4BossHost:chapter===3?installChapter3BossHost:chapter===2?installChapter2BossHost:undefined});
  const rt=battle.rt as any,g=rt.globals;
  rt.gfx=new Proxy({},{has:()=>true,get:(_t,k)=>k==='textWidth'?(_f:string,t:string)=>t.length*8:k==='textHeight'?()=>16:(...a:unknown[])=>{
   if(/^sprite(?!Delete|Offset)/.test(String(k))&&!String(a[0]).startsWith('__')&&!sprites.has(a[0] as string))problems.add(`missing sprite ${a[0]}`);
   for(const v of a)if(typeof v==='number'&&!Number.isFinite(v))problems.add(`${String(k)} draws ${v} (${a[0]})`);
  }}) as any;
  const keys=[KEY.left,KEY.right,KEY.up,KEY.down,KEY.z,KEY.z,KEY.z,KEY.z,KEY.x,KEY.c],held=new Map<number,number>(),seen=new Set<number>(),log:string[]=[];
  let state='',since=0,longest=0,longestAt='',slowest=0,most=0,frame=0,command=0,enemyLost=0,partyLost=0,turns=0;
  const hpOf=()=>[1,2,3,4].map(c=>g.hp[c]??0),mhpOf=()=>[0,1,2].map(i=>g.monster?.[i]?g.monsterhp[i]:0);
  try{for(;frame<frames&&!battle.outcome;frame++){
   if(rng.random(1)<0.3){const k=keys[rng.irandom(keys.length-1)];rt.input.pressed.add(k);rt.input.held.add(k);held.set(k,frame+1+rng.irandom(12));}
   for(const [k,until] of held)if(frame>=until){rt.input.held.delete(k);rt.input.released.add(k);held.delete(k);}
   // A command is chosen on purpose now and then: blind keys rarely get past FIGHT.
   if(g.myfight===0&&g.charturn<3&&g.bmenuno===0&&command!==g.charturn){command=g.charturn;g.bmenucoord[0][g.charturn]=rng.irandom(4);}
   if(god&&!battle.ending)for(const c of [1,2,3,4])if(g.maxhp[c])g.hp[c]=g.maxhp[c];
   if(god)g.tension=g.maxtension;
   const hp=hpOf(),mhp=mhpOf(),started=performance.now();
   battle.step();
   const party=hp.map((v,i)=>v-hpOf()[i]),enemy=mhp.map((v,i)=>v-mhpOf()[i]);
   rt.draw();const took=performance.now()-started;if(frame>30)slowest=Math.max(slowest,took);
   const writers=rt.instances.filter((i:any)=>i.object.name==='obj_dmgwriter'&&!seen.has(i.id));for(const w of writers)seen.add(w.id);
   for(const [i,v] of enemy.entries())if(v!==0){enemyLost+=Math.max(0,v);
    if(!writers.some((w:any)=>Math.abs(w.damage-Math.abs(v))<=1)&&g.monster[i])log.push(`f${frame} enemy${i} ${mhp[i]}->${mhpOf()[i]} popups [${writers.map((w:any)=>`${w.damage}/t${w.type}`)}]`);}
   for(const [i,v] of party.entries())if(v!==0){partyLost+=Math.max(0,v);
    if(!writers.some((w:any)=>Math.abs(w.damage-Math.abs(v))<=1)&&!battle.ending)log.push(`f${frame} char${i+1} ${hp[i]}->${hpOf()[i]} popups [${writers.map((w:any)=>`${w.damage}/t${w.type}`)}]`);}
   for(const c of encounter.party){if(!Number.isFinite(g.hp[c]))problems.add(`hp[${c}] is ${g.hp[c]}`);else if(!Number.isInteger(g.hp[c]))problems.add(`hp[${c}] fractional`);if(g.hp[c]>g.maxhp[c])problems.add(`hp[${c}] above maximum`);}
   for(const v of mhpOf())if(!Number.isFinite(v))problems.add(`monsterhp is ${v}`);
   if(!Number.isFinite(g.tension)||g.tension<0||g.tension>g.maxtension)problems.add(`tension ${g.tension}`);
   for(const i of rt.instances)if(!Number.isFinite(i.x)||!Number.isFinite(i.y))problems.add(`${i.object.name} at ${i.x},${i.y}`);
   most=Math.max(most,rt.instances.length);turns=Math.max(turns,g.turn??0);
   const next=JSON.stringify([g.myfight,g.mnfight,g.turn,g.charturn,g.bmenuno,g.monsterhp,hpOf(),rt.room.name,battle.phase,battle.ending,resolveSourceSetup(id)?.startRoom?rt.instances.length:0]);
   if(next!==state){state=next;since=frame;}else if(frame-since>longest){longest=frame-since;longestAt=`f${frame} ${battle.phase} myfight ${g.myfight} mnfight ${g.mnfight} [${[...new Set(rt.instances.map((i:any)=>i.object.name))].slice(-12)}]`;}
  }}catch(error){problems.add(`CRASH f${frame} ${battle.phase}: ${(error as Error).stack?.split('\n').slice(0,5).join(' | ')}`);}
  if(longest>STUCK)problems.add(`stuck ${longest} frames at ${longestAt}`);
  const line={id,seed,god,frame,outcome:battle.outcome,turns,enemyLost,partyLost,most,slowest:Math.round(slowest),longest,longestAt:longest>900?longestAt:'',problems:[...problems],popups:log.length,log:log.slice(0,12)};
  if(process.env.SOAK_OUT)fs.appendFileSync(process.env.SOAK_OUT,JSON.stringify(line)+'\n');
  expect([...problems]).toEqual([]);
 },600000);
});
