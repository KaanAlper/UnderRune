/** GameMaker's draw functions for compiled chapter code, on the runtime's graphics interface. */
import type {GmRuntime} from '../gm/runtime';
import type {BlendMode} from '../gm/graphics';
import type {Language,Value} from './language';

type Vertex={x:number;y:number;color:number;alpha:number};
/** Blend factor pairs (source, destination) the chapter uses, as the renderer's modes. */
const FACTORS:Readonly<Record<string,BlendMode>>={'5,6':'normal','5,2':'add','7,8':'dest-alpha-inverse','8,7':'dest-alpha-cover','3,6':'normal',
 // Tiles onto a cleared surface, and the ripples, whose renderer gives them their own colour and coverage.
 '2,6':'normal','2,1':'normal'};
const MODES:Readonly<Record<number,BlendMode>>={0:'normal',1:'add',2:'add',3:'subtract'};

export function createDrawing(rt:GmRuntime,R:Language):Record<string,Value>{
 const d=rt.drawState,num=R.num,t=R.t;
 let fog:number|null=null,blendMode=0,writeRgb=true,vertices:Vertex[]=[],primitive=0;
 const sizes=new Map<number,{width:number;height:number}>();
 const surfaces=()=>{if(!rt.sourceSurfaces)throw Error('Surfaces are not installed');return rt.sourceSurfaces;};
 const data=(v:Value)=>{const n=R.sprite(v);return n?rt.bank.get(n):undefined;};
 const sprite=(v:Value,frame:Value,x:Value,y:Value,xs:Value=1,ys:Value=1,angle:Value=0,blend:Value=0xffffff,alpha:Value=1)=>{
  const n=R.sprite(v);if(!n)return;const a=num(alpha);if(!(a>0)&&blendMode>=0)return;
  if(fog!==null)rt.drawSpriteFog(n,num(frame),num(x),num(y),num(xs),num(ys),num(angle),fog,Math.min(1,a));
  else rt.drawSprite(n,num(frame),num(x),num(y),num(xs),num(ys),num(angle),num(blend),Math.min(1,a));
 };
 /** -1 as a frame means the caller's own. */
 const own=(s:Value,frame:Value)=>num(frame)<0?s.imageIndex:frame;
 const part=(v:Value,frame:Value,l:Value,tp:Value,w:Value,h:Value,x:Value,y:Value,xs:Value=1,ys:Value=1,blend:Value=0xffffff,alpha:Value=1)=>{
  const n=R.sprite(v);if(!n||!(num(alpha)>0)||num(w)<=0||num(h)<=0)return;
  if(fog!==null&&rt.gfx){if(!rt.gfx.spritePartFog)throw Error('Renderer cannot fog a sprite part');rt.gfx.spritePartFog(n,num(frame),num(l),num(tp),num(w),num(h),num(x),num(y),num(xs),num(ys),fog,num(alpha));}
  else rt.drawSpritePart(n,num(frame),num(l),num(tp),num(w),num(h),num(x),num(y),num(xs),num(ys),num(blend),num(alpha));
 };
 const withScreen=(run:(name:string)=>void)=>{const name=rt.spriteFromScreen();try{run(name);}finally{rt.deleteSprite(name);}};
 const size=(id:Value)=>num(id)===-1?{width:rt.view.width,height:rt.view.height}:sizes.get(num(id))??{width:0,height:0};
 const surfacePart=(id:Value,l:Value,tp:Value,w:Value,h:Value,x:Value,y:Value,xs:Value=1,ys:Value=1,blend:Value=0xffffff,alpha:Value=1)=>{
  if(!(num(alpha)>0)||num(w)<=0||num(h)<=0)return;
  if(num(id)===-1){withScreen(n=>rt.drawSpritePart(n,0,num(l),num(tp),num(w),num(h),num(x),num(y),num(xs),num(ys),num(blend),num(alpha)));return;}
  if(!surfaces().exists(num(id)))return;
  if(fog!==null){if(rt.gfx&&!rt.gfx.surfacePartFog)throw Error('Renderer cannot fog a surface');rt.gfx?.surfacePartFog?.(num(id),num(l),num(tp),num(w),num(h),num(x),num(y),num(xs),num(ys),fog,num(alpha));return;}
  surfaces().part(num(id),num(l),num(tp),num(w),num(h),num(x),num(y),num(xs),num(ys),num(blend),num(alpha));
 };
 const surfaceExt=(id:Value,x:Value,y:Value,xs:Value,ys:Value,angle:Value,blend:Value,alpha:Value)=>{
  const {width,height}=size(id);
  if(!num(angle)){surfacePart(id,0,0,width,height,x,y,xs,ys,blend,alpha);return;}
  if(num(id)===-1){withScreen(n=>rt.drawSprite(n,0,num(x),num(y),num(xs),num(ys),num(angle),num(blend),num(alpha)));return;}
  if(!surfaces().exists(num(id)))return;
  const n=surfaces().capture(num(id),0,0,width,height,0,0);rt.drawSprite(n,0,num(x),num(y),num(xs),num(ys),num(angle),num(blend),num(alpha));surfaces().deleteSprite(n);
 };
 const string=(v:Value)=>R.text(v);
 /** draw_text_ext: breaks lines at spaces once they pass the width, with its own line spacing. */
 const wrap=(text:string,width:number)=>width<0?text.split('\n'):text.split('\n').flatMap(line=>{
  const out:string[]=[];let current='';
  for(const word of line.split(' ')){const next=current===''?word:current+' '+word;if(current!==''&&rt.stringWidth(next)>width){out.push(current);current=word;}else current=next;}
  out.push(current);return out;
 });
 const textExt=(x:number,y:number,text:string,sep:number,width:number,xs:number,ys:number,angle:number)=>{
  const lines=wrap(text,width);if(sep<0&&lines.length===text.split('\n').length){rt.drawText(x,y,text,xs,ys,angle);return;}
  const step=sep<0?rt.stringHeight('M'):sep,align=d.valign,rad=angle*Math.PI/180;
  const top=align===1?-lines.length*step/2:align===2?-lines.length*step:0;
  d.valign=0;lines.forEach((line,i)=>{const oy=(top+i*step)*ys;rt.drawText(x+Math.sin(rad)*oy,y+Math.cos(rad)*oy,line,xs,ys,angle);});d.valign=align;
 };
 const colored=(c:Value,alpha:Value,run:()=>void)=>{const keep={color:d.color,alpha:d.alpha};d.color=num(c);d.alpha=num(alpha);try{run();}finally{d.color=keep.color;d.alpha=keep.alpha;}};
 const rectangle=(x1:Value,y1:Value,x2:Value,y2:Value,outline:Value)=>{
  if(!writeRgb&&!t(outline)&&!targets.length){rt.drawAlphaMaskRect(num(x1),num(y1),num(x2),num(y2),d.alpha);return;}
  if(d.alpha>0||blendMode<0)rt.drawRect(num(x1),num(y1),num(x2),num(y2),t(outline));
 };
 const gradient=(x1:number,y1:number,x2:number,y2:number,c1:number,c2:number,c3:number,c4:number,outline:Value)=>{
  if(c1===c2&&c2===c3&&c3===c4||t(outline)){colored(c1,d.alpha,()=>rectangle(x1,y1,x2,y2,outline));return;}
  const r=x2+1,b=y2+1;rt.drawTriangleColor(x1,y1,r,y1,r,b,c1,c2,c3);rt.drawTriangleColor(x1,y1,r,b,x1,b,c1,c3,c4);
 };
 const flush=()=>{
  const v=vertices;vertices=[];if(!rt.gfx)return;
  const tri=(a:Vertex,b:Vertex,c:Vertex)=>{const alpha=(a.alpha+b.alpha+c.alpha)/3;if(alpha>0){if(!rt.gfx!.triangleColor)throw Error('Renderer lacks coloured triangles');rt.gfx!.triangleColor(a.x,a.y,b.x,b.y,c.x,c.y,a.color,b.color,c.color,alpha);}};
  if(primitive===4)for(let i=0;i+2<v.length;i+=3)tri(v[i],v[i+1],v[i+2]);
  else if(primitive===5)for(let i=0;i+2<v.length;i++)tri(v[i],v[i+1],v[i+2]);
  else if(primitive===6)for(let i=1;i+1<v.length;i++)tri(v[0],v[i],v[i+1]);
  else if(primitive===2)for(let i=0;i+1<v.length;i+=2)rt.gfx.line?.(v[i].x,v[i].y,v[i+1].x,v[i+1].y,v[i].color,v[i].alpha);
  else if(primitive===3)for(let i=0;i+1<v.length;i++)rt.gfx.line?.(v[i].x,v[i].y,v[i+1].x,v[i+1].y,v[i].color,v[i].alpha);
 };
 const write=(r:Value,g?:Value,b?:Value,a?:Value)=>{
  if(Array.isArray(r))[r,g,b,a]=r;
  writeRgb=t(r)||t(g)||t(b);rt.gfx?.colorWrite?.(writeRgb);rt.drawAlphaWrite(t(a));
 };
 const setBlend=(mode:BlendMode)=>rt.drawBlendMode(mode);
 // A shader keeps its uniforms from one use to the next.
 const kept=new Map<string,Record<string,number[]>>();let uniforms:Record<string,number[]>={};const textures:Record<string,{sprite:string;frame:number}>={};let shader:string|null=null;
 const sendShader=()=>{if(rt.gfx?.shader)rt.gfx.shader(shader,uniforms,textures);};
 const calls:Record<string,(self:Value,other:Value,...a:Value[])=>Value>={
  draw_self:s=>sprite(s.sprite,s.imageIndex,s.x,s.y,s.imageXscale,s.imageYscale,s.imageAngle,s.imageBlend,s.imageAlpha),
  draw_sprite:(s,_o,v,f,x,y)=>sprite(v,own(s,f),x,y,1,1,0,0xffffff,d.alpha),
  draw_sprite_ext:(s,_o,v,f,x,y,xs,ys,a,c,al)=>sprite(v,own(s,f),x,y,xs,ys,a,c,al),
  draw_sprite_part:(s,_o,v,f,l,tp,w,h,x,y)=>part(v,own(s,f),l,tp,w,h,x,y,1,1,0xffffff,d.alpha),
  draw_sprite_part_ext:(s,_o,v,f,l,tp,w,h,x,y,xs,ys,c,a)=>part(v,own(s,f),l,tp,w,h,x,y,xs,ys,c,a),
  // A turned region goes through a surface of its own; the code gives every corner the same colour.
  draw_sprite_general:(s,_o,v,f,l,tp,w,h,x,y,xs,ys,angle,c,_c2,_c3,_c4,a)=>{
   if(!num(angle)){part(v,own(s,f),l,tp,w,h,x,y,xs,ys,c,a);return;}
   if(!(num(w)>=.5)||!(num(h)>=.5)||!(num(a)>0))return;
   const id=surfaces().create(num(w),num(h));targets.push(id);surfaces().target(id);surfaces().clear(0,0);part(v,own(s,f),l,tp,w,h,0,0);targets.pop();surfaces().target(targets.at(-1)??null);
   const n=surfaces().capture(id,0,0,Math.ceil(num(w)),Math.ceil(num(h)),0,0);sprite(n,0,x,y,xs,ys,angle,c,a);surfaces().deleteSprite(n);surfaces().free(id);
  },
  surface_copy_part:(_s,_o,to,x,y,from,xs,ys,ws,hs)=>{surfaces().copyPart?.(num(to),num(x),num(y),num(from)===-1?null:num(from),num(xs),num(ys),num(ws),num(hs));},
  draw_sprite_stretched:(s,o,v,f,x,y,w,h)=>calls.draw_sprite_stretched_ext(s,o,v,f,x,y,w,h,0xffffff,d.alpha),
  draw_sprite_stretched_ext:(s,_o,v,f,x,y,w,h,c,a)=>{const q=data(v);if(!q)return;const xs=w/q.width,ys=h/q.height;sprite(v,own(s,f),x+q.originX*xs,y+q.originY*ys,xs,ys,0,c,a);},
  draw_sprite_tiled:(s,o,v,f,x,y)=>calls.draw_sprite_tiled_ext(s,o,v,f,x,y,1,1,0xffffff,d.alpha),
  draw_sprite_tiled_ext:(s,_o,v,f,x,y,xs,ys,c,a)=>{const n=R.sprite(v);if(n&&num(a)>0&&rt.gfx){if(!rt.gfx.spriteTiled)throw Error('Renderer cannot tile sprites');rt.gfx.spriteTiled(n,num(x),num(y),num(xs),num(ys),num(c),num(a),num(own(s,f)));}},
  draw_sprite_pos:(s,_o,v,f,...p)=>{const n=R.sprite(v),[a,b,c,e,g,h,i,j,al]=p.map(num);if(n&&al>0)rt.drawSpritePos(n,num(own(s,f)),a,b,c,e,g,h,i,j,al);},
  draw_set_color:(_s,_o,c)=>{d.color=num(c);},draw_set_colour:(_s,_o,c)=>{d.color=num(c);},draw_get_color:()=>d.color,draw_get_colour:()=>d.color,
  draw_set_alpha:(_s,_o,a)=>{d.alpha=num(a);},draw_get_alpha:()=>d.alpha,
  draw_set_font:(_s,_o,f)=>{d.font=typeof f==='string'?f:'';},draw_get_font:()=>d.font,draw_set_halign:(_s,_o,a)=>{d.halign=a;},draw_get_halign:()=>d.halign,draw_set_valign:(_s,_o,a)=>{d.valign=a;},draw_get_valign:()=>d.valign,
  string_width:(_s,_o,v)=>rt.stringWidth(string(v)),string_height:(_s,_o,v)=>rt.stringHeight(string(v)),string_width_ext:(_s,_o,v,_sep,w)=>Math.max(0,...wrap(string(v),num(w)).map(l=>rt.stringWidth(l))),string_height_ext:(_s,_o,v,sep,w)=>wrap(string(v),num(w)).length*(sep<0?rt.stringHeight('M'):sep),
  draw_text:(_s,_o,x,y,v)=>rt.drawText(num(x),num(y),string(v)),
  draw_text_transformed:(_s,_o,x,y,v,xs,ys,a)=>rt.drawText(num(x),num(y),string(v),num(xs),num(ys),num(a)),
  draw_text_ext:(_s,_o,x,y,v,sep,w)=>textExt(num(x),num(y),string(v),num(sep),num(w),1,1,0),
  draw_text_ext_transformed:(_s,_o,x,y,v,sep,w,xs,ys,a)=>textExt(num(x),num(y),string(v),num(sep),num(w),num(xs),num(ys),num(a)),
  draw_text_color:(_s,_o,x,y,v,c1,_c2,c3,_c4,a)=>rt.drawTextColor(num(x),num(y),string(v),num(c1),num(c3),num(a)),
  draw_text_transformed_color:(_s,_o,x,y,v,xs,ys,an,c1,_c2,_c3,_c4,a)=>colored(c1,a,()=>rt.drawText(num(x),num(y),string(v),num(xs),num(ys),num(an))),
  draw_text_ext_transformed_color:(_s,_o,x,y,v,sep,w,xs,ys,an,c1,_c2,_c3,_c4,a)=>colored(c1,a,()=>textExt(num(x),num(y),string(v),num(sep),num(w),num(xs),num(ys),num(an))),
  draw_rectangle:(_s,_o,x1,y1,x2,y2,out)=>rectangle(x1,y1,x2,y2,out),
  draw_rectangle_color:(_s,_o,x1,y1,x2,y2,a,b,c,e,out)=>gradient(num(x1),num(y1),num(x2),num(y2),num(a),num(b),num(c),num(e),out),
  draw_line:(_s,_o,x1,y1,x2,y2)=>rt.drawLine(num(x1),num(y1),num(x2),num(y2)),draw_line_width:(_s,_o,x1,y1,x2,y2,w)=>rt.drawLine(num(x1),num(y1),num(x2),num(y2),num(w)),
  draw_line_color:(_s,_o,x1,y1,x2,y2,a,b)=>rt.drawLineColor(num(x1),num(y1),num(x2),num(y2),num(a),num(b)),draw_line_width_color:(_s,_o,x1,y1,x2,y2,w,a)=>colored(a,d.alpha,()=>rt.drawLine(num(x1),num(y1),num(x2),num(y2),num(w))),
  draw_circle:(_s,_o,x,y,r,out)=>rt.drawCircle(num(x),num(y),num(r),t(out)),draw_circle_color:(_s,_o,x,y,r,a,b,out)=>{if(t(out))colored(b,d.alpha,()=>rt.drawCircle(num(x),num(y),num(r),true));else rt.drawCircleColor(num(x),num(y),num(r),num(a),num(b));},
  draw_ellipse:(_s,_o,x1,y1,x2,y2,out)=>rt.drawEllipse(num(x1),num(y1),num(x2),num(y2),t(out)),draw_triangle:(_s,_o,a,b,c,e,f,g,out)=>rt.drawTriangle(num(a),num(b),num(c),num(e),num(f),num(g),t(out)),draw_triangle_color:(_s,_o,x1,y1,x2,y2,x3,y3,c1,c2,c3,out)=>{if(t(out))colored(c1,d.alpha,()=>rt.drawTriangle(num(x1),num(y1),num(x2),num(y2),num(x3),num(y3),true));else rt.drawTriangleColor(num(x1),num(y1),num(x2),num(y2),num(x3),num(y3),num(c1),num(c2),num(c3));},draw_point:(_s,_o,x,y)=>rt.drawRect(num(x),num(y),num(x),num(y)),
  draw_healthbar:(_s,_o,x1,y1,x2,y2,amount,back,min,max,dir,showBack,border)=>{
   const p=Math.max(0,Math.min(100,num(amount)))/100,mix=(sh:number)=>Math.round(((min>>sh)&255)+(((max>>sh)&255)-((min>>sh)&255))*p),color=mix(0)|(mix(8)<<8)|(mix(16)<<16);
   if(t(showBack))colored(back,d.alpha,()=>rectangle(x1,y1,x2,y2,false));if(t(border)&&t(showBack))colored(0,d.alpha,()=>rectangle(x1,y1,x2,y2,true));
   if(p<=0)return;const w=(x2-x1)*p,h=(y2-y1)*p;
   colored(color,d.alpha,()=>rectangle(num(dir)===1?x2-w:x1,num(dir)===3?y2-h:y1,num(dir)===0?x1+w:x2,num(dir)===2?y1+h:y2,false));
  },
  draw_primitive_begin:(_s,_o,k)=>{primitive=num(k);vertices=[];},draw_primitive_end:flush,draw_vertex:(_s,_o,x,y)=>{vertices.push({x:num(x),y:num(y),color:d.color,alpha:d.alpha});},draw_vertex_color:(_s,_o,x,y,c,a)=>{vertices.push({x:num(x),y:num(y),color:num(c),alpha:num(a)});},
  // Surfaces: -1 is the application surface.
  surface_create:(_s,_o,w,h)=>{const id=surfaces().create(num(w),num(h));sizes.set(id,{width:Math.ceil(num(w)),height:Math.ceil(num(h))});return id;},
  surface_exists:(_s,_o,id)=>num(id)===-1?false:typeof id==='number'&&surfaces().exists(id),surface_free:(_s,_o,id)=>{if(typeof id==='number'&&surfaces().exists(id)){surfaces().free(id);sizes.delete(id);}},
  surface_get_width:(_s,_o,id)=>size(id).width,surface_get_height:(_s,_o,id)=>size(id).height,surface_get_target:()=>targets.at(-1)??-1,surface_set_target:(_s,_o,id)=>{targets.push(num(id));surfaces().target(num(id));return true;},
  surface_reset_target:()=>{targets.pop();surfaces().target(targets.at(-1)??null);return true;},surface_resize:(_s,_o,id,w,h)=>{if(num(id)!==-1){surfaces().resize(num(id),num(w),num(h));sizes.set(num(id),{width:num(w),height:num(h)});}},
  surface_copy:(_s,_o,to,x,y,from)=>surfaces().copy(num(to),num(x),num(y),num(from)===-1?null:num(from)),
  draw_surface:(_s,_o,id,x,y)=>surfaceExt(id,x,y,1,1,0,0xffffff,d.alpha),draw_surface_ext:(_s,_o,id,x,y,xs,ys,a,c,al)=>surfaceExt(id,x,y,xs,ys,a,c,al),
  draw_surface_part:(_s,_o,id,l,tp,w,h,x,y)=>surfacePart(id,l,tp,w,h,x,y,1,1,0xffffff,d.alpha),draw_surface_part_ext:(_s,_o,id,l,tp,w,h,x,y,xs,ys,c,a)=>surfacePart(id,l,tp,w,h,x,y,xs,ys,c,a),
  draw_surface_stretched:(_s,_o,id,x,y,w,h)=>{const q=size(id);surfacePart(id,0,0,q.width,q.height,x,y,w/q.width,h/q.height,0xffffff,d.alpha);},
  draw_surface_general:(_s,_o,id,l,tp,w,h,x,y,xs,ys,angle,c,_c2,_c3,_c4,a)=>{
   if(!num(angle)){surfacePart(id,l,tp,w,h,x,y,xs,ys,c,a);return;}
   if(!surfaces().exists(num(id))||num(w)<=0)return;const n=surfaces().capture(num(id),num(l),num(tp),num(w),num(h),0,0);rt.drawSprite(n,0,num(x),num(y),num(xs),num(ys),num(angle),num(c),num(a));surfaces().deleteSprite(n);
  },
  sprite_create_from_surface:(_s,_o,id,x,y,w,h,_a,_b,ox,oy)=>num(id)===-1?rt.spriteFromScreen():surfaces().capture(num(id),num(x),num(y),num(w),num(h),num(ox),num(oy)),
  draw_clear:(_s,_o,c)=>clear(num(c),1),draw_clear_alpha:(_s,_o,c,a)=>clear(num(c),num(a)),
  application_surface_enable:()=>{},application_surface_draw_enable:()=>{},texture_set_interpolation:()=>{},gpu_set_texfilter:()=>{},gpu_set_texrepeat:()=>{},
  gpu_set_fog:(_s,_o,on,c)=>{if(Array.isArray(on))[on,c]=on;fog=t(on)?num(c):null;},gpu_get_fog:()=>[fog!==null,fog??0,0,1],
  gpu_set_blendmode:(_s,_o,mode)=>{blendMode=num(mode);const b=MODES[blendMode];if(!b)throw Error('Unsupported blend mode '+mode);setBlend(b);},gpu_get_blendmode:()=>blendMode,
  gpu_set_blendmode_ext:(_s,_o,a,b)=>{const mode=FACTORS[Array.isArray(a)?a.join(','):`${a},${b}`];if(!mode)throw Error(`Unsupported blend factors ${a},${b}`);setBlend(mode);},gpu_set_blendmode_ext_sepalpha:(s,o,a,b)=>calls.gpu_set_blendmode_ext(s,o,a,b),
  gpu_set_blendenable:(_s,_o,on)=>{blendMode=t(on)?0:-1;setBlend(t(on)?'normal':'copy');},gpu_set_alphatestenable:(_s,_o,on)=>rt.drawAlphaTest(t(on)),gpu_set_alphatestref:()=>{},
  gpu_set_colorwriteenable:(_s,_o,r,g,b,a)=>write(r,g,b,a),gpu_set_colourwriteenable:(_s,_o,r,g,b,a)=>write(r,g,b,a),
  shader_set:(_s,_o,v)=>{shader=typeof v==='number'?rt.globals.__shaderNames?.[v]??null:v;uniforms=kept.get(shader??'')??{};if(shader)kept.set(shader,uniforms);for(const k of Object.keys(textures))delete textures[k];sendShader();},shader_reset:()=>{shader=null;sendShader();},shader_replace_simple_sync:()=>{},shader_is_compiled:()=>true,shader_current:()=>shader??-1,surface_get_texture:(_s,_o,id)=>({surface:num(id)}),
  // The size of one texel; the palette and outline shaders are drawn from whole sprites, one unit wide.
  texture_get_texel_width:(_s,_o,v)=>1/(data(v?.sprite)?.width??2048),texture_get_texel_height:(_s,_o,v)=>1/(data(v?.sprite)?.height??2048),
  shader_get_sampler_index:(_s,_o,_v,name)=>name,sprite_get_texture:(_s,_o,v,frame)=>({sprite:R.sprite(v)??'',frame:num(frame)}),sprite_get_uvs:()=>[0,0,1,1,0,0,1,1],texture_set_stage:(_s,_o,name,v)=>{textures[name]=v;sendShader();},
  shader_get_uniform:(_s,_o,_v,name)=>name,shader_set_uniform_f:(_s,_o,name,...v)=>{uniforms[name]=v.map(num);sendShader();},shader_set_uniform_i:(_s,_o,name,...v)=>{uniforms[name]=v.map(num);sendShader();},shader_set_uniform_f_array:(_s,_o,name,v)=>{uniforms[name]=v;sendShader();},
 };
 const targets:number[]=[];
 const clear=(color:number,alpha:number)=>{if(targets.length)surfaces().clear(color,alpha);else colored(color,alpha,()=>rt.drawRect(rt.view.x,rt.view.y,rt.view.x+rt.view.width,rt.view.y+rt.view.height));};
 calls.draw_rectangle_colour=calls.draw_rectangle_color;calls.draw_text_colour=calls.draw_text_color;calls.draw_vertex_colour=calls.draw_vertex_color;calls.draw_triangle_colour=calls.draw_triangle_color;
 calls.ossafe_d_sprite_part_ext=calls.draw_sprite_part_ext;
 /** The state one instance's Draw leaves behind when it fails must not reach the next frame. */
 const resetState=()=>{fog=null;writeRgb=true;blendMode=0;rt.gfx?.colorWrite?.(true);rt.gfx?.alphaWrite?.(true);rt.gfx?.blendMode?.('normal');rt.gfx?.alphaTest?.(false);rt.gfx?.surfaceTarget?.(null);targets.length=0;if(shader){shader=null;sendShader();}};
 return {...calls,resetDrawing:resetState};
}
