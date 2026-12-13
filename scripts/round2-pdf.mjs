// Renders docs/BriefReady_Round2_Submission.html to the 8-page submission PDF.
/* global document */
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto('file:///C:/Coding/Reqwise/docs/BriefReady_Round2_Submission.html', { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
const broken = await page.evaluate(() => [...document.images].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src')))
if (broken.length) throw new Error('Broken images: ' + broken.join(', '))
await page.pdf({
  path: 'BriefReady_Round2_Submission.pdf',
  width: '210mm',
  height: '297mm',
  printBackground: true,
  margin: { top: '0', bottom: '0', left: '0', right: '0' },
})
await browser.close()
console.log('Rendered BriefReady_Round2_Submission.pdf')