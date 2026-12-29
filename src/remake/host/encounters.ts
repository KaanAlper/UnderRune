/** Public availability is independent of attack-module existence and local reference-test skips. */
export interface SourceEncounter{
 id:string;chapter:number;name:string;party:readonly number[];hp:number;attack:number;defense:number;music:string;practice:boolean;
 /** Character IDs that ignore commands and attack automatically at this story point. */
 auto?:readonly number[];
 /** Party positions (scr_encountersetup heromakex/heromakey) where they differ from the host's defaults. */
 heroes?:readonly (readonly [number,number])[];
 /** Story state supplied at route entry, before encounter and hero creation. */
 storyFlags?:Readonly<Record<number,number>>;
 spells?:Readonly<Record<number,readonly number[]>>;
 defaultWeapons?:Readonly<Record<number,number>>;
}
const playable:readonly SourceEncounter[]=[
 {id:'ch2-61',chapter:2,name:'Spamton NEO',party:[1,2,3],hp:4809,attack:13,defense:0,music:'spamton_neo_mix_ex_wip',practice:true},
 {id:'ch2-57',chapter:2,name:'Tasque Manager',party:[1,2,3],hp:1367,attack:10,defense:0,music:'mansion',practice:true},
 {id:'ch2-81',chapter:2,name:'Werewerewire',party:[1,2,3],hp:1753,attack:11,defense:0,music:'battle',practice:true},
 {id:'ch2-83',chapter:2,name:'Mauswheel',party:[1,2,3],hp:1753,attack:10,defense:0,music:'mansion',practice:true},
 // Spamton, before NEO, in Cyber City's alley: Kris alone.
 {id:'ch2-60',chapter:2,name:'Spamton',party:[1],hp:600,attack:8,defense:0,music:'spamton_battle',practice:true},
 // The Dojo's Tasque Manager rematch: her quiz decides it (three strikes or the last phase end the battle).
 {id:'ch2-89',chapter:2,name:'Tasque Manager',party:[1,2,3],hp:1367,attack:10,defense:0,music:'battle',practice:true,storyFlags:{35:1,37:1,38:1,61:1}},
 // Rouxls's river battle, with the laser head and stomping feet of the default Thrash Machine.
 {id:'ch2-63',chapter:2,name:'Rouxls',party:[1,3],hp:600,attack:9,defense:0,music:'rouxls_battle',practice:true},
 // Queen, in her mansion's top floor.
 {id:'ch2-59',chapter:2,name:'Queen',party:[1,2,3],hp:1510,attack:10,defense:0,music:'queen_boss',practice:true},
 // Berdly on the rollercoaster in Cyber Field.
 {id:'ch2-58',chapter:2,name:'Berdly',party:[1,2,3],hp:1985,attack:10,defense:0,music:'berdly_chase',practice:true},
 // Berdly in Cyber City's alley, with Kris and Noelle.
 {id:'ch2-82',chapter:2,name:'Berdly',party:[1,4],hp:900,attack:9,defense:0,music:'berdly_chase',practice:true},
 // Native full-battle and browser acceptance completed for the Dojo, band and boxing finale.
 {id:'ch2-71',chapter:2,name:'Clover',party:[1,2,3],hp:1500,attack:11,defense:0,music:'battle',practice:true,storyFlags:{35:1,37:1,38:1,61:1}},
 // The band plays its own backing parts; no battle track runs under them.
 {id:'ch2-62',chapter:2,name:"Sweet & K_K & Cap'n",party:[1,2,3],hp:120,attack:8,defense:0,music:'',practice:true},
 {id:'ch2-84',chapter:2,name:'GIGA Queen',party:[1],hp:4500,attack:7.5,defense:0,music:'boxing_boss',practice:true},
 {id:'ch1-2',chapter:1,name:'Lancer',party:[1,2],auto:[2],hp:540,attack:5,defense:1,music:'lancerfight',practice:true},
 {id:'ch1-8',chapter:1,name:'Clover',party:[1,3],hp:270,attack:6,defense:1,music:'battle',practice:true},
 // getsusieevent rejoins Ralsei, then Susie. Her gamestart charauto remains set until prisonevent.
 {id:'ch1-12',chapter:1,name:'K.Round',party:[1,3,2],auto:[2],hp:1300,attack:7.5,defense:3,music:'checkers',practice:true,heroes:[[80,50],[80,130],[80,210]]},
 {id:'ch1-25',chapter:1,name:'JEVIL',party:[1,2,3],hp:3500,attack:10,defense:5,music:'joker',practice:true},
 {id:'ch1-27',chapter:1,name:'K.Round',party:[1,2,3],hp:1300,attack:8,defense:3,music:'checkers',practice:true,heroes:[[80,65],[80,130],[80,210]]},
 // Kris and Ralsei against Lancer, with Susie on his side (obj_lancerbattle2_event).
 {id:'ch1-20',chapter:1,name:'Lancer',party:[1,3],hp:2400,attack:4,defense:-40,music:'lancerfight',practice:true},
 // Susie fights on Lancer's side; Kris and Ralsei face them both.
 {id:'ch1-31',chapter:1,name:'Susie & Lancer',party:[1,3],hp:800,attack:6,defense:1,music:'lancer_susie',practice:true},
 {id:'ch1-40',chapter:1,name:'King',party:[1,2,3],hp:2800,attack:8,defense:0,music:'kingboss',practice:true},
 // Chapter 3's secret boss, after the fountain scene (obj_ch3_PTB02).
 {id:'ch3-115',chapter:3,name:'Roaring Knight',party:[1,2,3],hp:7300,attack:40,defense:0,music:'knight',practice:true},
 // First weather duo fight; original introduction, choices and the 99-TV ending are accepted.
 {id:'ch3-113',chapter:3,name:'Lanino & Elnina',party:[1,2,3],hp:8880,attack:12,defense:0,music:'battle',practice:true},
 // Chapter 3's own compiled battle code (source-battle.ts).
 {id:'ch3-114',chapter:3,name:'Rouxls',party:[1,2,3],hp:1,attack:10,defense:0,music:'rouxls_battle',practice:true},
 {id:'ch3-121',chapter:3,name:'Tenna',party:[1,2,3],hp:5500,attack:13,defense:0,music:'tenna_battle',practice:true},
 {id:'ch3-133',chapter:3,name:'Tenna',party:[1,2,3],hp:5500,attack:13,defense:0,music:'board_4_challenge',practice:true},
 {id:'ch3-134',chapter:3,name:'Shadowguy & Tenna',party:[1,2,3],hp:340,attack:11,defense:0,music:'board_4_challenge',practice:true},
 {id:'ch3-135',chapter:3,name:'Zapper & Tenna',party:[1,2,3],hp:421,attack:11,defense:0,music:'board_4_challenge',practice:true},
 {id:'ch3-141',chapter:3,name:'Lanino & Elnina',party:[1,2,3],hp:4440,attack:11,defense:0,music:'battle',practice:true},
 {id:'ch3-mantle',chapter:3,name:'ERAM',party:[1],hp:30,attack:0,defense:0,music:'nightmare_boss_heavy',practice:false},
 {id:'ch3-susiezilla',chapter:3,name:'Susiezilla: Tenna',party:[2],hp:2,attack:0,defense:0,music:'minigame_kart',practice:false},
 {id:'ch4-160',chapter:4,name:'Hammer of Justice',party:[2],hp:1350,attack:14,defense:0,music:'ch4_extra_boss',practice:true},
 // Chapter 4's own compiled battle code (source-battle.ts).
 {id:'ch4-174',chapter:4,name:'Jackenstein',party:[1,2,3],hp:1350,attack:14,defense:0,music:'pumpkin_boss',practice:true},
 {id:'ch4-175',chapter:4,name:'Titan',party:[1,2,3],hp:21000,attack:18,defense:0,music:'titan_battle',practice:true},
 {id:'ch4-177',chapter:4,name:'Titan Spawn',party:[1,2,3],hp:3000,attack:18,defense:0,music:'titan_spawn',practice:true},
 {id:'ch4-178',chapter:4,name:'Lanino & Elnina',party:[1,2,3],hp:4440,attack:16,defense:0,music:'battle',practice:true,storyFlags:{35:1,37:1,38:1,61:1}},
 {id:'ch4-183',chapter:4,name:'HolywaterCooler',party:[1,2,3],hp:1740,attack:14,defense:0,music:'ch4_battle',practice:true},
 // Chapter 5's own compiled battle code (source-battle.ts).
 {id:'ch5-206',chapter:5,name:'Netskie',party:[1,2,3],hp:1545,attack:16,defense:0,music:'rakuichi_buster_wip',practice:true},
 {id:'ch5-207',chapter:5,name:'Terakota',party:[1,2,3],hp:1545,attack:16,defense:0,music:'rakuichi_buster_wip',practice:true},
 {id:'ch5-220',chapter:5,name:'Aqua',party:[1],hp:3060,attack:16,defense:0,music:'miniboss_new_section_idea_wip',practice:true},
 {id:'ch5-221',chapter:5,name:'Orange & Green',party:[1,2,3],hp:2060,attack:16,defense:0,music:'miniboss_new_section_idea_wip',practice:true},
 {id:'ch5-222',chapter:5,name:'Blue & Yellow',party:[1,2,3],hp:2060,attack:16,defense:0,music:'miniboss_new_section_idea_wip',practice:true},
 {id:'ch5-223',chapter:5,name:'Seth & Aqua',party:[1,2,3],hp:3600,attack:16,defense:0,music:'miniboss_new_section_idea_wip',practice:true},
 {id:'ch5-224',chapter:5,name:'Pink',party:[1,2,3],hp:7000,attack:16,defense:0,music:'pink',practice:true},
 {id:'ch5-225',chapter:5,name:'Flowery',party:[1,2,3],hp:7000,attack:16,defense:0,music:'Flowerman_Arrangement',practice:true},
 {id:'ch5-229',chapter:5,name:'Netskie',party:[1,2,3],hp:1545,attack:16,defense:0,music:'rakuichi_buster_wip',practice:true},
];
/** Route variants share their parent's card; readiness does not add a duplicate menu encounter. */
const variants:readonly SourceEncounter[]=[
 {id:'ch2-82-weird',chapter:2,name:'Berdly',party:[1,4],hp:900,attack:9,defense:0,music:'berdly_battle_heartbeat_true',practice:false,storyFlags:{915:5,916:0,924:0},spells:{4:[2,8,9,10]},defaultWeapons:{4:13}},
 {id:'ch2-61-weird',chapter:2,name:'Spamton NEO',party:[1],hp:4809,attack:13,defense:-27,music:'spamton_neo_mix_ex_wip',practice:false},
];
export const sourceEncounter=(id:string)=>playable.find(p=>p.id===id)??variants.find(p=>p.id===id);
/** Explicit local verification entry points. Public launches always use sourceEncounter. */
/** Reserved for EngineBattle fixtures that still need end-to-end verification before public launch. */
const development:readonly SourceEncounter[]=[];
export const developmentEncounter=(id:string)=>sourceEncounter(id)??development.find(p=>p.id===id);
export const availableEncounters=(chapter:number)=>playable.filter(p=>p.chapter===chapter);
export function availabilityLabel(chapter:number){const rows=availableEncounters(chapter);return rows.length?[...new Set(rows.map(p=>p.name.toUpperCase()))].join(' + ')+' AVAILABLE':'NO PLAYABLE BATTLES YET';}
