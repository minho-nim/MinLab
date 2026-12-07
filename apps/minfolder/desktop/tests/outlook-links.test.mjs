import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'

test('Outlook rules, overrides and multiple work folders keep one original', async () => {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../..', import.meta.url)),
    server: {host: '127.0.0.1', port: 0},
  })
  await server.listen()
  let browser
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox']})
    const page = await browser.newPage({viewport: {width: 1400, height: 900}})
    page.setDefaultTimeout(8000)
    function mockOutlook() {
      const source = {entryId: 'aa', storeId: 'bb', name: '완료확인 메일'}
      const messages = [
        {entryId: 'ab', subject: 'ATDT 완료 보고', sender: 'sender@example.test', received: '2026-12-07', attachments: ['완료확인서.xlsx']},
        {entryId: 'ac', subject: '기타 보고', sender: 'other@example.test', received: '2026-12-07', attachments: []},
      ]
      Object.defineProperty(window, '__TAURI_INTERNALS__', {configurable: true, set(internals) {
        const original = internals.invoke
        internals.invoke = (cmd, args) => {
          if (cmd !== 'outlook_request') return original(cmd, args)
          demo.calls.push({cmd, args})
          if (args.request.action === 'pick') return Promise.resolve(source)
          if (args.request.action === 'list') return Promise.resolve({messages, limited: false})
          return Promise.resolve(null)
        }
        Object.defineProperty(window, '__TAURI_INTERNALS__', {value: internals, writable: true})
      }})
    }
    await page.addInitScript(`(${mockOutlook})(); (${installDemo})({mode:'native', view:'map'});`)
    await page.goto(server.resolvedUrls.local[0] + 'desktop/index.html')
    await page.locator('#connect').click()
    await page.locator('#outlook-links-open').click()
    await page.locator('#outlook-pick').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('2통'))
    await page.getByText('이 업무 폴더의 자동 연결 조건').click()
    await page.locator('#outlook-rule-subject').fill('ATDT')
    await page.locator('#outlook-rule-attachment').fill('완료확인서')
    await page.locator('#outlook-save-rule').click()
    const mail = page.locator('#outlook-list button').filter({hasText: 'ATDT 완료 보고'})
    await mail.click()
    assert.equal(await page.locator('#outlook-list button').count(), 1)
    assert.match(await page.locator('#outlook-metadata').textContent(), /제목 · 첨부파일명 일치/)
    assert.equal(await page.evaluate(() => demo.calls.filter(call => call.args?.request?.action === 'open').length), 0)
    await page.locator('#outlook-original').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('원본을 열었어요'))
    assert.deepEqual(await page.evaluate(() => demo.calls.find(call => call.args?.request?.action === 'open').args.request),
      {action: 'open', entryId: 'ab', storeId: 'bb'})

    await page.locator('#outlook-close').click()
    await page.locator('.map-folder').getByRole('button', {name: '총괄장', exact: true}).click()
    await page.locator('#outlook-links-open').click()
    await page.locator('#outlook-mode').selectOption('all')
    await mail.click()
    await page.locator('#outlook-toggle').click()
    await page.locator('#outlook-mode').selectOption('related')
    await mail.waitFor()
    await mail.click()
    await page.locator('#outlook-toggle').click()
    await page.locator('#outlook-refresh').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('2통'))
    assert.equal(await page.locator('#outlook-list button').count(), 0)
    await page.locator('#outlook-mode').selectOption('review')
    assert.equal(await page.locator('#outlook-list button').count(), 1)
    assert.match(await page.locator('#outlook-list').textContent(), /기타 보고/)
    await page.reload()
    await page.locator('#outlook-links-open').click()
    assert.match(await page.locator('#outlook-source').textContent(), /완료확인 메일/)
  } finally {
    await browser?.close()
    await server.close()
  }
})
