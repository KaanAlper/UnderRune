import {test,expect} from '@playwright/test';
for(const [chapter,id,name,count] of [
 [3,'ch3-113','Lanino & Elnina',14],
 [3,'ch3-114','Rouxls (Ch3)',4],
 [3,'ch3-121','Tenna',10],
 [3,'ch3-133','Tenna (Board 4)',1],
 [3,'ch3-134','Shadowguy & Tenna',4],
 [3,'ch3-135','Zapper & Tenna',1],
 [3,'ch3-141','Lanino & Elnina (Rematch)',6],
 [4,'ch4-160','Hammer of Justice',19],
 [4,'ch4-174','Jackenstein',11],
 [4,'ch4-175','Titan',11],
 [4,'ch4-177','Titan Spawn',3],
 [4,'ch4-178','Lanino & Elnina (Dojo)',6],
 [4,'ch4-183','HolywaterCooler',4],
 [5,'ch5-206','Netskie',4],[5,'ch5-207','Terakota',5],[5,'ch5-220','Aqua',4],[5,'ch5-221','Orange & Green',4],
 [5,'ch5-222','Blue & Yellow',4],[5,'ch5-223','Seth & Aqua',8],[5,'ch5-224','Pink',20],[5,'ch5-225','Flowery',15],[5,'ch5-229','Netskie (Foxhunt)',5],
] as const)test(`${name} exposes selectable practice attacks and launches the selected one`,async({page})=>{
 test.setTimeout(60000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.UNDERRUNE_PUBLIC_URL??'http://127.0.0.1:5173/?demo=1');
 for(const label of ['DELTARUNE remote','Connect DELTARUNE','Connect device'])await page.getByRole('button',{name:label,exact:true}).click();await page.getByRole('button',{name:'Chapter '+chapter,exact:true}).click();await page.locator('#boss-select').selectOption(id);
 const select=page.getByRole('combobox',{name:'Practice pattern',exact:true});await expect(select).toBeEnabled();await expect(select.locator('option')).toHaveCount(count);await select.selectOption(String(count-1));const selected=await select.locator('option:checked').innerText();await page.getByRole('button',{name:'Practice selected boss',exact:true}).click();await page.getByRole('button',{name:'START PRACTICE',exact:true}).click();
 await expect(page.locator('#loading')).toBeHidden({timeout:25000});await expect(page.locator('#status')).toContainText(selected);await expect(page.locator('#status')).toContainText('PRACTICE');await page.waitForTimeout(1800);await expect(page.locator('#error')).toBeHidden();expect(errors).toEqual([]);
});
