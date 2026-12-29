/** The GameMaker functions compiled chapter code calls, on the remake's runtime. Each takes (self, other, ...args).
 * A function the chapter uses and this table lacks is reported when the chapter is installed. */
import {GmInstance,moveTowardsPoint,motionAdd,resolveEvent,type GmEvent,type GmObjectDef,type GmRuntime} from '../gm/runtime';
import * as m from '../gm/math';
import {makeColorHsv,mergeColor} from '../gm/graphics';
import {distanceToObject,instancesMeet,lineMeets,pointMeets,rectangleMeets} from '../gm/collision';
import {field,DERIVED,type Fn,type Language,type Names,type Value} from './language';
import {createDrawing} from './drawing';
import {createSound} from './sound';
import {createLayers,type TileSet} from './layers';

/** An animation curve's channels: points as x, value, and the Bezier handles before and after. */
export interface Curve{name:string;channels:Readonly<Record<string,{type:string;points:readonly (readonly number[])[]}>>}
function evaluateCurve(points:readonly (readonly number[])[],type:string,at:number){
 const first=points[0],last=points.at(-1)!;if(at<=first[0])return first[1];if(at>=last[0])return last[1];
 const i=points.findIndex((p,n)=>n>0&&p[0]>=at),a=points[i-1],b=points[i];
 if(type==='Linear')return a[1]+(b[1]-a[1])*(at-a[0])/(b[0]-a[0]);if(type!=='Bezier')throw Error(`Curve type ${type} is not supported`);
 const mix=(p:number,q:number,r:number,s:number,t:number)=>{const u=1-t;return u*u*u*p+3*u*u*t*q+3*u*t*t*r+t*t*t*s;};
 let low=0,high=1;for(let n=0;n<24;n++){const t=(low+high)/2;if(mix(a[0],a[0]+a[4],b[0]+b[2],b[0],t)<at)low=t;else high=t;}
 return mix(a[1],a[1]+a[5],b[1]+b[3],b[1],(low+high)/2);
}
type Call=(self:Value,other:Value,...args:Value[])=>Value;
export type Engine=Record<string,Value>;
const DAY=86400000;
/** ds_* structures: each kind numbers its own from 0 and reuses freed numbers. */
class Pool<T>{
 private items:(T|undefined)[]=[];
 constructor(readonly kind:string){}
 add(v:T){let id=this.items.indexOf(undefined);if(id<0)id=this.items.length;this.items[id]=v;return id;}
 has(id:Value){return typeof id==='number'&&this.items[id]!==undefined;}
 get(id:Value):T{const v=typeof id==='number'?this.items[id]:undefined;if(v===undefined)throw Error(`ds_${this.kind} ${String(id)} does not exist`);return v;}
 free(id:number){if(this.has(id))this.items[id]=undefined;}
}
export function createEngine(rt:GmRuntime,R:Language,names:Names,scripts:Record<string,Fn>,tilesets:Readonly<Record<string,TileSet>>={},curves:readonly Curve[]=[]):Engine{
 const G=rt.globals,rnd=rt.random,num=R.num,id=(i:GmInstance|undefined)=>i?i.id:-4;
 const list=new Pool<Value[]>('list'),map=new Pool<Map<Value,Value>>('map');
 type MpGrid={left:number;top:number;h:number;v:number;cw:number;ch:number;cells:Uint8Array};
 const grids=new Pool<MpGrid>('mp_grid');
 const findGridPath=(g:MpGrid,pathId:number,x0:number,y0:number,x1:number,y1:number,diag:boolean)=>{
  const sx=Math.floor((x0-g.left)/g.cw),sy=Math.floor((y0-g.top)/g.ch),gx=Math.floor((x1-g.left)/g.cw),gy=Math.floor((y1-g.top)/g.ch);
  if(sx<0||sy<0||sx>=g.h||sy>=g.v||gx<0||gy<0||gx>=g.h||gy>=g.v)return false;
  const total=g.h*g.v,start=sy*g.h+sx,goal=gy*g.h+gx;if(g.cells[goal])return false;
  const dist=new Int32Array(total).fill(0x7fffffff),prev=new Int32Array(total).fill(-1);
  dist[start]=0;const q=[start];
  const dirs=diag?[[1,0,10],[-1,0,10],[0,1,10],[0,-1,10],[1,1,14],[1,-1,14],[-1,1,14],[-1,-1,14]]:[[1,0,10],[-1,0,10],[0,1,10],[0,-1,10]];
  for(let qi=0;qi<q.length;qi++){
   // Small board grids (~25x25): pick min-distance entry from frontier for accurate diagonal shortest paths.
   let best=qi;for(let k=qi+1;k<q.length;k++)if(dist[q[k]]<dist[q[best]])best=k;
   if(best!==qi){const t=q[qi];q[qi]=q[best];q[best]=t;}
   const u=q[qi];if(u===goal)break;
   const ux=u%g.h,uy=(u/g.h)|0,du=dist[u];
   for(const [dx,dy,cost] of dirs){
    const nx=ux+dx,ny=uy+dy;if(nx<0||ny<0||nx>=g.h||ny>=g.v)continue;
    const v=ny*g.h+nx;if(g.cells[v])continue;
    if(dx&&dy&&(g.cells[uy*g.h+nx]||g.cells[ny*g.h+ux]))continue;
    const nd=du+cost;if(nd<dist[v]){const fresh=dist[v]===0x7fffffff;dist[v]=nd;prev[v]=u;if(fresh)q.push(v);}
   }
  }
  if(dist[goal]===0x7fffffff)return false;
  const cells:number[]=[];for(let c=goal;c>=0;c=prev[c])cells.push(c);cells.reverse();
  rt.paths.clearPoints(pathId);rt.paths.setClosed(pathId,false);rt.paths.setKind(pathId,0);
  rt.paths.addPoint(pathId,x0,y0,100);
  for(let k=1;k<cells.length-1;k++){const c=cells[k];rt.paths.addPoint(pathId,g.left+((c%g.h)+.5)*g.cw,g.top+(((c/g.h)|0)+.5)*g.ch,100);}
  rt.paths.addPoint(pathId,x1,y1,100);return true;
 };
 let savedSeed:readonly number[]|null=null;
 const code=(v:Value)=>num(v);
 const spriteData=(v:Value)=>{const n=R.sprite(v);return n?rt.bank.get(n):undefined;};
 /** Every instance a collision or search call may find. */
 const candidates=(target:Value,self:Value,other:Value):GmInstance[]=>R.isDef(target)?rt.all(target):Array.isArray(target)?target.flatMap(t=>candidates(t,self,other)):R.targets(target,self,other).filter(i=>i instanceof GmInstance);
 const placed=(self:GmInstance,x:number,y:number,target:Value,other:Value)=>{
  const sx=self.x,sy=self.y;self.x=x;self.y=y;
  try{return candidates(target,self,other).filter(i=>i.id!==self.id&&instancesMeet(rt.bank,self,i));}finally{self.x=sx;self.y=sy;}
 };
 const hits=(self:Value,other:Value,target:Value,notme:Value,test:(i:GmInstance)=>boolean)=>candidates(target,self,other).filter(i=>!(R.t(notme)&&i.id===self.id)&&test(i));
 const circle=(x:number,y:number,r:number)=>(i:GmInstance)=>{
  // A circle meets an instance when a point of its box, nearest to the centre, lies inside.
  const l=R.get(i,'bbox_left'),t=R.get(i,'bbox_top'),px=Math.min(Math.max(x,l),R.get(i,'bbox_right')),py=Math.min(Math.max(y,t),R.get(i,'bbox_bottom'));
  return (px-x)**2+(py-y)**2<=r*r&&rectangleMeets(rt.bank,i,x-r,y-r,x+r,y+r,true);
 };
 const destroy=(target:Value,self:Value,other:Value)=>{for(const i of R.targets(target,self,other))if(i instanceof GmInstance)rt.destroy(i);};
 const create=(x:Value,y:Value,depth:Value,object:Value,vars?:Value,layerName?:string)=>{
  const def=R.isDef(object)?object:typeof object==='number'?R.objectAt(object):undefined;if(!def)throw Error(`instance_create of ${String(object)}`);
  return rt.create(def,num(x),num(y),undefined,i=>{i.depth=num(depth);if(layerName)rt.setLayer(i,layerName);if(vars)for(const k of Object.keys(vars))i[k]=vars[k];}).id;
 };
 const eventName=(type:number,n:number):GmEvent|null=>type===0?'create':type===1?'destroy':type===2?`alarm${n}`:type===3?(['step','beginStep','endStep'] as const)[n]:type===8?n===0?'draw':n===73?'endDraw':n===72?'beginDraw' as GmEvent:null:type===7?n>=10&&n<26?`user${n-10}`:n===7?'animationEnd':n===4?'roomStart' as GmEvent:n===5?'roomEnd':null:null;
 const perform=(s:Value,type:number,n:number)=>{
  const event=eventName(type,n);if(!event)throw Error(`event_perform(${type}, ${n}) is not supported`);
  const h=resolveEvent(s.object,event);if(h)h(s,rt);else if(event==='draw')rt.drawSelf(s);
 };
 const variableOwner=(v:Value,self:Value,other:Value)=>v===G?G:R.i(v,self,other);
 const has=(o:Value,name:string)=>o instanceof GmInstance&&(DERIVED.has(name)||name==='id')||field(name) in o;
 const read=(o:Value,name:string)=>o===G?G[name]:DERIVED.has(name)?R.get(o,name):has(o,name)?o[field(name)]:undefined;
 const camera={0:0};void camera;
 const layers=createLayers(rt,R,tilesets);
 const comparable=(a:Value,b:Value)=>typeof a==='string'&&typeof b==='string'?a<b?-1:a>b?1:0:num(a)-num(b);
 const calls:Record<string,Call>={
  // Maths and random rolls.
  abs:(_s,_o,v)=>Math.abs(num(v)),sign:(_s,_o,v)=>Math.sign(num(v)),sqr:(_s,_o,v)=>v*v,sqrt:(_s,_o,v)=>Math.sqrt(num(v)),power:(_s,_o,a,b)=>Math.pow(num(a),num(b)),exp:(_s,_o,v)=>Math.exp(v),ln:(_s,_o,v)=>Math.log(v),log2:(_s,_o,v)=>Math.log2(v),log10:(_s,_o,v)=>Math.log10(v),logn:(_s,_o,base,v)=>Math.log(num(v))/Math.log(num(base)),
  sin:(_s,_o,v)=>Math.sin(num(v)),cos:(_s,_o,v)=>Math.cos(num(v)),tan:(_s,_o,v)=>Math.tan(v),dsin:(_s,_o,v)=>Math.sin(num(v)*Math.PI/180),dcos:(_s,_o,v)=>Math.cos(num(v)*Math.PI/180),dtan:(_s,_o,v)=>Math.tan(v*Math.PI/180),
  arcsin:(_s,_o,v)=>Math.asin(v),arccos:(_s,_o,v)=>Math.acos(v),arctan:(_s,_o,v)=>Math.atan(v),arctan2:(_s,_o,y,x)=>Math.atan2(y,x),darctan2:(_s,_o,y,x)=>Math.atan2(y,x)*180/Math.PI,degtorad:(_s,_o,v)=>v*Math.PI/180,radtodeg:(_s,_o,v)=>v*180/Math.PI,
  floor:(_s,_o,v)=>Math.floor(num(v)),ceil:(_s,_o,v)=>Math.ceil(num(v)),round:(_s,_o,v)=>m.round(num(v)),frac:(_s,_o,v)=>v-Math.trunc(v),int64:(_s,_o,v)=>Math.trunc(num(v)),
  min:(_s,_o,...v)=>Math.min(...v.map(num)),max:(_s,_o,...v)=>Math.max(...v.map(num)),mean:(_s,_o,...v)=>v.reduce((a,b)=>a+num(b),0)/v.length,median:(_s,_o,...v)=>m.median(...v.map(num)),
  clamp:(_s,_o,v,a,b)=>m.clamp(num(v),num(a),num(b)),lerp:(_s,_o,a,b,t)=>m.lerp(num(a),num(b),num(t)),
  lengthdir_x:(_s,_o,l,d)=>m.lengthdirX(num(l),num(d)),lengthdir_y:(_s,_o,l,d)=>m.lengthdirY(num(l),num(d)),
  point_direction:(_s,_o,a,b,c,d)=>m.pointDirection(num(a),num(b),num(c),num(d)),point_distance:(_s,_o,a,b,c,d)=>m.pointDistance(num(a),num(b),num(c),num(d)),point_distance_3d:(_s,_o,a,b,c,d,e,f)=>Math.hypot(d-a,e-b,f-c),
  angle_difference:(_s,_o,a,b)=>{const d=((num(a)-num(b))%360+540)%360-180;return d===-180?180:d;},
  point_in_rectangle:(_s,_o,x,y,a,b,c,d)=>x>=a&&x<=c&&y>=b&&y<=d,point_in_circle:(_s,_o,x,y,a,b,r)=>(x-a)**2+(y-b)**2<=r*r,
  random:(_s,_o,n)=>rnd.random(num(n)),random_range:(_s,_o,a,b)=>rnd.randomRange(num(a),num(b)),irandom:(_s,_o,n)=>rnd.irandom(num(n)),irandom_range:(_s,_o,a,b)=>rnd.irandomRange(num(a),num(b)),choose:(_s,_o,...v)=>rnd.choose(...v),
  // The code fixes the seed for a repeatable pattern and calls randomize afterwards; the battle's own sequence resumes.
  random_set_seed:(_s,_o,seed)=>{savedSeed??=rnd.snapshot();rnd.setSeed(num(seed));},randomize:()=>{if(savedSeed)rnd.load(savedSeed);savedSeed=null;return 0;},random_get_seed:()=>0,
  // Types and conversions.
  string:(_s,_o,v)=>R.text(v),real:(_s,_o,v)=>num(v),is_undefined:(_s,_o,v)=>v===undefined,is_string:(_s,_o,v)=>typeof v==='string',is_real:(_s,_o,v)=>typeof v==='number',is_numeric:(_s,_o,v)=>typeof v==='number'||typeof v==='boolean',is_bool:(_s,_o,v)=>typeof v==='boolean',is_array:(_s,_o,v)=>Array.isArray(v),is_struct:(_s,_o,v)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&!(v instanceof GmInstance)&&!R.isDef(v),is_method:(_s,_o,v)=>typeof v==='function'&&(v as Fn).bound!==undefined,is_callable:(_s,_o,v)=>typeof v==='function',
  bool:(_s,_o,v)=>R.t(v),typeof:(_s,_o,v)=>v===undefined?'undefined':Array.isArray(v)?'array':typeof v==='object'?'struct':typeof v==='function'?'method':typeof v==='boolean'?'bool':typeof v,
  chr:(_s,_o,v)=>String.fromCodePoint(v),ord:(_s,_o,v)=>String(v).codePointAt(0)??0,
  string_length:(_s,_o,v)=>R.text(v).length,string_byte_length:(_s,_o,v)=>new TextEncoder().encode(R.text(v)).length,string_char_at:(_s,_o,v,n)=>{const t=R.text(v);return t.charAt(Math.max(0,num(n)-1));},string_ord_at:(_s,_o,v,n)=>R.text(v).charCodeAt(n-1)||-1,
  string_copy:(_s,_o,v,at,n)=>R.text(v).substr(at-1,n),string_delete:(_s,_o,v,at,n)=>{const t=R.text(v);return t.slice(0,at-1)+t.slice(at-1+n);},string_insert:(_s,_o,sub,v,at)=>{const t=R.text(v);return t.slice(0,at-1)+R.text(sub)+t.slice(at-1);},
  string_replace:(_s,_o,v,a,b)=>R.text(v).replace(a,()=>R.text(b)),string_replace_all:(_s,_o,v,a,b)=>a===''?R.text(v):R.text(v).split(R.text(a)).join(R.text(b)),string_pos:(_s,_o,sub,v)=>R.text(v).indexOf(R.text(sub))+1,string_count:(_s,_o,sub,v)=>R.text(v).split(sub).length-1,
  string_lower:(_s,_o,v)=>R.text(v).toLowerCase(),string_upper:(_s,_o,v)=>R.text(v).toUpperCase(),string_digits:(_s,_o,v)=>R.text(v).replace(/\D/g,''),string_letters:(_s,_o,v)=>R.text(v).replace(/[^a-z]/gi,''),string_repeat:(_s,_o,v,n)=>R.text(v).repeat(n),string_trim:(_s,_o,v)=>R.text(v).trim(),
  string_split:(_s,_o,v,by,skip)=>R.text(v).split(by).filter(p=>!R.t(skip)||p!==''),string_format:(_s,_o,v,total,dec)=>num(v).toFixed(dec).padStart(total+(dec>0?dec+1:0),' '),
  string_hash_to_newline:(_s,_o,v)=>R.text(v).replace(/\\#|#/g,x=>x==='#'?'\n':'#'),
  // Arrays.
  array_length:(_s,_o,a)=>Array.isArray(a)?a.length:0,array_length_1d:(_s,_o,a)=>Array.isArray(a)?a.length:0,array_length_2d:(_s,_o,a,i)=>a[i]?.length??0,array_height_2d:(_s,_o,a)=>a.length,
  array_get:(_s,_o,a,i)=>R.at(a,i),array_set:(_s,_o,a,i,v)=>{R.put(a,v,i);},array_push:(_s,_o,a,...v)=>{a.push(...v);},array_pop:(_s,_o,a)=>a.pop(),array_shift:(_s,_o,a)=>a.shift(),array_insert:(_s,_o,a,i,...v)=>{a.splice(i,0,...v);},array_delete:(_s,_o,a,i,n)=>{a.splice(i,n);},
  array_resize:(_s,_o,a,n)=>{while(a.length<n)a.push(0);a.length=n;},array_create:(_s,_o,n,v=0)=>new Array(num(n)).fill(v),array_copy:(_s,_o,a,i,b,j,n)=>{for(let k=0;k<n;k++)R.put(a,b[j+k],i+k);},array_contains:(_s,_o,a,v)=>a.some((x:Value)=>R.eq(x,v)),array_get_index:(_s,_o,a,v)=>a.findIndex((x:Value)=>R.eq(x,v)),
  array_sort:(s,_o,a,by)=>{a.sort(typeof by==='function'?(x:Value,y:Value)=>num(R.call(by,s,x,y)):(x:Value,y:Value)=>R.t(by)?comparable(x,y):comparable(y,x));},array_shuffle:(_s,_o,a)=>{const b=[...a];shuffle(b);return b;},
  // Variables by name.
  variable_instance_exists:(s,o,v,name)=>{const t=typeof v==='number'?R.targets(v,s,o)[0]:v instanceof GmInstance||R.isDef(v)?R.targets(v,s,o)[0]:v;return !!t&&has(t,name);},
  variable_instance_get:(s,o,v,name)=>read(variableOwner(v,s,o),name),variable_instance_set:(s,o,v,name,x)=>{R.assign(v,name,x,s,o);},
  variable_struct_exists:(_s,_o,v,name)=>field(name) in v,struct_exists:(_s,_o,v,name)=>field(name) in v,variable_struct_get:(s,o,v,name)=>read(variableOwner(v,s,o),name),variable_struct_set:(s,o,v,name,x)=>{R.set(variableOwner(v,s,o),name,x);},variable_instance_get_names:(s,o,v)=>Object.keys(variableOwner(v,s,o)).filter(k=>!k.startsWith('$')),variable_struct_get_names:(_s,_o,v)=>Object.keys(v),struct_get_names:(_s,_o,v)=>Object.keys(v),struct_get:(_s,_o,v,name)=>v[field(name)],struct_set:(_s,_o,v,name,x)=>{v[field(name)]=x;},
  variable_global_exists:(_s,_o,name)=>name in G,variable_global_get:(_s,_o,name)=>G[name],variable_global_set:(_s,_o,name,v)=>{G[name]=v;},
  method:(s,_o,target,f)=>R.method(target===undefined?s:typeof target==='number'||R.isDef(target)?R.i(target,s,s):target,(typeof f==='function'?f:scripts[f]) as Fn),
  script_execute:(s,_o,f,...a)=>R.call(typeof f==='string'?scripts[f]??B.fn(f):f,s,...a),script_execute_ext:(s,_o,f,a)=>R.call(f,s,...a),script_exists:(_s,_o,f)=>typeof f==='function'||f in scripts,script_get_name:(_s,_o,f)=>(f as Fn).script??'',
  // Instances.
  instance_create_depth:(_s,_o,x,y,d,object,vars)=>create(x,y,d,object,vars),instance_create_layer:(_s,_o,x,y,l,object,vars)=>create(x,y,layers.depthOf(l),object,vars,layers.nameOf(l)),
  instance_destroy:(s,o,target)=>{if(target===undefined)rt.destroy(s);else destroy(target,s,o);},
  instance_exists:(s,o,v)=>{if(v===undefined||v===null)return false;return R.targets(v,s,o).length>0;},instance_number:(_s,_o,v)=>R.isDef(v)?rt.count(v):0,
  instance_find:(_s,_o,v,n)=>id(R.isDef(v)?rt.all(v)[num(n)]:undefined),
  instance_nearest:(s,o,x,y,v)=>{let best:GmInstance|undefined,d=Infinity;for(const i of candidates(v,s,o)){const e=(i.x-x)**2+(i.y-y)**2;if(e<d){d=e;best=i;}}return id(best);},
  instance_furthest:(s,o,x,y,v)=>{let best:GmInstance|undefined,d=-1;for(const i of candidates(v,s,o)){const e=(i.x-x)**2+(i.y-y)**2;if(e>d){d=e;best=i;}}return id(best);},
  instance_place:(s,o,x,y,v)=>id(placed(s,num(x),num(y),v,o)[0]),place_meeting:(s,o,x,y,v)=>placed(s,num(x),num(y),v,o).length>0,instance_place_list:(s,o,x,y,v,l)=>{const f=placed(s,num(x),num(y),v,o);list.get(l).push(...f.map(i=>i.id));return f.length;},
  instance_position:(s,o,x,y,v)=>id(hits(s,o,v,false,i=>pointMeets(rt.bank,i,num(x),num(y),true))[0]),position_meeting:(s,o,x,y,v)=>hits(s,o,v,false,i=>pointMeets(rt.bank,i,num(x),num(y),true)).length>0,
  collision_point:(s,o,x,y,v,p,n)=>id(hits(s,o,v,n,i=>pointMeets(rt.bank,i,num(x),num(y),R.t(p)))[0]),collision_rectangle:(s,o,a,b,c,d,v,p,n)=>id(hits(s,o,v,n,i=>rectangleMeets(rt.bank,i,num(a),num(b),num(c),num(d),R.t(p)))[0]),
  collision_rectangle_list:(s,o,a,b,c,d,v,p,n,l)=>{const f=hits(s,o,v,n,i=>rectangleMeets(rt.bank,i,num(a),num(b),num(c),num(d),R.t(p)));list.get(l).push(...f.map(i=>i.id));return f.length;},
  collision_line_list:(s,o,a,b,c,d,v,p,n,l,ordered)=>{const f=hits(s,o,v,n,i=>lineMeets(rt.bank,i,num(a),num(b),num(c),num(d),R.t(p)));if(R.t(ordered))f.sort((i,j)=>Math.hypot(i.x-a,i.y-b)-Math.hypot(j.x-a,j.y-b));list.get(l).push(...f.map(i=>i.id));return f.length;},
  collision_line:(s,o,a,b,c,d,v,p,n)=>id(hits(s,o,v,n,i=>lineMeets(rt.bank,i,num(a),num(b),num(c),num(d),R.t(p)))[0]),collision_circle:(s,o,x,y,r,v,_p,n)=>id(hits(s,o,v,n,circle(num(x),num(y),num(r)))[0]),
  collision_ellipse:(s,o,a,b,c,d,v,_p,n)=>id(hits(s,o,v,n,circle((a+c)/2,(b+d)/2,Math.min(Math.abs(c-a),Math.abs(d-b))/2))[0]),
  distance_to_object:(s,o,v)=>distanceToObject(rt.bank,s,candidates(v,s,o)),distance_to_point:(s,_o,x,y)=>{const l=R.get(s,'bbox_left'),r=R.get(s,'bbox_right'),t=R.get(s,'bbox_top'),b=R.get(s,'bbox_bottom');return Math.hypot(Math.max(l-x,0,x-r),Math.max(t-y,0,y-b));},
  instance_change:(s,_o,object,run)=>{if(R.t(run))for(const e of ['destroy','cleanup'] as const)resolveEvent(s.object,e)?.(s,rt);s.object=object;s.sprite=object.sprite??null;s.mask=object.mask??null;if(R.t(run))resolveEvent(object,'create')?.(s,rt);},
  instance_activate_object:(_s,_o,v)=>{if(R.isDef(v))rt.activateObject(v);else if(typeof v==='number'){const inst=rt.instanceById(v);if(inst)rt.activate(inst);}},
  instance_deactivate_object:(_s,_o,v)=>{if(R.isDef(v))rt.deactivateObject(v);else if(typeof v==='number'){const inst=rt.instanceById(v);if(inst)rt.deactivate(inst);}},
  instance_activate_all:()=>{rt.activateAll();},
  instance_deactivate_all:(s,_o,notme)=>{rt.deactivateAll(R.t(notme)&&s instanceof GmInstance?s:undefined);},
  instance_deactivate_layer:(_s,_o,v)=>{rt.deactivateLayer(layers.nameOf(v));},
  event_user:(s,_o,n)=>rt.userEvent(s,num(n)),event_perform:(s,_o,t,n)=>perform(s,t,n),event_perform_object:(s,_o,object,t,n)=>{const e=eventName(t,n);if(e)resolveEvent(object,e)?.(s,rt);},alarm_set:(s,_o,n,v)=>{s.alarm[n]=R.alarm(v);},alarm_get:(s,_o,n)=>s.alarm[n],
  move_towards_point:(s,_o,x,y,v)=>moveTowardsPoint(s,num(x),num(y),num(v)),motion_set:(s,_o,d,v)=>s.setMotion(((num(d)%360)+360)%360,num(v)),motion_add:(s,_o,d,v)=>motionAdd(s,num(d),num(v)),
  object_get_name:(_s,_o,v)=>R.isDef(v)?v.name:names.objects[v]??'<undefined>',object_get_sprite:(_s,_o,v)=>(R.isDef(v)?v.sprite:R.objectAt(v)?.sprite)??-1,object_get_parent:(_s,_o,v)=>(R.isDef(v)?v:R.objectAt(v))?.parent??-100,object_exists:(_s,_o,v)=>R.isDef(v)||typeof v==='number'&&v>=0&&v<names.objects.length,
  object_is_ancestor:(_s,_o,a,b)=>{let d=(R.isDef(a)?a:R.objectAt(a))?.parent;const want=R.isDef(b)?b:R.objectAt(b);for(;d;d=d.parent)if(d===want)return true;return false;},
  asset_get_index:(_s,_o,name)=>{if(names.sprites.includes(name)||names.sounds.includes(name))return name;return scripts[name]??(names.objects.includes(name)?B.objectByName(name)??-1:-1);},asset_get_type:(_s,_o,name)=>names.sprites.includes(name)?1:names.sounds.includes(name)?2:names.objects.includes(name)?0:-1,
  // Sprites.
  sprite_exists:(_s,_o,v)=>!!spriteData(v),sprite_get_name:(_s,_o,v)=>R.sprite(v)??'<undefined>',sprite_get_width:(_s,_o,v)=>spriteData(v)?.width??0,sprite_get_height:(_s,_o,v)=>spriteData(v)?.height??0,sprite_get_number:(_s,_o,v)=>spriteData(v)?.frames??0,sprite_get_xoffset:(_s,_o,v)=>spriteData(v)?.originX??0,sprite_get_yoffset:(_s,_o,v)=>spriteData(v)?.originY??0,sprite_get_speed:(_s,_o,v)=>spriteData(v)?.playbackSpeed??1,
  sprite_set_bbox_mode:()=>{},
  sprite_get_bbox_left:(_s,_o,v)=>spriteData(v)?.left??0,sprite_get_bbox_right:(_s,_o,v)=>spriteData(v)?.right??0,sprite_get_bbox_top:(_s,_o,v)=>spriteData(v)?.top??0,sprite_get_bbox_bottom:(_s,_o,v)=>spriteData(v)?.bottom??0,
  sprite_set_offset:(_s,_o,v,x,y)=>{const n=R.sprite(v);if(n)rt.setSpriteOffset(n,num(x),num(y));},sprite_delete:(_s,_o,v)=>{const n=R.sprite(v);if(n)rt.deleteSprite(n);},sprite_prefetch:()=>0,
  // Data structures.
  ds_list_create:()=>list.add([]),ds_list_destroy:(_s,_o,l)=>list.free(l),ds_list_add:(_s,_o,l,...v)=>{list.get(l).push(...v);},ds_list_size:(_s,_o,l)=>list.get(l).length,ds_list_clear:(_s,_o,l)=>{list.get(l).length=0;},ds_list_empty:(_s,_o,l)=>list.get(l).length===0,
  ds_list_find_value:(_s,_o,l,i)=>{const n=Math.trunc(num(i));return n<0?undefined:list.get(l)[n];},ds_list_find_index:(_s,_o,l,v)=>list.get(l).findIndex(x=>R.eq(x,v)),ds_list_delete:(_s,_o,l,i)=>{const n=Math.trunc(num(i)),a=list.get(l);if(n>=0&&n<a.length)a.splice(n,1);},ds_list_insert:(_s,_o,l,i,v)=>{const a=list.get(l);if(i<=a.length)a.splice(i,0,v);},
  ds_list_set:(_s,_o,l,i,v)=>{R.put(list.get(l),v,i);},ds_list_replace:(_s,_o,l,i,v)=>{const a=list.get(l);if(i<a.length)a[i]=v;},ds_list_shuffle:(_s,_o,l)=>shuffle(list.get(l)),ds_list_sort:(_s,_o,l,up)=>{list.get(l).sort((a,b)=>R.t(up)?comparable(a,b):comparable(b,a));},ds_list_copy:(_s,_o,a,b)=>{const t=list.get(a);t.length=0;t.push(...list.get(b));},
  ds_map_create:()=>map.add(new Map()),ds_map_destroy:(_s,_o,v)=>map.free(v),ds_map_add:(_s,_o,v,k,x)=>{const t=map.get(v);if(t.has(k))return false;t.set(k,x);return true;},ds_map_set:(_s,_o,v,k,x)=>{map.get(v).set(k,x);},ds_map_set_post:(_s,_o,v,k,x)=>{const old=map.get(v).get(k);map.get(v).set(k,x);return old;},ds_map_replace:(_s,_o,v,k,x)=>{map.get(v).set(k,x);},ds_map_find_value:(_s,_o,v,k)=>map.has(v)?map.get(v).get(k):undefined,ds_map_exists:(_s,_o,v,k)=>map.get(v).has(k),ds_map_delete:(_s,_o,v,k)=>{map.get(v).delete(k);},ds_map_size:(_s,_o,v)=>map.get(v).size,
  ds_map_find_first:(_s,_o,v)=>map.get(v).keys().next().value,ds_map_find_next:(_s,_o,v,k)=>{const a=[...map.get(v).keys()];return a[a.indexOf(k)+1];},ds_map_clear:(_s,_o,v)=>map.get(v).clear(),
  ds_exists:(_s,_o,v,type)=>type===2?list.has(v):type===1?map.has(v):false,
  // Cameras and rooms: the battle has one view.
  camera_get_view_x:()=>rt.view.x,camera_get_view_y:()=>rt.view.y,camera_get_view_width:()=>rt.view.width,camera_get_view_height:()=>rt.view.height,camera_get_view_angle:()=>0,camera_get_view_target:()=>rt.viewTarget??-1,camera_get_view_border_x:()=>0,camera_get_view_border_y:()=>0,camera_get_view_speed_x:()=>-1,camera_get_view_speed_y:()=>-1,camera_get_active:()=>0,
  camera_set_view_pos:(_s,_o,_c,x,y)=>{rt.view.x=num(x);rt.view.y=num(y);},camera_set_view_size:()=>{},camera_set_view_border:(_s,_o,_c,x,y)=>{rt.viewBorder={x:num(x),y:num(y)};},camera_set_view_speed:()=>{},camera_set_view_angle:()=>{},camera_set_view_target:(s,o,_c,v)=>{const t=typeof v==='number'&&v<0?undefined:R.targets(v,s,o)[0];rt.viewTarget=t instanceof GmInstance?t.id:null;},
  view_get_camera:()=>0,view_get_visible:(_s,_o,n)=>n===0,view_get_xport:()=>0,view_get_yport:()=>0,view_get_wport:()=>rt.view.width,view_get_hport:()=>rt.view.height,view_get_surface_id:()=>-1,view_set_visible:()=>{},view_set_xport:()=>{},view_set_yport:()=>{},view_set_wport:()=>{},view_set_hport:()=>{},view_set_camera:()=>{},view_set_surface_id:()=>{},
  room_goto:(_s,_o,room)=>{rt.pendingRoom=typeof room==='number'?names.rooms?.[room]??String(room):String(room);},room_restart:()=>{rt.pendingRoom=rt.room.name;},room_exists:()=>true,room_get_name:(_s,_o,r)=>typeof r==='number'?names.rooms?.[r]??String(r):String(r),
  // Input: the host fills the runtime's key sets.
  keyboard_check:(_s,_o,k)=>rt.input.held.has(code(k)),keyboard_check_pressed:(_s,_o,k)=>rt.input.pressed.has(code(k)),keyboard_check_released:(_s,_o,k)=>rt.input.released.has(code(k)),keyboard_check_direct:(_s,_o,k)=>rt.input.held.has(code(k)),keyboard_clear:(_s,_o,k)=>{rt.input.pressed.delete(k);rt.input.held.delete(k);},
  mouse_check_button:()=>false,mouse_check_button_pressed:()=>false,mouse_wheel_up:()=>false,mouse_wheel_down:()=>false,
  gamepad_button_check:()=>false,gamepad_button_check_pressed:()=>false,gamepad_button_check_released:()=>false,gamepad_axis_value:()=>0,gamepad_get_device_count:()=>0,gamepad_is_connected:()=>false,gamepad_get_description:()=>'',gamepad_get_guid:()=>'none',gamepad_test_mapping:()=>{},gamepad_set_vibration:()=>{},
  switch_controller_support_show:()=>0,switch_controller_support_get_selected_id:()=>0,
  // Save files and saved lists belong to the overworld's code paths; reaching one from a battle is a fault.
  ...Object.fromEntries(['file_text_open_read','file_text_open_write','file_text_read_real','file_text_read_string','file_text_readln','file_text_close','ds_list_read','ds_list_write'].map(n=>[n,()=>{throw Error(`${n} is not available in a battle`);}])),
  // Files, system and diagnostics have no counterpart in a browser battle.
  show_debug_message:()=>{},show_debug_message_concat:()=>{},show_message:()=>{},show_question:()=>false,get_string:(_s,_o,_m,def)=>R.text(def??''),game_end:()=>{},file_exists:()=>false,ini_open:()=>{},ini_open_from_string:()=>{},ini_close:()=>'',ini_read_real:(_s,_o,_a,_b,v)=>v,ini_read_string:(_s,_o,_a,_b,v)=>v,ini_write_real:()=>{},ini_write_string:()=>{},os_get_info:()=>-1,os_get_language:()=>'en',os_get_region:()=>'US',os_is_paused:()=>false,
  hide_border:()=>{},set_border:()=>{},show_border:()=>{},gc_collect:()=>{},event_number:()=>0,
  current_time:()=>rt.frame*1000/30,get_timer:()=>rt.frame*1e6/30,date_current_datetime:()=>Date.now()/DAY+25569,
  path_add:()=>rt.paths.add(),path_delete:(_s,_o,p)=>rt.paths.delete(p),path_exists:(_s,_o,p)=>rt.paths.exists(p),path_set_kind:(_s,_o,p,k)=>rt.paths.setKind(p,k),path_set_precision:(_s,_o,p,k)=>rt.paths.setPrecision(p,k),path_set_closed:(_s,_o,p,c)=>rt.paths.setClosed(p,R.t(c)),path_add_point:(_s,_o,p,x,y,v)=>rt.paths.addPoint(p,x,y,v),path_clear_points:(_s,_o,p)=>rt.paths.clearPoints(p),path_get_point_x:(_s,_o,p,i)=>rt.paths.getPointX(p,num(i)),path_get_point_y:(_s,_o,p,i)=>rt.paths.getPointY(p,num(i)),path_start:(s,_o,p,v,e,a)=>rt.paths.start(s,p,v,e,R.t(a)),path_end:s=>rt.paths.end(s),path_get_x:(_s,_o,p,t)=>rt.paths.getX(p,t),path_get_y:(_s,_o,p,t)=>rt.paths.getY(p,t),
  draw_path:(_s,_o,p,x,y,abs)=>{const pts=rt.paths.getNodes(num(p));if(pts.length<2)return;const ox=R.t(abs)?0:num(x)-pts[0].x,oy=R.t(abs)?0:num(y)-pts[0].y;for(let k=1;k<pts.length;k++)rt.drawLine(pts[k-1].x+ox,pts[k-1].y+oy,pts[k].x+ox,pts[k].y+oy);},
  mp_grid_create:(_s,_o,left,top,h,v,cw,ch)=>grids.add({left:num(left),top:num(top),h:Math.max(1,Math.trunc(num(h))),v:Math.max(1,Math.trunc(num(v))),cw:num(cw),ch:num(ch),cells:new Uint8Array(Math.max(1,Math.trunc(num(h)))*Math.max(1,Math.trunc(num(v))))}),
  mp_grid_destroy:(_s,_o,id)=>{grids.free(num(id));},
  mp_grid_add_cell:(_s,_o,id,h,v)=>{const g=grids.get(id),x=Math.trunc(num(h)),y=Math.trunc(num(v));if(x>=0&&y>=0&&x<g.h&&y<g.v)g.cells[y*g.h+x]=1;},
  mp_grid_clear_cell:(_s,_o,id,h,v)=>{const g=grids.get(id),x=Math.trunc(num(h)),y=Math.trunc(num(v));if(x>=0&&y>=0&&x<g.h&&y<g.v)g.cells[y*g.h+x]=0;},
  mp_grid_path:(_s,_o,id,p,x0,y0,x1,y1,diag)=>findGridPath(grids.get(id),num(p),num(x0),num(y0),num(x1),num(y1),R.t(diag)),
  mp_grid_draw:()=>{},
  ...Object.fromEntries(['vertex_create_buffer','vertex_begin','vertex_position','vertex_normal','vertex_colour','vertex_end','vertex_submit','vertex_delete_buffer','ds_grid_destroy','ds_queue_destroy','ds_stack_destroy','ds_priority_destroy','buffer_create','buffer_write','buffer_get_size','buffer_save_async','buffer_async_group_begin','buffer_async_group_option','buffer_async_group_end','json_encode','game_restart','room_goto_next','room_goto_previous'].map(n=>[n,()=>{throw Error(`${n} is not available in a battle`);}])),
  window_get_fullscreen:()=>false,audio_group_set_gain:()=>{},
  vertex_format_begin:()=>{},vertex_format_add_colour:()=>{},vertex_format_add_position:()=>{},vertex_format_add_normal:()=>{},vertex_format_end:()=>0,
  animcurve_get_channel:(_s,_o,curve,name)=>{const c=curves[num(curve)]?.channels[name];if(!c)throw Error(`Animation curve ${String(curve)} has no channel ${String(name)}`);return c;},animcurve_channel_evaluate:(_s,_o,c,at)=>evaluateCurve(c.points,c.type,num(at)),
  // Colours.
  make_color_rgb:(_s,_o,r,g,b)=>(r&255)|((g&255)<<8)|((b&255)<<16),make_colour_rgb:(_s,_o,r,g,b)=>(r&255)|((g&255)<<8)|((b&255)<<16),make_color_hsv:(_s,_o,h,s,v)=>makeColorHsv(num(h),num(s),num(v)),make_colour_hsv:(_s,_o,h,s,v)=>makeColorHsv(num(h),num(s),num(v)),merge_color:(_s,_o,a,b,t)=>mergeColor(num(a),num(b),num(t)),merge_colour:(_s,_o,a,b,t)=>mergeColor(num(a),num(b),num(t)),
  color_get_red:(_s,_o,c)=>c&255,color_get_green:(_s,_o,c)=>(c>>8)&255,color_get_blue:(_s,_o,c)=>(c>>16)&255,
  colour_get_red:(_s,_o,c)=>c&255,colour_get_green:(_s,_o,c)=>(c>>8)&255,colour_get_blue:(_s,_o,c)=>(c>>16)&255,
 };
 /** ds_list_shuffle / array_shuffle: swaps random pairs, as the runner does. */
 function shuffle(a:Value[]){for(let i=a.length-1;i>0;i--){const j=rnd.irandom(i);[a[i],a[j]]=[a[j],a[i]];}}
 const B:Engine={
  ...calls,...createDrawing(rt,R),...createSound(rt,R,names),...layers.calls,enterRoom:layers.enterRoom,
  get_event_type:()=>8,get_event_number:()=>0,
  get_room:()=>rt.room.name,set_room:(v:Value)=>{rt.pendingRoom=typeof v==='number'?names.rooms?.[v]??String(v):String(v);},get_room_width:()=>rt.room.width,get_room_height:()=>rt.room.height,get_room_speed:()=>30,set_room_speed:()=>{},get_view_current:()=>0,
  at_view_camera:()=>0,at_view_xview:()=>rt.view.x,at_view_yview:()=>rt.view.y,at_view_wview:()=>rt.view.width,at_view_hview:()=>rt.view.height,at_view_visible:(n:number)=>n===0,at_view_wport:()=>rt.view.width,at_view_hport:()=>rt.view.height,
  get_view_camera:()=>0,get_view_xview:()=>rt.view.x,get_view_yview:()=>rt.view.y,get_view_wview:()=>rt.view.width,get_view_hview:()=>rt.view.height,get_view_wport:()=>rt.view.width,get_view_hport:()=>rt.view.height,
  setAt_view_xview:(v:number)=>{rt.view.x=v;},setAt_view_yview:(v:number)=>{rt.view.y=v;},
  get_application_surface:()=>-1,get_current_time:()=>rt.frame*1000/30,get_delta_time:()=>1e6/30,get_fps:()=>30,get_fps_real:()=>30,get_mouse_x:()=>0,get_mouse_y:()=>0,get_os_type:()=>0,get_working_directory:()=>'',get_instance_count:()=>rt.instances.filter(i=>i.live).length,get_keyboard_key:()=>0,get_debug_mode:()=>false,get_GM_version:()=>'1',get_view_enabled:()=>true,
  get_current_year:()=>new Date().getFullYear(),get_current_month:()=>new Date().getMonth()+1,get_current_day:()=>new Date().getDate(),get_current_hour:()=>new Date().getHours(),get_current_minute:()=>new Date().getMinutes(),get_current_second:()=>new Date().getSeconds(),get_current_weekday:()=>new Date().getDay(),
  objectByName:(_name:string):GmObjectDef|undefined=>undefined,
  /** An engine function used as a value (scr_script_delayed(instance_destroy, ...)). */
  fn:(name:string)=>{const f=B[name];if(typeof f!=='function')throw Error(`${name} is not an engine function`);return f;},
 };
 R.acc=(kind,o,...k)=>{switch(kind){case '|':return calls.ds_list_find_value(0,0,o,k[0]);case '?':return calls.ds_map_find_value(0,0,o,k[0]);case '$':return o[field(k[0])];}throw Error('Unsupported accessor '+kind);};
 R.setAcc=(kind,o,v,...k)=>{switch(kind){case '|':calls.ds_list_set(0,0,o,k[0],v);return v;case '?':map.get(o).set(k[0],v);return v;case '$':o[field(k[0])]=v;return v;}throw Error('Unsupported accessor '+kind);};
 return B;
}
