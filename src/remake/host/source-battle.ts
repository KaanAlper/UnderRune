/** Starts a battle that runs on a chapter's own compiled code: the globals the game has at that point, the party's
 * equipment, the encounter's setup and the original battle controller. */
import type {GmRuntime} from '../gm/runtime';
import type {Loadout} from '../../game/loadout';
import {battleControllerFull} from '../deltarune/controller';
import {endBattle} from '../deltarune/battle-end';
import {installChapter,type ChapterCode,type SourceChapter} from '../source/chapter';
import {installSourceSurfaces} from './surfaces';
import type {SourceEncounter} from './encounters';
import {assetUrl} from '../../game/url';

export interface SourceSetup{n:number;room:string;special?:number;music:string;
 /** A room change that ends the battle as won, when the game goes on outside it. */
 victoryRoom?:string;
 /** Story state at the encounter: flags, and the values other rooms left in globals. */
 flags?:Readonly<Record<number,number>>;tempflags?:Readonly<Record<number,number>>;globals?:(g:Record<string,any>)=>void}
/** The encounters that run on their chapter's compiled code. */
const SETUPS:Readonly<Record<string,SourceSetup>>={
 // Chapter 4 compiled bosses (Hammer of Justice ch4-160 keeps its hand-ported engine).
 // Jackenstein, in the dark church room (obj_ch4_DCA08D: scr_battle(174, 1, ...); special 3 lets scr_endcombat create obj_endbattle).
 'ch4-174':{n:174,room:'room_dw_church_jackenstein',special:3,music:'pumpkin_boss',flags:{9:1}},
 // Titan, on the cliff (obj_dw_churchc_titanclimb2_post: scr_battle(175, 1, ...)); room_battletest spawns obj_titan_platform.
 'ch4-175':{n:175,room:'room_battletest',special:1,music:'titan_battle',victoryRoom:'room_dw_churchc_insidetitan',flags:{9:1}},
 // Titan Spawn pair, on the first climb (obj_dw_churchc_titanclimb1_post: scr_battle(177, 0, ...)).
 'ch4-177':{n:177,room:'room_dw_churchc_titanclimb1_post',music:'titan_spawn',flags:{9:1}},
 // Lanino & Elnina's Dojo rematch (obj_fusionmenu: flag[35/37/38/61] = 1; scr_battle(178, 3, ...)).
 'ch4-178':{n:178,room:'room_dw_castle_dojo',special:3,music:'battle',flags:{9:1,35:1,37:1,38:1,61:1}},
 // HolywaterCooler / Miss Mizzle, in the church (obj_dw_church_holywatercooler: scr_battle(183, 0, ...)).
 'ch4-183':{n:183,room:'room_dw_church_holywatercooler',music:'ch4_battle',flags:{9:1}},
 // Netskie, on the cliff climb (obj_treasure_fox: scr_battle(206, 0, foxmarker)).
 'ch5-206':{n:206,room:'room_dw_cliff_netskieclimb',music:'rakuichi_buster_wip',flags:{9:1}},
 // Terakota, in Flower Castle (obj_terracotta_stationary_overworld: myencounter = 207).
 'ch5-207':{n:207,room:'room_dw_fcastle_terracotta_encounter',music:'rakuichi_buster_wip',flags:{9:1}},
 // Aqua's first encounter in the garden: Kris alone (obj_dw_garden_aqua: scr_setparty(0); scr_battle(220, 3, ...)).
 'ch5-220':{n:220,room:'room_dw_garden_aqua',special:3,music:'miniboss_new_section_idea_wip',globals:g=>{g.tempflag[51]++;}},
 // Orange & Green, in Flower Castle's right wing (obj_ch5_DWCR03: scr_battle(221, 3, ...)).
 'ch5-221':{n:221,room:'room_dw_fcastle_green_orange_battle',special:3,music:'miniboss_new_section_idea_wip'},
 // Blue & Yellow's jail trial (obj_ch5_DWCL03: scr_battle(222, 3, ...)).
 'ch5-222':{n:222,room:'room_dw_fcastle_yellowjail',special:3,music:'miniboss_new_section_idea_wip'},
 // Seth & Aqua on the cliff (obj_dw_cliff_sethaqua_battle: scr_battle(223, 3, ...)).
 'ch5-223':{n:223,room:'room_dw_cliff_sethaqua_battle',special:3,music:'miniboss_new_section_idea_wip'},
 // Pink, in Flower Castle (obj_dw_pink_encounter: scr_battle(224, 3, ...)).
 'ch5-224':{n:224,room:'room_dw_pink_encounter',special:3,music:'pink'},
 // Flowery on the tower (obj_ch5_DW29: scr_battle(225, 0, ...)). His last act throws Kris into the climb above.
 'ch5-225':{n:225,room:'room_dw_fcastle_flowery',music:'Flowerman_Arrangement',victoryRoom:'room_dw_post_flowery_battle',tempflags:{98:1},
  globals:g=>{g.flowery_battle_items_used=false;g.flowery_battle_items=g.item.slice(0,13);}},
 // Netskie's foxhunt ambush with Aqua and Seth (obj_dw_fcastle_foxhunt: myencounter = 229).
 'ch5-229':{n:229,room:'room_dw_fcastle_foxhunt',music:'rakuichi_buster_wip',flags:{9:1}},
};
export const resolveSourceSetup=(id:string):SourceSetup|undefined=>SETUPS[id];
/** Chapter 5's equipment at its start (scr_gamestart): used for a slot left on the game's default. */
const DEFAULT_WEAPONS:Readonly<Record<number,Readonly<Record<number,number>>>>={3:{1:16,2:17,3:18,4:12},4:{1:16,2:17,3:18,4:12},5:{1:53,2:24,3:25,4:12}};

/** What obj_initializer2 leaves behind before scr_gamestart runs. */
function initializerGlobals(rt:GmRuntime){
 const g=rt.globals;
 Object.assign(g,{is_console:false,debug:0,launcher:false,lang:'en',lang_loaded:'en',damagefont:'damagefont',damagefontgold:'damagefontgold',damagefontpink:'damagefontpink',hpfont:'hpfont',
  heartx:300,hearty:220,start_in_platmode:0,enemy_kb_on:0,start_in_dashmode:0,marker_lerpX:-4,marker_lerpY:-4,plat_hspeed:-999,plat_vspeed:-999,entrance_animation:0,pause_plat:false,game_won:false,
  screen_border_active:false,screen_border_alpha:0,savedata_error:false,parallax_focal_length:160,cinstance:[-4,-4],charinstance:[-4,-4,-4],monsterinstance:[-4,-4,-4],kbdBlocked:false});
 g.tempflag=new Array(128).fill(0);
 for(const key of ['input_pressed','input_held','input_released'])g[key]=new Array(10).fill(0);
}
export function startSourceBattle(rt:GmRuntime,code:ChapterCode,encounter:SourceEncounter,setup:SourceSetup,loadout:Loadout,kept:{tempflags?:readonly number[];gameOvers?:number}={}):SourceChapter{
 installSourceSurfaces(rt);
 const g=rt.globals;initializerGlobals(rt);
 const chapter=installChapter(rt,code),scope={} as Record<string,any>,end=chapter.objects.obj_endbattle;
 // The winner's walk back needs the overworld party; as in the other chapters only the fade-out stays.
 end.events={
  create:s=>{s.alarm[0]=15;for(const b of rt.all(chapter.objects.obj_battleback))b.destroy=1;g.flag[49]=g.tension;g.tension=0;chapter.script('snd_volume',s,g.batmusic[3]??g.batmusic[1],0,15);},
  alarm0:s=>rt.destroy(s),
 };
 // The host finds the controller and the ending through the shared definitions.
 rt.installObjectAliases([[battleControllerFull,chapter.objects.obj_battlecontroller],[endBattle,end]]);
 for(const name of ['scr_input_manager_init','scr_controls_default','scr_ascii_input_names'])chapter.script(name,scope);
 chapter.script('scr_gamestart',scope);chapter.script('scr_gamestart_chapter_override',scope);
 g.darkzone=1;g.char=[...encounter.party,0,0,0].slice(0,3);
 for(const c of encounter.party){
  const slot=loadout.characters[c]??{weapon:0,armor:[0,0]};
  g.charweapon[c]=slot.weapon||DEFAULT_WEAPONS[code.chapter]?.[c]||0;g.chararmor1[c]=slot.armor[0]||0;g.chararmor2[c]=slot.armor[1]||0;
 }
 for(let i=0;i<13;i++)g.item[i]=loadout.items[i]??0;
 chapter.script('scr_weaponinfo_mine',scope);chapter.script('scr_armorinfo_mine',scope);chapter.script('scr_iteminfo_all',scope);
 for(const [i,v] of Object.entries(setup.flags??{}))g.flag[Number(i)]=v;for(const [i,v] of Object.entries(setup.tempflags??{}))g.tempflag[Number(i)]=v;
 if(kept.tempflags)kept.tempflags.forEach((v,i)=>{g.tempflag[i]=v;});
 g.tempflag[3]=kept.gameOvers??0;
 setup.globals?.(g);
 rt.room.name=setup.room;g.currentroom=setup.room;
 // scr_battle and obj_encounterbasic, without the walk-in: the encounter's table, its background and the controller.
 g.specialbattle=setup.special??0;g.encounterno=setup.n;g.interact=2;
 g.batmusic=[chapter.script('snd_init',scope,setup.music+'.ogg'),-1];
 chapter.script('scr_encountersetup',scope,setup.n);
 rt.create(chapter.objects.obj_battleback,0,0);
 rt.create(chapter.objects.obj_gamecontroller,0,0);
 rt.create(chapter.objects.obj_battlecontroller,0,0);
 return chapter;
}
/** Loads a chapter's compiled battle code (a build artifact beside its sprites). */
export async function loadChapterCode(chapter:number):Promise<ChapterCode>{
 const response=await fetch(assetUrl(`/generated/remake/ch${chapter}/battle.js`));if(!response.ok)throw Error('Battle code could not load. Please retry.');
 const url=URL.createObjectURL(new Blob([await response.text()],{type:'text/javascript'}));
 try{return await import(/* @vite-ignore */url) as ChapterCode;}finally{URL.revokeObjectURL(url);}
}
/** obj_time's Begin Step: the keys as the game's own input table. */
export function sourceInput(rt:GmRuntime){
 const g=rt.globals,{held,pressed,released}=rt.input;
 for(let i=0;i<10;i++){const k=g.input_k[i];g.input_held[i]=held.has(k)||pressed.has(k)?1:0;g.input_pressed[i]=pressed.has(k)?1:0;g.input_released[i]=released.has(k)?1:0;}
}
