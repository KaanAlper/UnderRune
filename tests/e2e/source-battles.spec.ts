import {test,expect} from '@playwright/test';
/** Compiled-chapter battles (Chapter 4 and Chapter 5): launch, play into an enemy turn, pause and leave. */
const BATTLES:[number,string,string][]=[
 [4,'ch4-174','Jackenstein'],[4,'ch4-175','Titan'],[4,'ch4-177','Titan Spawn'],[4,'ch4-178','Lanino & Elnina'],[4,'ch4-183','HolywaterCooler'],
 [5,'ch5-206','Netskie'],[5,'ch5-207','Terakota'],[5,'ch5-220','Aqua'],[5,'ch5-221','Orange & Green'],[5,'ch5-222','Blue & Yellow'],
 [5,'ch5-223','Seth & Aqua'],[5,'ch5-224','Pink'],[5,'ch5-225','Flowery'],[5,'ch5-229','Netskie'],
];
for(const [chapter,id,name] of BATTLES)test(`${name} (${id}) launches from the deck and plays into an attack`,async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?demo=1&seed=5');for(const label of ['DELTARUNE remote','Connect DELTARUNE','Connect device'])await page.getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:`Chapter ${chapter}`,exact:true}).click();await page.locator('#boss-select').selectOption(id);await page.getByRole('button',{name:new RegExp(`^Battle .* ${id}$`)}).click();
 await page.getByRole('button',{name:'START BATTLE',exact:true}).click();await expect(page.locator('#status')).toContainText(name,{timeout:40000});
 // Frames are driven directly: a software renderer is slower than the game.
 const state=await page.evaluate(()=>{const b=(window as any).__underrune.inspect(),rt=b.rt,g=rt.globals;let attacked=false;for(let f=0;f<2200&&!attacked;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];if(f%6===0)rt.input.pressed.add(90);b.step();rt.draw();attacked=g.mnfight===2&&b.turn===0;}for(let f=0;f<45&&attacked;f++){for(let c=1;c<4;c++)if(g.maxhp[c])g.hp[c]=g.maxhp[c];b.step();rt.draw();}return {attacked,phase:b.phase,objects:rt.instances.length};});
 expect(state.attacked).toBe(true);expect(state.objects).toBeGreaterThan(15);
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
