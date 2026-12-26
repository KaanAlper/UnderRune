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

/** Mashes through the last scene: advances text, slashes and jumps. */
export function dashBot(rt:any){
 let seed=7,held=0;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 return (f:number)=>{rt.input.held.clear();if(f%6===0)rt.input.pressed.add(90);if(f%6===3)rt.input.pressed.add(88);if(f%20===0)held=[37,38,39,40,0][Math.floor(r()*5)];if(held)rt.input.held.add(held);};
}
