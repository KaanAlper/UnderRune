/** GameMaker's audio functions for compiled chapter code. Streams (mus/*.ogg) play as the host's music track and are
 * named by file; effects by their sound name. Without a host the game still sees playing music with a moving position,
 * which lyric-timed attacks read. */
import type {GmRuntime} from '../gm/runtime';
import type {Language,Names,Value} from './language';
const FPS=30;
export function createSound(rt:GmRuntime,R:Language,names:Names):Record<string,Value>{
 const num=R.num,streams=new Set<string>();
 let listener=[0,0,0];
 /** The host numbers its voices from 1, where GameMaker has its sound resources: the game sees them moved up, so
  * that stopping or pitching one playing sound never reaches a resource with the same number. */
 const VOICE=1e6;
 /** Handles for effects the host did not play (muted or headless); above any real one. */
 let silent=1e9;
 /** Streams and loops the game started: what it asks about their state has an answer even without a host. */
 type Playing={name:string;at:number;pitch:number;offset:number;paused:number|null};
 const started=new Map<Value,Playing>();
 /** The sound behind each recent one-shot handle, for its own level. */
 const voices=new Map<number,string>();
 /** audio_sound_gain on a sound itself replaces its level for every later play. */
 const levels=new Map<string,number>();
 const host=()=>rt.sourceAudio;
 const key=(v:Value):Value=>typeof v==='number'&&v>=VOICE?v:R.sound(v);
 /** The same sound as the host knows it. */
 const hosted=(k:Value):Value=>typeof k==='number'&&k>=VOICE?k-VOICE:k;
 const level=(name:string)=>levels.get(name)??host()?.level?.(name)??1;
 const remember=(h:number|undefined,name:string)=>{const v=h===undefined?silent++:h+VOICE;voices.set(v,name);if(voices.size>256)voices.delete(voices.keys().next().value!);return v;};
 const isStream=(v:Value)=>typeof v==='string'&&streams.has(v);
 const clock=(v:Value)=>{const s=started.get(v);return s?s.offset+((s.paused??rt.frame)-s.at)/FPS*s.pitch:0;};
 /** Every started sound a value names: one voice, or all of a sound's. */
 const matching=(k:Value)=>[...started].filter(([h,s])=>h===k||s.name===k);
 const begin=(h:Value,name:string,pitch:Value,offset:Value)=>{started.set(h,{name,at:rt.frame,pitch:num(pitch??1),offset:num(offset??0),paused:null});return h;};
 const calls:Record<string,(self:Value,other:Value,...a:Value[])=>Value>={
  audio_create_stream:(_s,_o,file)=>{const n=String(file).replace(/^.*\//,'').replace(/\.(ogg|wav)$/,'');streams.add(n);return n;},
  audio_destroy_stream:(_s,_o,v)=>{started.delete(v);if(isStream(v)){streams.delete(v);host()?.free(v);}},
  audio_play_sound:(_s,_o,v,_priority,loop,gain,offset,pitch)=>{
   const n=key(v),volume=gain===undefined?1:num(gain);
   if(isStream(n)){host()?.music(n);if(R.t(loop))host()?.loop(n);if(gain!==undefined)host()?.volume(n,volume,0);return begin(n,n,pitch,offset);}
   if(typeof n!=='string'||!names.sounds.includes(n))return -1;
   const own=gain===undefined&&!levels.has(n)?undefined:volume*level(n);
   if(R.t(loop)){const h=remember(rt.soundLoop?.(n),n);if(own!==undefined)host()?.volume(hosted(h),own,0);return begin(h,n,pitch,offset);}
   if(!host())rt.sound?.(n);
   return remember(host()?.effect(n,pitch===undefined?1:num(pitch),own),n);
  },
  audio_stop_sound:(_s,_o,v)=>{const n=key(v);for(const [h] of matching(n))started.delete(h);if(isStream(n))host()?.pause(n);else rt.soundStop?.(hosted(n));},
  audio_stop_all:()=>{started.clear();rt.stopAllSounds?.();},audio_pause_all:()=>{for(const k of started.keys())calls.audio_pause_sound(0,0,k);},audio_resume_all:()=>{for(const k of started.keys())calls.audio_resume_sound(0,0,k);},
  audio_pause_sound:(_s,_o,v)=>{const k=key(v);for(const [,s] of matching(k))s.paused??=rt.frame;host()?.pause(hosted(k));},
  audio_resume_sound:(_s,_o,v)=>{const k=key(v);for(const [,s] of matching(k))if(s.paused!==null){s.at+=rt.frame-s.paused;s.paused=null;}host()?.resume(hosted(k));},
  audio_is_playing:(_s,_o,v)=>{const k=key(v),own=matching(k);return own.length?own.some(([,s])=>s.paused===null):host()?.playing(hosted(k))??false;},audio_is_paused:(_s,_o,v)=>{const own=matching(key(v));return own.length>0&&own.every(([,s])=>s.paused!==null);},
  audio_sound_gain:(_s,_o,v,gain,ms)=>{
   const k=key(v),volume=Math.max(0,num(gain)),frames=num(ms??0)*FPS/1000;
   if(isStream(k)){host()?.volume(k,volume,frames);return;}
   if(typeof k==='string'){levels.set(k,volume);host()?.volume(k,volume,frames);return;}
   const name=voices.get(k);host()?.volume(hosted(k),volume*(name?level(name):1),frames);
  },
  audio_sound_get_gain:()=>1,
  audio_sound_pitch:(_s,_o,v,p)=>{const k=key(v),pitch=num(p);for(const [h,s] of matching(k)){s.offset=clock(h);s.at=s.paused??rt.frame;s.pitch=pitch;}if(host()?.pitch)host()!.pitch!(hosted(k),pitch);else rt.soundPitch?.(hosted(k),pitch);},
  audio_sound_get_pitch:(_s,_o,v)=>matching(key(v))[0]?.[1].pitch??rt.soundGetPitch?.(hosted(key(v)))??1,
  audio_sound_get_track_position:(_s,_o,v)=>{const k=key(v),p=isStream(k)?host()?.position(k):undefined;return typeof p==='number'&&p>0?p:clock(k);},
  audio_sound_set_track_position:(_s,_o,v,p)=>{const k=key(v),s=started.get(k);if(s){s.offset=num(p);s.at=s.paused??rt.frame;}host()?.position(k,num(p));},
  audio_play_sound_at:(s,o,v,x,y,z,ref,max,factor,loop,priority,gain,offset,pitch)=>{
   const d=Math.hypot(num(x)-listener[0],num(y)-listener[1],num(z)-listener[2]),r=num(ref),mx=num(max),f=num(factor);
   const atten=mx>r?Math.max(0,Math.min(1,1-f*(Math.min(mx,Math.max(r,d))-r)/(mx-r))):1;
   return calls.audio_play_sound(s,o,v,priority,loop,(gain===undefined?1:num(gain))*atten,offset,pitch);
  },
  audio_exists:(_s,_o,v)=>isStream(v)||names.sounds.includes(key(v)),audio_get_name:(_s,_o,v)=>{const k=key(v);return typeof k==='number'?voices.get(k)??'<undefined>':k;},audio_sound_length:()=>{throw Error('audio_sound_length is not available');},audio_set_master_gain:()=>{},audio_group_set_gain:()=>{},audio_group_is_loaded:()=>true,audio_group_load:()=>true,audio_listener_position:(_s,_o,x,y,z)=>{listener=[num(x),num(y),num(z)];},audio_listener_orientation:()=>{},audio_falloff_set_model:()=>{},
 };
 return calls;
}
