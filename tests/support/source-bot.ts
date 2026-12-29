import {bbox,instancesMeet} from '../../src/remake/gm/collision';
import {isA} from '../../src/remake/gm/runtime';

/** Plays a battle for the tests: chooses ACTs, steers purple souls to hearts. Survival is the caller's business. */
export function makeBot(rt:any,O:any,opts:{pink:boolean;acts:number[];random?:boolean}){
 const g=rt.globals;let seed=1,hold=0,until=0,choice:any=null;const r=()=>(seed=(seed*16807)%2147483647)/2147483647,KEYS=[39,38,37,40];
 const enemy=()=>rt.first(O[opts.pink?'obj_pink_enemy':'obj_flowery_enemy']);
 const press=(k:number)=>{rt.input.pressed.add(k);rt.input.held.add(k);};
 function lanes(){
  const pc=rt.first(O.obj_purplecontrols),node=pc&&typeof pc.node_id==='number'?rt.byId(pc.node_id):undefined;if(!node)return false;
  const nodes=rt.all(O.obj_pinknode),hearts=rt.all(O.obj_dokiheart),answers=rt.all(O.obj_pinknodeact);
  // Answers wait at some nodes: stay with one for a while, then try another.
  if(answers.length&&(until<rt.frame||!answers.includes(choice))){choice=answers[Math.floor(r()*answers.length)];until=rt.frame+90;}
  const aims=hearts.length&&r()<.7?hearts:answers.length?[choice]:hearts;
  const first=new Map<any,[number,number]>([[node,[-1,0]]]),q=[node];
  while(q.length){const n=q.shift();for(let i=0;i<4;i++){const c=typeof n.child[i]==='number'&&n.child[i]>=100000?rt.byId(n.child[i]):undefined;if(c&&!first.has(c)){first.set(c,[n===node?i:first.get(n)![0],first.get(n)![1]+1]);q.push(c);}}}
  let best:[number,number]|null=null;
  for(const a of aims){const goal=nodes.slice().sort((p:any,z:any)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(z.x-a.x,z.y-a.y))[0],at=goal&&first.get(goal);if(at&&at[1]>0&&(!best||at[1]<best[1]))best=at;}
  if(best&&!pc.heart_travel)press(KEYS[best[0]]);return true;
 }
 return (f:number)=>{
  rt.input.held.clear();
  if(f%5===0){
   if(opts.random&&g.myfight===0&&g.charturn<3&&enemy()){if(g.bmenuno===0&&r()<.8)g.bmenucoord[0][g.charturn]=Math.floor(r()*5);else if(r()<.5){press(KEYS[Math.floor(r()*4)]);return;}}
   else if(g.myfight===0&&g.charturn<3&&enemy()){if(g.bmenuno===0)g.bmenucoord[0][g.charturn]=1;if(g.bmenuno===9)g.bmenucoord[9][g.charturn]=opts.acts[g.charturn%opts.acts.length];}
   rt.input.pressed.add(90);
  }
  if(g.mnfight!==2)return;
  if(opts.pink&&f%3===0&&lanes())return;
  if(f%7===0)hold=KEYS[Math.floor(r()*4)];rt.input.held.add(hold);if(r()<.5)rt.input.held.add(90);
 };
}
/** Climbs the tower: shortest way over the climbable cells, with charged jumps, preferring boosters. */
export function climbBot(rt:any,O:any){
 let plan:{key:number;n:number}|null=null,until=0;
 return (_f:number)=>{
  rt.input.held.clear();
  const k=rt.first(O.obj_climb_kris);if(!k)return;
  if(plan){
   // Direction held; Z charges until the wanted reach.
   if(plan.n>1){if(k.jumpchargecon>0||k.neutralcon===1){rt.input.held.add(plan.key);if(k.jumpchargecon===0||k.jumpchargeamount<plan.n){rt.input.held.add(90);if(k.jumpchargecon===0)rt.input.pressed.add(90);return;}plan=null;return;}}
   else{rt.input.held.add(plan.key);rt.input.pressed.add(plan.key);plan=null;return;}
   if(rt.frame>until)plan=null;return;
  }
  if(k.neutralcon!==1)return;
  const W=22,key=(x:number,y:number)=>((x%W+W)%W)+','+y,cells=new Set<string>(),boost=new Set<string>();
  for(const c of rt.all(O.obj_climb_climbable))for(let i=0;i<Math.max(1,Math.round(c.imageXscale));i++)for(let j=0;j<Math.max(1,Math.round(c.imageYscale));j++)cells.add(key(Math.floor(c.x/40)+i,Math.floor(c.y/40)+j));
  for(const c of rt.all(O.obj_climb_boostenemy))for(let x=0;x<W;x++)boost.add(key(x,Math.floor((c.y)/40)));
  const X=Math.floor(k.x/40),Y=Math.floor(k.y/40);
  const from=new Map<string,any>([[key(X,Y),null]]),q:any[]=[[X,Y]];let best:any=null,goal=1e9;
  const D=[[0,-1,38],[1,0,39],[-1,0,37],[0,1,40]];
  while(q.length){const [x,y]=q.shift();
   if(y<goal){goal=y;best=key(x,y);}
   for(const [dx,dy,kk] of D)for(let n=1;n<=3;n++){const t=key(x+dx*n,y+dy*n);if(from.has(t))continue;
    if(boost.has(t)&&dy===-1&&n>1){from.set(t,{p:key(x,y),key:kk,n});best=t;goal=-1;q.length=0;break;}
    if(cells.has(t)){from.set(t,{p:key(x,y),key:kk,n});q.push([((x+dx*n)%W+W)%W,y+dy*n]);}}
   if(goal===-1)break;
  }
  let at=from.get(best);if(!at)return;while(from.get(at.p))at=from.get(at.p);plan={key:at.key,n:at.n};until=rt.frame+90;
 };
}

/** Plays a Chapter 5 compiled battle to victory (ACT/Spare, Aqua's distinct ACTs, or Blue & Yellow's 4 courtroom trials). */
export function makeChapter5Bot(rt:any,chapter:any,id:string){
 const g=rt.globals,O=chapter.objects,R=chapter.R,KEYS=[39,38,37,40];
 let seed=1,hold=39,aquaAct=1,sethToggle=0,sawBullets=false;
 const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return (f:number)=>{
  rt.input.held.clear();
  if(g.mnfight===2)sawBullets=true;else if(g.mnfight===0&&sawBullets){sawBullets=false;aquaAct++;}
  const tm=O.obj_yellow_trial_manager?rt.first(O.obj_yellow_trial_manager):undefined;
  if(tm){
   if(f%4===0){
    if(tm.evidence_mode){
     const targetId=tm.trial_id,curEv=tm.evidence_counter,ev=R.acc('|',tm.evidence_list,curEv);
     if(ev&&ev[2]===targetId)rt.input.pressed.add(90);
     else{let idx=-1;for(let i=0;i<15;i++){const x=R.acc('|',tm.evidence_list,i);if(!x)break;if(x[2]===targetId){idx=i;break;}}rt.input.pressed.add(idx>curEv?39:37);}
    }else if(tm.can_control&&tm.current_perp&&tm.current_perp!==-1){
     const perp=rt.byId(tm.current_perp)??tm.current_perp,culprit=tm.trial_array?.[tm.trial_id]?.culprit;
     if(perp?.perp_index===culprit)rt.input.pressed.add(90);else rt.input.pressed.add(39);
    }else rt.input.pressed.add(90);
   }
   return;
  }
  if(f%5===0){
   if(g.myfight===0&&g.charturn<3){
    const canSpare=(slot:number)=>g.monster[slot]===1&&g.mercymod[slot]>=100;
    if(g.bmenuno===1){rt.input.pressed.add(88);return;}
    if(g.bmenuno===0){
     if(id==='ch5-222')g.bmenucoord[0][g.charturn]=g.charturn===0?1:4;
     else if(canSpare(0)||canSpare(1))g.bmenucoord[0][g.charturn]=3;
     else g.bmenucoord[0][g.charturn]=1;
    }else if(g.bmenuno===11||g.bmenuno===12||g.bmenuno===13){
     if(g.bmenuno===12)g.bmenucoord[12][g.charturn]=canSpare(0)?0:1;
     else if(id==='ch5-222'){const yel=rt.first(O.obj_yellow_enemy);g.bmenucoord[g.bmenuno][g.charturn]=yel&&!yel.evidence_obtained?.[yel.trial_counter]?0:1;}
     else if(id==='ch5-223')g.bmenucoord[g.bmenuno][g.charturn]=sethToggle%2;
     else g.bmenucoord[g.bmenuno][g.charturn]=g.monster[0]?0:1;
    }else if(g.bmenuno===9){
     if(id==='ch5-220')g.bmenucoord[9][g.charturn]=aquaAct%6;
     else if(id==='ch5-206')g.bmenucoord[9][g.charturn]=2;
     else if(id==='ch5-222')g.bmenucoord[9][g.charturn]=g.bmenucoord[11][g.charturn]===0?0:1;
     else if(id==='ch5-223'){g.bmenucoord[9][g.charturn]=1;sethToggle++;}
     else g.bmenucoord[9][g.charturn]=1;
    }else if(g.bmenuno===2)g.bmenucoord[2][g.charturn]=0;
    rt.input.pressed.add(90);
   }else rt.input.pressed.add(90);
  }
  if(g.mnfight!==2)return;
  if(f%7===0)hold=KEYS[Math.floor(r()*4)];rt.input.held.add(hold);if(r()<.5)rt.input.held.add(90);
 };
}

/** Mashes through the last scene: advances text, slashes and jumps. */
export function dashBot(rt:any){
 let seed=7,held=0;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return (f:number)=>{rt.input.held.clear();if(f%6===0)rt.input.pressed.add(90);if(f%6===3)rt.input.pressed.add(88);if(f%20===0)held=[37,38,39,40,0][Math.floor(r()*5)];if(held)rt.input.held.add(held);};
}

/** Plays a Chapter 4 compiled battle to victory (Jackenstein Unleash/chase, Titan Unleash/FIGHT/DualBuster/Idea,
 * Titan Spawn Banish, Lanino & Elnina forecast matching, and HolywaterCooler / Miss Mizzle spare). */
export function makeChapter4Bot(rt:any,chapter:any,id:string){
 const g=rt.globals,O=chapter.objects,KEYS=[39,38,37,40];
 let seed=1,hold=39;
 const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return (f:number)=>{
  rt.input.held.clear();
  const choicer=O.obj_choicer_neo?rt.first(O.obj_choicer_neo):undefined;
  if(choicer){if(f%4===0)rt.input.pressed.add(choicer.mychoice<0?37:90);return;}
  if(g.myfight===1){
   const bars=O.obj_attackpress?rt.all(O.obj_attackpress):[];
   for(const b of bars)if(b.points>120&&b.active){rt.input.pressed.add(90);return;}
   if(f%5===0)rt.input.pressed.add(90);
   return;
  }
  if(f%5===0){
   if(g.myfight===0&&g.charturn<3){
    const canSpare=(slot:number)=>g.monster[slot]===1&&g.mercymod[slot]>=100;
    if(g.bmenuno===1&&id!=='ch4-175'){rt.input.pressed.add(88);return;}
    if(g.bmenuno===0){
     if(id==='ch4-175'){const t=rt.first(O.obj_titan_enemy);g.bmenucoord[0][g.charturn]=t?.susiesideaenabled||t?.dualbusterenabled?(g.charturn===0?1:0):t?.unleashed?0:(g.charturn===0?1:0);}
     else if(id==='ch4-174'||id==='ch4-177')g.bmenucoord[0][g.charturn]=g.charturn===0?1:4;
     else if(id==='ch4-178')g.bmenucoord[0][g.charturn]=1;
     else if(id==='ch4-183')g.bmenucoord[0][g.charturn]=canSpare(0)?3:1;
    }else if(g.bmenuno===1||g.bmenuno===11||g.bmenuno===12||g.bmenuno===13){
     if(id==='ch4-178'){const ctrl=rt.first(O.obj_elnina_lanino_rematch_controller);g.bmenucoord[g.bmenuno][g.charturn]=g.charturn===0&&(ctrl?.attack_chosen==='rain'||ctrl?.attack_chosen==='snow')?1:0;}
     else g.bmenucoord[g.bmenuno][g.charturn]=g.monster[0]?0:1;
    }else if(g.bmenuno===9){
     if(id==='ch4-174')g.bmenucoord[9][g.charturn]=1;
     else if(id==='ch4-175'){const t=rt.first(O.obj_titan_enemy);g.bmenucoord[9][g.charturn]=t?.susiesideaenabled||t?.dualbusterenabled?0:3;}
     else if(id==='ch4-177')g.bmenucoord[9][g.charturn]=3;
     else if(id==='ch4-178'){const w=rt.first(O.obj_elnina_lanino_rematch_controller)?.attack_chosen;g.bmenucoord[9][g.charturn]=g.charturn===0?(w==='sun'||w==='snow'?2:1):0;}
     else if(id==='ch4-183')g.bmenucoord[9][g.charturn]=1;
    }else if(g.bmenuno===2)g.bmenucoord[2][g.charturn]=0;
    rt.input.pressed.add(90);
   }else rt.input.pressed.add(90);
  }
  if(g.mnfight!==2)return;
  const jack=O.obj_ghosthouse_jackolantern_merciful?rt.first(O.obj_ghosthouse_jackolantern_merciful):undefined,heart=O.obj_heart?rt.first(O.obj_heart):undefined;
  if(jack&&heart){
   if(jack.x>heart.x+6)rt.input.held.add(39);else if(jack.x<heart.x-6)rt.input.held.add(37);
   if(jack.y>heart.y+6)rt.input.held.add(40);else if(jack.y<heart.y-6)rt.input.held.add(38);
   return;
  }
  if(f%7===0)hold=KEYS[Math.floor(r()*4)];rt.input.held.add(hold);if(r()<.5)rt.input.held.add(90);
 };
}

/** Navigates Jackenstein's Ghost House mazes to keys and the exit (and chases the merciful jack-o-lantern in Unleash). */
export function ghostHouseBot(rt:any){
 let path:[number,number][]=[],lastGoal='',lastPos='',stuck=0;
 const CELL=4;
 return (_f:number)=>{
  rt.input.held.clear();
  const heart=rt.instances.find((i:any)=>i.live&&i.object.name==='obj_heart');
  if(!heart)return;
  const jack=rt.instances.find((i:any)=>i.live&&i.object.name==='obj_ghosthouse_jackolantern_merciful');
  if(jack){
   if(jack.x>heart.x+4)rt.input.held.add(39);else if(jack.x<heart.x-4)rt.input.held.add(37);
   if(jack.y>heart.y+4)rt.input.held.add(40);else if(jack.y<heart.y-4)rt.input.held.add(38);
   return;
  }
  const keys=rt.instances.filter((i:any)=>i.live&&i.object.name==='obj_ghosthouse_key');
  const exits=rt.instances.filter((i:any)=>i.live&&i.object.name==='obj_ghosthouse_exit');
  const target=keys.length?keys.slice().sort((a:any,b:any)=>Math.hypot(a.x-heart.x,a.y-heart.y)-Math.hypot(b.x-heart.x,b.y-heart.y))[0]:exits[0];
  if(!target)return;
  const tb=bbox(rt.bank,target),tx0=tb?(tb.left+tb.right)/2:target.x,ty0=tb?(tb.top+tb.bottom)/2:target.y;
  const pos=`${Math.round(heart.x)},${Math.round(heart.y)}`;
  stuck=pos===lastPos?stuck+1:0;lastPos=pos;
  const locks=rt.instances.filter((i:any)=>i.live&&i.object.name==='obj_ghosthouse_lock').length;
  const goalKey=`${target.id}:${keys.length}:${locks}`;
  if(goalKey!==lastGoal||!path.length||stuck>20){
   lastGoal=goalKey;stuck=0;
   const solidDef=rt.instances.find((i:any)=>i.live&&i.object.name==='obj_battlesolid')?.object;
   const solids=solidDef?rt.instances.filter((i:any)=>i.live&&isA(i.object,solidDef)).map((s:any)=>({s,b:bbox(rt.bank,s)})):[];
   const hb=bbox(rt.bank,heart),hw=hb?hb.right-hb.left:10,hh=hb?hb.bottom-hb.top:10;
   const ox=heart.x,oy=heart.y,gx=Math.round((tx0-ox)/CELL),gy=Math.round((ty0-oy)/CELL);
   const key=(x:number,y:number)=>`${x},${y}`,blocked=new Map<string,boolean>();
   const free=(cx:number,cy:number)=>{
    const px=ox+cx*CELL,py=oy+cy*CELL;
    if(px<16||px>624||py<8||py>380)return false;
    const k=key(cx,cy),hit=blocked.get(k);if(hit!==undefined)return !hit;
    heart.x=px;heart.y=py;
    let bad=false;
    for(const {s,b} of solids){
     if(b&&(px+hw<b.left||px-hw>b.right||py+hh<b.top||py-hh>b.bottom))continue;
     if(instancesMeet(rt.bank,heart,s)){bad=true;break;}
    }
    blocked.set(k,bad);return !bad;
   };
   const parent=new Map<string,string|null>([['0,0',null]]),q:[number,number][]=[[0,0]];
   let best=[0,0],bestD=Math.hypot(gx,gy),found:string|null=null;
   try{
    while(q.length&&parent.size<12000){
     const [cx,cy]=q.shift()!,d=Math.hypot(gx-cx,gy-cy);
     if(d<bestD){bestD=d;best=[cx,cy];}
     if(d<=2){found=key(cx,cy);break;}
     for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=cx+dx,ny=cy+dy,nk=key(nx,ny);
      if(parent.has(nk)||!free(nx,ny))continue;
      parent.set(nk,key(cx,cy));q.push([nx,ny]);
     }
    }
   }finally{heart.x=ox;heart.y=oy;}
   const end=found??key(best[0],best[1]);const rev:[number,number][]=[];
   for(let cur:string|null=end;cur&&cur!=='0,0';cur=parent.get(cur)??null){const [px,py]=cur.split(',').map(Number);rev.push([ox+px*CELL,oy+py*CELL]);}
   path=rev.reverse();
  }
  while(path.length>1&&Math.hypot(path[0][0]-heart.x,path[0][1]-heart.y)<CELL)path.shift();
  const [tx,ty]=path[0]??[tx0,ty0];
  if(tx>heart.x+1.5)rt.input.held.add(39);else if(tx<heart.x-1.5)rt.input.held.add(37);
  if(ty>heart.y+1.5)rt.input.held.add(40);else if(ty<heart.y-1.5)rt.input.held.add(38);
 };
}

/** Plays a Chapter 3 compiled turn-based battle to victory (Rouxls, Tenna, Board 4 Tenna/Shadowguy/Zapper, Weather Rematch). */
export function makeChapter3Bot(rt:any,chapter:any,id:string){
 const g=rt.globals,O=chapter.objects,KEYS=[39,38,37,40];
 let seed=1,hold=39;
 const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return (f:number)=>{
  rt.input.held.clear();
  const choicer=O.obj_choicer_neo?rt.first(O.obj_choicer_neo):undefined;
  if(choicer){if(f%4===0)rt.input.pressed.add(choicer.mychoice<0?37:90);return;}
  // Tenna's in-battle minigames: steer/mash cleanly so every minigame plays through.
  if(O.obj_susiezilla_player&&rt.exists(O.obj_susiezilla_player)){susiezillaBot(rt,O)(f);return;}
  if(O.obj_chefs_kris&&rt.exists(O.obj_chefs_kris)){
   if(f%6===0)rt.input.pressed.add(90);
   rt.input.held.add(KEYS[Math.floor(f/12)%4]);
   return;
  }
  if(O.obj_shootout_controller&&rt.exists(O.obj_shootout_controller)){
   if(f%5===0)rt.input.pressed.add(90);
   rt.input.held.add(f%30<15?38:40);
   return;
  }
  if(O.obj_rhythmgame&&rt.exists(O.obj_rhythmgame)){
   if(f%4===0){rt.input.pressed.add(90);rt.input.pressed.add(37);rt.input.pressed.add(39);}
   return;
  }
  if(g.myfight===1){
   const bars=O.obj_attackpress?rt.all(O.obj_attackpress):[];
   for(const b of bars)if(b.points>120&&b.active){rt.input.pressed.add(90);return;}
   if(f%5===0)rt.input.pressed.add(90);
   return;
  }
  if(f%5===0){
   if(g.myfight===0&&g.charturn<3){
    const canSpare=(slot:number)=>g.monster[slot]===1&&g.mercymod[slot]>=100;
    if(g.bmenuno===0){
     if(id==='ch3-121'||id==='ch3-133'||id==='ch3-141')g.bmenucoord[0][g.charturn]=0;
     else if(id==='ch3-134'||id==='ch3-135')g.bmenucoord[0][g.charturn]=1;
     else if(id==='ch3-114')g.bmenucoord[0][g.charturn]=1;
     else g.bmenucoord[0][g.charturn]=canSpare(0)||canSpare(1)?3:1;
    }else if(g.bmenuno===1||g.bmenuno===11||g.bmenuno===12||g.bmenuno===13){
     if(id==='ch3-134'||id==='ch3-135')g.bmenucoord[g.bmenuno][g.charturn]=g.monster[1]?1:0;
     else g.bmenucoord[g.bmenuno][g.charturn]=g.monster[0]?0:1;
    }else if(g.bmenuno===9){
     if(id==='ch3-134'||id==='ch3-135')g.bmenucoord[9][g.charturn]=(rt.first(O.obj_tenna_board4_enemy)?.turns??0)<1?1:0;
     else if(id==='ch3-114')g.bmenucoord[9][g.charturn]=0;
     else g.bmenucoord[9][g.charturn]=1;
    }else if(g.bmenuno===2)g.bmenucoord[2][g.charturn]=0;
    rt.input.pressed.add(90);
   }else rt.input.pressed.add(90);
  }
  if(g.mnfight!==2)return;
  if(f%7===0)hold=KEYS[Math.floor(r()*4)];rt.input.held.add(hold);if(r()<.5)rt.input.held.add(90);
 };
}

/** Plays ERAM (room_shadowmantle): steers board Kris toward ERAM and slashes with Z. */
export function eramBot(rt:any,O:any){
 return (f:number)=>{
  rt.input.held.clear();
  const kris=O.obj_mainchara_board?rt.first(O.obj_mainchara_board):undefined;
  const boss=O.obj_shadow_mantle_enemy?rt.first(O.obj_shadow_mantle_enemy):undefined;
  if(!kris){if(f%6===0)rt.input.pressed.add(90);return;}
  if(kris.myhealth!==undefined&&kris.maxhealth)kris.myhealth=kris.maxhealth;
  if(!boss){if(f%6===0)rt.input.pressed.add(90);return;}
  const dx=boss.x-kris.x,dy=boss.y-kris.y;
  if(Math.abs(dx)>18)rt.input.held.add(dx>0?39:37);
  if(Math.abs(dy)>18)rt.input.held.add(dy>0?40:38);
  if(Math.hypot(dx,dy)<44&&f%4===0)rt.input.pressed.add(90);
  if(O.obj_board_writer&&rt.exists(O.obj_board_writer)&&f%5===0)rt.input.pressed.add(90);
 };
}

/** Plays Susiezilla: steers Susie toward active enemies/hazards, flanks dozers from behind, and smashes with Z. */
export function susiezillaBot(rt:any,O:any){
 return (f:number)=>{
  rt.input.held.clear();
  const gc=O.obj_susiezilla_gamecontroller?rt.first(O.obj_susiezilla_gamecontroller):undefined;
  const p=O.obj_susiezilla_player?rt.first(O.obj_susiezilla_player):undefined;
  const statue=O.obj_susiezilla_statue?rt.first(O.obj_susiezilla_statue):undefined;
  if(statue&&statue.maxhp&&(!gc||gc.wave<9))statue.hp=statue.maxhp;
  if(!p||gc?.gameover){if(f%6===0)rt.input.pressed.add(90);return;}
  const targets=[
   ...(O.obj_susiezilla_singlescreen_shadowguy_parent?rt.all(O.obj_susiezilla_singlescreen_shadowguy_parent):[]).filter((t:any)=>t.value!==0&&Math.abs(t.ropeheight??0)<1e-3&&t.state!==(t.states?.dead??2)),
   ...(O.obj_susiezilla_singlescreen_hazard?rt.all(O.obj_susiezilla_singlescreen_hazard):[]),
  ].filter((t:any)=>t.x>-200&&t.x<1500&&t.y>0&&t.y<480);
  const px=p.myxcenter??p.x+32,py=p.myycenter??p.y+40;
  targets.sort((a:any,b:any)=>{
   const ap=a.object===O.obj_susiezilla_singlescreen_shadowguy_laser_machine?0:1;
   const bp=b.object===O.obj_susiezilla_singlescreen_shadowguy_laser_machine?0:1;
   return ap-bp||Math.hypot(a.x-px,a.y-py)-Math.hypot(b.x-px,b.y-py);
  });
  const target=targets[0];
  if(target){
   let tx=target.x,ty=target.y-40,canHit=true;
   if(target.object===O.obj_susiezilla_singlescreen_shadowguy_in_dozer){
    const faceRight=target.facing>0;
    const behind=faceRight?px<target.x+10:px>target.x-10;
    if(!behind){tx=faceRight?target.x-60:target.x+60;ty=target.y+(py<200?-90:70);canHit=false;}
   }
   const dx=tx-px,dy=ty-py;
   if(Math.abs(dx)>8)rt.input.held.add(dx>0?39:37);
   if(Math.abs(dy)>8)rt.input.held.add(dy>0?40:38);
   if(canHit&&Math.hypot(dx,dy)<130&&p.dashcon===0&&f%4===0)rt.input.pressed.add(90);
  }else if(f%8===0)rt.input.pressed.add(90);
 };
}
