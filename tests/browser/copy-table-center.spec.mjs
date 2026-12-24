import { test, expect } from './fixtures.mjs'

const scene = page => page.evaluate(() => window.demo.model.getValue().scene.children)
const writes = page => page.evaluate(() => window.demo.allUpdates.length)
async function open(page) {
  await page.goto('/examples/doca/?no-header')
  await page.waitForFunction(() => window.demo?.handle)
  await page.evaluate(() => window.demo.model.remove(window.demo.model.getValue().scene.children.map(item => item.id)))
}

for (const command of ['duplicate', 'clipboard']) test('retro template card stays nearby on ' + command, async ({ page, context }, info) => {
  await open(page)
  const peer = await context.newPage()
  await peer.goto(await page.evaluate(() => window.demo.link))
  await peer.waitForFunction(() => window.demo?.handle)
  const transformed = command === 'clipboard'
  const id = await page.evaluate(async transformed => {
    const { createTemplate } = await import('/src/editor/runtime/thinking/templates.ts')
    const { translate } = await import('/src/i18n/translate.ts')
    const template = createTemplate('retro', 640, 360, key => translate('zh', key))
    if (transformed) template.set({ scaleX: 1.25, scaleY: 1.5 })
    const id = template.children[0].id
    window.demo.handle.addElement(template.toJSON())
    template.destroy()
    window.demo.handle.flush()
    window.demo.handle.select([])
    return id
  }, transformed)
  const before = await scene(page)
  await expect.poll(() => scene(peer)).toEqual(before)
  if (transformed) {
    await page.locator('.zoom-controls [aria-label="放大"]').click()
    await page.evaluate(id => { window.demo.handle.select([id]); document.querySelector('.canvas-app').focus() }, id)
    await page.evaluate(() => {
      const clipboardData = new DataTransfer()
      for (const type of ['copy', 'paste']) {
        const event = new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true })
        document.activeElement.dispatchEvent(event)
        if (!event.defaultPrevented) throw Error(type)
      }
    })
  } else {
    await page.locator('.canvas-host').click({ position: { x: 410, y: 245 } })
    await expect.poll(() => page.evaluate(() => window.demo.handle.getSelection()[0]?.id)).toBe(id)
    await page.locator('.selection-actions [aria-label="复制"]').click()
  }
  await page.evaluate(() => window.demo.handle.flush())
  await page.screenshot({ path: info.outputPath('copy.png') })
  const after = await scene(page), copy = after.at(-1)
  expect(after).toHaveLength(2)
  expect(after[0]).toEqual(before[0])
  expect(copy.id).not.toBe(id)
  expect(copy.children[0].id).not.toBe(before[0].children[0].children[0].id)
  expect(copy.x).toBeCloseTo(640 - 320 * (transformed ? 1.25 : 1) + 16)
  expect(copy.y).toBeCloseTo(360 - 140 * (transformed ? 1.5 : 1) + 16)
  if (transformed) { expect(copy.scaleX).toBeCloseTo(1.25); expect(copy.scaleY).toBeCloseTo(1.5) }
  expect(await page.evaluate(() => window.demo.handle.getSelection().map(item => item.id))).toEqual([copy.id])
  await expect.poll(() => scene(peer)).toEqual(after)
  await page.evaluate(() => window.demo.handle.undo())
  await expect.poll(() => scene(peer)).toEqual(before)
  expect(await writes(peer)).toBe(0)
})

test('table rails and menus stay attached through editing, selection and panning', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1040 })
  await open(page)
  await page.evaluate(async () => {
    const { makeTable } = await import('/src/editor/runtime/thinking/scene.ts')
    const table = makeTable(580, 460, 4, 2, ['Next action', 'Owner'])
    const { id } = window.demo.handle.addElement(table.toJSON())
    table.destroy()
    window.demo.handle.select([id])
  })
  const layer = page.locator('.table-axis-layer')
  const checkRails = async () => {
    await expect.poll(() => layer.evaluate(el => {
      const table = el.getBoundingClientRect()
      return [...el.querySelectorAll('.table-axis-rail')].every(rail => {
        const r = rail.getBoundingClientRect()
        return rail.classList.contains('is-column') ? r.bottom === table.top : r.right === table.left
      })
    })).toBe(true)
  }
  await checkRails()
  const table = await layer.boundingBox()
  await page.mouse.click(table.x + 40, table.y + 20)
  await expect(page.locator('[data-slate-editor]')).toBeVisible()
  await checkRails()
  for (const axis of ['column', 'row']) {
    const rail = layer.locator('.table-axis-rail.is-' + axis).nth(1)
    await rail.click()
    const menu = page.locator('.table-axis-menu')
    await expect(menu).toBeVisible()
    const checkMenu = async () => {
      await checkRails()
      await expect.poll(async () => {
        const b = await menu.boundingBox(), r = await rail.boundingBox()
        return axis === 'column' ? [b.x - r.x, b.y + b.height - r.y] : [b.x + b.width - r.x, b.y - r.y]
      }).toEqual([0, 0])
    }
    await checkMenu()
    await page.screenshot({ path: info.outputPath('flush-' + axis + '.png'), animations: 'disabled' })
    const before = await rail.boundingBox()
    await page.mouse.move(1000, 720)
    await page.mouse.wheel(20, 12)
    await expect.poll(async () => (await rail.boundingBox()).x).not.toBe(before.x)
    await checkMenu()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await checkRails()
  }
})

test('row and column menus fit the embedded stage without covering a second toolbar', async ({ page }, info) => {
  await open(page)
  await page.evaluate(async () => {
    const { makeTable } = await import('/src/editor/runtime/thinking/scene.ts')
    Object.assign(document.querySelector('.canvas-app').style, { width: '540px', height: '300px', minHeight: '0' })
    const table = makeTable(156, 94, 4, 2, ['Next action', 'Owner', 'Gather observations', 'Maya', 'Review the budget', 'Sam', 'Finish the kickoff deck', 'Alex'])
    const { id } = window.demo.handle.addElement(table.toJSON())
    table.destroy()
    window.demo.handle.flush()
    window.demo.handle.select([id])
  })
  const initial = await writes(page)
  for (const axis of ['column', 'row']) {
    await page.locator('.table-axis-rail.is-' + axis).nth(1).click()
    const menu = page.locator('.table-axis-menu')
    await expect(menu).toBeVisible()
    await page.screenshot({ path: info.outputPath(axis + '.png'), animations: 'disabled' })
    await expect(page.locator('.table-cell-toolbar')).toBeHidden()
    await expect(page.locator('.table-axis-rail.is-active')).toHaveCount(1)
    await expect(page.locator('.table-axis-rail.is-' + axis).nth(1)).toHaveClass(/is-active/)
    expect(await page.evaluate(() => window.demo.handle.getSelection().length)).toBe(axis === 'column' ? 4 : 2)
    for (const width of [475, 540]) {
      await page.locator('.canvas-app').evaluate((el, w) => { el.style.width = w + 'px' }, width)
      await expect.poll(() => menu.evaluate(el => {
        const b = el.getBoundingClientRect(), s = el.closest('.canvas-stage').getBoundingClientRect()
        return b.left >= s.left && b.top >= s.top && b.bottom <= s.bottom && b.right <= s.right
      })).toBe(true)
    }
    const last = menu.getByRole('menuitem').last()
    await last.scrollIntoViewIfNeeded()
    await last.click({ trial: true, timeout: 3000 })
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(page.locator('.table-cell-toolbar')).toBeVisible()
  }
  await page.evaluate(() => window.demo.handle.flush())
  expect(await writes(page)).toBe(initial)
})

test('center ignores hidden items and preserves zoom in edit, readonly and empty scenes', async ({ page }) => {
  await open(page)
  const center = page.getByRole('button', { name: '定位到内容中心' })
  const midpoint = () => page.evaluate(() => {
    const b = document.querySelector('.canvas-host').getBoundingClientRect()
    return window.demo.handle.clientToScene({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
  })
  const empty = await midpoint()
  await center.click({ timeout: 3000 })
  expect(await midpoint()).toEqual(empty)
  await page.evaluate(() => {
    for (const x of [-2200, 400, 9000]) window.demo.handle.addElement({ tag: 'Rect', x, y: 150, width: 100, height: 50, fill: 'blue', visible: x !== 9000 })
    window.demo.handle.flush()
  })
  const initial = await writes(page)
  for (const mode of ['edit', 'readonly']) {
    await page.evaluate(mode => window.demo.setMode(mode), mode)
    await page.locator('.zoom-controls [aria-label="放大"]').click()
    await page.locator('.canvas-host').hover()
    await page.mouse.wheel(140, 80)
    await expect.poll(async () => (await midpoint()).x).not.toBeCloseTo(-850)
    const zoom = await page.locator('.zoom-value').innerText()
    await center.click()
    await expect.poll(async () => (await midpoint()).x).toBeCloseTo(-850)
    expect((await midpoint()).y).toBeCloseTo(175)
    await expect(page.locator('.zoom-value')).toHaveText(zoom)
    await page.evaluate(() => window.demo.handle.flush())
    expect(await writes(page)).toBe(initial)
  }
})
