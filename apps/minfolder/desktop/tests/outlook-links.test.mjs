import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'

test('Inline Outlook panels keep browsing active and relocate links without moving the original', async () => {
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
          if (args.request.action === 'pick') return Promise.resolve(demo.cancelOutlookPick ? null : source)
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
    assert.equal(await page.locator('#outlook-links[open]').count(), 0)
    assert.equal(await page.locator('.map-panel').isVisible(), true)
    await page.evaluate(() => { demo.cancelOutlookPick = true })
    await page.locator('#outlook-connect').click()
    assert.match(await page.locator('#outlook-status').textContent(), /선택을 취소/)
    assert.equal(await page.locator('#outlook-mode').isVisible(), false)
    await page.evaluate(() => { demo.cancelOutlookPick = false })
    await page.locator('#outlook-connect').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('2통'))
    assert.equal(await page.locator('#outlook-links[open]').count(), 0)
    assert.equal(await page.locator('#outlook-mode').inputValue(), 'all')
    assert.equal(await page.locator('#outlook-list [data-id]').count(), 2)
    await page.locator('#outlook-settings-open').click()
    await page.getByText('이 업무 폴더의 자동 연결 조건').click()
    await page.locator('#outlook-rule-subject').fill('ATDT')
    await page.locator('#outlook-rule-attachment').fill('완료확인서')
    await page.locator('#outlook-save-rule').click()
    await page.locator('#outlook-settings-close').click()
    await page.locator('#outlook-tab-active').click()
    const mail = page.locator('#outlook-list [data-id]').filter({hasText: 'ATDT 완료 보고'})
    await mail.click()
    assert.equal(await page.locator('#outlook-list [data-id]').count(), 1)
    assert.match(await page.locator('#outlook-reason').textContent(), /제목 · 첨부파일명 일치/)
    assert.equal(await page.evaluate(() => demo.calls.filter(call => call.args?.request?.action === 'open').length), 0)
    await page.locator('#outlook-original').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('원본을 열었어요'))
    assert.deepEqual(await page.evaluate(() => demo.calls.find(call => call.args?.request?.action === 'open').args.request),
      {action: 'open', entryId: 'ab', storeId: 'bb'})

    await page.locator('#outlook-relocate').click()
    const picker = page.getByRole('dialog', {name: '메일 연결 위치 변경'})
    await picker.getByRole('button', {name: /총괄장/}).click()
    assert.match(await page.locator('#outlook-status').textContent(), /연결 위치를 바꿨어요/)
    assert.equal(await page.locator('#outlook-list [data-id]').count(), 0)

    const archive = page.locator('.map-folder').getByRole('button', {name: '총괄장', exact: true})
    await archive.click()
    await mail.waitFor()
    assert.match(await page.locator('#outlook-path').textContent(), /총괄장/)
    assert.equal(await page.locator('#outlook-detail').isVisible(), false)
    await mail.click()
    assert.match(await page.locator('#outlook-reason').textContent(), /직접 연결/)
    await page.locator('#outlook-toggle').click()
    await page.locator('#outlook-refresh').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('2통'))
    assert.equal(await page.locator('#outlook-list [data-id]').count(), 0)
    await page.locator('#outlook-browse-mail').click()
    assert.equal(await page.locator('#outlook-mode').inputValue(), 'all')
    await page.locator('#outlook-mode').selectOption({label: '미연결 메일'})
    await page.getByRole('button', {name: '기타 보고 · 이 업무에 연결'}).click()
    assert.equal(await page.locator('#outlook-list [data-id]').count(), 1)
    assert.equal(await page.locator('#outlook-detail').isVisible(), false)
    await page.locator('#outlook-tab-active').click()
    assert.match(await page.locator('#outlook-list').textContent(), /기타 보고/)
    await page.locator('#outlook-mode').selectOption('all')
    assert.equal(await page.locator('.outlook-row').filter({hasText: '기타 보고'}).getByText('연결됨').isVisible(), true)
    await page.locator('#outlook-close').click()
    assert.equal(await page.locator('#files').isVisible(), true)
    assert.equal(await page.locator('#transfer-panel').isVisible(), true)
    assert.equal(await page.locator('#outlook-pane').isVisible(), false)
    await page.reload()
    await page.locator('#outlook-links-open').click()
    assert.match(await page.locator('#outlook-source').textContent(), /완료확인 메일/)
    await archive.click()
    assert.match(await page.locator('#outlook-list').textContent(), /기타 보고/)
  } finally {
    await browser?.close()
    await server.close()
  }
})
