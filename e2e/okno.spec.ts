import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { odesa, world } from './world'

const answer = (page: Page) => page.getByTestId('answer')
function complaints(page: Page) {
  const list: string[] = []
  page.on('pageerror', (e) => list.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('503') && list.push(m.text()))
  return list
}

test('the first visit guesses the city; the best time is found and goes to the calendar', async ({ page }) => {
  const errors = complaints(page)
  await world(page)
  await page.goto('/')
  await expect(answer(page)).toHaveText(/\d\d:00–\d\d:00/)
  await expect(page.getByRole('combobox')).toHaveAttribute('placeholder', 'Одеса')
  await expect(page.locator('.window')).toHaveClass(/open/)
  await expect(page.getByText('Маяк', { exact: true })).toBeVisible()
  await expect(page.getByText('напрокат: Ровер')).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'У календар' }).click()
  const text = await readFile(await (await file).path(), 'utf8')
  expect(text).toContain('SUMMARY:Пробіжка')
  expect(text).toMatch(/DTSTART:\d{8}T\d{6}Z/)
  expect(errors).toEqual([])
})

test('a city is found, an activity changes the answer, the address keeps both', async ({ page }) => {
  await world(page)
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  await page.getByRole('combobox').fill('Одеса')
  await expect(page.getByRole('option').first()).toContainText('Одеська область')
  await page.getByRole('option', { name: /Техас/ }).click()
  await expect(page).toHaveURL(/-102\.37/)
  await page.getByRole('button', { name: 'Море' }).click()
  await expect(page.getByRole('heading', { name: 'Тут не вийде' })).toBeVisible()
  await page.getByRole('button', { name: 'Зорі' }).click()
  await expect(answer(page)).toBeVisible()
  await expect(page).toHaveURL(/a=stars/)
  await page.reload()
  await expect(page.getByText('Найкращий час для спостереження за зорями')).toBeVisible()
})

test('the main forecast is down: the spare one answers', async ({ page }) => {
  const w = await world(page)
  w.down.add('api.open-meteo.com')
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('це запасний із Норвегії')).toBeVisible()
})

test('sources are switched off by hand, and the site goes on', async ({ page }) => {
  await world(page)
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  const before = await answer(page).textContent()
  for (const s of await page.locator('.board').getByRole('switch').all()) await s.click()
  await expect(page.locator('.board').getByRole('switch', { checked: true })).toHaveCount(0)
  await expect(answer(page)).toHaveText(before!)
  await expect(page.getByText('попередня відповідь').first()).toBeVisible()
  const sw = page.getByRole('switch', { name: /CAMS/ })
  await sw.click()
  await expect(sw).toBeChecked()
})

test('without any connection the last answer is still there', async ({ page }) => {
  const w = await world(page)
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  const before = await answer(page).textContent()
  await page.waitForTimeout(500)
  w.down.add('*')
  await page.reload()
  await expect(answer(page)).toHaveText(before!)
})

test('nothing answers at all: the site says it honestly and does not fall', async ({ page }) => {
  const errors = complaints(page)
  const w = await world(page)
  w.down.add('*')
  await page.goto(odesa)
  await expect(page.getByText('не відповів').first()).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: /Прогнози не відповідають/ })).toBeVisible({ timeout: 20_000 })
  expect(errors).toEqual([])
})

test('the week is moved over with keys and with a finger', async ({ page }) => {
  await world(page)
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  const week = page.getByRole('slider', { name: 'Година тижня' })
  const at = async () => Number(await week.getAttribute('aria-valuenow'))
  const first = await at()
  await week.press('ArrowRight')
  expect(await at()).toBe(first + 1)
  await week.press('End')
  expect(await at()).toBe(167)
  const box = (await week.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.5)
  await page.mouse.down()
  expect(await at()).toBe(3 * 24 + 12)
  await page.mouse.move(box.x + box.width * 0.02, box.y + box.height * 0.65)
  await page.mouse.up()
  expect((await week.boundingBox())!.y).toBe(box.y) // it does not run from the finger
  expect(await at()).toBe(4 * 24)
  await expect(page.locator('.window')).not.toHaveClass(/open/) // midnight is not for running
})

test('phone: the week stands still under a finger at every hour', async ({ page }) => {
  await world(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  const week = page.getByRole('slider', { name: 'Година тижня' })
  await week.press('Home')
  const top = () => week.evaluate((e) => e.getBoundingClientRect().top + scrollY)
  const y = await top()
  for (let i = 0; i < 40; i++) {
    await week.press('ArrowRight')
    expect(await top()).toBe(y)
  }
})

test('saved cities are compared: the dry one is above the rainy one', async ({ page }) => {
  await world(page)
  await page.goto('/#p=60,24.9&n=Дощоград&a=run')
  await page.getByRole('button', { name: 'Зберегти місто' }).or(page.getByRole('heading', { name: 'Цього тижня не варто' })).first().waitFor()
  await page.evaluate(() => localStorage.setItem('okno-places', JSON.stringify([
    { name: 'Дощоград', region: '', country: '', lat: 60, lon: 24.9 }, { name: 'Одеса', region: '', country: '', lat: 46.48, lon: 30.73 }])))
  await page.reload()
  await expect(page.locator('.ranks li').first()).toContainText('Одеса')
})

test('every screen: nothing sticks out, the answer is seen at once', async ({ page }) => {
  await world(page)
  await page.goto(odesa)
  await expect(answer(page)).toBeVisible()
  for (const [width, height] of [[320, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 720], [2560, 1440]] as const) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}x${height}`).toBeLessThanOrEqual(width)
    await expect(answer(page)).toBeInViewport({ ratio: 1 })
    for (const name of ['У календар', 'Поділитися']) await page.getByRole('button', { name }).click({ trial: true, timeout: 3000 })
  }
})

test('the night is chosen by the blind and stays', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await world(page)
  await page.goto(odesa)
  await page.getByRole('switch', { name: 'Темна тема' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('switch', { name: 'Темна тема' })).toBeChecked()
})
