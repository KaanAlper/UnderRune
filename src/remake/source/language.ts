/** GML's own semantics for compiled chapter code (tools/compile-chapter.mjs): instance references, arrays, structs,
 * methods, comparisons and conversions. Instances are passed around by id, as in the game; objects as their
 * definitions; sprites, sounds, fonts and rooms by name (numbers are accepted and looked up in the chapter's order). */
import {GmInstance,type GmObjectDef,type GmRuntime} from '../gm/runtime';
import {bankersRound} from '../gm/math';
import {bbox} from '../gm/collision';

export type Value=any;
export type Fn=((self:Value,other:Value,...args:Value[])=>Value)&{bound?:Value;ctor?:boolean;owner?:string;script?:string};
export interface Names{sprites:readonly string[];sounds:readonly string[];objects:readonly string[];rooms?:readonly string[]}
const FIELDS:Readonly<Record<string,string>>={sprite_index:'sprite',mask_index:'mask',object_index:'object',image_index:'imageIndex',image_speed:'imageSpeed',image_xscale:'imageXscale',image_yscale:'imageYscale',image_angle:'imageAngle',image_alpha:'imageAlpha',image_blend:'imageBlend',gravity_direction:'gravityDirection'};
const RESERVED=new Set(['sprite','mask','object','imageIndex','imageSpeed','imageXscale','imageYscale','imageAngle','imageAlpha','imageBlend','gravityDirection','frameCount','outsideRoom','layerEntry','live','move','setMotion','componentsFromSpeed','speedFromComponents','constructor','toString','valueOf','hasOwnProperty','isPrototypeOf','__proto__','propertyIsEnumerable','toLocaleString']);
/** The runtime field for a GML variable name; keep in step with tools/gml-compiler/codegen.mjs. */
export const field=(name:string)=>FIELDS[name]??(RESERVED.has(name)?'gml_'+name:name);
const DERIVED=new Set(['image_number','sprite_width','sprite_height','sprite_xoffset','sprite_yoffset','bbox_left','bbox_right','bbox_top','bbox_bottom','layer','sprite_index','mask_index','path_index','in_sequence']);
/** Engine object numbers stay below instance ids. */
const FIRST_INSTANCE=100000;
class Thrown extends Error{constructor(readonly value:Value){super(typeof value==='string'?value:String(value?.message??value));}}

export function createLanguage(rt:GmRuntime,objects:Record<string,GmObjectDef>,names:Names){
 const defs=new Set<Value>(Object.values(objects)),numbers=new Map<string,number>();
 const statics=new Map<string,Value>();
 names.sprites.forEach((n,i)=>numbers.set(n,i));names.sounds.forEach((n,i)=>numbers.set(n,i));
 const isDef=(v:Value):v is GmObjectDef=>typeof v==='object'&&v!==null&&defs.has(v);
 const objectAt=(n:number):GmObjectDef|undefined=>objects[names.objects[n]];
 const R={
  field,isDef,objectAt,
  /** Boolean conversion: numbers above a half are true. */
  t(v:Value):boolean{
   if(typeof v==='boolean')return v;if(typeof v==='number')return v>.5;
   if(v===undefined||v===null)return false;if(typeof v==='string'){const n=Number(v);return v==='true'||n>.5;}
   return true;
  },
  nil:(v:Value)=>v===undefined||v===null,
  eq(a:Value,b:Value):boolean{
   if(a===b)return true;
   const x=typeof a,y=typeof b;
   if(x==='boolean')return R.eq(a?1:0,b);if(y==='boolean')return R.eq(a,b?1:0);
   if(x==='number'&&y==='number')return Math.abs((a as number)-(b as number))<=1e-5;
   if(x==='string'&&y==='number')return numbers.get(a)===b;if(x==='number'&&y==='string')return numbers.get(b)===a;
   if(a instanceof GmInstance)return R.eq(a.id,b);if(b instanceof GmInstance)return R.eq(a,b.id);
   if(isDef(a)&&y==='number')return a.index===b;if(isDef(b)&&x==='number')return b.index===a;
   return false;
  },
  ne:(a:Value,b:Value)=>!R.eq(a,b),
  num(v:Value):number{if(typeof v==='number')return v;if(typeof v==='boolean')return v?1:0;if(v instanceof GmInstance)return v.id;if(isDef(v))return v.index;if(typeof v==='string')return numbers.get(v)??Number(v);return NaN;},
  lt:(a:Value,b:Value)=>R.num(a)-R.num(b)<-1e-5,
  gt:(a:Value,b:Value)=>R.num(a)-R.num(b)>1e-5,
  le:(a:Value,b:Value)=>R.num(a)-R.num(b)<=1e-5,
  ge:(a:Value,b:Value)=>R.num(a)-R.num(b)>=-1e-5,
  /** "+" also moves through consecutive assets (spr_a + 1): text never adds to a number in GML. */
  add(a:Value,b:Value):Value{
   if(typeof a==='number'&&typeof b==='number')return a+b;
   if(typeof a==='string'&&typeof b==='string')return a+b;
   if(typeof a==='string'&&typeof b!=='string'||typeof b==='string'&&typeof a!=='string'){
    const asset=typeof a==='string'?a:b,step=R.num(typeof a==='string'?b:a),at=numbers.get(asset);
    if(at===undefined)throw Error(`Cannot add ${String(step)} to the text "${String(asset).slice(0,40)}"`);
    return (names.sprites[at]===asset?names.sprites:names.sounds)[at+step];
   }
   return R.num(a)+R.num(b);
  },
  times:(v:Value)=>{const n=bankersRound(R.num(v));return Number.isFinite(n)?n:0;},
  /** The value `self` or `other` has as an expression: an instance's id, or the struct itself. */
  ref:(v:Value)=>v instanceof GmInstance?v.id:v,
  /** What a dot goes through: an instance (by id or its object's first one) or a struct. */
  i(v:Value,self?:Value,other?:Value):Value{
   if(typeof v==='number'){
    if(v>=FIRST_INSTANCE){const inst=rt.instanceById(v);if(inst)return inst;throw Error(`Instance ${v} does not exist`);}
    if(v===-1)return self;if(v===-2)return other;
    const def=v>=0?objectAt(v):undefined;if(def)v=def;else throw Error(`Instance ${v} does not exist`);
   }
   if(isDef(v)){const inst=rt.first(v);if(!inst)throw Error(`No instance of ${v.name} exists`);return inst;}
   if(v===undefined||v===null||typeof v!=='object'&&typeof v!=='function')throw Error(`${String(v)} is not an instance or struct`);
   return v;
  },
  targets(v:Value,self?:Value,other?:Value):Value[]{
   if(isDef(v))return rt.withInstances(v);
   if(typeof v==='number'){
    if(v===-4)return [];if(v===-3)return rt.instances.filter(i=>i.live);if(v===-1)return [self];if(v===-2)return [other];
    if(v>=FIRST_INSTANCE){const inst=rt.byId(v);return inst?[inst]:[];}
    const def=objectAt(v);return def?rt.withInstances(def):[];
   }
   if(v instanceof GmInstance)return v.live?[v]:[];
   if(v===undefined||v===null||typeof v!=='object')return [];
   return [v];
  },
  w:(v:Value,self:Value,other:Value)=>R.targets(v,self,other),
  on:(t:Value)=>!(t instanceof GmInstance)||t.live,
  sprite(v:Value):string|null{if(typeof v==='string')return v;if(typeof v==='number'&&v>=0)return names.sprites[v]??null;return null;},
  sound(v:Value):string{return typeof v==='number'&&names.sounds[v]!==undefined&&v<FIRST_INSTANCE?names.sounds[v]:v;},
  get(s:Value,name:string):Value{
   if(!(s instanceof GmInstance))return s[field(name)];
   const data=()=>s.sprite?rt.bank.get(s.sprite):undefined;
   switch(name){
    case 'sprite_index':return s.sprite??-1;case 'mask_index':return s.mask??-1;case 'layer':return 0;
    case 'path_index':return 'path_index' in s?s.path_index:-1;case 'in_sequence':return false;
    case 'image_number':return data()?.frames??0;
    case 'sprite_width':return rt.spriteWidth(s);case 'sprite_height':return rt.spriteHeight(s);
    case 'sprite_xoffset':return (data()?.originX??0)*s.imageXscale;case 'sprite_yoffset':return (data()?.originY??0)*s.imageYscale;
   }
   // The runtime's boxes end one past their last pixel; in compatibility mode, which these games use, GML reads the
   // last pixel itself (their floors draw their front at bbox_bottom + 1).
   const b=bbox(rt.bank,s),last=rt.bank.collisionCompat?1:0;if(!b)return name==='bbox_left'||name==='bbox_right'?s.x:s.y;
   return name==='bbox_left'?b.left:name==='bbox_right'?b.right-last:name==='bbox_top'?b.top:b.bottom-last;
  },
  set(s:Value,name:string,v:Value):Value{
   if(s instanceof GmInstance&&(name==='sprite_index'||name==='mask_index'))s[field(name)]=R.sprite(v);else s[field(name)]=v;
   return v;
  },
  /** base.name = value: through an object, every instance of it is set. */
  assign(base:Value,name:string,v:Value,self:Value,other:Value):Value{
   if(isDef(base)||typeof base==='number'&&base>=0&&base<FIRST_INSTANCE){const list=R.targets(base,self,other);if(!list.length)R.i(base,self,other);for(const t of list)R.set(t,name,v);return v;}
   return R.set(R.i(base,self,other),name,v);
  },
  at(a:Value,i:Value):Value{
   if(!Array.isArray(a)){if(a===undefined)throw Error('Array read from a variable that was never set');return R.num(i)===0?a:undefined;}
   const n=Math.trunc(R.num(i));
   if(GmInstance.strict&&(n<0||n>=a.length))throw Error(`Array index ${n} out of range (${a.length})`);
   return a[n];
  },
  /** a[k1][k2]=v on a value, creating the arrays GML creates; returns the root array. */
  put(root:Value,v:Value,...keys:Value[]):Value{
   if(!Array.isArray(root))root=root===undefined||root===null||typeof root!=='object'?[]:root;
   let a=root;
   for(let k=0;k<keys.length;k++){
    const n=Math.trunc(R.num(keys[k]));if(n<0||n>5e6||Number.isNaN(n))throw Error(`Invalid array index ${String(keys[k])}`);
    for(let i=a.length;i<n;i++)a[i]=0;
    if(k===keys.length-1)a[n]=v;else{if(!Array.isArray(a[n]))a[n]=[];a=a[n];}
   }
   return root;
  },
  putIn(owner:Value,name:string,v:Value,...keys:Value[]):Value{
   // Alarms are whole numbers: 19.9999996 counts down as 20 (the tolerance GML compares with), 2.5 as 2.
   if(name==='alarm'&&owner instanceof GmInstance){owner.alarm[Math.trunc(R.num(keys[0]))]=R.alarm(v);return v;}
   const old=name in owner?owner[name]:undefined,root=R.put(old,v,...keys);if(root!==old)owner[name]=root;return v;
  },
  alarm:(v:Value)=>Math.trunc(R.num(v)+(R.num(v)>0?1e-5:0)),
  struct(init:(t:Value)=>void):Value{const t=rt.createStruct({} as Value);init(t);return t;},
  statics(owner:string):Value{let v=statics.get(owner);if(!v)statics.set(owner,v={});return v;},
  script(name:string,fn:Fn,ctor=false):Fn{fn.owner=name;fn.script=name;fn.ctor=ctor;return fn;},
  method(self:Value,fn:Fn,ctor=false):Fn{const m:Fn=(s,o,...a)=>fn(s,o,...a);m.bound=self;m.ctor=ctor;m.owner=fn.owner;return m;},
  /** Calls a function value: a method runs on what it was bound to, a script on the caller. */
  call(f:Value,self:Value,...args:Value[]):Value{
   if(typeof f!=='function')throw Error(`Call of ${String(f)}, which is not a function`);
   const b=(f as Fn).bound;return b===undefined?f(self,self,...args):f(b,self,...args);
  },
  callOn(base:Value,name:string,self:Value,...args:Value[]):Value{
   const f=base[name];if(typeof f!=='function')throw Error(`${name} is not a method`);
   return f((f as Fn).bound??base,self,...args);
  },
  create(f:Fn,self:Value,args:Value[]):Value{
   if(typeof f!=='function')throw Error('new of something that is not a constructor');
   const t=rt.createStruct(Object.create(R.statics(f.owner??'')) as Value);f(t,self,...args);return t;
  },
  superNew(self:Value,other:Value,parent:Fn,args:Value[]):void{parent(self,other,...args);},
  /** event_inherited: the nearest parent's handler for the running event. */
  inherited:(_self:Value,_other:Value,_at:readonly [string,string]):void=>{throw Error('Events are not installed');},
  thrown:(v:Value)=>new Thrown(v),
  /** Only the code's own exceptions are caught by its handlers; faults of the port surface. */
  rethrow(e:unknown){if(!(e instanceof Thrown))throw e;},
  caught:(e:unknown)=>(e as Thrown).value,
  /** String conversion: whole numbers plain, others with two decimals. */
  text(v:Value):string{
   if(typeof v==='string')return v;if(typeof v==='boolean')return v?'1':'0';if(v===undefined)return 'undefined';
   if(typeof v==='number')return Number.isInteger(v)?String(v):Number.isFinite(v)?v.toFixed(2):String(v);
   if(isDef(v))return String(v.index);if(Array.isArray(v))return `[ ${v.map(R.text).join(',')} ]`;return '{ }';
  },
  acc:(_kind:string,_o:Value,..._keys:Value[]):Value=>{throw Error('Accessors are not installed');},
  setAcc:(_kind:string,_o:Value,_v:Value,..._keys:Value[]):Value=>{throw Error('Accessors are not installed');},
 };
 return R;
}
export type Language=ReturnType<typeof createLanguage>;
export {DERIVED};
