import fs from 'node:fs';
import {describe,expect,it} from 'vitest';
import {sourceEncounter} from '../src/remake/host/encounters';
import {battleBack,damage,gameOver} from '../src/remake/deltarune/battle';
import {GmRuntime} from '../src/remake/gm/runtime';
import {EngineBattle,type Session} from '../src/remake/host/engine';
import {installChapter2BossHost} from '../src/remake/host/chapter2-bosses';
import {installChapter3BossHost} from '../src/remake/host/chapter3-bosses';
import {installChapter4BossHost} from '../src/remake/host/chapter4-bosses';
import {installNeoHost} from '../src/remake/host/neo';
import {defaultLoadout,type EquipmentSource} from '../src/game/loadout';
import {setSourceText} from '../src/remake/host/text';
import {attackPhase,spellConsume} from '../src/remake/deltarune/controller';
import {castSpell,defeatRun} from '../src/remake/deltarune/party';
import {controllerScripts3} from '../src/remake/deltarune/controller-script-parts';
import {loadSprites} from './parity/reference';
const bundle=(n:number)=>{const f=`public/generated/remake/ch${n}/bundle.json`;return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;};
describe('faults found by the boss audit',()=>{
 it('plays the tracks the encounters start with',()=>{
  expect(sourceEncounter('ch2-58')?.music).toBe('berdly_chase');expect(sourceEncounter('ch2-82')?.music).toBe('berdly_chase');expect(sourceEncounter('ch2-82-weird')?.music).toBe('berdly_battle_heartbeat_true');
  expect(sourceEncounter('ch2-57')?.music).toBe('mansion');expect(sourceEncounter('ch2-62')?.music).toBe('');
 });
 it('draws the Dojo backdrop only in the Dojo',()=>{
  const drawn=(room:string)=>{const rt=new GmRuntime({get:()=>undefined,collisionCompat:false,roomSpeed:30}),names:string[]=[];rt.room.name=room;rt.gfx={sprite:(n:string)=>names.push(n),spriteTiled:(n:string)=>names.push(n),rect(){}} as any;rt.create(battleBack,0,0);rt.draw();return [...new Set(names)];};
  expect(drawn('room_dw_castle_dojo')).toEqual(['spr_dojo_battlebg']);expect(drawn('room_battletest')).toEqual(['bg_battleback1']);
 });
 it.skipIf(!bundle(2))('bundles assets that ports name in parts',()=>{
  const has=(n:number,names:string[])=>{const b=bundle(n),all=new Set([...b.sprites.map((s:any)=>s.name),...Object.keys(b.sounds),...Object.keys(b.text)]);expect(names.filter(x=>!all.has(x))).toEqual([]);};
  has(1,['spr_face_sB','spr_face_sC','spr_face_sD']);
  has(2,['snd_boxing_round1','snd_boxing_round3','snd_queen_hoot_2','spr_rotating_sprite2','spr_berdly_coaster_feather','spr_dojo_battlebg','cyber_battle_backing_solo','scr_anyface_slash_scr_anyface_gml_23_0','scr_anyface_slash_scr_anyface_gml_27_0']);
  has(3,['snd_tv_voice_short_2','snd_tv_voice_short_9']);has(4,['scr_text_slash_scr_text_gml_11487_0']);
 });
 it.skipIf(!fs.existsSync('public/generated/equipment.json'))('names the teas in the preparation screen',()=>{
  const e=JSON.parse(fs.readFileSync('public/generated/equipment.json','utf8'));for(const c of [3,4,5])for(const i of e.chapters[c].items)expect(i.name).not.toMatch(/^\d+$/);
 });
});
const gear={id:0,name:'Default',description:'',attack:0,defense:0,magic:0,allowed:[1,2,3,4]},equipment:EquipmentSource={weapons:[gear],armors:[gear],items:[],bagCapacity:12};
const HOSTS:Record<number,any>={2:installChapter2BossHost,3:installChapter3BossHost,4:installChapter4BossHost};
/** A battle on the local assets, some frames in. */
const battle=(id:string,options:{session?:Session;frames?:number;scoring?:boolean;rage?:boolean}={})=>{
 const chapter=Number(id[2]);setSourceText(bundle(chapter).text);
 const neo=id==='ch2-61'||id==='ch2-61-weird';
 const b=new EngineBattle(loadSprites(chapter),equipment,defaultLoadout(),id,5,{neoHost:neo?installNeoHost:undefined,chapterHost:neo?undefined:HOSTS[chapter],session:options.session,scoring:options.scoring,rage:options.rage});for(let f=0;f<(options.frames??30);f++)b.step();return b;
};
const named=(b:EngineBattle,name:string)=>b.rt.instances.filter(i=>i.live&&i.object.name===name);
const ready=[1,2,3,4].every(c=>bundle(c)&&fs.existsSync(`extracted/chapter${c}_windows/sprites.json`));
describe.skipIf(!ready)('differences found by the second boss audit',()=>{
 it('ends Berdly on the coaster when a tired Berdly is pacified',()=>{
  const b=battle('ch2-58'),g=b.rt.globals,e=b.enemy!;g.monsterstatus[0]=1;g.chartarget[2]=0;
  castSpell(b.rt.byId(g.charinstance[2])!,b.rt,3,2);
  expect(e.endcon).toBe(1);expect(g.flag[51]).toBe(3);expect(g.spelldelay).toBe(10);
  const before=b.rt.instances.length;attackPhase(b.rt);expect(b.rt.instances.length).toBe(before);
 });
 it('leaves a frozen enemy standing as ice',()=>{
  const b=battle('ch2-82'),drawn:string[]=[];b.rt.globals.flag[51]=6;defeatRun(b.enemy!,b.rt);
  const [ice]=named(b,'obj_frozennpc');expect(ice).toBeDefined();expect(named(b,'obj_defeatanim')).toEqual([]);
  b.rt.gfx=new Proxy({},{has:()=>true,get:(_t,k)=>(...a:unknown[])=>{if(String(k)==='spritePartFog'&&a.every(v=>typeof v==='string'||Number.isFinite(v)))drawn.push(String(a[0]));return 8;}}) as any;
  b.rt.draw();expect(drawn).toHaveLength(4);
 });
 it("grows the party after Chapter 3's violent victories, up to its own limits",()=>{
  const b=battle('ch3-115'),g=b.rt.globals;g.flag[63]=1;g.monstergold[3]=5;g.flag[1248]=0;const hp=[...g.maxhp];
  controllerScripts3.victoryLevelUp(b.rt);expect(g.maxhp[1]).toBe(Math.min(200,hp[1]+2));expect(g.flag[1248]).toBe(1);expect(g.battlemsg[0]).toMatch(/stronger/);
  g.maxhp=[0,200,240,180];g.battlemsg[0]='';controllerScripts3.victoryLevelUp(b.rt);expect(g.maxhp.slice(0,4)).toEqual([0,200,240,180]);
 });
 it('charges spells in whole percents from Chapter 3',()=>{
  const b=battle('ch3-115'),g=b.rt.globals,c=named(b,'obj_battlecontroller')[0];g.tension=250;g.charturn=1;c.cost=223;spellConsume(c,b.rt);expect(g.tension).toBe(250-Math.floor(Math.floor(223/g.maxtension*100)*2.5));
 });
 it('lets a held C hurry text from Chapter 2',()=>{expect(battle('ch2-60',{frames:1}).rt.globals.flag[10]).toBe(1);expect(battle('ch1-8',{frames:1}).rt.globals.flag[10]).toBe(0);});
 it('keeps what the King has taught through a retry',()=>{
  const first=battle('ch1-40',{frames:1});first.rt.globals.tempflag[5]=1;const again=battle('ch1-40',{frames:1,session:first.session()});
  expect(again.rt.globals.tempflag[5]).toBe(1);expect(again.rt.globals.canact[0][1]).toBe(1);
 });
 for(const id of ['ch2-61','ch2-61-weird'])it(`softens ${id} rage attack scaling across losses`,()=>{
  let session:Session|undefined;const gains:number[]=[];
  for(const losses of [0,2,4,6,10]){
   while((session?.tempflags?.[37]??0)<losses){const lost=battle(id,{frames:5,session,rage:true});gameOver(lost.rt);lost.step();session=lost.session();}
   const b=battle(id,{frames:5,session,rage:true}),e=b.enemy!,before=b.rt.globals.monsterat[0];
   e.funnycheat=5;b.rt.userEvent(e,4);gains.push(Number((b.rt.globals.monsterat[0]-before).toFixed(2)));
  }
  expect(gains).toEqual([0.5,0.25,0.1,0.04,0]);
 });
 it('skips the Hammer of Justice opening on a rematch after defeat',()=>{
  const first=battle('ch4-160',{frames:5});expect(first.enemy!.turn).toBe(0);expect(first.rt.globals.flag[853]).toBe(0);
  gameOver(first.rt);first.step();expect(first.rt.globals.flag[853]).toBe(1);
  const rematch=battle('ch4-160',{frames:5,session:first.session()});
  expect(rematch.rt.globals.flag[853]).toBe(1);expect([rematch.enemy!.turn,rematch.enemy!.trueturn,rematch.enemy!.attackpattern,rematch.enemy!.repeatonce]).toEqual([1,1,1,1]);
 });
 it('treats three strikes in the Dojo quiz as a defeat with no score and no game over screen',()=>{
  const b=battle('ch2-89',{frames:20,scoring:true}),rt=b.rt,g=rt.globals;
  // Drive into the quiz, let all three strikes land and finish the turn without touching the soul.
  for(let f=0;f<4000&&!b.outcome;f++){
   if(f%6===0)rt.input.pressed.add(90);
   b.step();rt.draw();
  }
  expect(g.flag[36]).toBe(1);expect(b.outcome).toBe('defeat');expect(b.afterDefeat).toBeNull();expect(b.result).toBeNull();expect(rt.room.name).toBe('room_dw_castle_dojo');
 });
 for(const id of ['ch2-71','ch2-89'])it(`ends ${id} silently as a defeat when party HP hits zero instead of showing GAME OVER`,()=>{
  const b=battle(id,{frames:30,scoring:true}),rt=b.rt,g=rt.globals;
  expect(g.flag[35]).toBe(1);
  // Enter a real enemy attack (once the bullet controller is active), then take lethal damage.
  for(let f=0;f<600&&!(g.mnfight===2&&named(b,'obj_dbulletcontroller').length>0);f++){if(f%6===0)rt.input.pressed.add(90);b.step();rt.draw();}
  expect(g.mnfight).toBe(2);expect(named(b,'obj_dbulletcontroller').length).toBeGreaterThan(0);for(const c of [1,2,3])g.hp[c]=1;
  const bullet=rt.create({name:'test_dojo_hit',index:-997},0,0);Object.assign(bullet,{damage:999,target:3,element:0});
  g.inv=-1;damage(bullet,rt);
  expect(g.flag[36]).toBe(1);expect(g.flag[39]).toBe(1);expect(rt.pendingRoom).toBeNull();
  for(let f=0;f<400&&!b.outcome;f++){b.step();rt.draw();}
  expect(b.outcome).toBe('defeat');expect(b.afterDefeat).toBeNull();expect(b.result).toBeNull();expect(rt.room.name).toBe('room_dw_castle_dojo');
 });
 it('keeps UltraHeal growth across retries only for encounters that rematch without scr_tempload',()=>{
  const weather=battle('ch3-113',{frames:5});weather.rt.globals.flag[1045]=4;
  expect(weather.session().flags[1045]).toBeUndefined();
  const knight=battle('ch3-115',{frames:5});knight.rt.globals.flag[1045]=4;
  expect(knight.session().flags[1045]).toBe(4);
  const hammer=battle('ch4-160',{frames:5});hammer.rt.globals.flag[1045]=4;
  expect(hammer.session().flags[1045]).toBe(4);
 });
});
