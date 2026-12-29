/** Installs a compiled chapter (tools/compile-chapter.mjs) on a runtime: its objects, scripts and starting globals. */
import {GmInstance,resolveEvent,type GmEvent,type GmObjectDef,type GmRuntime} from '../gm/runtime';
import {createEngine,type Curve,type Engine} from './engine';
import type {TileLayer,TileSet} from './layers';
import {createLanguage,type Fn,type Language,type Value} from './language';

type Row=readonly [index:number,name:string,parent:string|0,sprite:string|0,mask:string|0,depth:number,visible:0|1,persistent?:0|1];
type Code=(self:Value,other:Value)=>void;
/** A placed instance: object, position, layer depth, scale, rotation, blend, frame, animation speed, room variables and layer name. */
type Placed=readonly [object:GmObjectDef,x:number,y:number,depth:number,xscale:number,yscale:number,angle:number,blend:number,frame:number,speed:number,variables?:Code,layer?:string];
interface Room{width:number;height:number;tiles:readonly TileLayer[];instances:readonly Placed[]}
export interface PathAsset{name:string;kind:number;closed:boolean;precision:number;points:readonly (readonly number[])[]}
export interface ChapterCode{
 chapter:number;objects:readonly Row[];engine:readonly string[];tilesets?:Readonly<Record<string,TileSet>>;curves?:readonly Curve[];paths?:readonly PathAsset[];cutScripts:readonly string[];overrides:readonly string[];
 spriteNames:readonly string[];soundNames:readonly string[];shaderNames:readonly string[];objectNames:readonly string[];roomNames?:readonly string[];
 install(R:Language,G:Record<string,Value>,S:Record<string,Fn>,O:Record<string,GmObjectDef>,B:Engine):{initial:Code[];rooms?:Record<string,Room>;objects:Record<string,{events:Record<string,Code>;collisions:Record<string,Code>}>};
}
export interface SourceChapter{
 readonly chapter:number;readonly objects:Readonly<Record<string,GmObjectDef>>;readonly R:Language;
 /** Runs one of the chapter's scripts on an instance or a plain scope. */
 script(name:string,self:Value,...args:Value[]):Value;
 hasScript(name:string):boolean;
 resetDrawing():void;
 /** room_goto to a room the battle goes on in; false when the chapter's code does not contain it. */
 enterRoom(name:string):boolean;
}
const FONTS:Readonly<Record<string,string>>={main:'fnt_main',mainbig:'fnt_mainbig',tinynoelle:'fnt_tinynoelle',dotumche:'fnt_dotumche',comicsans:'fnt_comicsans',small:'fnt_small','8bit':'fnt_8bit','8bit_mixed':'fnt_8bit'};
type Replacement=(rt:GmRuntime,R:Language)=>Fn;
/** Scripts the host answers: localisation lookups (the code's own text is English), debug and platform checks. */
const REPLACED:Readonly<Record<string,Replacement>>={
 object_get_depth:(_rt,R)=>(_s,_o,v)=>(R.isDef(v)?v:R.objectAt(v))?.depth??0,
 scr_84_get_lang_string:()=>(_s,_o,key)=>{throw Error('Localised text is not available: '+key);},
 scr_84_get_sprite:()=>(_s,_o,v)=>v,scr_84_get_sound:()=>(_s,_o,v)=>v,scr_84_get_font:()=>(_s,_o,v)=>{const f=FONTS[v];if(!f)throw Error('Unknown font '+v);return f;},
 is_english:()=>()=>true,scr_debug:()=>()=>false,scr_debug_print:()=>()=>undefined,shader_replace_simple_sync:()=>()=>undefined,scr_is_switch_os:()=>()=>false,scr_load_audio:()=>()=>undefined,scr_prefetch_textures:()=>()=>undefined,
 draw_sprite_pos_fixed:(rt,R)=>(s,_o,v,f,...p)=>{const n=R.sprite(v),[x1,y1,x2,y2,x3,y3,x4,y4,al]=p.map(R.num);if(n&&al>0)rt.drawSpritePos(n,R.num(f)<0?s.imageIndex:R.num(f),x1,y1,x2,y2,x3,y3,x4,y4,al);},
 draw_sprite_pos_fixed_col:(rt,R)=>(s,_o,v,f,...p)=>{const n=R.sprite(v),[x1,y1,x2,y2,x3,y3,x4,y4,_c,al]=p.map(R.num);if(n&&al>0)rt.drawSpritePos(n,R.num(f)<0?s.imageIndex:R.num(f),x1,y1,x2,y2,x3,y3,x4,y4,al);},
};

export function installChapter(rt:GmRuntime,code:ChapterCode):SourceChapter{
 if(code.paths?.length)code.paths.forEach((p,i)=>rt.paths.register(i,p));
 const objects:Record<string,GmObjectDef>={},scripts:Record<string,Fn>={};
 for(const [index,name,,sprite,mask,depth,visible,pers] of code.objects)objects[name]={name,index,sprite:sprite||undefined,mask:mask||undefined,depth,visible:!!visible,persistent:!!pers};
 for(const [,name,parent] of code.objects)if(parent)objects[name].parent=objects[parent];
 const names={sprites:code.spriteNames,sounds:code.soundNames,objects:code.objectNames,rooms:code.roomNames},R=createLanguage(rt,objects,names),B=createEngine(rt,R,names,scripts,code.tilesets,code.curves);
 B.objectByName=(name:string)=>objects[name];
 const missing=code.engine.filter(n=>typeof B[n]!=='function');
 if(missing.length)throw Error(`Engine functions not implemented: ${missing.join(', ')}`);
 for(const n of code.overrides){const make=REPLACED[n];if(!make)throw Error(`Script ${n} has no host replacement`);scripts[n]=R.script(n,make(rt,R));}
 for(const n of code.cutScripts)scripts[n]=R.script(n,()=>{throw Error(`Script ${n} is outside the battle code`);});
 const built=code.install(R,rt.globals,scripts,objects,B);
 const raw=(def:GmObjectDef|undefined,event:string):Code|undefined=>{for(let d=def;d;d=d.parent){const c=built.objects[d.name],h=event.startsWith('collision:')?c?.collisions[event.slice(10)]:c?.events[event];if(h)return h;}return undefined;};
 R.inherited=(self,other,[name,event])=>{raw(objects[name].parent,event)?.(self,other);};
 for(const def of Object.values(objects)){
  const own=built.objects[def.name];
  if(!own){def.events={create:()=>{throw Error(`${def.name} is outside the battle code`);}};continue;}
  def.events={};for(const [event,h] of Object.entries(own.events))def.events[event as GmEvent]=s=>h(s,s);
  def.collisions=Object.entries(own.collisions).map(([target,h])=>({target:objects[target],run:(s:GmInstance,o:GmInstance)=>h(s,o)}));
 }
 rt.globals.__shaderNames=code.shaderNames;
 const scope={} as Value;for(const f of built.initial)f(scope,scope);
 const enterRoom=(name:string)=>{
  const room=built.rooms?.[name];if(!room)return false;
  rt.changeRoom({name,width:room.width,height:room.height},i=>R.t(i.persistent),room.instances.map(([object,x,y,depth,xscale,yscale,angle,blend,frame,speed,variables,layer])=>({object,x,y,place:i=>{
   i.depth=depth;i.imageXscale=xscale;i.imageYscale=yscale;i.imageAngle=angle;i.imageBlend=blend;i.imageIndex=frame;i.imageSpeed=speed;if(layer)rt.setLayer(i,layer);variables?.(i,i);
  }})),()=>B.enterRoom(room.tiles));
  return true;
 };
 return {chapter:code.chapter,objects,R,hasScript:name=>name in scripts,script:(name,self,...args)=>{const f=scripts[name];if(!f)throw Error(`Script ${name} is not part of this chapter's code`);return f(self,self,...args);},resetDrawing:()=>B.resetDrawing(),enterRoom};
}
