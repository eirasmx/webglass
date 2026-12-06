const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require('playwright')

const SCRIPT_PATH = path.join(__dirname, '..', 'src', 'webglass.js')
const SETTLE_MILLISECONDS = 500

let browser

before(async () => {
  browser = await chromium.launch()
})

after(async () => {
  await browser.close()
})

async function openPage(bodyHtml) {
  const page = await browser.newPage()
  await page.setContent(`
    <style>:root { --wg-render: true } .box { display: block; height: 100px }</style>
    ${bodyHtml}
  `)
  await page.addScriptTag({ path: SCRIPT_PATH })
  await page.waitForTimeout(SETTLE_MILLISECONDS)
  return page
}

function readFilterMapUrls(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('feImage')].map(image => image.getAttribute('href'))
  )
}

test('elements sharing a class each keep their own filter', async () => {
  const page = await openPage(`
    <div class="glass box" style="width: 100px"></div>
    <div class="glass box" style="width: 300px"></div>
  `)

  const filterWidths = await page.evaluate(() =>
    [...document.querySelectorAll('filter')].map(filter => filter.firstChild.getAttribute('width'))
  )
  const referencedFilterIds = await page.evaluate(() =>
    [...document.querySelectorAll('.wg-layer')].map(layer => layer.style.backdropFilter.match(/#([\w-]+)/)[1])
  )

  assert.deepEqual(filterWidths.sort(), ['100', '300'])
  assert.equal(new Set(referencedFilterIds).size, 2)
})

test('ids that differ only by punctuation do not collide', async () => {
  const page = await openPage(`
    <div id="my box" class="glass box" style="width: 100px"></div>
    <div id="my_box" class="glass box" style="width: 300px"></div>
  `)

  const filterCount = await page.evaluate(() => document.querySelectorAll('filter').length)

  assert.equal(filterCount, 2)
})

test('border-radius 50% matches the same radius in pixels', async () => {
  const percentPage = await openPage(
    '<div class="glass box" style="width: 200px; height: 200px; border-radius: 50%"></div>'
  )
  const pixelPage = await openPage(
    '<div class="glass box" style="width: 200px; height: 200px; border-radius: 100px"></div>'
  )

  const [percentMapUrl] = await readFilterMapUrls(percentPage)
  const [pixelMapUrl] = await readFilterMapUrls(pixelPage)

  assert.equal(percentMapUrl, pixelMapUrl)
})

test('border-radius 50% on a wide element becomes a pill', async () => {
  const percentPage = await openPage(
    '<div class="glass box" style="width: 300px; height: 100px; border-radius: 50%"></div>'
  )
  const pixelPage = await openPage(
    '<div class="glass box" style="width: 300px; height: 100px; border-radius: 50px"></div>'
  )

  const [percentMapUrl] = await readFilterMapUrls(percentPage)
  const [pixelMapUrl] = await readFilterMapUrls(pixelPage)

  assert.equal(percentMapUrl, pixelMapUrl)
})
