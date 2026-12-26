/** The renderer for chapters that run on their own code: the shared canvas plus what that code draws directly, the
 * game's shaders, fogged regions, and the blend states it uses to cut holes in surfaces. */
import {CanvasGraphics,css,frameAt} from './canvas';
import {ShaderStage,stageShader,type StageQuad} from './shader-stage';
import {TowerStage} from './tower-stage';

type Texel=readonly [number,number,number,number];
type Uniforms=Readonly<Record<string,readonly number[]>>;
type Paint=(t:Texel,v:Texel)=>Texel;
const clamp01=(n:number)=>n<0?0:n>1?1:n;
const uniform=(u:Uniforms,name:string,fallback:readonly number[])=>u[name]??fallback;
const tint=(t:Texel,v:Texel):Texel=>[t[0]*v[0],t[1]*v[1],t[2]*v[2],t[3]*v[3]];
/** The game's colour-only shaders, per texel: texture and vertex colour in, colour out (all 0 to 1). */
const COLOR_SHADERS:Readonly<Record<string,(u:Uniforms)=>Paint>>={
 // Only blue loses its saturation: Pink's scenes turn yellow-rose.
 sh_saturation:u=>{const position=uniform(u,'Position',[0])[0];return (t,v)=>{const max=Math.max(t[0],t[1],t[2]),min=Math.min(t[0],t[1],t[2]),sat=max?1-min/max:0,b=sat?Math.min(max,Math.max(0,max-(max-t[2])/sat*(sat+position))):t[2];return tint([t[0],t[1],b,t[3]],v);};},
 shd_invert:()=>(t,v)=>{const c=tint(t,v);return [1-c[0],1-c[1],1-c[2],c[3]];},
 shd_forcecolour:u=>{const [r,g,b]=uniform(u,'forceColour',[1,1,1]);return (t,v)=>[r*t[3],g*t[3],b*t[3],t[3]*v[3]];},
 shd_shadowblend:u=>{const [r,g,b,a]=uniform(u,'shadowCol',[0,0,0,1]);return (t,v)=>[r,g,b,Math.min(a,t[3]*v[3])];},
 // The whiter, the more opaque.
 shd_brightness_to_alpha:()=>(t,v)=>[v[0],v[1],v[2],v[3]*t[3]*(t[0]+t[1]+t[2])/3],
 shd_overlay_blend:()=>(t,v)=>{const mix=(a:number,b:number)=>a<=.5?2*a*b:1-2*(1-a)*(1-b);return [mix(t[0],v[0]),mix(t[1],v[1]),mix(t[2],v[2]),t[3]*v[3]];},
 shd_grayscale_fade:u=>{const fade=uniform(u,'fade',[0])[0];return (t,v)=>{const c=tint(t,v),grey=c[0]*.21+c[1]*.72+c[2]*.07;return [grey+(c[0]-grey)*fade,grey+(c[1]-grey)*fade,grey+(c[2]-grey)*fade,c[3]];};},
 // A depth layer: what lies below its level is cut away, the rest is solid.
 shd_depthmap:u=>{const top=uniform(u,'top',[1])[0],modifier=uniform(u,'modifier',[1])[0];return (t,v)=>{const c=tint(t,v);return [c[0],c[1],c[2],c[3]*modifier<top||c[0]+c[1]+c[2]===0?0:Math.min(1,Math.max(0,Math.ceil(c[3]-.01)))];};},
};
const SHADED_LIMIT=600;

export class SourceGraphics extends CanvasGraphics{
 private shaderName:string|null=null;private uniforms:Uniforms={};private textures:Readonly<Record<string,{sprite:string;frame:number}>>={};
 private writeColor=true;private shaded=new Map<string,string>();private shadedCount=0;
 private tower:TowerStage|null=null;private towerTarget:number|null=null;
 colorWrite(enabled:boolean){this.writeColor=enabled;}
 shader(name:string|null,uniforms:Uniforms,textures:Readonly<Record<string,{sprite:string;frame:number}>>={}){
  if(name!==this.shaderName)this.finishTower();
  this.shaderName=name;this.uniforms={...uniforms};this.textures={...textures};
 }
 private colorShader():Paint|null{
  if(!this.shaderName)return null;
  if(this.shaderName.startsWith('shd_palettemapper'))return this.paletteShader();
  return COLOR_SHADERS[this.shaderName]?.(this.uniforms)??null;
 }
 /** Exchanges a sprite's key colours (the palette's first column) for another column's. */
 private paletteShader():Paint|null{
  const palette=this.textures.iPalette;if(!palette)return null;
  const pixels=this.framePixelsOf(palette.sprite,palette.frame);if(!pixels)return null;
  const {data,width,height}=pixels,column=Math.floor(uniform(this.uniforms,'paletteIdx',[0])[0]),blend=uniform(this.uniforms,'iBlend',[1])[0],margin=2/255;
  const at=(x:number,y:number)=>{const i=(y*width+Math.min(width-1,Math.max(0,x)))*4;return [data[i]/255,data[i+1]/255,data[i+2]/255];};
  const rows=Array.from({length:height},(_,y)=>({key:at(0,y),dark:at(1,y),to:at(column,y)}));
  return (t,v)=>{
   if(t[3]<.01)return [0,0,0,0];
   const row=rows.find(r=>Math.abs(r.key[0]-t[0])<margin&&Math.abs(r.key[1]-t[1])<margin&&Math.abs(r.key[2]-t[2])<margin),to=row?.to??[t[0],t[1],t[2]],dark=row?.dark??[0,0,0];
   return tint([dark[0]+(to[0]-dark[0])*blend,dark[1]+(to[1]-dark[1])*blend,dark[2]+(to[2]-dark[2])*blend,t[3]],v);
  };
 }
 private stage:ShaderStage|null=null;private stagePictures=new Map<string,HTMLCanvasElement>();
 private staged(picture:HTMLCanvasElement,key:string|null,quad:StageQuad,blend:number,alpha:number){
  const target=this.targetSurface===null?this.screen.canvas:this.surfaces.get(this.targetSurface)!;
  if(this.stage&&(this.stage.canvas.width!==target.width||this.stage.canvas.height!==target.height))throw Error('Shaded drawing on another target size is not supported');
  this.stage??=new ShaderStage(target.width,target.height);
  const drawn=this.stage.draw(this.shaderName!,picture,key,quad,blend,clamp01(alpha),this.uniforms);
  this.plain(c=>{c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation=this.mode==='add'?'lighter':'source-over';c.drawImage(drawn,0,0);c.restore();});
 }
 /** A whole frame as a picture of its own. */
 private stagePicture(name:string,frame:number){
  const s=this.assets.sprite(name);if(!s?.frames.length)return null;
  const n=((Math.floor(frame)%s.frames.length)+s.frames.length)%s.frames.length,key=`${name}:${n}`;let canvas=this.stagePictures.get(key);
  if(!canvas){const pixels=this.framePixelsOf(name,n);if(!pixels)return null;canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;canvas.getContext('2d')!.putImageData(pixels,0,0);this.stagePictures.set(key,canvas);}
  return {sprite:s,canvas,key};
 }
 private stagedSprite(name:string,frame:number,x:number,y:number,xs:number,ys:number,angle:number,blend:number,alpha:number){
  const p=this.stagePicture(name,frame);if(!p||!(alpha>0))return;const {sprite:s}=p,rad=angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
  const at=(px:number,py:number)=>{const dx=(px-s.originX)*xs,dy=(py-s.originY)*ys;return [x-this.vx+dx*cos+dy*sin,y-this.vy-dx*sin+dy*cos];};
  this.staged(p.canvas,p.key,{corners:[...at(0,0),...at(s.width,0),...at(0,s.height),...at(s.width,s.height)],left:0,top:0,width:s.width,height:s.height},blend,alpha);
 }
 /** shd_ripple: a flattened ring that thins out as it grows. Its rectangle also recolours what it covers. */
 private ripple(x1:number,y1:number,x2:number,y2:number,color:number){
  const [cx=0,cy=0]=uniform(this.uniforms,'rippleCenter',[0,0]),[radius=0,most=1,thickness=0,ratio=1]=uniform(this.uniforms,'rippleRad',[0,1,0,1]),banding=uniform(this.uniforms,'rippleBanding',[0])[0],start=most/3;
  const fade=uniform(this.uniforms,'rippleFading',[0])[0]?clamp01(1-(radius-start)/(most-start)):1,inner=radius-thickness,flat=ratio||1;
  this.plain(c=>{
   c.save();c.setTransform(1,0,0,1,0,0);c.fillStyle=css(color);
   c.globalCompositeOperation='source-atop';c.fillRect(x1-this.vx,y1-this.vy,x2-x1,y2-y1);
   c.globalCompositeOperation='source-over';
   const ring=(from:number,to:number,alpha:number)=>{if(to<=0||to<=from||alpha<=0)return;c.globalAlpha=clamp01(alpha*alpha);c.beginPath();c.ellipse(cx,cy,to,to/flat,0,0,Math.PI*2);if(from>0)c.ellipse(cx,cy,from,from/flat,0,0,Math.PI*2,true);c.fill();};
   if(banding===0)for(const [n,alpha] of [.6,.8,1].entries())ring(inner+thickness*n/3,Math.min(radius,inner+thickness*(n+1)/3),alpha*fade);
   else if(banding===1)for(let n=0;n<4;n++){const from=Math.max(0,inner)+(radius-Math.max(0,inner))*n/4,to=Math.max(0,inner)+(radius-Math.max(0,inner))*(n+1)/4;ring(from,to,(from+to)/2/radius*fade);}
   else ring(inner,radius,fade);
   c.restore();
  });
 }
 private framePixelsOf(name:string,frame:number):ImageData|null{
  const s=this.assets.sprite(name),f=s&&frameAt(s,frame);if(!s||!f)return null;
  const canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;const c=canvas.getContext('2d',{willReadFrequently:true})!;
  c.drawImage(this.pages[f.page],f.sx,f.sy,f.sw,f.sh,f.tx,f.ty,f.tw||f.sw,f.th||f.sh);return c.getImageData(0,0,s.width,s.height);
 }
 /** The frame as the active shader paints it, as its own sprite (kept while the same uniforms repeat). */
 private shadedSprite(name:string,frame:number,blend:number):string|null{
  const paint=this.colorShader();if(!paint)return null;
  const s=this.assets.sprite(name);if(!s?.frames.length)return null;
  const n=((Math.floor(frame)%s.frames.length)+s.frames.length)%s.frames.length,key=[this.shaderName,Object.values(this.uniforms).join(';'),this.textures.iPalette?.sprite??'',name,n,blend].join('|');
  const known=this.shaded.get(key);if(known)return known;
  const image=this.framePixelsOf(name,n);if(!image)return null;
  const d=image.data,v:Texel=[(blend&255)/255,((blend>>8)&255)/255,((blend>>16)&255)/255,1];
  for(let i=0;i<d.length;i+=4){
   if(d[i+3]===0)continue;
   const c=paint([d[i]/255,d[i+1]/255,d[i+2]/255,d[i+3]/255],v);for(let k=0;k<4;k++)d[i+k]=Math.round(clamp01(c[k])*255);
  }
  if(this.shaded.size>=SHADED_LIMIT){const [oldest,sprite]=this.shaded.entries().next().value!;this.shaded.delete(oldest);this.spriteDelete(sprite);}
  const canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;canvas.getContext('2d')!.putImageData(image,0,0);
  const made=`__shaded${this.shadedCount++}`,page=this.pages.length;this.pages.push(canvas);this.generatedPages.set(made,page);
  this.generated.set(made,{originX:s.originX,originY:s.originY,width:s.width,height:s.height,nineSlice:s.nineSlice,frames:[{page,sx:0,sy:0,sw:s.width,sh:s.height,tx:0,ty:0,tw:s.width,th:s.height}]});
  this.shaded.set(key,made);return made;
 }
 override rect(x1:number,y1:number,x2:number,y2:number,color:number,alpha:number,outline:boolean){
  if(this.shaderName==='shd_ripple')this.ripple(x1,y1,x2,y2,color);else super.rect(x1,y1,x2,y2,color,alpha,outline);
 }
 override sprite(name:string,frame:number,x:number,y:number,xs:number,ys:number,angle:number,blend:number,alpha:number){
  if(stageShader(this.shaderName)){this.stagedSprite(name,frame,x,y,xs,ys,angle,blend,alpha);return;}
  const s=this.shaderName?this.shadedSprite(name,frame,blend):null;if(s)super.sprite(s,0,x,y,xs,ys,angle,0xffffff,alpha);else super.sprite(name,frame,x,y,xs,ys,angle,blend,alpha);
 }
 override spritePart(name:string,frame:number,l:number,t:number,w:number,h:number,x:number,y:number,xs:number,ys:number,blend:number,alpha:number){
  const s=this.shaderName?this.shadedSprite(name,frame,blend):null;if(s)super.spritePart(s,0,l,t,w,h,x,y,xs,ys,0xffffff,alpha);else super.spritePart(name,frame,l,t,w,h,x,y,xs,ys,blend,alpha);
 }
 override spriteTiled(name:string,x:number,y:number,xs:number,ys:number,blend:number,alpha:number,frame=0){
  const s=this.shaderName?this.shadedSprite(name,frame,blend):null;if(s)super.spriteTiled(s,x,y,xs,ys,0xffffff,alpha,0);else super.spriteTiled(name,x,y,xs,ys,blend,alpha,frame);
 }
 /** Draws a fogged copy of a picture region: its alpha, one colour. */
 private fogged(source:CanvasImageSource,sx:number,sy:number,w:number,h:number,color:number){
  const canvas=this.triCanvas??(this.triCanvas=document.createElement('canvas')),cw=Math.ceil(w),ch=Math.ceil(h);
  if(canvas.width<cw)canvas.width=cw;if(canvas.height<ch)canvas.height=ch;
  const c=this.triCtx??(this.triCtx=canvas.getContext('2d')!);
  c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='copy';c.imageSmoothingEnabled=false;c.drawImage(source,sx,sy,w,h,0,0,w,h);
  c.globalCompositeOperation='source-in';c.fillStyle=css(color);c.fillRect(0,0,canvas.width,canvas.height);c.restore();return canvas;
 }
 /** Runs plain canvas drawing on the current target, keeping a surface's raw pixels in step. */
 private plain(draw:(c:CanvasRenderingContext2D)=>void){
  const id=this.targetSurface;if(id===null){draw(this.screen);return;}
  this.flushSurface(id);const c=this.surfaces.get(id)!.getContext('2d')!;c.save();draw(c);c.restore();this.touched(id);
 }
 private touched(id:number){this.surfacePixels.delete(id);this.dirtySurfaces.delete(id);this.gpuOpaque.delete(id);this.surfacePeriod.delete(id);this.clearedZero.delete(id);}
 private region(source:CanvasImageSource,sx:number,sy:number,w:number,h:number,x:number,y:number,xs:number,ys:number,color:number,alpha:number){
  const picture=this.fogged(source,sx,sy,w,h,color);
  this.plain(c=>{c.save();c.globalAlpha=clamp01(alpha);c.globalCompositeOperation=this.mode==='add'?'lighter':'source-over';c.imageSmoothingEnabled=false;c.translate(x-this.vx,y-this.vy);c.scale(xs,ys);c.drawImage(picture,0,0,w,h,0,0,w,h);c.restore();});
 }
 override spritePartFog(name:string,frame:number,l:number,t:number,w:number,h:number,x:number,y:number,xs:number,ys:number,color:number,alpha:number){
  const s=this.assets.sprite(name),f=s&&frameAt(s,frame);if(!s||!f)return;
  const left=Math.max(l,f.tx),top=Math.max(t,f.ty),right=Math.min(l+w,f.tx+(f.tw||f.sw)),bottom=Math.min(t+h,f.ty+(f.th||f.sh));if(right<=left||bottom<=top)return;
  this.region(this.pages[f.page],f.sx+left-f.tx,f.sy+top-f.ty,right-left,bottom-top,x+(left-l)*xs,y+(top-t)*ys,xs,ys,color,alpha);
 }
 surfacePartFog(id:number,l:number,t:number,w:number,h:number,x:number,y:number,xs:number,ys:number,color:number,alpha:number){
  const surface=this.surfaces.get(id);if(!surface)throw Error('Missing surface');this.flushSurface(id);this.region(surface,l,t,w,h,x,y,xs,ys,color,alpha);
 }
 override surfacePart(id:number,left:number,top:number,width:number,height:number,x:number,y:number,xscale:number,yscale:number,blend:number,alpha:number){
  if(stageShader(this.shaderName)){
   this.flushSurface(id);const px=x-this.vx,py=y-this.vy,qx=px+width*xscale,qy=py+height*yscale;
   this.staged(this.surfaces.get(id)!,null,{corners:[px,py,qx,py,px,qy,qx,qy],left,top,width,height},blend,alpha);return;
  }
  if(this.shaderName!=='shd_tower'||this.targetSurface===null){super.surfacePart(id,left,top,width,height,x,y,xscale,yscale,blend,alpha);return;}
  const strip=this.surfaces.get(id),target=this.surfaces.get(this.targetSurface);if(!strip||!target)throw Error('Missing surface');
  this.tower??=new TowerStage();if(this.towerTarget===null){this.towerTarget=this.targetSurface;this.tower.begin(target.width,target.height);}
  this.flushSurface(id);this.tower.layer(id,strip,{left,top,width,height,x,y,xscale,yscale},blend,alpha,this.uniforms);
 }
 private finishTower(){
  const id=this.towerTarget;if(id===null)return;this.towerTarget=null;const surface=this.surfaces.get(id);if(!surface)return;
  this.flushSurface(id);const c=surface.getContext('2d')!;c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.drawImage(this.tower!.canvas,0,0);c.restore();this.touched(id);
 }
 override surfaceTarget(id:number|null){if(this.towerTarget!==null&&id!==this.towerTarget)this.finishTower();if(id!==null)this.tower?.forget(id);super.surfaceTarget(id);}
 override surfaceFree(id:number){this.tower?.forget(id);if(this.towerTarget===id)this.towerTarget=null;super.surfaceFree(id);}
 /** Blend states that cut and fill holes in a surface have exact canvas counterparts. */
 protected override paint(draw:()=>void,bounds:()=>{left:number;top:number;right:number;bottom:number}|null,key:string,args:unknown[]){
  if(this.targetSurface===null){super.paint(draw,bounds,key,args);return;}
  const out=!this.writeColor&&this.mode==='subtract',copy=this.mode==='copy',cover=this.mode==='dest-alpha-cover';
  // Ordinary drawing goes straight to the surface's canvas: reading it back for every shape cost whole frames
  // (Pink's lanes draw some fifty a frame).
  if((this.mode==='normal'||this.mode==='add')&&this.writeColor){this.plain(c=>{c.globalCompositeOperation=this.mode==='add'?'lighter':'source-over';draw();});return;}
  if(!out&&!copy&&!cover){super.paint(draw,bounds,key,args);return;}
  this.plain(c=>{
   if(copy){
    const area=bounds();
    if(key.startsWith('sprite')&&area)c.clearRect(Math.round(area.left+1),Math.round(area.top+1),Math.round(area.right-area.left-2),Math.round(area.bottom-area.top-2));
    else{c.globalCompositeOperation='destination-out';this.solid(key,args);}
   }
   c.globalCompositeOperation=out?'destination-out':cover?'destination-over':'source-over';draw();
  });
 }
 /** The same shape, fully opaque. */
 private solid(key:string,args:unknown[]){
  const at:Record<string,number>={rect:5,circle:4,triangle:7,ellipse:5},i=at[key];if(i===undefined)return;
  const a=[...args];a[i]=1;(CanvasGraphics.prototype as unknown as Record<string,(...x:unknown[])=>void>)[key].apply(this,a);
 }
}
