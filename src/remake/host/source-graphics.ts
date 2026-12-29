/** The renderer for chapters that run on their own code: the shared canvas plus what that code draws directly, the
 * game's shaders, fogged regions, and the blend states it uses to cut holes in surfaces. */
import {CanvasGraphics,css,frameAt} from './canvas';
import {ShaderStage,stageShader,type StageQuad} from './shader-stage';
import {TowerStage} from './tower-stage';

type Uniforms=Readonly<Record<string,readonly number[]>>;
type PaintBytes=(src:Uint8ClampedArray,dst:Uint8ClampedArray,vr:number,vg:number,vb:number)=>void;
const clamp01=(n:number)=>n<0?0:n>1?1:n;
const uniform=(u:Uniforms,name:string,fallback:readonly number[])=>u[name]??fallback;
const ALPHA_INDEX:Readonly<Record<string,number>>={sprite:8,spriteFog:8,spritePart:11,spritePos:10,spriteTiled:6,rect:5,line:5,lineColor:6,circle:4,triangle:7,triangleColor:9};
/** The game's colour-only shaders, writing directly into RGBA8 buffers without per-pixel allocations. */
const COLOR_SHADERS:Readonly<Record<string,(u:Uniforms)=>PaintBytes>>={
 // Only blue loses its saturation: Pink's scenes turn yellow-rose.
 sh_saturation:u=>{
  const position=uniform(u,'Position',[0])[0];
  return (src,dst,vr,vg,vb)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    const r=src[i]/255,g=src[i+1]/255,b0=src[i+2]/255,max=r>g?(r>b0?r:b0):(g>b0?g:b0),min=r<g?(r<b0?r:b0):(g<b0?g:b0),sat=max?1-min/max:0;
    const b=sat?Math.min(max,Math.max(0,max-(max-b0)/sat*(sat+position))):b0;
    dst[i]=Math.round(clamp01(r*vr)*255);dst[i+1]=Math.round(clamp01(g*vg)*255);dst[i+2]=Math.round(clamp01(b*vb)*255);dst[i+3]=a;
   }
  };
 },
 shd_invert:()=>(src,dst,vr,vg,vb)=>{
  for(let i=0;i<src.length;i+=4){
   const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
   dst[i]=Math.round(clamp01(1-(src[i]/255)*vr)*255);dst[i+1]=Math.round(clamp01(1-(src[i+1]/255)*vg)*255);dst[i+2]=Math.round(clamp01(1-(src[i+2]/255)*vb)*255);dst[i+3]=a;
  }
 },
 shd_forcecolour:u=>{
  const [r,g,b]=uniform(u,'forceColour',[1,1,1]);
  return (src,dst)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    const af=a/255;dst[i]=Math.round(clamp01(r*af)*255);dst[i+1]=Math.round(clamp01(g*af)*255);dst[i+2]=Math.round(clamp01(b*af)*255);dst[i+3]=a;
   }
  };
 },
 shd_shadowblend:u=>{
  const [r,g,b,sa]=uniform(u,'shadowCol',[0,0,0,1]),rb=Math.round(clamp01(r)*255),gb=Math.round(clamp01(g)*255),bb=Math.round(clamp01(b)*255),ab=Math.round(clamp01(sa)*255);
  return (src,dst)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    dst[i]=rb;dst[i+1]=gb;dst[i+2]=bb;dst[i+3]=a<ab?a:ab;
   }
  };
 },
 // The whiter, the more opaque.
 shd_brightness_to_alpha:()=>(src,dst,vr,vg,vb)=>{
  const rb=Math.round(clamp01(vr)*255),gb=Math.round(clamp01(vg)*255),bb=Math.round(clamp01(vb)*255);
  for(let i=0;i<src.length;i+=4){
   const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
   dst[i]=rb;dst[i+1]=gb;dst[i+2]=bb;dst[i+3]=Math.round(clamp01((a/255)*((src[i]+src[i+1]+src[i+2])/765))*255);
  }
 },
 shd_overlay_blend:()=>(src,dst,vr,vg,vb)=>{
  const mix=(a:number,b:number)=>a<=.5?2*a*b:1-2*(1-a)*(1-b);
  for(let i=0;i<src.length;i+=4){
   const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
   dst[i]=Math.round(clamp01(mix(src[i]/255,vr))*255);dst[i+1]=Math.round(clamp01(mix(src[i+1]/255,vg))*255);dst[i+2]=Math.round(clamp01(mix(src[i+2]/255,vb))*255);dst[i+3]=a;
  }
 },
 shd_grayscale_fade:u=>{
  const fade=uniform(u,'fade',[0])[0];
  return (src,dst,vr,vg,vb)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    const r=(src[i]/255)*vr,g=(src[i+1]/255)*vg,b=(src[i+2]/255)*vb,grey=r*.21+g*.72+b*.07;
    dst[i]=Math.round(clamp01(grey+(r-grey)*fade)*255);dst[i+1]=Math.round(clamp01(grey+(g-grey)*fade)*255);dst[i+2]=Math.round(clamp01(grey+(b-grey)*fade)*255);dst[i+3]=a;
   }
  };
 },
 // A depth layer: what lies below its level is cut away, the rest is solid.
 shd_depthmap:u=>{
  const top=uniform(u,'top',[1])[0],modifier=uniform(u,'modifier',[1])[0];
  return (src,dst,vr,vg,vb)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a===0){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    const r=(src[i]/255)*vr,g=(src[i+1]/255)*vg,b=(src[i+2]/255)*vb,af=a/255;
    dst[i]=Math.round(clamp01(r)*255);dst[i+1]=Math.round(clamp01(g)*255);dst[i+2]=Math.round(clamp01(b)*255);
    dst[i+3]=af*modifier<top||r+g+b===0?0:Math.round(clamp01(Math.ceil(af-.01))*255);
   }
  };
 },
};
const SHADED_LIMIT=600,RAW_FRAME_LIMIT=512;

export class SourceGraphics extends CanvasGraphics{
 private shaderName:string|null=null;private uniforms:Uniforms={};private textures:Readonly<Record<string,{sprite:string;frame:number}>>={};
 private writeColor=true;private shaded=new Map<string,string>();private shadedCount=0;
 private rawFrames=new Map<string,ImageData>();
 private readCanvas:HTMLCanvasElement|null=null;private readCtx:CanvasRenderingContext2D|null=null;
 private surfaceFogCache=new Map<number,{key:string;canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D}>();
 private tower:TowerStage|null=null;private towerTarget:number|null=null;
 colorWrite(enabled:boolean){this.writeColor=enabled;}
 shader(name:string|null,uniforms:Uniforms,textures:Readonly<Record<string,{sprite:string;frame:number}>>={}){
  if(name!==this.shaderName)this.finishTower();
  this.shaderName=name;this.uniforms={...uniforms};this.textures={...textures};
 }
 /** Source battles draw offscreen surfaces through GPU-accelerated 2D canvas paths rather than per-pixel CPU readbacks. */
 override surfaceCreate(id:number,width:number,height:number){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  canvas.getContext('2d')!.imageSmoothingEnabled=false;
  this.surfaces.set(id,canvas);this.touched(id);
 }
 /** Direct GPU canvas clear avoids allocating and uploading an ImageData every frame per effect surface. */
 override surfaceClear(color:number,alpha:number){
  const id=this.targetSurface;
  if(id===null){super.surfaceClear(color,alpha);return;}
  const surface=this.surfaces.get(id);if(!surface)throw Error('Missing surface');
  const c=surface.getContext('2d')!;
  c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';
  c.clearRect(0,0,surface.width,surface.height);
  if(alpha>0){c.globalAlpha=clamp01(alpha);c.fillStyle=css(color);c.fillRect(0,0,surface.width,surface.height);}
  c.restore();this.touched(id);
 }
 private colorShader():PaintBytes|null{
  if(!this.shaderName)return null;
  if(this.shaderName.startsWith('shd_palettemapper')||this.shaderName==='shd_pal_swapper')return this.paletteShader();
  return COLOR_SHADERS[this.shaderName]?.(this.uniforms)??null;
 }
 /** Exchanges a sprite's key colours (the palette's first column) for another column's. */
 private paletteShader():PaintBytes|null{
  const retro=this.shaderName==='shd_pal_swapper';
  const palette=retro?this.textures.u_palTexture:this.textures.iPalette;if(!palette)return null;
  const pixels=this.framePixelsOf(palette.sprite,palette.frame);if(!pixels)return null;
  const {data,width,height}=pixels,column=Math.min(width-1,Math.max(0,Math.floor(uniform(this.uniforms,retro?'u_paletteId':'paletteIdx',[0])[0]))),blend=retro?1:uniform(this.uniforms,'iBlend',[1])[0];
  const kr=new Uint8Array(height),kg=new Uint8Array(height),kb=new Uint8Array(height);
  const tr=new Float32Array(height),tg=new Float32Array(height),tb=new Float32Array(height);
  for(let y=0;y<height;y++){
   const k0=(y*width)*4,d0=(y*width+Math.min(width-1,1))*4,t0=(y*width+column)*4;
   kr[y]=data[k0];kg[y]=data[k0+1];kb[y]=data[k0+2];
   tr[y]=(data[d0]+(data[t0]-data[d0])*blend)/255;
   tg[y]=(data[d0+1]+(data[t0+1]-data[d0+1])*blend)/255;
   tb[y]=(data[d0+2]+(data[t0+2]-data[d0+2])*blend)/255;
  }
  return (src,dst,vr,vg,vb)=>{
   for(let i=0;i<src.length;i+=4){
    const a=src[i+3];if(a<3){dst[i]=dst[i+1]=dst[i+2]=dst[i+3]=0;continue;}
    const r0=src[i],g0=src[i+1],b0=src[i+2];
    let hit=-1;
    for(let y=0;y<height;y++)if(Math.abs(kr[y]-r0)<2&&Math.abs(kg[y]-g0)<2&&Math.abs(kb[y]-b0)<2){hit=y;break;}
    if(hit>=0){dst[i]=Math.round(clamp01(tr[hit]*vr)*255);dst[i+1]=Math.round(clamp01(tg[hit]*vg)*255);dst[i+2]=Math.round(clamp01(tb[hit]*vb)*255);}
    else{dst[i]=Math.round(clamp01((r0/255)*vr)*255);dst[i+1]=Math.round(clamp01((g0/255)*vg)*255);dst[i+2]=Math.round(clamp01((b0/255)*vb)*255);}
    dst[i+3]=a;
   }
  };
 }
 private stage:ShaderStage|null=null;private stagePictures=new Map<string,HTMLCanvasElement>();
 private staged(picture:HTMLCanvasElement,key:string|null,quad:StageQuad,blend:number,alpha:number){
  const target=this.targetSurface===null?this.screen.canvas:this.surfaces.get(this.targetSurface)!;
  if(!this.stage)this.stage=new ShaderStage(target.width,target.height);
  else this.stage.resize(target.width,target.height);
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
  const s=this.assets.sprite(name);if(!s?.frames.length)return null;
  const n=((Math.floor(frame)%s.frames.length)+s.frames.length)%s.frames.length,f=s.frames[n];if(!f)return null;
  const cacheKey=name.startsWith('__')?null:`${name}:${n}`;
  if(cacheKey){const cached=this.rawFrames.get(cacheKey);if(cached)return cached;}
  const canvas=this.readCanvas??(this.readCanvas=document.createElement('canvas'));
  if(canvas.width<s.width)canvas.width=s.width;if(canvas.height<s.height)canvas.height=s.height;
  const c=this.readCtx??(this.readCtx=canvas.getContext('2d',{willReadFrequently:true})!);
  c.clearRect(0,0,s.width,s.height);
  c.drawImage(this.pages[f.page],f.sx,f.sy,f.sw,f.sh,f.tx,f.ty,f.tw||f.sw,f.th||f.sh);
  const image=c.getImageData(0,0,s.width,s.height);
  if(cacheKey){
   if(this.rawFrames.size>=RAW_FRAME_LIMIT)this.rawFrames.delete(this.rawFrames.keys().next().value!);
   this.rawFrames.set(cacheKey,image);
  }
  return image;
 }
 /** The frame as the active shader paints it, as its own sprite (kept while the same uniforms repeat). */
 private shadedSprite(name:string,frame:number,blend:number):string|null{
  const paint=this.colorShader();if(!paint)return null;
  const s=this.assets.sprite(name);if(!s?.frames.length)return null;
  const n=((Math.floor(frame)%s.frames.length)+s.frames.length)%s.frames.length,key=[this.shaderName,Object.values(this.uniforms).join(';'),this.textures.iPalette?.sprite??this.textures.u_palTexture?.sprite??'',name,n,blend].join('|');
  const known=this.shaded.get(key);if(known)return known;
  const source=this.framePixelsOf(name,n);if(!source)return null;
  const out=new ImageData(source.width,source.height);
  paint(source.data,out.data,(blend&255)/255,((blend>>8)&255)/255,((blend>>16)&255)/255);
  if(this.shaded.size>=SHADED_LIMIT){const [oldest,sprite]=this.shaded.entries().next().value!;this.shaded.delete(oldest);this.spriteDelete(sprite);}
  const canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;canvas.getContext('2d')!.putImageData(out,0,0);
  const made=`__shaded${this.shadedCount++}`,page=this.allocPage(canvas);this.generatedPages.set(made,page);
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
 /** Fast GPU solid/linear-gradient triangles on both screen and surfaces (avoids per-pixel CPU rasterization). */
 override triangleColor(x1:number,y1:number,x2:number,y2:number,x3:number,y3:number,c1:number,c2:number,c3:number,alpha:number){
  const a1=x1-this.vx,b1=y1-this.vy,a2=x2-this.vx,b2=y2-this.vy,a3=x3-this.vx,b3=y3-this.vy;
  if(!((a2-a1)*(b3-b1)-(a3-a1)*(b2-b1))||alpha<=0)return;
  const ctx=this.targetContext;
  if(c1===c2&&c2===c3){
   ctx.save();ctx.globalAlpha=clamp01(alpha);ctx.beginPath();ctx.moveTo(a1,b1);ctx.lineTo(a2,b2);ctx.lineTo(a3,b3);ctx.closePath();ctx.fillStyle=css(c1);ctx.fill();ctx.restore();return;
  }
  const grad=(ax:number,ay:number,bx:number,by:number,cx:number,cy:number,ca:number,cb:number)=>{
   const dx=cx-bx,dy=cy-by,len2=dx*dx+dy*dy;if(!(len2>0))return false;
   const t=((ax-bx)*dx+(ay-by)*dy)/len2,px=bx+t*dx,py=by+t*dy;if(px===ax&&py===ay)return false;
   ctx.save();ctx.globalAlpha=clamp01(alpha);const g=ctx.createLinearGradient(ax,ay,px,py);g.addColorStop(0,css(ca));g.addColorStop(1,css(cb));
   ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(cx,cy);ctx.closePath();ctx.fillStyle=g;ctx.fill();ctx.restore();return true;
  };
  if(c2===c3&&grad(a1,b1,a2,b2,a3,b3,c1,c2))return;
  if(c1===c3&&grad(a2,b2,a1,b1,a3,b3,c2,c1))return;
  if(c1===c2&&grad(a3,b3,a1,b1,a2,b2,c3,c1))return;
  super.triangleColor(x1,y1,x2,y2,x3,y3,c1,c2,c3,alpha);
 }
 /** Draws a fogged copy of a picture region: its alpha, one colour. */
 private fogged(source:CanvasImageSource,sx:number,sy:number,w:number,h:number,color:number){
  const canvas=this.triCanvas??(this.triCanvas=document.createElement('canvas')),cw=Math.ceil(w),ch=Math.ceil(h);
  if(canvas.width<cw)canvas.width=cw;if(canvas.height<ch)canvas.height=ch;
  const c=this.triCtx??(this.triCtx=canvas.getContext('2d')!);
  c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='copy';c.imageSmoothingEnabled=false;c.drawImage(source,sx,sy,w,h,0,0,w,h);
  c.globalCompositeOperation='source-in';c.fillStyle=css(color);c.fillRect(0,0,cw,ch);c.restore();return canvas;
 }
 /** Runs plain canvas drawing on the current target, keeping a surface's raw pixels in step. */
 private plain(draw:(c:CanvasRenderingContext2D)=>void){
  const id=this.targetSurface;if(id===null){draw(this.screen);return;}
  this.flushSurface(id);const c=this.surfaces.get(id)!.getContext('2d')!;c.save();draw(c);c.restore();this.touched(id);
 }
 private touched(id:number){
  this.surfacePixels.delete(id);this.dirtySurfaces.delete(id);this.gpuOpaque.delete(id);this.surfacePeriod.delete(id);this.clearedZero.delete(id);
  const fog=this.surfaceFogCache.get(id);if(fog)fog.key='';
 }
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
  const surface=this.surfaces.get(id);if(!surface)throw Error('Missing surface');this.flushSurface(id);
  const key=`${l},${t},${w},${h}:${color}`,cw=Math.ceil(w),ch=Math.ceil(h);
  let entry=this.surfaceFogCache.get(id);
  if(!entry){const canvas=document.createElement('canvas');entry={key:'',canvas,ctx:canvas.getContext('2d')!};this.surfaceFogCache.set(id,entry);}
  if(entry.key!==key){
   if(entry.canvas.width<cw)entry.canvas.width=cw;if(entry.canvas.height<ch)entry.canvas.height=ch;
   const fc=entry.ctx;fc.save();fc.setTransform(1,0,0,1,0,0);fc.globalAlpha=1;fc.imageSmoothingEnabled=false;
   fc.globalCompositeOperation='copy';fc.drawImage(surface,l,t,w,h,0,0,w,h);
   fc.globalCompositeOperation='source-in';fc.fillStyle=css(color);fc.fillRect(0,0,cw,ch);fc.restore();
   entry.key=key;
  }
  this.plain(c=>{c.save();c.globalAlpha=clamp01(alpha);c.globalCompositeOperation=this.mode==='add'?'lighter':'source-over';c.imageSmoothingEnabled=false;c.translate(x-this.vx,y-this.vy);c.scale(xs,ys);c.drawImage(entry!.canvas,0,0,w,h,0,0,w,h);c.restore();});
 }
 override surfacePart(id:number,left:number,top:number,width:number,height:number,x:number,y:number,xscale:number,yscale:number,blend:number,alpha:number){
  if(stageShader(this.shaderName)){
   this.flushSurface(id);const px=x-this.vx,py=y-this.vy,qx=px+width*xscale,qy=py+height*yscale;
   this.staged(this.surfaces.get(id)!,null,{corners:[px,py,qx,py,px,qy,qx,qy],left,top,width,height},blend,alpha);return;
  }
  if(this.shaderName==='shd_tower'&&this.targetSurface!==null){
   const strip=this.surfaces.get(id),target=this.surfaces.get(this.targetSurface);if(!strip||!target)throw Error('Missing surface');
   this.tower??=new TowerStage();
   if(this.towerTarget===null){
    this.towerTarget=this.targetSurface;
    // The tower strips are 360px tall drawn at 2x vertical pixel-doubling into 720px targets: shading at 1x height and
    // nearest-scaling 2x on composite halves fragment work with identical pixels.
    this.tower.begin(target.width,target.height,target.height===strip.height*2&&yscale===2&&y===0);
   }
   this.flushSurface(id);this.tower.layer(id,strip,{left,top,width,height,x,y,xscale,yscale},blend,alpha,this.uniforms);return;
  }
  // Surface-to-surface drawing on GPU: avoids CPU getImageData/sample/putImageData loops (lyrics, outlines, cutouts).
  if(this.targetSurface!==null&&(this.mode==='normal'||this.mode==='add'||this.mode==='subtract')&&(this.writeColor||this.mode==='subtract')){
   if(!(alpha>0)||width<=0||height<=0||!xscale||!yscale)return;
   const surface=this.surfaces.get(id);if(!surface)throw Error('Missing surface');
   this.flushSurface(id);
   let src:HTMLCanvasElement=surface,sx=left,sy=top;
   if((blend!==0xffffff&&this.mode!=='subtract')||id===this.targetSurface){
    const tw=Math.ceil(width),th=Math.ceil(height),canvas=this.triCanvas??(this.triCanvas=document.createElement('canvas'));
    if(canvas.width<tw)canvas.width=tw;if(canvas.height<th)canvas.height=th;
    const tc=this.triCtx??(this.triCtx=canvas.getContext('2d')!);
    tc.save();tc.setTransform(1,0,0,1,0,0);tc.globalAlpha=1;tc.imageSmoothingEnabled=false;
    tc.globalCompositeOperation='copy';tc.drawImage(surface,left,top,width,height,0,0,width,height);
    if(blend!==0xffffff&&this.mode!=='subtract'){
     tc.globalCompositeOperation='multiply';tc.fillStyle=css(blend);tc.fillRect(0,0,tw,th);
     tc.globalCompositeOperation='destination-in';tc.drawImage(surface,left,top,width,height,0,0,width,height);
    }
    tc.restore();src=canvas;sx=0;sy=0;
   }
   this.plain(c=>{
    c.save();c.globalAlpha=clamp01(alpha);c.imageSmoothingEnabled=false;
    c.globalCompositeOperation=this.mode==='add'?'lighter':this.mode==='subtract'?'destination-out':'source-over';
    c.translate(x,y);c.scale(xscale,yscale);c.drawImage(src,sx,sy,width,height,0,0,width,height);c.restore();
   });
   return;
  }
  super.surfacePart(id,left,top,width,height,x,y,xscale,yscale,blend,alpha);
 }
 private finishTower(){
  const id=this.towerTarget;if(id===null)return;this.towerTarget=null;const surface=this.surfaces.get(id);if(!surface)return;
  this.flushSurface(id);const c=surface.getContext('2d')!,tc=this.tower!.canvas;c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.imageSmoothingEnabled=false;c.drawImage(tc,0,0,tc.width,tc.height,0,0,surface.width,surface.height);c.restore();this.touched(id);
 }
 override surfaceTarget(id:number|null){if(this.towerTarget!==null&&id!==this.towerTarget)this.finishTower();if(id!==null)this.tower?.forget(id);super.surfaceTarget(id);}
 override surfaceResize(id:number,width:number,height:number){this.tower?.forget(id);const fog=this.surfaceFogCache.get(id);if(fog)fog.key='';super.surfaceResize(id,width,height);}
 override surfaceCopyPart(id:number,x:number,y:number,source:number|null,xs:number,ys:number,ws:number,hs:number){
  const target=this.surfaces.get(id);if(!target)throw Error('Missing surface');
  const src=source===null?this.screen.canvas:this.surfaces.get(source);if(!src)throw Error('Missing surface');
  if(source!==null)this.flushSurface(source);
  const w=Math.trunc(ws),h=Math.trunc(hs),dx=Math.trunc(x),dy=Math.trunc(y),sx=Math.trunc(xs),sy=Math.trunc(ys);
  if(w<=0||h<=0)return;
  let from:HTMLCanvasElement=src,fx=sx,fy=sy;
  if(source===id){
   const tmp=this.triCanvas??(this.triCanvas=document.createElement('canvas'));
   if(tmp.width<w)tmp.width=w;if(tmp.height<h)tmp.height=h;
   const tc=this.triCtx??(this.triCtx=tmp.getContext('2d')!);
   tc.save();tc.setTransform(1,0,0,1,0,0);tc.globalAlpha=1;tc.imageSmoothingEnabled=false;
   tc.clearRect(0,0,w,h);tc.globalCompositeOperation='source-over';tc.drawImage(src,sx,sy,w,h,0,0,w,h);tc.restore();
   from=tmp;fx=0;fy=0;
  }
  const c=target.getContext('2d')!;c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.imageSmoothingEnabled=false;
  c.clearRect(dx,dy,w,h);c.globalCompositeOperation='source-over';c.drawImage(from,fx,fy,w,h,dx,dy,w,h);
  c.restore();this.touched(id);
 }
 override surfaceFree(id:number){this.tower?.forget(id);if(this.towerTarget===id)this.towerTarget=null;const fog=this.surfaceFogCache.get(id);if(fog){fog.canvas.width=fog.canvas.height=0;this.surfaceFogCache.delete(id);}super.surfaceFree(id);}
 /** Blend states that cut and fill holes in a surface have exact canvas counterparts. */
 protected override paint(draw:()=>void,bounds:()=>{left:number;top:number;right:number;bottom:number}|null,key:string,args:unknown[]){
  if(this.targetSurface===null){
   if(this.mode==='subtract'){
    const ai=ALPHA_INDEX[key];if(ai!==undefined&&!((args[ai] as number)>0))return;
    if(key==='rect'&&!args[6]){
     const a=args as number[],c=this.screen,inv=(~(a[4]|0))&0xffffff;
     c.save();c.globalCompositeOperation='multiply';c.globalAlpha=1;c.fillStyle=css(inv);
     const l=Math.min(a[0],a[2])-this.vx,t=Math.min(a[1],a[3])-this.vy;
     c.fillRect(l,t,Math.abs(a[2]-a[0])+1,Math.abs(a[3]-a[1])+1);c.restore();return;
    }
   }
   super.paint(draw,bounds,key,args);return;
  }
  const out=this.mode==='subtract',copy=this.mode==='copy',cover=this.mode==='dest-alpha-cover';
  // Ordinary drawing and subtractive cutouts go straight to the surface's canvas without CPU readbacks.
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
