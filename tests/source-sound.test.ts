import {describe,expect,it} from 'vitest';
import {GmRuntime} from '../src/remake/gm/runtime';
import {createLanguage} from '../src/remake/source/language';
import {createSound} from '../src/remake/source/sound';

function scene(){
 const rt=new GmRuntime({get:()=>undefined,collisionCompat:false,roomSpeed:30},{seed:1}),names={sprites:[],sounds:['snd_a','snd_b','snd_charge','snd_c'],objects:[]};
 const playing=new Map<number,string>();let next=1;const log:string[]=[];
 rt.soundLoop=name=>{const h=next++;playing.set(h,name);return h;};
 rt.soundStop=handle=>{log.push('stop '+handle);for(const [h,n] of playing)if(h===handle||n===handle)playing.delete(h);};
 rt.sourceAudio={effect:name=>{const h=next++;playing.set(h,name);return h;},pitch:(h,v)=>{log.push(`pitch ${h} ${v}`);},volume:(h,v)=>{log.push(`volume ${h} ${v}`);},free:()=>{},music:n=>n,loop:()=>{},pause:()=>{},resume:()=>{},position:()=>0,playing:h=>playing.has(h as number)};
 return {rt,playing,log,audio:createSound(rt,createLanguage(rt,{},names),names)};
}
describe('source audio handles',()=>{
 it('stops the loop it started, not the sound resource with the same number',()=>{
  const {audio,playing}=scene();
  // Flowery's dash: a charge loop per dash, each stopped when it is released.
  for(let dash=0;dash<4;dash++){const h=audio.audio_play_sound(0,0,'snd_charge',50,1);expect(playing.size).toBe(1);expect(audio.audio_is_playing(0,0,h)).toBe(true);audio.audio_stop_sound(0,0,h);expect(playing.size).toBe(0);expect(audio.audio_is_playing(0,0,h)).toBe(false);}
 });
 it('sends pitch and volume to the playing voice',()=>{
  const {audio,log}=scene();const h=audio.audio_play_sound(0,0,'snd_a',50,0);
  audio.audio_sound_pitch(0,0,h,.5);audio.audio_sound_gain(0,0,h,.25,0);expect(log).toEqual(['pitch 1 0.5','volume 1 0.25']);
 });
 it('still accepts a sound by its resource name or number',()=>{
  const {audio,log}=scene();audio.audio_stop_sound(0,0,'snd_b');audio.audio_stop_sound(0,0,1);expect(log).toEqual(['stop snd_b','stop snd_b']);
 });
});
