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
        {entryId: 'ab', conversationId:'thread', subject: 'ATDT 완료 보고', sender: 'sender@example.test', received: '2026-12-07', attachments: ['완료확인서.xlsx']},
        {entryId: 'ac', subject: '기타 보고', sender: 'other@example.test', received: '2026-12-07', attachments: []},
      ]
      Object.defineProperty(window, '__TAURI_INTERNALS__', {configurable: true, set(internals) {
        const original = internals.invoke
        internals.invoke = (cmd, args) => {
          if (cmd !== 'outlook_request') return original(cmd, args)
          demo.calls.push({cmd, args})
          if (args.request.action === 'defaults') return Promise.resolve([source, demo.newOutlookSource])
          if (args.request.action === 'pick') return Promise.resolve(demo.cancelOutlookPick ? null : demo.newOutlookSource ?? source)
          if (args.request.action === 'list') {
            if (demo.failOutlookList || demo.failFolder === args.request.entryId) return Promise.reject('지정한 Outlook 폴더를 읽지 못했어요.')
            if (args.request.entryId === source.entryId && demo.pagedInbox) {
              const older = args.request.offset > 0
              return Promise.resolve({messages:older?[]:[messages[0]], limited:!older, nextOffset:100,
                before:1796601600, ties:['ab'], anchor:'ab'})
            }
            if (args.request.entryId === source.entryId) return Promise.resolve({messages:demo.emptyInbox?[]:[...messages,...(demo.extraMail ?? [])], limited:false})
            const older = args.request.offset > 0
            if (older && (args.request.before !== 1796601600 || !args.request.ties.includes('ab'))) {
              return Promise.reject('저장한 이전 메일 위치가 전달되지 않았어요.')
            }
            return Promise.resolve({messages:[{...messages[0], subject:older?'과거 보낸 메일':'보낸 보고 (코아망)', recipients:['office@example.test'], entryId:older?'ad':'ab', sent:true}], limited:!older, nextOffset:100, anchor:'ab', before:1796601600, ties:['ab']})
          }
          if (args.request.action === 'open' && demo.failOutlookOpen) return Promise.reject('Outlook 원본을 열지 못했어요.')
          return Promise.resolve(null)
        }
        Object.defineProperty(window, '__TAURI_INTERNALS__', {value: internals, writable: true})
      }})
    }
    await page.addInitScript(`(${mockOutlook})(); (${installDemo})({mode:'native', view:'map'});`)
    await page.goto(server.resolvedUrls.local[0] + 'desktop/index.html')
    await page.locator('#connect').click()
    await page.getByRole('button',{name:'Outlook 메일',exact:true}).click()
    assert.equal(await page.locator('#outlook-links[open]').count(), 0)
    assert.equal(await page.locator('.map-panel').isVisible(), true)
    await page.evaluate(() => { demo.cancelOutlookPick = true })
    await page.locator('#outlook-connect').click()
    assert.match(await page.locator('#outlook-status').textContent(), /선택을 취소/)
    assert.equal(await page.locator('#outlook-mode').isVisible(), false)
    const savedMail = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('minfolder.outlook-links.v1:'))
      return key ? JSON.parse(localStorage.getItem(key)) : null
    })
    await page.evaluate(() => { demo.cancelOutlookPick = false; demo.failOutlookList = true })
    await page.locator('#outlook-connect').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('읽지 못했어요'))
    assert.equal(await savedMail(), null)
    assert.equal(await page.locator('#outlook-connect').isVisible(), true)
    await page.evaluate(() => { demo.failOutlookList = false })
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
    await page.locator('#outlook-mode').selectOption({label: '확인 필요'})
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
    const linkedMail = page.locator('#outlook-list [data-id]').filter({hasText: '기타 보고'})
    await linkedMail.waitFor()
    await page.locator('.map-folder').getByRole('button', {name: '업무자료', exact: true}).click()
    await page.locator('#outlook-mode').selectOption('all')
    await page.getByRole('button', {name: '기타 보고 · 이 업무에 연결'}).click()
    await archive.click()
    await page.locator('#outlook-tab-active').click()
    await linkedMail.click()
    const previous = await savedMail()
    assert.equal(previous.folders.filter(folder => folder.added.some(mail => mail.entryId === 'ac')).length, 2)
    assert.ok(previous.folders.some(folder => folder.rule.subject === 'ATDT'))
    await page.evaluate(() => { demo.failOutlookOpen = true })
    await page.locator('#outlook-original').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('원본을 열지 못했어요'))
    assert.deepEqual(await savedMail(), previous)

    await page.locator('#outlook-settings-open').click()
    await page.evaluate(() => {
      demo.newOutlookSource = {entryId: 'cd', storeId: 'ef', name: '다른 사서함의 작업 메일'}
      demo.failOutlookList = true
    })
    await page.locator('#outlook-pick').click()
    await page.waitForFunction(() => document.querySelector('#outlook-settings-status').textContent.includes('폴더를 읽지 못했어요'))
    assert.deepEqual(await savedMail(), previous)
    assert.match(await page.locator('#outlook-source').textContent(), /완료확인 메일/)
    await page.locator('#outlook-settings-close').click()
    await linkedMail.waitFor()

    await page.locator('#outlook-settings-open').click()
    await page.evaluate(() => { demo.failOutlookList = false })
    await page.locator('#outlook-pick').click()
    await page.waitForFunction(() => document.querySelector('#outlook-settings-status').textContent.includes('1통'))
    const replacement = await savedMail()
    assert.equal(replacement.sources.length, 2)
    assert.equal(replacement.messages.length, 3)
    assert.deepEqual(replacement.folders, previous.folders)
    await page.locator('#outlook-settings-close').click()
    await page.locator('#outlook-mode').selectOption('all')
    await page.locator('#outlook-list [data-id]').filter({hasText:'보낸 보고'}).dblclick()
    await page.waitForFunction(() => demo.calls.some(c => c.args?.request?.action === 'open' && c.args.request.storeId === 'ef'))
    await page.locator('#outlook-older').click()
    await page.locator('#outlook-list [data-id]').filter({hasText:'과거 보낸 메일'}).waitFor()
    await page.locator('#outlook-refresh').click()
    await page.waitForFunction(() => document.querySelector('#outlook-status').textContent.includes('3통'))
    assert.equal((await savedMail()).messages.length, 4)
    await page.locator('#outlook-settings-open').click()
    await page.locator('#outlook-add-defaults').click()
    await page.waitForFunction(() => document.querySelector('#outlook-settings-status').textContent.includes('3통'))
    assert.equal((await savedMail()).sources.length,2)
    const beforePartial = await savedMail()
    await page.evaluate(() => { demo.failFolder = demo.newOutlookSource.entryId })
    await page.locator('#outlook-add-defaults').click()
    await page.waitForFunction(() => document.querySelector('#outlook-settings-status').textContent.includes('읽지 못했어요'))
    const partial = await savedMail()
    assert.equal(partial.sources[0].generation,beforePartial.sources[0].generation+1)
    assert.deepEqual(partial.sources[1],beforePartial.sources[1])
    await page.evaluate(() => { delete demo.failFolder })

    await page.getByText('이 업무 폴더의 자동 연결 조건').click()
    await page.locator('#outlook-rule-subject').fill('Core망')
    await page.locator('#outlook-rule-attachment').fill('')
    await page.locator('#outlook-rule-recipient').fill('office@example.test')
    await page.locator('#outlook-save-rule').click()
    await page.locator('#outlook-settings-close').click()
    await page.locator('#outlook-tab-active').click()
    await page.locator('#outlook-list [data-id]').filter({hasText:'보낸 보고'}).waitFor()
    await page.locator('#outlook-mode').selectOption('review')
    await page.locator('#outlook-list [data-id]').filter({hasText:'ATDT'}).click()
    await page.locator('#outlook-reviewed').click()
    assert.equal(await page.locator('#outlook-list [data-id]').count(),0)
    await page.locator('#outlook-mode').selectOption('all')
    assert.equal(await page.locator('#outlook-list [data-id]').count(),4)

    // Review applies to the whole loaded queue, including rows past the display limit.
    await page.evaluate(() => {
      demo.extraMail = Array.from({length:125}, (_, i) => ({
        entryId:'old-'+i,subject:'기존 공지 '+i,sender:'office@example.test',received:'2026-11-01',
      }))
    })
    await page.locator('#outlook-refresh').click()
    await page.locator('#outlook-mode').selectOption('review')
    const bulk=page.getByRole('button',{name:'불러온 125통 분류 제외'})
    await bulk.waitFor()
    await page.evaluate(()=>demo.cancelConfirm=true)
    await bulk.click()
    assert.equal((await savedMail()).skipped,undefined)
    await page.evaluate(()=>demo.cancelConfirm=false)
    await bulk.click()
    assert.equal((await savedMail()).skipped.length,125)
    await page.locator('#outlook-undo').click()
    await bulk.waitFor()
    await bulk.click()
    await page.reload()
    await page.locator('#outlook-links-open').click()
    await page.locator('#outlook-mode').selectOption('done')
    await page.locator('#outlook-list [data-id]').filter({hasText:'기존 공지 0'}).click()
    assert.match(await page.locator('#outlook-reason').textContent(),/자동 분류 제외/)
    await page.locator('#outlook-settings-open').click()
    const rule=page.locator('#outlook-rule-subject')
    if(!await rule.isVisible())await page.getByText('이 업무 폴더의 자동 연결 조건').click()
    await rule.fill('기존 공지')
    await page.locator('#outlook-rule-recipient').fill('')
    await page.locator('#outlook-save-rule').click()
    await page.locator('#outlook-settings-close').click()
    await page.locator('#outlook-tab-active').click()
    assert.doesNotMatch(await page.locator('#outlook-list').textContent(),/기존 공지/)
    await page.evaluate(()=>demo.extraMail=[{entryId:'new-notice',subject:'새 공지',received:'2026-12-10'}])
    await page.locator('#outlook-refresh').click()
    await page.locator('#outlook-mode').selectOption('review')
    await page.getByRole('button',{name:'불러온 1통 분류 제외'}).waitFor()
    assert.match(await page.locator('#outlook-list').textContent(),/새 공지/)
    await page.locator('#outlook-mode').selectOption('all')
    const draggableMail=page.locator('#outlook-list [data-id]').filter({hasText:'새 공지'})
    for(const folderName of ['총괄장','계약별공사자료','총괄장']){
      const target=page.locator('.map-folder').getByRole('button',{name:folderName,exact:true})
      await draggableMail.dragTo(target)
    }
    const linkedFolders=(await savedMail()).folders.filter(folder=>folder.added.some(item=>item.entryId==='new-notice'))
    assert.equal(linkedFolders.length,2)
    assert.ok(linkedFolders.every(folder=>folder.added.filter(item=>item.entryId==='new-notice').length===1))
    assert.equal(await page.evaluate(() => demo.calls.filter(call => ['move_file', 'move_folder'].includes(call.cmd)).length), 0)
    await page.evaluate(()=>{demo.pagedInbox=true})
    await page.locator('#outlook-refresh').click()
    await page.waitForFunction(()=>!document.querySelector('#outlook-refresh').disabled)
    assert.ok((await savedMail()).messages.some(mail=>mail.entryId==='new-notice'))
    await page.locator('#outlook-older').click()
    await page.waitForFunction(()=>!document.querySelector('#outlook-refresh').disabled)
    assert.deepEqual((await savedMail()).messages.filter(mail=>mail.storeId==='bb').map(mail=>mail.entryId),['ab'])
    assert.ok((await savedMail()).messages.some(mail=>mail.storeId==='ef'))
    await page.evaluate(()=>{demo.pagedInbox=false;demo.emptyInbox=true})
    await page.locator('#outlook-refresh').click()
    await page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('minfolder.outlook-links.v1:')).some(k=>JSON.parse(localStorage[k]).messages.every(m=>m.storeId!=='bb')))
  } finally {
    await browser?.close()
    await server.close()
  }
})
