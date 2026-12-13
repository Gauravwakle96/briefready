import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const quiet = 'The gallery opening should have a quiet hour for visitors.'

async function intake(page: Page, text: string) {
  await page.goto('/#new')
  await page.getByLabel('Original client request').fill(text)
  await expect(page.getByRole('radio', { name: 'Local only' })).toBeChecked()
}

async function optIn(page: Page) {
  await page.getByRole('radio', { name: 'AI-assisted' }).check()
  await expect(page.getByText(/go to Google Gemini and may also go to Groq/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Gemini data terms' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Groq data policy' })).toBeVisible()
  await page.getByRole('checkbox', { name: /redacted and I have permission/ }).check()
}

test('local mode makes no analysis POST to the server', async ({ page }) => {
  let count = 0
  page.on('request', r => { if (r.url().includes('/api/ai/analyse')) count++ })
  await intake(page, 'Print 80 table cards. ' + quiet)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('region', { name: 'Requirements' })).toBeVisible()
  expect(count).toBe(0)
})

test('requires fresh consent, shows verified suggestions and supports deliberate confirmation', async ({ page }) => {
  const sent: string[] = []
  page.on('request', r => { if (r.url().includes('/api/ai/analyse')) sent.push(r.postData() ?? '') })
  await intake(page, quiet)
  await page.getByRole('radio', { name: 'AI-assisted' }).check()
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('alert')).toContainText('redacted')
  await page.getByRole('checkbox', { name: /redacted and I have permission/ }).check()
  await page.getByLabel('Original client request').fill('Exhibition planning. ' + quiet)
  await expect(page.getByRole('checkbox', { name: /redacted and I have permission/ })).not.toBeChecked()
  await optIn(page)
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(accessibility.violations).toEqual([])
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByText(/Google Gemini · gemini-3\.5-flash-lite · 1 suggestion/)).toContainText('1 failed local evidence')
  expect(sent).toHaveLength(1)
  expect(JSON.parse(sent[0])).toEqual({ text: 'Exhibition planning. ' + quiet, consent: { redacted: true, providers: ['gemini', 'groq'] } })
  await expect(page.getByRole('button', { name: /Inspect Rooftop construction/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Inspect Quiet hour for the gallery opening' }).click()
  await expect(page.locator('.source-sheet mark')).toHaveText(quiet)
  await expect(page.locator('.finding.active')).toContainText('AI suggestion')
  const results = page.getByRole('region', { name: 'Review outputs' })
  await results.getByRole('button', { name: 'Checklist', exact: true }).click()
  await expect(results).not.toContainText('quiet hour')
  await page.getByRole('button', { name: 'Correct finding' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Status' }).selectOption('confirmed')
  await dialog.getByRole('textbox', { name: 'Reviewed wording' }).fill('Schedule a quiet hour for visitors')
  await page.getByRole('button', { name: 'Save correction' }).click()
  await expect(results).toContainText('Schedule a quiet hour for visitors')
  await expect(results).toContainText('Reviewer wording')
})

test('falls back to Groq on a rate limit', async ({ page }) => {
  await intake(page, 'Secondary provider case. ' + quiet)
  await optIn(page)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByText(/Groq · openai\/gpt-oss-120b · 1 suggestion/)).toBeVisible()
})

test('falls back to local analysis when both providers are unavailable', async ({ page }) => {
  await intake(page, 'No provider case. Print 80 table cards.')
  await optIn(page)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByText('AI is temporarily unavailable. Showing local analysis.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Inspect 80 table cards' })).toBeVisible()
})

test('blocks obvious private input and preserves the local review', async ({ page }) => {
  const requests: string[] = []
  page.on('request', r => { if (r.method() === 'POST') requests.push(r.url()) })
  await intake(page, 'Print 80 table cards. Patient ID: ABCDEF-123.')
  await optIn(page)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByText(/providers received no request/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Inspect 80 table cards' })).toBeVisible()
  expect(requests).toEqual([])
})
