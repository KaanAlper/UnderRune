import {test,expect} from '@playwright/test';
/** Chapter 5's battles run on the chapter's own compiled code: launch, play into an enemy turn, pause and leave. */
for(const [id,name] of [['ch5-224','Pink'],['ch5-225','Flowery']] as const)test(`${name} launches from the deck and plays into an attack`,async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?demo=1&seed=5');for(const label of ['DELTARUNE remote','Connect DELTARUNE','Connect device'])await page.getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:'Chapter 5',exact:true}).click();await page.locator('#boss-select').selectOption(id);await page.getByRole('button',{name:new RegExp(`^Battle .* ${id}$`)}).click();
 await page.getByRole('button',{name:'START BATTLE',exact:true}).click();await expect(page.locator('#status')).toContainText(name,{timeout:40000});
 // Frames are driven directly: a software renderer is slower than the game.
 const state=await page.evaluate(()=>{const b=(window as any).__underrune.inspect(),rt=b.rt,g=rt.globals;let attacked=false;for(let f=0;f<2200&&!attacked;f++){for(let c=1;c<4;c++)g.hp[c]=g.maxhp[c];if(f%6===0)rt.input.pressed.add(90);b.step();rt.draw();attacked=g.mnfight===2&&b.turn===0;}return {attacked,phase:b.phase,objects:rt.instances.length};});
 expect(state.attacked).toBe(true);expect(state.objects).toBeGreaterThan(20);
 await page.locator('#screen').screenshot({path:`test-results/source-${id}.png`});
 await page.keyboard.press('p');await expect(page.locator('#status')).toContainText('paused');await expect(page.locator('#error')).toBeHidden();expect(errors).toEqual([]);
});
