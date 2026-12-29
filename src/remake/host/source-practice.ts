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
 prepare?:(e:GmInstance,g:Record<string,any>,frame:number,rt:GmRuntime,O:Readonly<Record<string,any>>)=>boolean;
 /** Chooses the attack (after `prepare`). */
 choose?:(e:GmInstance,rt:GmRuntime,O:Readonly<Record<string,any>>)=>void;
 /** The attack grows out of the enemy's own lines, which must be on screen. */
 spoken?:boolean;
 /** The attack manages its own entry into `mnfight = 2` instead of using `mnfight = 1.5`. */
 direct?:boolean;
 /** Ends the pattern when the attack transitions into an outro instead of returning `mnfight` to 0. */
 finished?:(e:GmInstance,rt:GmRuntime,O:Readonly<Record<string,any>>)=>boolean;
 /** A later room of the same battle instead of an attack. */
 room?:string}
/** Frames the friends of a later phase take to arrive. */
const ARRIVAL=75;
/** The enemy draws itself once before its attack reads what it looks like. */
const FIRST=5;
const waitFirst=(_e:GmInstance,_g:Record<string,any>,frame:number)=>frame>=FIRST;
/** Flowery's phases follow his MERCY in tens; his own Step event brings each phase's friends in. */
const flowery=(name:string,phase:number,turn:number,before?:(e:GmInstance)=>void):SourcePattern=>({name,
 prepare:(e,g,frame)=>{if(e.phase<phase){g.mercymod[e.myself]=e.phase*10;return false;}return frame>=(phase===1?FIRST:ARRIVAL);},
 choose:(e,rt)=>{e.phaseturn=turn-1;before?.(e);rt.userEvent(e,1);}});
const pink=(name:string,date:number,turn:number):SourcePattern=>({name,
 prepare:(e,_g,frame)=>{if(e.datecount!==date){e.datecount=date;if(date>=2)e.ghostintrocon=1;}return frame>=(date<2?FIRST:ARRIVAL);},
 choose:(e,rt)=>{e.phaseturns=turn;rt.userEvent(e,0);}});
/** A full DOKI meter starts the next date. */
const pinkDate=(name:string,date:number):SourcePattern=>({name,spoken:date===0,prepare:pink('',date,0).prepare,choose:(e,rt)=>{rt.userEvent(e,0);e.dokimax=date>=2?20:15;e.doki=e.dokimax;}});
const netskie=(name:string,drawType:number,foxhunt=false):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.draw_type=drawType;e.faker_type=0;e.myattackchoice=0;e.myattackpriority=1;if(foxhunt){e.aquacon=0;e.aquascene1con=2;}}});
const netskieAqua=():SourcePattern=>({name:'Fox & Aqua knife fan',direct:true,prepare:waitFirst,
 choose:(e,rt)=>{e.aquacon=8;e.aquatimer=0;e.aquascene1con=1;rt.globals.mercymod[e.myself]=66;const m=rt.byId(e.aquamarker);if(m){m.x=e.x+10;m.y=e.y-50;}},
 finished:e=>e.aquacon>=10});
const terakota=(name:string,difficulty:number,can=false):SourcePattern=>({name,prepare:waitFirst,
 choose:(e,rt)=>{rt.globals.flag[1916]=difficulty;e.myattackchoice=0;e.wateringcan=can;e.slowercan=false;}});
const aqua=(name:string,choice:number):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.myattackchoice=choice;e.myattackpriority=1;}});
const orangeGreen=(name:string,uppercut:number):SourcePattern=>({name,prepare:waitFirst,
 choose:(e,rt,O)=>{const c=rt.first(O.obj_orange_green_controller);if(c)Object.assign(c,{attacked:0,rtimer:0,talked:1,endcon:0,healing_egg_con:0});e.uppercut_life=uppercut;}});
const orangeGreenFinale=(name:string,kind:'orange'|'green'):SourcePattern=>({name,direct:true,prepare:waitFirst,
 choose:(e,rt,O)=>{const c=rt.first(O.obj_orange_green_controller);if(c)Object.assign(c,{condescendending:kind==='orange',admireending:kind==='green',endcon:2.5,endtimer:0,talked:1,attacked:0});e.state=0;},
 finished:(_e,rt,O)=>(rt.first(O.obj_orange_green_controller)?.endcon??0)>3});
const blueYellow=(name:string,choice:number):SourcePattern=>({name,
 prepare:(e,_g,frame,rt,O)=>{e.done_intro=true;if(O.obj_balloon_queue)for(const q of rt.all(O.obj_balloon_queue))rt.destroy(q);return frame>=FIRST;},
 choose:(e,rt,O)=>{e.myattackchoice=choice;e.myattackpriority=1;const y=rt.first(O.obj_yellow_enemy);if(y)Object.assign(y,{attacked:1,talked:1,myattackpriority:0});const bc=rt.first(O.obj_battlecontroller);if(bc)bc.attackpriority=0;}});
const sethAqua=(name:string,aquaChoice:number,sethChoice:number):SourcePattern=>({name,prepare:waitFirst,
 choose:(e,rt,O)=>{
  Object.assign(e,{introtalk:true,myattackchoice:sethChoice,myattackpriority:0,turns:2,talked:1,attacked:sethChoice<0?1:0,rtimer:0});
  const a=rt.first(O.obj_aqua_enemy);if(a)Object.assign(a,{myattackchoice:aquaChoice,myattackpriority:1,turns:2,talked:2,attacked:aquaChoice<0?1:0,rtimer:0});
  const bc=rt.first(O.obj_battlecontroller);if(bc)bc.attackpriority=aquaChoice>=0?0:-1;
 }});
const rouxlsCh3=(name:string,phase:number,repeatLaser=false):SourcePattern=>({name,
 prepare:(e,_g,frame)=>{
  e.intro=2;e.cardsummon=false;e.dancecon=0;e.yarnendturn=0;e.endcon=0;e.shadowmengetfiredcon=0;
  if(frame===0){e.phase=phase;e.summoning=true;e.summontimer=0;return false;}
  return frame>=FIRST&&!e.summoning;
 },
 choose:(e,rt,O)=>{
  Object.assign(e,{phase,usedlaserpointerattack:repeatLaser,myattackpriority:50});
  const bc=rt.first(O.obj_battlecontroller);if(bc)bc.attackpriority=49;
  for(const n of ['obj_shadowman_enemy','obj_elnina_enemy_rouxls','obj_lanino_enemy_rouxls'])
   if(O[n])for(const m of rt.all(O[n]))Object.assign(m,{talked:1,attacked:1,skipattack:true,myattackpriority:0});
 }});
const tenna=(name:string,choice:number,opts:{mini?:string;diff?:number;insanity?:boolean}={}):SourcePattern=>({name,prepare:waitFirst,
 choose:(e,rt)=>{
  Object.assign(e,{myattackchoice:choice,attackchosen:true,minigameinsanity:!!opts.insanity,haveusedultimate:false,
   minigametype:opts.mini??'none',difficulty:opts.diff??0,minigametype2:'none',difficulty2:0,minigametype3:'none',difficulty3:0,
   minigametransition_con:0,minigametransition_timer:0,minigamefailcount:0,minigamefailcountprev:0});
  if(opts.insanity)rt.globals.monsterhp[e.myself]=Math.floor(rt.globals.monstermaxhp[e.myself]*0.15);
 }});
const board4Tenna=(name:string):SourcePattern=>({name,
 prepare:(e,_g,frame)=>{
  e.intro=2;e.softintro=false;
  const a=e.tenna_actor&&typeof e.tenna_actor==='number'?undefined:e.tenna_actor;
  if(a){a.x=526;a.y=260;a.vspeed=0;}
  return frame>=FIRST;
 },
 choose:(e,rt)=>{
  const a=typeof e.tenna_actor==='number'?rt.byId(e.tenna_actor):e.tenna_actor;
  if(a){a.x=526;a.y=260;a.vspeed=0;a.sprite='spr_tenna_point_up';}
  e.attackchosen=true;e.endcon=0;
 }});
const board4Sidekick=(name:string,choice:number):SourcePattern=>({name,
 prepare:(_e,_g,frame,rt,O)=>{
  const t=O.obj_tenna_board4_enemy?rt.first(O.obj_tenna_board4_enemy):undefined;
  if(t){t.intro=2;t.softintro=false;t.talked=1;t.attacked=0;}
  return frame>=FIRST;
 },
 choose:(e,rt,O)=>{
  e.myattackchoice=choice;e.myattackpriority=50;e.skipattack=false;
  const t=O.obj_tenna_board4_enemy?rt.first(O.obj_tenna_board4_enemy):undefined;
  if(t)Object.assign(t,{intro:2,talked:1,attacked:0,rtimer:0,endcon:0});
  const bc=rt.first(O.obj_battlecontroller);if(bc)bc.attackpriority=49;
 }});
const jackenstein=(name:string,choice:number):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.myattackchoice=choice;e.unleash=choice===9?1:0;e.unleashfirstused=1;}});
const titan=(name:string,choice:number):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.myattackchoice=choice;e.difficulty=0;}});
const titanSpawn=(name:string,choice:number):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.myattackchoice=choice;e.difficulty=0;}});
const weatherRematch=(name:string,weather:'rain'|'snow'|'moon'|'sun'|null,mercy=0,sprite?:string):SourcePattern=>({name,direct:true,prepare:waitFirst,
 choose:(_e,rt,O)=>{
  const g=rt.globals,c=rt.first(O.obj_elnina_lanino_rematch_controller);
  for(let i=0;i<2;i++)g.mercymod[i]=mercy;
  if(sprite&&O.obj_elnina_umbrella&&!rt.exists(O.obj_elnina_umbrella)){const b=rt.create(O.obj_elnina_umbrella,0,0);b.sprite=sprite;}
  if(c)Object.assign(c,{attack_chosen:weather??'rain',attacked:0,rtimer:0,talked:2,endcon:0,ballooncon:-1});
  g.mnfight=1;
 }});
const watercooler=(name:string,turns:number,mizzle=false):SourcePattern=>({name,prepare:waitFirst,
 choose:e=>{e.introcon=0;e.amimissmizzle=mizzle;e.turns=turns;e.difficulty=0;e.transformationcon=0;e.begformercyskip=false;}});
const PATTERNS:Readonly<Record<string,readonly SourcePattern[]>>={
 'ch3-114':[rouxlsCh3('Rouxls shoot',1),rouxlsCh3('Yarn Balls',2),rouxlsCh3('Laser Pointer I',3,false),rouxlsCh3('Laser Pointer II',3,true)],
 'ch3-121':[tenna('All-Star Cast',0),tenna('Smash Cut',1),tenna('Rimshot Lensflare',2),
  tenna('Minigame: Cooking',3,{mini:'cooking',diff:0}),tenna('Minigame: Cowboy',3,{mini:'cowboy',diff:0}),
  tenna('Minigame: Music',3,{mini:'music',diff:0}),tenna('Minigame: Susiezilla',3,{mini:'susiezilla',diff:2}),
  tenna('Minigame: Battle I',3,{mini:'battle',diff:1}),tenna('Minigame: Battle II',3,{mini:'battle',diff:2}),
  tenna('Final Episode',3,{mini:'battle',diff:0,insanity:true})],
 'ch3-133':[board4Tenna('All-Star Cast')],
 'ch3-134':[board4Sidekick('Trumpet',0),board4Sidekick('Saxophone',1),board4Sidekick('Tommy Gun',2),board4Sidekick('Censored pattern',3)],
 'ch3-135':[board4Sidekick('Zapper Laser',0)],
 'ch3-141':[weatherRematch('Rain forecast','rain',0,'spr_ch3_elnina_umbrella'),weatherRematch('Snow forecast','snow',0,'spr_ch3_elnina_warmhat'),
  weatherRematch('Moon forecast','moon',0,'spr_ch3_elnina_telescope'),weatherRematch('Sun forecast','sun',0,'spr_ch3_elnina_sunglasses'),
  weatherRematch('Hyped up I',null,90,'spr_ch3_elnina_umbrella'),weatherRematch('Hyped up II',null,95,'spr_ch3_elnina_umbrella')],
 'ch4-174':[jackenstein('Ghost House I',0),jackenstein('Ghost House II',1),jackenstein('Ghost House III',2),jackenstein('Ghost House IV',3),
  jackenstein('Ghost House V',4),jackenstein('Ghost House VI',5),jackenstein('Ghost House VII',6),jackenstein('Ghost House VIII',7),
  jackenstein('Ghost House IX',8),jackenstein('Unleash (Chase)',9),jackenstein('Final Ghost House',10)],
 'ch4-175':[titan('Dark swarm I',0),titan('Serpent gaze I',12),titan('Gripping hands I',9),titan('Star barrage',4),titan('Serpent gaze II',1),
  titan('Dark swarm II',14),titan('Gripping hands II',10),titan('Serpent gaze III',5),titan('Dark swarm III',15),titan('Gripping hands III',11),titan('Desperation barrage',3)],
 'ch4-177':[titanSpawn('Dark shapes',6),titanSpawn('Accelerating swarm',10),titanSpawn('Dark swarm',0)],
 'ch4-178':[weatherRematch('Rain forecast','rain',0,'spr_ch3_elnina_umbrella'),weatherRematch('Snow forecast','snow',0,'spr_ch3_elnina_warmhat'),
  weatherRematch('Moon forecast','moon',0,'spr_ch3_elnina_telescope'),weatherRematch('Sun forecast','sun',0,'spr_ch3_elnina_sunglasses'),
  weatherRematch('Hyped up I',null,90),weatherRematch('Hyped up II',null,95)],
 'ch4-183':[watercooler('Watercooler rain I',0),watercooler('Watercooler rain II',2),watercooler('Watercooler rain III',3),watercooler('Miss Mizzle spiral',0,true)],
 'ch5-206':[netskie('Pawprint',0),netskie('Floradinn impression',1),netskie('Shadowman impression',2),netskie('Rabbick impression',3)],
 'ch5-207':[terakota('Pots, easy',0),terakota('Pots, medium',1),terakota('Pots, hard',2),terakota('Pots, intense',3),terakota('Watering can',1,true)],
 'ch5-220':[aqua('Knife chain',0),aqua('Knife fan',1),aqua('Knife circle',2),aqua('Omega knife',3)],
 'ch5-221':[orangeGreen('Cooking time',5),orangeGreen('Orange uppercut',0),orangeGreenFinale('Orange finale','orange'),orangeGreenFinale('Green finale','green')],
 'ch5-222':[blueYellow('Guided bullet',0),blueYellow('Dancers',1),blueYellow('Shooting gallery',2),blueYellow('Blue singing',3)],
 'ch5-223':[sethAqua('Everything',4,-1),sethAqua('Knife chain & Support fire',0,0),sethAqua('Knife fan & Support fire',1,0),sethAqua('Knife circle & Support fire',2,0),sethAqua('Omega knife & Support fire',3,0),sethAqua('Duck',5,-1),sethAqua('Omega book',-1,1),sethAqua('Omega book EX',-1,2)],
 'ch5-224':[pink('Cats',0,0),pink('Bombs',0,1),pink('Cats, faster',0,2),pink('Bombs, wide',0,3),pink('Song',0,4),
  pink('Rotating box',1,0),pink('Tunnel',1,1),pink('Bomb storm',1,2),pink('Loud song',1,3),pink('Rotating box, hard',1,4),
  pink('Split: rotating box',2,0),pink('Split: bombs',2,1),pink('Split: cats',2,2),pink('Split: tunnel',2,3),pink('Split: cats, hard',2,4),pink('Split: bombs, hard',2,5),pink('Split: song',2,6),
  pinkDate('First DATE',0),pinkDate('Second DATE',1),pinkDate('Third DATE',2)],
 'ch5-225':[flowery('Chase',1,1),flowery('Jarona',1,2),flowery('Open chase',1,3),flowery('Jarona with bullets',1,4),
  flowery('Aqua & Seth: boxes',3,1),flowery('Aqua & Seth: lily pads',3,2),flowery('Aqua & Seth: boxes, hard',3,3,e=>{e.did_sethaqua_attack_without_getting_hurt=true;}),
  flowery('Orange fist',4,1),flowery('Orange fist, feints',4,2),flowery('Random chase',4,3),flowery('Blue & Yellow chase',5,1),
  flowery('Super Jarona',6,1),flowery('Hard Jarona',6,2),{name:'Tower climb',room:'room_dw_fcastle_flowerclimb'},{name:'Final dash',room:'room_dw_fcastle_flowerydash'}],
 'ch5-229':[netskieAqua(),netskie('Pawprint',0,true),netskie('Floradinn impression',1,true),netskie('Shadowman impression',2,true),netskie('Rabbick impression',3,true)],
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
 else{const e=enemy();if(!e)throw Error('The enemy did not appear.');clear('obj_writer','obj_battleblcon');e.introcon=id==='ch4-183'?0:3;e.talked=0;e.ballooncon=0;}
 const hold=()=>{g.myfight=-1;g.mnfight=0;g.bmenuno=0;g.charturn=3;};
 const begin=(e:GmInstance)=>{
  selected.choose!(e,rt,O);chapter.script('scr_randomtarget',e);if(!rt.exists(O.obj_darkener))rt.create(O.obj_darkener,0,0);
  if(!selected.direct){
   const keepAttacked=id==='ch5-223'&&e.myattackchoice<0;
   Object.assign(e,{talked:selected.spoken?0:1,attacked:keepAttacked?1:0,rtimer:0,setbattlemsg:false});
   g.mnfight=selected.spoken?1:1.5;
  }
  started=true;
 };
 return {rt,id,name:battle.name,pattern,patternName:selected.name,usesEngineHud:true,paused:false,outcome:null,
  step(){
   if(this.paused||this.outcome)return;
   const e=started?undefined:enemy();
   if(e){hold();if(selected.prepare!(e,g,frame++,rt,O))begin(e);}
   battle.step();
   if(!started){clear('obj_writer','obj_battleblcon');return;}
   if(battle.outcome==='defeat'||battle.ending==='defeat'){this.outcome='defeat';return;}
   if(battle.outcome==='victory'||battle.ending==='victory'||selected.room&&rt.room.name!==selected.room){this.outcome='survived';return;}
   const liveEnemy=enemy();
   if(selected.finished&&liveEnemy&&selected.finished(liveEnemy,rt,O)){this.outcome='survived';return;}
   if(g.mnfight===2||O.obj_date_controller&&rt.exists(O.obj_date_controller))attacking=true;else if(attacking&&!selected.room)this.outcome='survived';
  }};
}
