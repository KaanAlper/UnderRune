/** Room layers for compiled chapter code: tile maps placed by a room, and the scrolling backgrounds the code adds.
 * Each layer that draws is an instance of a host object, so it takes its place among the game's own by depth. */
import type {GmInstance,GmObjectDef,GmRuntime} from '../gm/runtime';
import type {Fn,Language,Value} from './language';

export interface TileSet{tileWidth:number;tileHeight:number;borderX:number;borderY:number;columns:number;itemsPerTile:number}
export interface TileLayer{name:string;depth:number;visible:boolean;x:number;y:number;tileset:string;width:number;height:number;data:readonly number[]}
interface Background{layer:Layer;sprite:Value;index:number;xscale:number;yscale:number;htiled:boolean;vtiled:boolean;stretch:boolean;blend:number;alpha:number;speed:number}
interface TileMap{layer:Layer;tileset:string;width:number;height:number;data:number[]}
interface Layer{id:number;name:string;depth:number;visible:boolean;x:number;y:number;hspeed:number;vspeed:number;begin?:Fn;end?:Fn;background?:number;tiles?:number;drawn?:GmInstance}
type Call=(self:Value,other:Value,...args:Value[])=>Value;
/** What GameMaker packs above a tile's number: mirrored, flipped, turned. */
const MIRROR=1<<28,FLIP=1<<29,TURN=1<<30,INDEX=0x7ffff;
const ELEMENT={background:1,tilemap:5};

export function createLayers(rt:GmRuntime,R:Language,tilesets:Readonly<Record<string,TileSet>>){
 let layers=new Map<number,Layer>(),backgrounds=new Map<number,Background>(),maps=new Map<number,TileMap>(),next=1;
 const num=R.num;
 const find=(v:Value):Layer|undefined=>typeof v==='string'?[...layers.values()].find(l=>l.name===v):layers.get(num(v));
 const layer=(v:Value)=>{const l=find(v);if(!l)throw Error(`Layer ${String(v)} does not exist`);return l;};
 const background=(v:Value)=>{const b=backgrounds.get(num(v));if(!b)throw Error(`Background ${String(v)} does not exist`);return b;};
 const map=(v:Value)=>{const m=maps.get(num(v));if(!m)throw Error(`Tile map ${String(v)} does not exist`);return m;};
 /** draw_tile: one tile, cut out of its set. */
 const tile=(name:string,data:number,x:number,y:number,color=0xffffff,alpha=1)=>{
  const set=tilesets[name];if(!set)throw Error(`Tile set ${name} is not in this build`);
  const n=data&INDEX;if(!n)return;if(data&TURN)throw Error('Turned tiles are not supported');
  const w=set.tileWidth,h=set.tileHeight,mirror=!!(data&MIRROR),flip=!!(data&FLIP);
  rt.drawSpritePart(`tileset_${name}`,0,set.borderX+(n%set.columns)*(w+2*set.borderX),set.borderY+Math.floor(n/set.columns)*(h+2*set.borderY),w,h,x+(mirror?w:0),y+(flip?h:0),mirror?-1:1,flip?-1:1,color,alpha);
 };
 const drawBackground=(b:Background,l:Layer)=>{
  const name=R.sprite(b.sprite),s=name?rt.bank.get(name):undefined;if(!name||!s||!(b.alpha>0))return;
  const xs=b.stretch&&s.width?rt.view.width/s.width:b.xscale,ys=b.stretch&&s.height?rt.view.height/s.height:b.yscale;
  const w=s.width*xs,h=s.height*ys,alpha=Math.min(1,b.alpha);if(!(w>0)||!(h>0))return;
  const starts=(at:number,size:number,from:number,length:number,tiled:boolean)=>{if(!tiled)return [at];const out=[];for(let p=from+(((at-from)%size)-size)%size;p<from+length;p+=size)out.push(p);return out;};
  for(const x of starts(l.x,w,rt.view.x,rt.view.width,b.htiled))for(const y of starts(l.y,h,rt.view.y,rt.view.height,b.vtiled))rt.drawSprite(name,b.index,x+s.originX*xs,y+s.originY*ys,xs,ys,0,b.blend,alpha);
 };
 const drawTiles=(m:TileMap,l:Layer)=>{
  const {tileWidth:w,tileHeight:h}=tilesets[m.tileset],v=rt.view;
  for(let y=Math.max(0,Math.floor((v.y-l.y)/h));y<m.height&&l.y+y*h<v.y+v.height;y++)for(let x=Math.max(0,Math.floor((v.x-l.x)/w));x<m.width&&l.x+x*w<v.x+v.width;x++)tile(m.tileset,m.data[y*m.width+x],l.x+x*w,l.y+y*h);
 };
 const drawer:GmObjectDef={name:'(room layer)',index:-1,visible:true,events:{
  step:i=>{const l=layers.get(i.layerId);if(!l)return;if(l.hspeed)l.x+=l.hspeed;if(l.vspeed)l.y+=l.vspeed;if(l.background!==undefined){const b=backgrounds.get(l.background);if(b&&b.speed)b.index+=b.speed;}},
  draw:i=>{
   const l=layers.get(i.layerId);if(!l||!l.visible)return;
   if(l.begin)R.call(l.begin,i);
   if(l.background!==undefined)drawBackground(background(l.background),l);if(l.tiles!==undefined)drawTiles(map(l.tiles),l);
   if(l.end)R.call(l.end,i);
  },
 }};
 const add=(name:string,depth:number,visible=true,x=0,y=0)=>{
  const l:Layer={id:next++,name,depth,visible,x,y,hspeed:0,vspeed:0};layers.set(l.id,l);
  l.drawn=rt.create(drawer,0,0,undefined,i=>{i.depth=depth;i.layerId=l.id;});return l;
 };
 const none=(what:string):Call=>()=>{throw Error(`${what} is not available in a battle`);};
 const calls:Record<string,Call>={
  layer_get_id:(_s,_o,v)=>find(v)?.id??-1,layer_exists:(_s,_o,v)=>!!find(v),layer_get_visible:(_s,_o,v)=>find(v)?.visible??false,layer_set_visible:(_s,_o,v,on)=>{const l=find(v);if(l)l.visible=R.t(on);},
  layer_create:(_s,_o,depth,name)=>add(typeof name==='string'?name:'',num(depth)).id,layer_x:(_s,_o,v,x)=>{const l=find(v);if(l)l.x=num(x);},layer_y:(_s,_o,v,y)=>{const l=find(v);if(l)l.y=num(y);},
  layer_get_x:(_s,_o,v)=>find(v)?.x??0,layer_get_y:(_s,_o,v)=>find(v)?.y??0,
  layer_hspeed:(_s,_o,v,h)=>{const l=find(v);if(l)l.hspeed=num(h);},layer_get_hspeed:(_s,_o,v)=>find(v)?.hspeed??0,
  layer_script_begin:(_s,_o,v,f)=>{layer(v).begin=f;},layer_script_end:(_s,_o,v,f)=>{layer(v).end=f;},
  layer_get_all_elements:(_s,_o,v)=>{const l=find(v);return [l?.background,l?.tiles].filter(e=>e!==undefined);},layer_get_element_type:(_s,_o,e)=>backgrounds.has(num(e))?ELEMENT.background:maps.has(num(e))?ELEMENT.tilemap:0,
  layer_background_create:(_s,_o,v,sprite)=>{const l=layer(v),id=next++;backgrounds.set(id,{layer:l,sprite,index:0,xscale:1,yscale:1,htiled:false,vtiled:false,stretch:false,blend:0xffffff,alpha:1,speed:0});l.background=id;return id;},
  layer_background_destroy:(_s,_o,b)=>{const id=num(b),bg=backgrounds.get(id);if(bg){if(bg.layer.background===id)bg.layer.background=undefined;backgrounds.delete(id);}},
  layer_background_index:(_s,_o,b,v)=>{background(b).index=num(v);},layer_background_htiled:(_s,_o,b,v)=>{background(b).htiled=R.t(v);},layer_background_vtiled:(_s,_o,b,v)=>{background(b).vtiled=R.t(v);},
  layer_background_stretch:(_s,_o,b,v)=>{background(b).stretch=R.t(v);},
  layer_background_xscale:(_s,_o,b,v)=>{background(b).xscale=num(v);},layer_background_yscale:(_s,_o,b,v)=>{background(b).yscale=num(v);},layer_background_speed:(_s,_o,b,v)=>{background(b).speed=num(v);},
  layer_background_blend:(_s,_o,b,v)=>{background(b).blend=num(v);},layer_background_alpha:(_s,_o,b,v)=>{background(b).alpha=num(v);},
  tilemap_get:(_s,_o,m,x,y)=>{const t=map(m),cx=Math.trunc(num(x)),cy=Math.trunc(num(y));return cx<0||cy<0||cx>=t.width||cy>=t.height?-1:t.data[cy*t.width+cx];},
  tilemap_set:(_s,_o,m,v,x,y)=>{const t=map(m),cx=Math.trunc(num(x)),cy=Math.trunc(num(y));if(cx<0||cy<0||cx>=t.width||cy>=t.height)return false;t.data[cy*t.width+cx]=num(v);return true;},
  tilemap_get_at_pixel:(s,o,m,x,y)=>calls.tilemap_get(s,o,m,calls.tilemap_get_cell_x_at_pixel(s,o,m,x,y),calls.tilemap_get_cell_y_at_pixel(s,o,m,x,y)),
  tilemap_get_cell_x_at_pixel:(_s,_o,m,x)=>{const t=map(m),c=Math.floor((num(x)-t.layer.x)/tilesets[t.tileset].tileWidth);return c<0||c>=t.width?-1:c;},
  tilemap_get_cell_y_at_pixel:(_s,_o,m,_x,y)=>{const t=map(m),c=Math.floor((num(y)-t.layer.y)/tilesets[t.tileset].tileHeight);return c<0||c>=t.height?-1:c;},
  tilemap_get_width:(_s,_o,m)=>map(m).width,tilemap_get_height:(_s,_o,m)=>map(m).height,tilemap_get_tileset:(_s,_o,m)=>map(m).tileset,tilemap_get_tile_width:(_s,_o,m)=>tilesets[map(m).tileset].tileWidth,
  tile_get_index:(_s,_o,v)=>num(v)&INDEX,tile_get_mirror:(_s,_o,v)=>!!(num(v)&MIRROR),tile_get_flip:(_s,_o,v)=>!!(num(v)&FLIP),tile_get_rotate:(_s,_o,v)=>!!(num(v)&TURN),
  draw_tile:(_s,_o,set,data,_frame,x,y)=>tile(set,num(data),num(x),num(y),0xffffff,rt.drawState.alpha),
  draw_tilemap:(_s,_o,m,x,y)=>{const t=maps.get(num(m));if(!t)return;drawTiles(t,{...t.layer,x:num(x),y:num(y)});},
  ...Object.fromEntries(['destroy','get_alpha','get_angle','get_blend','get_index','get_speed','get_sprite','get_x','get_xscale','get_y','get_yscale'].map(n=>[`layer_sprite_${n}`,none(`layer_sprite_${n}`)])),
 };
 return {calls,
  depthOf:(v:Value)=>layer(v).depth,
  nameOf:(v:Value)=>typeof v==='string'?v:find(v)?.name??'',
  /** The layers of the room being entered; the last room's drawers have gone with its instances. */
  enterRoom(tiles:readonly TileLayer[]){
   layers=new Map();backgrounds=new Map();maps=new Map();
   for(const t of tiles){const l=add(t.name,t.depth,t.visible,t.x,t.y),id=next++;l.tiles=id;maps.set(id,{layer:l,tileset:t.tileset,width:t.width,height:t.height,data:[...t.data]});}
  }};
}
