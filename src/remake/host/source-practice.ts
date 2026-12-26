/** Single attacks of the battles that run on their chapter's own code. The enemy is taken to the story point that uses
 * the attack, chooses it with its own turn event, and the game's bullet phase runs as it does in the battle. */
import type {GmInstance,GmRuntime} from '../gm/runtime';
import type {EquipmentSource,Loadout} from '../../game/loadout';
import type {SpriteBank} from '../gm/sprites';
import type {ChapterCode,SourceChapter} from '../source/chapter';
import type {PracticeSession} from './practice';
import {EngineBattle} from './engine';

interface SourcePattern{name:string;
 /** Runs each frame until it answers true: then the attack starts. */
 prepare?:(e:GmInstance,g:Record<string,any>,frame:number)=>boolean;
 /** Chooses the attack (after `prepare`). */
 choose?:(e:GmInstance,rt:GmRuntime)=>void;
 /** The attack grows out of the enemy's own lines, which must be on screen. */
 spoken?:boolean;
 /** A later room of the same battle instead of an attack. */
 room?:string}
/** Frames the friends of a later phase take to arrive. */
const ARRIVAL=75;
/** The enemy draws itself once before its attack reads what it looks like. */
const FIRST=5;
/** Flowery's phases follow his MERCY in tens; his own Step event brings each phase's friends in. */
const flowery=(name:string,phase:number,turn:number,before?:(e:GmInstance)=>void):SourcePattern=>({name,
 prepare:(e,g,frame)=>{if(e.phase<phase){g.mercymod[e.myself]=e.phase*10;return false;}return frame>=(phase===1?FIRST:ARRIVAL);},
 choose:(e,rt)=>{e.phaseturn=turn-1;before?.(e);rt.userEvent(e,1);}});
const pink=(name:string,date:number,turn:number):SourcePattern=>({name,
 prepare:(e,_g,frame)=>{if(e.datecount!==date){e.datecount=date;if(date>=2)e.ghostintrocon=1;}return frame>=(date<2?FIRST:ARRIVAL);},
 choose:(e,rt)=>{e.phaseturns=turn;rt.userEvent(e,0);}});
/** A full DOKI meter starts the next date. */
const pinkDate=(name:string,date:number):SourcePattern=>({name,spoken:date===0,prepare:pink('',date,0).prepare,choose:(e,rt)=>{rt.userEvent(e,0);e.dokimax=date>=2?20:15;e.doki=e.dokimax;}});
const PATTERNS:Readonly<Record<string,readonly SourcePattern[]>>={
 'ch5-224':[pink('Cats',0,0),pink('Bombs',0,1),pink('Cats, faster',0,2),pink('Bombs, wide',0,3),pink('Song',0,4),
  pink('Rotating box',1,0),pink('Tunnel',1,1),pink('Bomb storm',1,2),pink('Loud song',1,3),pink('Rotating box, hard',1,4),
  pink('Split: rotating box',2,0),pink('Split: bombs',2,1),pink('Split: cats',2,2),pink('Split: tunnel',2,3),pink('Split: cats, hard',2,4),pink('Split: bombs, hard',2,5),pink('Split: song',2,6),
  pinkDate('First DATE',0),pinkDate('Second DATE',1),pinkDate('Third DATE',2)],
 'ch5-225':[flowery('Chase',1,1),flowery('Jarona',1,2),flowery('Open chase',1,3),flowery('Jarona with bullets',1,4),
  flowery('Aqua & Seth: boxes',3,1),flowery('Aqua & Seth: lily pads',3,2),flowery('Aqua & Seth: boxes, hard',3,3,e=>{e.did_sethaqua_attack_without_getting_hurt=true;}),
  flowery('Orange fist',4,1),flowery('Orange fist, feints',4,2),flowery('Random chase',4,3),flowery('Blue & Yellow chase',5,1),
  flowery('Super Jarona',6,1),flowery('Hard Jarona',6,2),{name:'Tower climb',room:'room_dw_fcastle_flowerclimb'},{name:'Final dash',room:'room_dw_fcastle_flowerydash'}],
};
export const sourcePracticePatterns=(id:string):readonly {name:string}[]=>PATTERNS[id]??[];

/** Removes the party, the enemy and the battle's own objects, as the game does when the climb begins. */
const BATTLE_OBJECTS=['obj_battlecontroller','obj_monsterparent','obj_heroparent','obj_tensionbar','obj_battleback','obj_bulletparent','obj_writer','obj_battleblcon'];

export function createSourcePractice(bank:SpriteBank,equipment:EquipmentSource,loadout:Loadout,id:string,pattern:number,seed:number,options:{development?:boolean;chapterCode?:ChapterCode;attach?:(rt:GmRuntime)=>void}):PracticeSession{
 const selected=PATTERNS[id]?.[pattern];if(!selected)throw Error('Choose a practice pattern.');
 const battle=new EngineBattle(bank,equipment,loadout,id,seed,options),rt=battle.rt,g=rt.globals,chapter=battle.sourceChapter as SourceChapter,O=chapter.objects;
 const clear=(...names:string[])=>{for(const n of names)if(O[n])for(const i of rt.all(O[n]))rt.destroy(i);};
 const enemy=()=>rt.byId(g.monsterinstance[0]);
 let started=false,frame=0,attacking=false;
 if(selected.room){clear(...BATTLE_OBJECTS);g.fighting=0;if(!chapter.enterRoom(selected.room))throw Error('This scene is not in the build.');started=true;}
 else{const e=enemy();if(!e)throw Error('The enemy did not appear.');clear('obj_writer','obj_battleblcon');e.introcon=3;e.talked=0;e.ballooncon=0;}
 const hold=()=>{g.myfight=-1;g.mnfight=0;g.bmenuno=0;g.charturn=3;};
 const begin=(e:GmInstance)=>{
  selected.choose!(e,rt);chapter.script('scr_randomtarget',e);if(!rt.exists(O.obj_darkener))rt.create(O.obj_darkener,0,0);
  Object.assign(e,{talked:selected.spoken?0:1,attacked:0,rtimer:0,setbattlemsg:false});g.mnfight=selected.spoken?1:1.5;started=true;
 };
 return {rt,id,name:battle.name,pattern,patternName:selected.name,usesEngineHud:true,paused:false,outcome:null,
  step(){
   if(this.paused||this.outcome)return;
   const e=started?undefined:enemy();
   if(e){hold();if(selected.prepare!(e,g,frame++))begin(e);}
   battle.step();
   if(!started){clear('obj_writer','obj_battleblcon');return;}
   if(battle.outcome==='defeat'||battle.ending==='defeat'){this.outcome='defeat';return;}
   if(battle.outcome==='victory'||battle.ending==='victory'||selected.room&&rt.room.name!==selected.room){this.outcome='survived';return;}
   if(g.mnfight===2||O.obj_date_controller&&rt.exists(O.obj_date_controller))attacking=true;else if(attacking&&!selected.room)this.outcome='survived';
  }};
}
