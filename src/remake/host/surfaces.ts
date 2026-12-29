import type {GmRuntime} from '../gm/runtime';
/** Source-created surfaces and their captured sprites. Headless runs retain the
 * same resource geometry; canvas runs also execute every drawing operation. */
export function installSourceSurfaces(rt:GmRuntime){
 const surfaces=new Map<number,{width:number;height:number}>(),drawn=new Set<number>();let next=1;
 /** A surface made before the renderer was attached (in a Create event) reaches it on first use. */
 const sync=(id:number|null)=>{if(id===null||!rt.gfx||drawn.has(id))return;const s=surfaces.get(id);if(s){drawn.add(id);rt.gfx.surfaceCreate?.(id,s.width,s.height);}};
 const size=(v:number)=>{if(!Number.isFinite(v)||v<1||v>4096)throw Error('Invalid source surface size');return Math.ceil(v);};
 rt.sourceSurfaces={
  create:(width,height)=>{const id=next++,w=size(width),h=size(height);surfaces.set(id,{width:w,height:h});sync(id);return id;},
  target:id=>{sync(id);if(id!==null&&!surfaces.has(id))throw Error('Missing source surface');if(rt.gfx&&!rt.gfx.surfaceTarget)throw Error('Renderer lacks source surfaces');rt.gfx?.surfaceTarget?.(id);},
  clear:(color,alpha)=>rt.gfx?.surfaceClear?.(color,alpha),
  capture:(id,left,top,width,height,originX,originY)=>{
   sync(id);
   if(!surfaces.has(id))throw Error('Missing source sprite surface');
   const w=size(width),h=size(height),name=rt.newSprite(w,h,originX,originY);
   rt.gfx?.surfaceSprite?.(id,name,left,top,w,h,originX,originY);return name;
  },
  free:id=>{surfaces.delete(id);if(drawn.delete(id))rt.gfx?.surfaceFree?.(id);},
  exists:id=>surfaces.has(id),
  resize:(id,width,height)=>{sync(id);const s=surfaces.get(id);if(!s)throw Error('Missing source surface');s.width=size(width);s.height=size(height);if(rt.gfx&&!rt.gfx.surfaceResize)throw Error('Renderer cannot resize surfaces');rt.gfx?.surfaceResize?.(id,s.width,s.height);},
  draw:(id,x,y,alpha=1,blend=0xffffff)=>{sync(id);if(!surfaces.has(id))throw Error('Missing source surface');if(rt.gfx&&!rt.gfx.surfaceDraw)throw Error('Renderer cannot draw surfaces');rt.gfx?.surfaceDraw?.(id,x,y,alpha,blend);},
  copy:(id,x,y,source)=>{sync(id);sync(source);if(!surfaces.has(id)||(source!==null&&!surfaces.has(source)))throw Error('Missing source surface');if(rt.gfx&&!rt.gfx.surfaceCopy)throw Error('Renderer cannot copy surfaces');rt.gfx?.surfaceCopy?.(id,x,y,source);},
  copyPart:(id,x,y,source,xs,ys,ws,hs)=>{sync(id);sync(source);if(!surfaces.has(id)||(source!==null&&!surfaces.has(source)))throw Error('Missing source surface');if(rt.gfx&&!rt.gfx.surfaceCopyPart)throw Error('Renderer cannot copy surface regions');rt.gfx?.surfaceCopyPart?.(id,x,y,source,xs,ys,ws,hs);},
  part:(id,left,top,width,height,x,y,xscale,yscale,blend,alpha)=>{sync(id);if(!surfaces.has(id))throw Error('Missing source surface');if(rt.gfx&&!rt.gfx.surfacePart)throw Error('Renderer cannot draw surface regions');rt.gfx?.surfacePart?.(id,left,top,width,height,x,y,xscale,yscale,blend,alpha);},
  addRows:(id,offsets,blend,alpha)=>{if(!surfaces.has(id))throw Error('Missing source surface');return rt.gfx?.surfaceAddRows?.(id,offsets,blend,alpha)??false;},
  deleteSprite:name=>rt.deleteSprite(name),
 };
}
