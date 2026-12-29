import {assetUrl} from './url';
export type SourceSound={url:string;volume:number;pitch:number};
/** Music plays below the effects. */
const MUSIC_LEVEL=.38;
export class AudioManager{
 private track:HTMLAudioElement|null=null;private context:AudioContext|null=null;private disposed=false;private audible=false;private paused=false;
 private samples=new Map<string,{buffer:AudioBuffer;volume:number;pitch:number;url:string}>();private sampleCache=new Map<string,AudioBuffer>();private voices=new Map<AudioBufferSourceNode,{name:string;gain:GainNode;handle?:number;started?:number}>();
 private loops=new Map<number,{name:string;pitch:number;volume:number}>();private nextLoop=1;private trackName='';private trackFade:ReturnType<typeof setInterval>|null=null;
 private loads=new Set<AbortController>();
 private bgLoads=new Set<AbortController>();
 private effectGen=0;
 /** Music a source battle plays itself: several tracks at once, each paused, faded and freed by name. */
 /** The game itself paused the track: neither unpausing nor unmuting may restart it. */
 private trackHeld=false;
 private streams=new Map<string,{audio:HTMLAudioElement;held:boolean;fade:ReturnType<typeof setInterval>|null}>();
 constructor(public muted=false,private available:string[]=[]){ }
 unlock(){this.audible=true;if(this.disposed)return;try{if(!this.context)this.context=new AudioContext();void this.context.resume().catch(()=>{});if(this.track&&!this.trackHeld&&!this.muted&&!this.paused)void this.track.play().catch(()=>{});for(const n of this.streams.keys())this.streamStart(n);}catch{}}
 play(name:string){
  this.stop();this.paused=false;if(!this.available.includes(name))return;const audio=new Audio(assetUrl('/generated/music/'+name+'.ogg'));audio.loop=true;audio.preservesPitch=false;this.trackHeld=false;audio.volume=.38;audio.muted=this.muted;this.track=audio;this.trackName=name;if(this.audible&&!this.muted)void audio.play().catch(()=>{});
 }
 /** Starts (or restarts) a source battle's track next to whatever else plays. */
 streamPlay(name:string){
  this.streamFree(name);if(this.disposed||!this.available.includes(name))return;
  const audio=new Audio(assetUrl('/generated/music/'+name+'.ogg'));audio.preservesPitch=false;audio.volume=MUSIC_LEVEL;audio.muted=this.muted;this.streams.set(name,{audio,held:false,fade:null});this.streamStart(name);
 }
 private streamStart(name:string){const s=this.streams.get(name);if(s&&!s.held&&this.audible&&!this.paused)void s.audio.play().catch(()=>{});}
 private streamFree(name:string){const s=this.streams.get(name);if(!s)return;if(s.fade!==null)clearInterval(s.fade);s.audio.pause();s.audio.removeAttribute('src');s.audio.load();this.streams.delete(name);}
 private streamVolume(name:string,volume:number,ms:number){
  const s=this.streams.get(name)!;if(s.fade!==null){clearInterval(s.fade);s.fade=null;}
  const start=s.audio.volume,target=Math.max(0,Math.min(1,volume));if(ms<=0){s.audio.volume=target;return;}
  const from=performance.now();s.fade=setInterval(()=>{const t=Math.min(1,(performance.now()-from)/ms);s.audio.volume=start+(target-start)*t;if(t===1&&s.fade!==null){clearInterval(s.fade);s.fade=null;}},20);
 }
 /** Menu music: the tracks one after another, round and round (each plays once, then the next). Keeps playing when
  * called again while already on the menu list. */
 playMenu(tracks:readonly string[]){
  const list=tracks.filter(t=>this.available.includes(t));
  if(!list.length){this.paused=false;return;}
  if(this.menuList&&list.includes(this.trackName)){if(this.paused)this.pause(false);return;}
  this.stop();this.paused=false;this.menuList=list;this.playMenuTrack(this.menuNext%list.length);
 }
 private menuList:readonly string[]|null=null;private menuNext=0;
 private playMenuTrack(index:number){
  const list=this.menuList;if(!list)return;
  const name=list[index],audio=new Audio(assetUrl('/generated/music/'+name+'.ogg'));
  audio.loop=false;this.trackHeld=false;audio.volume=.32;audio.muted=this.muted;this.track=audio;this.trackName=name;this.menuNext=index+1;
  audio.addEventListener('ended',()=>{if(this.track===audio&&this.menuList)this.playMenuTrack(this.menuNext%this.menuList.length);});
  if(this.audible&&!this.muted)void audio.play().catch(()=>{});
 }
 /** Whether a music track is part of this build. */
 has(name:string){return this.available.includes(name);}
 /** Ends the menu music (leaving the menu for a battle that brings its own sound). */
 stopMenu(){if(this.menuList)this.stop();}
 /** The music fades out over the given time. */
 fadeOut(ms:number){for(const n of this.streams.keys())this.streamVolume(n,0,ms);if(!this.track||this.trackFade!==null)return;const track=this.track,start=track.volume,steps=Math.max(1,Math.round(ms/50));let n=0;
  this.trackFade=setInterval(()=>{n++;track.volume=Math.max(0,start*(1-n/steps));if(n>=steps){if(this.trackFade!==null)clearInterval(this.trackFade);this.trackFade=null;track.pause();}},50);}
 setMuted(muted:boolean){this.muted=muted;for(const s of this.streams.values())s.audio.muted=muted;if(muted)this.stopEffects();else this.resumeLoops();if(this.track){this.track.muted=muted;if(!muted&&!this.trackHeld&&this.audible&&!this.paused)void this.track.play().catch(()=>{});}}
 pause(value:boolean){this.paused=value;for(const [n,s] of this.streams)if(value)s.audio.pause();else this.streamStart(n);if(value)this.stopEffects();else this.resumeLoops();if(!this.track)return;if(value)this.track.pause();else if(!this.muted&&!this.trackHeld&&this.audible)void this.track.play().catch(()=>{});}
 private pendingLoads=new Map<string,{run:Promise<void>;bg:boolean}>();
 private abortBgLoads(){for(const c of this.bgLoads)c.abort();this.bgLoads.clear();for(const [u,p] of this.pendingLoads)if(p.bg)this.pendingLoads.delete(u);}
 private loadSample(name:string,s:SourceSound,ctx:AudioContext,signal?:AbortSignal,bg=false,gen?:number){
  if(this.samples.get(name)?.url===s.url)return Promise.resolve();
  const cached=this.sampleCache.get(s.url);if(cached){if(gen===undefined||this.effectGen===gen)this.samples.set(name,{buffer:cached,...s});return Promise.resolve();}
  const existing=this.pendingLoads.get(s.url);
  if(existing)return existing.run.then(()=>{const b=this.sampleCache.get(s.url);if(b&&!this.disposed&&(gen===undefined||this.effectGen===gen))this.samples.set(name,{buffer:b,...s});});
  const pool=bg?this.bgLoads:this.loads;let run!:Promise<void>;
  run=(async()=>{
   const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,15000);pool.add(controller);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
   try{const response=await fetch(s.url,{signal:controller.signal});if(!response.ok)throw Error('Battle sound could not load. Please retry.');const buffer=await ctx.decodeAudioData(await response.arrayBuffer());controller.signal.throwIfAborted();if(!this.disposed){this.sampleCache.set(s.url,buffer);if(gen===undefined||this.effectGen===gen)this.samples.set(name,{buffer,...s});}}finally{clearTimeout(timer);pool.delete(controller);signal?.removeEventListener('abort',abort);if(this.pendingLoads.get(s.url)?.run===run)this.pendingLoads.delete(s.url);}
  })();
  this.pendingLoads.set(s.url,{run,bg});return run;
 }
 async prepareEffects(sounds:Record<string,SourceSound>,signal?:AbortSignal){
  if(this.disposed)return;try{this.context??=new AudioContext();}catch{return;}const ctx=this.context;
  const gen=++this.effectGen;this.abortBgLoads();
  const entries=Object.entries(sounds);let i=0;
  await Promise.all(Array.from({length:Math.min(8,entries.length)},async()=>{while(i<entries.length){const [name,s]=entries[i++];await this.loadSample(name,s,ctx,signal,false,gen);}}));
 }
 /** Loads core battle UI/combat sounds before opening the fight, then streams the rest in the background so large
  * chapters (200+ clips) start immediately without blocking on multi-megabyte voice/ambience files. */
 async prepareEffectsDeferred(sounds:Record<string,SourceSound>,signal?:AbortSignal){
  if(this.disposed)return;try{this.context??=new AudioContext();}catch{return;}const ctx=this.context;
  const entries=Object.entries(sounds);
  if(entries.length<=60){await this.prepareEffects(sounds,signal);return;}
  const gen=++this.effectGen;this.abortBgLoads();
  const core=/^snd_(select|menumove|text|txt|laz|damage|hurt|heal|swing|power|bell|noise|voice|splash|graze|tension|boost|item|spare|victory|tempbell|break|impact|jump|grab)/;
  const first:typeof entries=[],rest:typeof entries=[];
  for(const e of entries)(core.test(e[0])?first:rest).push(e);
  let i=0;await Promise.all(Array.from({length:Math.min(8,first.length)},async()=>{while(i<first.length){const [name,s]=first[i++];await this.loadSample(name,s,ctx,signal,false,gen);}}));
  let j=0;void Promise.all(Array.from({length:Math.min(4,rest.length)},async()=>{while(j<rest.length&&!this.disposed&&this.effectGen===gen){const [name,s]=rest[j++];try{await this.loadSample(name,s,ctx,undefined,true,gen);}catch{}}})).catch(()=>{});
 }
 sourceEffect(name:string,pitch=1,restart=false,volume?:number){
  if(this.muted||this.paused||!this.audible||!this.context||this.disposed)return;const sample=this.samples.get(name);if(!sample)return;
  if(restart)for(const [voice,s] of this.voices)if(s.name===name){voice.stop();this.releaseVoice(voice);}
  const ctx=this.context,voice=ctx.createBufferSource(),gain=ctx.createGain();voice.buffer=sample.buffer;voice.playbackRate.value=sample.pitch*pitch;gain.gain.value=volume??sample.volume;const handle=this.nextLoop++;
  voice.connect(gain);gain.connect(ctx.destination);this.voices.set(voice,{name,gain,handle});voice.onended=()=>this.releaseVoice(voice);voice.start();return handle;
 }
 sourceLoop(name:string){
  if(this.disposed||!this.samples.has(name))return;const handle=this.nextLoop++;this.loops.set(handle,{name,pitch:1,volume:this.samples.get(name)!.volume});this.startLoop(handle);return handle;
 }
 private startLoop(handle:number){
  if(this.muted||this.paused||!this.audible||!this.context||this.disposed||[...this.voices.values()].some(v=>v.handle===handle))return;
  const loop=this.loops.get(handle),sample=loop&&this.samples.get(loop.name);if(!loop||!sample)return;
  const ctx=this.context,voice=ctx.createBufferSource(),gain=ctx.createGain();voice.buffer=sample.buffer;voice.loop=true;voice.playbackRate.value=sample.pitch*loop.pitch;gain.gain.value=loop.volume;
  voice.connect(gain);gain.connect(ctx.destination);this.voices.set(voice,{name:loop.name,gain,handle,started:ctx.currentTime});voice.onended=()=>this.releaseVoice(voice);voice.start();
 }
 /** Seconds into a playing loop (undefined while it does not sound). */
 sourceLoopPosition(handle:number|string){for(const [voice,v] of this.voices)if((typeof handle==='number'?v.handle===handle:v.name===handle)&&v.started!==undefined&&voice.buffer&&this.context)return ((this.context.currentTime-v.started)*voice.playbackRate.value)%voice.buffer.duration;return undefined;}
 private resumeLoops(){for(const handle of this.loops.keys())this.startLoop(handle);}
 sourceStop(handle:number|string){
  for(const [id,loop] of this.loops)if(typeof handle==='number'?id===handle:loop.name===handle)this.loops.delete(id);
  for(const [voice,state] of this.voices)if(typeof handle==='number'?state.handle===handle:state.name===handle){voice.stop();this.releaseVoice(voice);}
 }
 /** A sound's own volume in the game's resources. */
 sourceLevel(name:string){return this.samples.get(name)?.volume??1;}
 sourcePitch(handle:number|string,pitch:number){
  if(typeof handle==='string'&&this.streams.has(handle)){this.streams.get(handle)!.audio.playbackRate=pitch;return;}
  if(handle===this.trackName&&this.track)this.track.playbackRate=pitch;
  for(const [id,loop] of this.loops)if(typeof handle==='number'?id===handle:loop.name===handle)loop.pitch=pitch;
  for(const [voice,state] of this.voices)if(typeof handle==='number'?state.handle===handle:state.name===handle)voice.playbackRate.value=(this.samples.get(state.name)?.pitch??1)*pitch;
 }
 /** The logical pitch multiplier, excluding the sample asset's base pitch. */
 sourceGetPitch(handle:number|string){
  if(typeof handle==='string'&&this.streams.has(handle))return this.streams.get(handle)!.audio.playbackRate;
  if(handle===this.trackName&&this.track)return this.track.playbackRate;
  for(const [id,loop] of this.loops)if(typeof handle==='number'?id===handle:loop.name===handle)return loop.pitch;
  for(const [voice,state] of this.voices)if(typeof handle==='number'?state.handle===handle:state.name===handle)return voice.playbackRate.value/(this.samples.get(state.name)?.pitch??1);
  return 1;
 }
 sourceVolume(handle:number|string,volume:number,frames=0){
  if(typeof handle==='string'&&this.streams.has(handle)){this.streamVolume(handle,volume*MUSIC_LEVEL,frames*1000/30);return;}
  if(typeof handle==='string'&&handle===this.trackName&&this.track){
   if(this.trackFade!==null){clearInterval(this.trackFade);this.trackFade=null;}const target=Math.max(0,Math.min(1,volume*.38));
   if(frames<=0){this.track.volume=target;return;}const start=this.track.volume,time=performance.now(),duration=frames*1000/30;
   this.trackFade=setInterval(()=>{if(!this.track)return;const t=Math.min(1,(performance.now()-time)/duration);this.track.volume=start+(target-start)*t;if(t===1&&this.trackFade!==null){clearInterval(this.trackFade);this.trackFade=null;}},20);return;
  }
  for(const [id,loop] of this.loops)if(typeof handle==='number'?id===handle:loop.name===handle)loop.volume=volume;
  for(const state of this.voices.values())if(typeof handle==='number'?state.handle===handle:state.name===handle){const gain=state.gain.gain,time=this.context?.currentTime??0;gain.cancelScheduledValues?.(time);if(frames>0){gain.setValueAtTime?.(gain.value,time);if(gain.linearRampToValueAtTime)gain.linearRampToValueAtTime(volume,time+frames/30);else gain.value=volume;}else gain.value=volume;}
 }
 sourcePlaying(handle:number|string){const s=typeof handle==='string'?this.streams.get(handle):undefined;if(s)return !s.held&&!s.audio.ended;if([...this.loops].some(([id,l])=>typeof handle==='number'?id===handle:l.name===handle))return true;return (handle===this.trackName&&!!this.track&&!this.track.paused)||[...this.voices.values()].some(v=>typeof handle==='number'?v.handle===handle:v.name===handle);}
 sourceTrackPause(handle:number|string){const s=typeof handle==='string'?this.streams.get(handle):undefined;if(s){s.held=true;s.audio.pause();return;}if(handle===this.trackName){this.trackHeld=true;this.track?.pause();}}
 sourceTrackResume(handle:number|string){const s=typeof handle==='string'?this.streams.get(handle):undefined;if(s){s.held=false;this.streamStart(handle as string);return;}if(handle===this.trackName)this.trackHeld=false;if(handle===this.trackName&&this.track&&this.audible&&!this.muted&&!this.paused)void this.track.play().catch(()=>{});}
 sourcePosition(handle:number|string,seconds?:number){const s=typeof handle==='string'?this.streams.get(handle):undefined;if(s){if(seconds!==undefined)s.audio.currentTime=seconds;return s.audio.currentTime;}if(handle!==this.trackName||!this.track)return 0;if(seconds!==undefined)this.track.currentTime=seconds;return this.track.currentTime;}
 sourceFree(handle:number|string){if(typeof handle==='string'&&this.streams.has(handle)){this.streamFree(handle);return;}if(handle===this.trackName){if(this.trackFade!==null)clearInterval(this.trackFade);this.trackFade=null;this.track?.pause();this.track?.removeAttribute('src');this.track?.load();this.track=null;this.trackName='';}else this.sourceStop(handle);}
 sourceSetLoop(handle:number|string){const s=typeof handle==='string'?this.streams.get(handle):undefined;if(s){s.audio.loop=true;return;}if(handle===this.trackName&&this.track)this.track.loop=true;}
 private releaseVoice(voice:AudioBufferSourceNode){const s=this.voices.get(voice);if(!s)return;voice.disconnect();s.gain.disconnect();this.voices.delete(voice);}
 private stopEffects(){for(const voice of this.voices.keys()){voice.stop();this.releaseVoice(voice);}}
 stop(){this.paused=false;this.menuList=null;for(const n of [...this.streams.keys()])this.streamFree(n);if(this.trackFade!==null)clearInterval(this.trackFade);this.trackFade=null;this.trackName='';for(const controller of this.loads)controller.abort();this.loops.clear();this.stopEffects();if(this.track){this.track.pause();this.track.removeAttribute('src');this.track.load();this.track=null;}}
 dispose(){this.stop();this.abortBgLoads();this.disposed=true;if(this.context)void this.context.close().catch(()=>{});}
}
