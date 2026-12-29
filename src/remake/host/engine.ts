// A battle run entirely by the game's own objects: the party globals and encounter setup go in, then
// obj_battlecontroller runs the menus, the turns, the spells and the victory. The host only feeds keys, steps and
// draws the runtime, and reads the outcome (game over, or the battle's end).
import {GmRuntime,type GmInstance,type GmObjectDef} from '../gm/runtime';
import type {SpriteBank} from '../gm/sprites';
import {validateLoadout,type EquipmentSource,type Loadout} from '../../game/loadout';
import * as b from '../deltarune/battle';
import {battleControllerFull,endCombat,findController,attackPhase} from '../deltarune/controller';
import {encounterSetup,monsterSetup,partyGlobals,type EquippedStats} from '../deltarune/encounter';
import {battleText,battleTextDefault,destroyWriters,enemyBalloon,face,writer} from '../deltarune/writer';
import {defeatRun} from '../deltarune/party';
import {cloverEnemy} from '../bosses/clover';
import {checkersEnemy} from '../bosses/kround';
import {lancerEnemy} from '../bosses/lancer/enemy';
import {lancerEnemy2} from '../bosses/lancer/enemy2';
import {susieEnemy,lancerEnemy3,installSusieLancerPresentation} from '../bosses/lancer/susie';
import {jokerBackground,jokerEnemy} from '../bosses/jevil/enemy';
import {kingEnemy} from '../bosses/king/enemy';
import {sourceText} from './text';
import {sourceEncounter,developmentEncounter} from './encounters';
import {chapter2StartStats} from '../deltarune/chapter2';
import {chapter3StartStats} from '../deltarune/chapter3';
import {chapter4StartStats} from '../deltarune/chapter4';
import {withHook} from '../deltarune/rules';
/** Globals a retry keeps because the game keeps them outside its save (or returns without scr_tempload). */
const SESSION_GLOBALS=['knight_battle_losses','shadow_mantle_losses','elninalosscount','justice_reached_25_first_time','justice_reached_50_first_time','justice_reached_75_first_time','justice_attacked_twice','justice_healed','justice_rudebuster','justice_item','justice_attempts'] as const;
export type Session={globals:Record<string,unknown>;flags:Record<number,number>;tempflags?:number[]};
import type {installNeoHost} from './neo';
import type {installChapter2BossHost} from './chapter2-bosses';
import {initializeChapter2SmallFaces} from '../deltarune/chapter2-enemy';
import {resolveSourceSetup,sourceInput,startSourceBattle,type SourceSetup} from './source-battle';
import type {ChapterCode,SourceChapter} from '../source/chapter';
import {BattleRunTracker,type RunRecord} from '../../game/battle-run';
import {GAME_END_ROOM,RETRY_ROOM,endBattle,gotoGameOverRoom,hasCommittedGiveUp,isGameOverRoom} from '../deltarune/battle-end';

/** The encounters whose enemies run on the engine, with their scr_encountersetup number and room. */
const ENGINE:Record<string,{n:number;room:string;backdrop:boolean;presentation?:(rt:GmRuntime)=>void;/** Flags that survive a retry because the encounter rematches without scr_tempload. */sessionFlags?:readonly number[]}>={
 'ch4-160':{n:160,room:'room_battletest',backdrop:false,sessionFlags:[853,1045]},
 'ch2-61':{n:61,room:'room_dw_mansion_b_east',backdrop:false},
 'ch2-61-weird':{n:61,room:'room_dw_mansion_fountain',backdrop:false},
 'ch2-57':{n:57,room:'room_dw_mansion_east_2f_d',backdrop:true},
 // Queen's story room needs the scene that hangs Berdly's wire (obj_ch2_scene25, not ported); in the battle test room
 // Berdly starts in place, as in the recordings.
 'ch2-59':{n:59,room:'room_battletest',backdrop:true},
 // Spamton's alley (room_dw_city_spamton_alley) holds the scene that starts him; the battle itself needs nothing of it.
 'ch2-60':{n:60,room:'room_battletest',backdrop:true},
 // The band plays in Cyber City's music room (obj_ch2_cyber01 starts them); the battle needs nothing of it.
 'ch2-62':{n:62,room:'room_battletest',backdrop:true},
 'ch2-63':{n:63,room:'room_battletest',backdrop:true},
 'ch2-58':{n:58,room:'room_battletest',backdrop:true},
 'ch2-82':{n:82,room:'room_battletest',backdrop:true},
 'ch2-82-weird':{n:82,room:'room_battletest',backdrop:true},
 'ch2-84':{n:84,room:'room_battletest',backdrop:true},
 'ch2-81':{n:81,room:'room_dw_mansion_east_4f_b',backdrop:true},
 'ch2-83':{n:83,room:'room_dw_city_mice3_transformed_new2F',backdrop:true},
 'ch2-71':{n:71,room:'room_dw_castle_dojo',backdrop:true},
 'ch2-89':{n:89,room:'room_dw_castle_dojo',backdrop:true},
 'ch3-115':{n:115,room:'room_dw_snow_zone',backdrop:true,sessionFlags:[1045,1263,1264]},
 'ch3-113':{n:113,room:'room_battletest',backdrop:true},
 'ch1-2':{n:2,room:'room_field_start',backdrop:true},
 'ch1-8':{n:8,room:'room_forest_area3',backdrop:true},
 'ch1-20':{n:20,room:'room_field_puzzletutorial',backdrop:true},
 'ch1-12':{n:12,room:'room_field_checkersboss',backdrop:true},
 'ch1-25':{n:25,room:'room_cc_joker',backdrop:false},
 'ch1-27':{n:27,room:'room_cc_6f',backdrop:false},
 'ch1-31':{n:31,room:'room_field_secret1',backdrop:true,presentation:installSusieLancerPresentation},
 'ch1-40':{n:40,room:'room_castle_throneroom',backdrop:true},
};
export const runsOnEngine=(id:string)=>id in ENGINE||!!resolveSourceSetup(id);
/** A chapter's boss host: its object table and boss objects, installed on the battle's runtime. */
type ChapterHost=(rt:GmRuntime,options:{room:string})=>{objects:Record<string,GmObjectDef>;enter:(enemy:GmInstance)=>void};
/** Each chapter's party stats at its start (Chapter 1's: BASE). */
const START_STATS:Record<number,()=>{hp:number[];maxhp:number[];at:number[];df:number[];mag:number[]}>={
 1:()=>({...BASE,maxhp:BASE.hp}),2:()=>chapter2StartStats(),3:()=>chapter3StartStats(),4:()=>chapter4StartStats(),
};
function forChapterStats(chapter:number){const stats=START_STATS[chapter];if(!stats)throw Error(`No Chapter ${chapter} party stats`);return stats();}
/** Party base stats (HP, AT, DF, MAGIC for Kris, Susie, Ralsei) at this point of Chapter 1. */
const BASE={hp:[0,90,110,70],at:[0,10,14,8],df:[0,2,2,2],mag:[0,0,1,7]};

/** The enemy objects an encounter's setup creates. */
export function engineEnemies(id:string):Record<string,GmObjectDef>{
 if(!ENGINE[id])throw Error(`${id} does not run on the engine`);
 if(id==='ch1-2')return {obj_lancerboss:lancerEnemy};
 if(id==='ch1-8')return {obj_clubsenemy:cloverEnemy};
 if(id==='ch1-20')return {obj_lancerboss2:lancerEnemy2};
 if(id==='ch1-25')return {obj_joker:jokerEnemy};
 if(id==='ch1-40')return {obj_king_boss:kingEnemy};
 if(id==='ch1-31')return {obj_susieenemy:susieEnemy,obj_lancerboss3:lancerEnemy3};
 return {obj_checkers_enemy:checkersEnemy};
}
/** The original room an engine battle stands for (GML room): some enemies check it (K.Round's story flags). */
export const engineRoom=(id:string)=>ENGINE[id]?.room??resolveSourceSetup(id)?.room??'';
export class EngineBattle{
 readonly rt:GmRuntime;readonly name:string;readonly party:readonly number[];
 paused=false;outcome:'victory'|'defeat'|null=null;turn=0;
 /** While the game plays its ending: the win's fade-out (obj_endbattle) or the game over's rooms. */
 ending:'victory'|'defeat'|null=null;
 /** After a game over, what the player chose: try again (scr_tempload) or leave (the game's end). */
 afterDefeat:'retry'|'menu'|null=null;
 readonly scoring:BattleRunTracker|null;result:RunRecord|null=null;
 private scoreFinished=false;
 /** Set for the battles that run on their chapter's own compiled code (source-battle.ts). */
 private bag:number[]=[];
 private readonly source:{chapter:SourceChapter;setup:SourceSetup}|null=null;
 constructor(bank:SpriteBank,readonly equipment:EquipmentSource,readonly loadout:Loadout,readonly id:string,seed=11,options:{development?:boolean;chapterCode?:ChapterCode;/** Connects sound before the battle's first Create events, which start its music. */attach?:(rt:GmRuntime)=>void;neoHost?:typeof installNeoHost;chapterHost?:ChapterHost;chapter2Host?:ChapterHost;scoring?:boolean;rage?:boolean;gameOvers?:number;secretBossAttempts?:number;session?:Session}={}){
  const encounter=options.development?developmentEncounter(id):sourceEncounter(id),setup=ENGINE[id],sourceSetup=resolveSourceSetup(id);
  if(!encounter||!setup&&!sourceSetup)throw Error('This battle is not available yet.');
  const neoRoute=id==='ch2-61'||id==='ch2-61-weird';
  if(neoRoute&&!options.neoHost)throw Error('Load the Chapter 2 source host before starting NEO.');
  const host=options.chapterHost??options.chapter2Host;
  if(encounter.chapter>=2&&!neoRoute&&!host&&!sourceSetup)throw Error(`Load the Chapter ${encounter.chapter} boss host before starting this battle.`);
  validateLoadout(loadout,equipment);
  this.rt=new GmRuntime(bank,{seed});this.name=encounter.name;this.party=encounter.party;
  const rt=this.rt,gear=(list:typeof equipment.weapons,id:number)=>list.find(g=>g.id===id);
  rt.globals.chapter=encounter.chapter;options.attach?.(rt);
  if(sourceSetup){
   if(!options.chapterCode)throw Error(`Load the Chapter ${encounter.chapter} battle code before starting this battle.`);
   const chapter=startSourceBattle(rt,options.chapterCode,encounter,sourceSetup,loadout,{tempflags:options.session?.tempflags,gameOvers:options.gameOvers??0,globals:options.session?.globals});
   this.source={chapter,setup:sourceSetup};
   this.scoring=options.scoring&&!options.development?new BattleRunTracker(id,loadout,rt.globals,undefined,{storyDepartures:true}):null;
   this.bag=[...rt.globals.item];return;
  }
  const neo=neoRoute?options.neoHost!(rt,{rage:options.rage,weird:id==='ch2-61-weird'}):undefined;
  const chapterHost=encounter.chapter>=2&&!neo?host!(rt,{room:setup.room}):undefined;
  rt.room.name=setup.room;
  if(neo&&id==='ch2-61'){rt.view.x=1640;rt.room.width=2400;}
  const charIds=encounter.party.includes(4)?[1,2,3,4]:[1,2,3];
  const equipped:Record<number,EquippedStats>={};
  for(const c of charIds){
   const slot=loadout.characters[c]??{weapon:0,armor:[0,0]},defaultWeapon=encounter.defaultWeapons?.[c],weapon=slot.weapon??0,w=gear(equipment.weapons,weapon||defaultWeapon||0),a1=gear(equipment.armors,slot.armor[0]),a2=gear(equipment.armors,slot.armor[1]);
   // Weapon 0 is "Game default": scr_gamestart's Wood Blade, Mane Ax and Red Scarf (ids 1, 2, 3; no stats).
   equipped[c]={weapon:weapon||defaultWeapon||(c===4?12:c),armor:[...slot.armor],itemat:[w?.attack??0,a1?.attack??0,a2?.attack??0],itemdf:[w?.defense??0,a1?.defense??0,a2?.defense??0],itemmag:[w?.magic??0,a1?.magic??0,a2?.magic??0]};
  }
  const char=[...encounter.party,0,0,0].slice(0,3);
  const startStats=encounter.chapter===2&&encounter.party.includes(4)?chapter2StartStats(true):forChapterStats(encounter.chapter);
  partyGlobals(rt,{char,...startStats,equipped,items:loadout.items,auto:encounter.auto});
  for(const [i,v] of Object.entries(encounter.storyFlags??{}))rt.globals.flag[Number(i)]=v;
  for(const [c,spells] of Object.entries(encounter.spells??{}))rt.globals.spell[Number(c)]=Array.from({length:12},(_,i)=>spells[i]??0);
  // global.batmusic: the battle's music, which some enemies pause (Ralsei's lullaby).
  rt.globals.batmusic=[encounter.music,encounter.music];
  if(encounter.chapter>=2){
   const g=rt.globals;g.fighting=0;g.sp=4;g.currentsong=[-1,-1];
   g.chararmor1=[0,...charIds.map(c=>loadout.characters[c]?.armor[0]??0)];g.chararmor2=[0,...charIds.map(c=>loadout.characters[c]?.armor[1]??0)];
   initializeChapter2SmallFaces(rt);
   g.itemelement=Array.from({length:charIds.length+1},()=>[0,0,0]);g.itemelementamount=Array.from({length:charIds.length+1},()=>[0,0,0]);
   for(const c of charIds)for(let j=0;j<2;j++){const armor=gear(equipment.armors,loadout.characters[c]?.armor[j]??0);g.itemelement[c][j+1]=armor?.element??0;g.itemelementamount[c][j+1]=armor?.elementAmount??0;}
   g.chemg_sprite_map=Object.fromEntries([...(bank.names?.()??[])].map(name=>[name,name]));
  }
  // Restore persistent spell progression before the controller builds the spell menus.
  if(options.session){Object.assign(rt.globals,options.session.globals);for(const [i,v] of Object.entries(options.session.flags))rt.globals.flag[Number(i)]=v;}
  // Flags of the play session: the King remembers the ACTs he has seen.
  if(options.session?.tempflags)rt.globals.tempflag=[...options.session.tempflags];
  neo?.initialize();
  encounterSetup(rt,setup.n,neo?{'obj_spamton_neo_enemy':neo.objects.obj_spamton_neo_enemy}:chapterHost?chapterHost.objects:engineEnemies(id));
  if(setup.backdrop)rt.create(b.battleBack,0,0);
  // Jevil's room has its own spinning background (drawn by the host view).
  if(id==='ch1-25')rt.create(jokerBackground,0,0);
  rt.create(battleControllerFull,0,0);
  setup.presentation?.(rt);
  if(neo){rt.globals.fighting=1;neo.enter(this.enemy!);}
  chapterHost?.enter(this.enemy!);
  this.scoring=options.scoring&&!options.development?new BattleRunTracker(id,loadout,rt.globals):null;
  if(this.scoring)rt.onItemUsed=item=>this.scoring!.itemUsed(item);
  if(this.scoring)rt.onBattleMode=mode=>this.scoring!.mode(mode);
  // global.tempflag[3] counts game overs; it outlives scr_tempload, and the failure screen is quicker after the first.
  rt.globals.tempflag[3]=options.gameOvers??0;
  // scr_get_knight_total_attempts: how many times this secret boss has been fought before (save slots in dr.ini).
  rt.globals.secretbossattempts=options.secretBossAttempts??0;
 }
 /** What outlives a retry, as it does in the game (which returns to the room without loading): see SESSION_GLOBALS. */
 session():Session{
  const g=this.rt.globals,out:Session={globals:{},flags:{}};
  for(const k of SESSION_GLOBALS)if(k in g)out.globals[k]=g[k];
  out.tempflags=[...g.tempflag];
  for(const i of ENGINE[this.id]?.sessionFlags??[])if(g.flag[i]!==undefined)out.flags[i]=g.flag[i];
  return out;
 }
 /** The chapter's own objects and scripts, for a battle that runs on them. */
 get sourceChapter():SourceChapter|undefined{return this.source?.chapter;}
 get enemy():GmInstance|undefined{return this.rt.byId(this.rt.globals.monsterinstance[0]);}
 /** A short label for the status line: whose turn it is. */
 get phase(){
  const g=this.rt.globals;
  if(this.outcome)return this.outcome;
  if(this.ending==='defeat')return isGameOverRoom(this.rt.room.name)?'game over':'defeat';
  if(this.source?.setup.startRoom)return 'battle';
  if(g.myfight===0)return 'command';
  if(g.myfight===1)return 'attack';
  if(g.myfight===3)return 'act';
  if(g.myfight===4)return 'spells';
  if(g.myfight===7)return g.flag[36]===1?'defeat':'victory';
  if(g.mnfight===1)return 'enemy talk';
  if(g.mnfight===2)return 'enemy attack';
  return 'battle';
 }
 /** flag[36] = 1 marks a battle that ended in defeat without entering room_gameover (the Dojo). */
 private battleResult():'victory'|'defeat'{return this.rt.globals.flag[36]===1?'defeat':'victory';}
 /** One game frame. Keys reach the game through rt.input (held, and pressed this frame). */
 step(){
  if(this.paused||this.outcome)return;
  const rt=this.rt,g=rt.globals,before=g.mnfight;
  const confirmSkip=rt.input.pressed.has(b.KEY.z)||rt.input.pressed.has(b.KEY.enter);
  // Only source-declared endings may consume confirm here. Generic fields such as endcon/sparecon
  // also occur during attacks and ACTs, including phases which can return to combat.
  if(confirmSkip){
   if(this.ending&&!isGameOverRoom(rt.room.name)){this.skipEnding();return;}
   const endingText=withHook(rt,'canSkipEndingText').some(([e,h])=>h(e,rt));
   if(endingText){
    destroyWriters(rt);
    for(const i of rt.instances)if(i.live&&(i.object.name==='obj_battle_blcon'||i.object.name==='obj_battleblcon'))rt.destroy(i);
   }
  }
  if(this.source&&!this.ending)sourceInput(rt);
  g.time+=1;rt.step();
  if(this.source&&!this.ending)this.countUsedItems();
  // Let the controller apply its normal rewards, revival and chapter hooks before removing its text.
  const c=findController(rt);
  this.scoring?.frame(g);
  for(const [e,h] of withHook(rt,'scoringOutcome')){const how=h(e,rt);if(how){this.finishScore(how);break;}}
  if(c?.victoried===1)this.finishScore(this.battleResult());
  if(confirmSkip&&c?.victoried===1){this.skipEnding();return;}
  if(before===2&&g.mnfight===0&&!this.ending)this.turn+=1;
  const room=rt.pendingRoom;
  if(room==='battle_end'&&!this.ending)this.end(this.battleResult());
  if(this.source&&!this.ending){
   const customOutcome=room!==null?this.source.setup.roomOutcome?.(room,g)??null:null;
   if(rt.exists(endBattle))this.end(this.battleResult());
   else if(customOutcome){this.end(customOutcome);rt.pendingRoom=null;this.outcome=customOutcome;}
   // Some battles hand over to a scene outside the battle: reaching it is the win.
   else if(room!==null&&room===this.source.setup.victoryRoom){this.end('victory');rt.pendingRoom=null;this.outcome='victory';}
   // The fight goes on in another room (Flowery's climb, Susiezilla restart).
   else if(room!==null&&this.source.chapter.enterRoom(room))rt.pendingRoom=null;
   // The game over's rooms are the shared ones, which Chapter 5 keeps as Chapter 4 has them.
   else if(isGameOverRoom(room)){this.source.chapter.resetDrawing();g.chapter=Math.min(4,g.chapter);}
  }
  if(!this.ending)for(const [e,h] of withHook(rt,'battleOutcome')){const how=h(e,rt);if(how){this.end(how);this.outcome=how;break;}}
  if(this.ending&&!isGameOverRoom(rt.room.name)&&!rt.exists(endBattle))this.outcome=this.ending;
  if(isGameOverRoom(room)){rt.pendingRoom=null;if(!this.ending)this.end('defeat');gotoGameOverRoom(rt,room!);}
  if(room===RETRY_ROOM||room===GAME_END_ROOM||(this.ending==='defeat'&&hasCommittedGiveUp(rt))){this.afterDefeat=room===RETRY_ROOM?'retry':'menu';this.outcome='defeat';}
 }
 /** The bag only loses an item when its use is carried out (the menu works on a copy), whichever command spent it. */
 private countUsedItems(){
  const now:number[]=this.rt.globals.item,left=[...now];
  if(now.length===this.bag.length&&now.every((v,i)=>v===this.bag[i]))return;
  for(const item of this.bag){const at=left.indexOf(item);if(at>=0)left.splice(at,1);else if(item>0)this.scoring?.itemUsed(item);}
  this.bag=[...now];
 }
 /** Skip presentation only once the source has committed its battle end (including any reward setup). */
 private skipEnding(){
  const rt=this.rt,c=findController(rt),how=this.ending??this.battleResult();
  if(this.source){if(!this.ending)this.end(how);this.outcome=how;return;}
  destroyWriters(rt);for(const f of rt.all(face))rt.destroy(f);
  if(c){c.intro=2;c.bp=0;if(rt.pendingRoom!=='battle_end')endCombat(c,rt);}
  for(const eb of rt.all(endBattle))rt.destroy(eb);
  if(!this.ending)this.end(how);
  this.outcome=how;
 }
 /** The run is scored when the battle itself ends, not after the ending plays. */
 private end(how:'victory'|'defeat'){this.ending=how;this.finishScore(how);}
 private finishScore(how:'victory'|'defeat'){
  if(this.scoreFinished)return;
  this.scoreFinished=true;this.result=this.scoring?.finish(how,this.rt.globals)??null;
 }
}
