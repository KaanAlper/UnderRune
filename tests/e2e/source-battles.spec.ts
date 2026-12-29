import {test,expect} from '@playwright/test';
/** Compiled-chapter battles (Chapters 3, 4 and 5): launch, play into active combat/attack, pause and leave. */
const BATTLES:[number,string,string][]=[
 [3,'ch3-114','Rouxls'],[3,'ch3-121','Tenna'],[3,'ch3-133','Tenna'],[3,'ch3-134','Shadowguy & Tenna'],
 [3,'ch3-135','Zapper & Tenna'],[3,'ch3-141','Lanino & Elnina'],[3,'ch3-mantle','ERAM'],[3,'ch3-susiezilla','Susiezilla: Tenna'],
 [4,'ch4-174','Jackenstein'],[4,'ch4-175','Titan'],[4,'ch4-177','Titan Spawn'],[4,'ch4-178','Lanino & Elnina'],[4,'ch4-183','HolywaterCooler'],
 [5,'ch5-206','Netskie'],[5,'ch5-207','Terakota'],[5,'ch5-220','Aqua'],[5,'ch5-221','Orange & Green'],[5,'ch5-222','Blue & Yellow'],
 [5,'ch5-223','Seth & Aqua'],[5,'ch5-224','Pink'],[5,'ch5-225','Flowery'],[5,'ch5-229','Netskie'],
];
const ACTION_ROOMS=new Set(['ch3-mantle','ch3-susiezilla']);
const BOARD4_RESIST=new Set(['ch3-133','ch3-134','ch3-135']);
for(const [chapter,id,name] of BATTLES)test(`${name} (${id}) launches from the deck and plays into an attack`,async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?demo=1&seed=5');for(const label of ['DELTARUNE remote','Connect DELTARUNE','Connect device'])await page.getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:`Chapter ${chapter}`,exact:true}).click();await page.locator('#boss-select').selectOption(id);await page.getByRole('button',{name:new RegExp(`^Battle .* ${id}$`)}).click();
 await page.getByRole('button',{name:'START BATTLE',exact:true}).click();await expect(page.locator('#status')).toContainText(`${name} /`,{timeout:40000});
 // Frames are driven directly: a software renderer is slower than the game.
 const state=await page.evaluate(({id,actionRoom,board4Resist})=>{
  const b=(window as any).__underrune.inspect(),rt=b.rt,g=rt.globals;
  if(actionRoom){
   for(let f=0;f<240&&!b.outcome;f++){
    if(f%6===0)rt.input.pressed.add(90);
    if(f%24<12)rt.input.held.add(39);else rt.input.held.delete(39);
    b.step();rt.draw();
   }
   return {attacked:true,phase:b.phase,objects:rt.instances.length};
  }
  let attacked=false;
  for(let f=0;f<2200&&!attacked;f++){
   for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];
   if(f%6===0){
    if(board4Resist&&g.myfight===0&&g.charturn<3){
     if(g.bmenuno===0)g.bmenucoord[0][g.charturn]=1;
     else if(g.bmenuno===11||g.bmenuno===12||g.bmenuno===13)g.bmenucoord[g.bmenuno][g.charturn]=id==='ch3-133'?0:1;
     else if(g.bmenuno===9)g.bmenucoord[9][g.charturn]=1;
    }
    rt.input.pressed.add(90);
   }
   b.step();rt.draw();attacked=g.mnfight===2&&b.turn===0;
  }
  for(let f=0;f<45&&attacked;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];b.step();rt.draw();}
  return {attacked,phase:b.phase,objects:rt.instances.length};
 },{id,actionRoom:ACTION_ROOMS.has(id),board4Resist:BOARD4_RESIST.has(id)});
 expect(state.attacked).toBe(true);expect(state.objects).toBeGreaterThan(10);
 await page.locator('#screen').screenshot({path:`test-results/source-${id}.png`});
 await page.keyboard.press('p');await expect(page.locator('#status')).toContainText('paused');await expect(page.locator('#error')).toBeHidden();expect(errors).toEqual([]);
});
test('Orange & Green (ch5-221) Orange uppercut draws obj_glove_manager without crashing',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?demo=1&seed=5');for(const label of ['DELTARUNE remote','Connect DELTARUNE','Connect device'])await page.getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:'Chapter 5',exact:true}).click();await page.locator('#boss-select').selectOption('ch5-221');
 await page.locator('#attack-select').selectOption({label:'Orange uppercut'});await page.locator('#practice').click();
 await page.getByRole('button',{name:'START PRACTICE',exact:true}).click();await expect(page.locator('#status')).toContainText('Orange uppercut / PRACTICE',{timeout:40000});
 const state=await page.evaluate(()=>{const b=(window as any).__underrune.inspect(),rt=b.rt,g=rt.globals;let sawGlove=false;for(let f=0;f<240;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];b.step();rt.draw();if(rt.instances.some((i:any)=>i.object.name==='obj_glove_manager'))sawGlove=true;}return {sawGlove,phase:b.phase};});
 expect(state.sawGlove).toBe(true);await expect(page.locator('#error')).toBeHidden();expect(errors).toEqual([]);
});
