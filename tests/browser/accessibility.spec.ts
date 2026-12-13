import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('WCAG-tagged automated checks for the main screens and reply dialog',async({page})=>{
  const results: { screen:string; violations: { id:string; impact:string|null|undefined; help:string; nodes:unknown[] }[] }[]=[]
  async function check(screen:string) {
    const data=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    results.push({screen,violations:data.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))})
  }
  test.setTimeout(90000)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('./');await check('Landing')
  await page.getByRole('link',{name:'Dashboard',exact:true}).click();await check('Empty dashboard')
  await page.getByRole('link',{name:'New brief',exact:true}).first().click();await check('New brief')
  await page.getByRole('button',{name:'Load pottery example'}).click()
  await page.getByRole('button',{name:'Analyse request'}).click()
  await page.getByRole('button',{name:'Inspect Schedule',exact:true}).click();await check('Review desktop')
  await page.getByRole('button',{name:/Client questions/}).click()
  await page.getByRole('button',{name:'Record client reply'}).first().click()
  await page.getByLabel('Client reply',{exact:true}).fill('Use our existing booking link.')
  await page.getByRole('button',{name:'Preview change'}).click();await check('Client reply preview')
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:'Settings',exact:true}).click();await check('Privacy and settings')
  await page.setViewportSize({width:390,height:844});await page.getByRole('link',{name:'Current brief'}).click();await check('Review mobile')
  await test.info().attach('accessibility', { body: JSON.stringify(results,null,2), contentType: 'application/json' })
  expect(results.filter(r=>r.violations.length),JSON.stringify(results.filter(r=>r.violations.length))).toEqual([])
})
