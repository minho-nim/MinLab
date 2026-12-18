const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/코아망|core\s*망/gu, '코어망')
const fields = [
  ['subject', '제목'],
  ['sender', '보낸 사람 주소'],
  ['recipient', '받는 사람'],
  ['attachment', '첨부파일명'],
]

function matchingFields(mail, rule) {
  const configured = fields.filter(([key]) => normalize(rule[key]))
  const values = {
    subject: [mail.subject],
    sender: [mail.sender],
    recipient: mail.recipients ?? [],
    attachment: mail.attachments ?? [],
  }
  if (!configured.length || !configured.every(([key]) =>
    values[key].some(value => normalize(value).includes(normalize(rule[key]))),
  )) return []
  return configured.map(([, label]) => label)
}

const empty = () => ({source: null, messages: [], folders: [], refreshedAt: null, limited: false})
const storageKey = root => 'minfolder.outlook-links.v1:' + root
const mailKey = mail => JSON.stringify([mail.storeId, mail.entryId])
function read(root) {
  const data = JSON.parse(localStorage.getItem(storageKey(root))) ?? empty()
  if (!data.sources) {
    const storeId = data.source?.storeId
    data.sources = data.source ? [{...data.source, limited: data.limited}] : []
    for (const mail of data.messages) Object.assign(mail, {storeId, folderId:data.source?.entryId})
    for (const folder of data.folders) {
      for (const mail of folder.added) Object.assign(mail, {storeId, folderId:data.source?.entryId})
      folder.excluded = folder.excluded.map(entryId => mailKey({storeId, entryId}))
    }
  }
  return data
}
const write = (root, data) => localStorage.setItem(storageKey(root), JSON.stringify(data))

export function relocateMailFolders(root, from, to) {
  const data = read(root)
  const match = folder => folder.path === from || folder.path.startsWith(from + '\\')
  if (!data.folders.some(match)) return
  data.folders = data.folders.map(folder => match(folder)
    ? {...folder, path: to + folder.path.slice(from.length)} : folder)
  write(root, data)
}

export function setupOutlookLinks({invoke, isNative, confirm, pickFolder, startMailDrag}) {
  const $ = id => document.getElementById(id)
  const launch = $('outlook-links-open')
  launch.hidden = !isNative
  if (!isNative) return
  const top = $('outlook-top')
  top.hidden = false
  top.title = '기준 폴더를 연결하고 관련 메일을 봅니다.'
  top.onclick = () => {
    document.querySelector('.explorer-space-toggle[aria-pressed="true"]')?.click()
    document.querySelector('.graph-space-toggle[aria-pressed="true"]')?.click()
    launch.click()
  }
  const dialog = $('outlook-links')
  const list = $('outlook-list')
  const detail = $('outlook-detail')
  const filesPane = document.querySelector('.files-panel')
  const transferPane = $('transfer-panel')
  const mailPane = $('outlook-pane')
  const detailsPane = $('outlook-details-pane')
  const modePicker = $('outlook-mode')
  let context, root, path, data, selected
  let skipped = new Set(), lastReview = null
  let rowLimit = 100
  let busy = false
  let showingMail = false
  let invalidated = false

  const status = message => {
    $('outlook-status').textContent = message
    $('outlook-settings-status').textContent = message
  }
  const request = (action, ids = {}) => invoke('outlook_request', {request: {action, ...ids}})
  const folderAt = folderPath => data.folders.find(folder => folder.path === folderPath)
    ?? {path: folderPath, rule: {}, added: [], excluded: []}
  const current = () => folderAt(path)
  const isLinked = (mail, folder) => !folder.excluded.includes(mailKey(mail))
    && (folder.added.some(item => mailKey(item) === mailKey(mail))
      || (!skipped.has(mailKey(mail)) && matchingFields(mail, folder.rule).length > 0))

  function commit(next) {
    write(root, next)
    data = next
    skipped = new Set(next.skipped ?? [])
  }

  function updateFolders(...folders) {
    const changedPaths = new Set(folders.map(folder => folder.path))
    commit({...data, folders: [...data.folders.filter(item => !changedPaths.has(item.path)), ...folders]})
  }

  function withLink(folder, mail, linked) {
    const added = folder.added.filter(item => mailKey(item) !== mailKey(mail))
    const excluded = folder.excluded.filter(id => id !== mailKey(mail))
    if (linked) added.push(mail)
    else excluded.push(mailKey(mail))
    return {...folder, added, excluded}
  }

  function showWorkspace(active) {
    showingMail = active
    filesPane.hidden = transferPane.hidden = active
    mailPane.hidden = detailsPane.hidden = !active
  }

  function showDetail(mail) {
    selected = mail
    const folder = current()
    const linked = isLinked(mail, folder)
    const manual = folder.added.some(item => mailKey(item) === mailKey(mail))
    const reason = manual ? '직접 연결' : linked ? matchingFields(mail, folder.rule).join(' · ') + ' 일치' : '미연결'
    $('outlook-subject').textContent = mail.subject || '(제목 없음)'
    $('outlook-metadata').textContent = [
      mail.sent ? '보냄 · ' + (mail.recipients?.join(', ') || '받는 사람 정보 미수신') : '받음 · ' + (mail.sender || '보낸 사람 정보 미수신'),
      new Date(mail.received).toLocaleString('ko-KR'),
    ].join(' · ')
    const attachments = folder.rule.attachment && linked && !manual
      ? mail.attachments?.filter(name => normalize(name).includes(normalize(folder.rule.attachment)))
      : mail.attachments
    $('outlook-attachments').textContent = attachments == null
      ? '첨부 정보 미수신' : attachments.join(' · ') || '첨부 없음'
    const evidence = linked && !manual ? fields.filter(([key]) => folder.rule[key])
      .map(([key,label]) => label + ' ‘' + folder.rule[key] + '’') : []
    const links = data.folders.filter(item => isLinked(mail, item))
    const complete = skipped.has(mailKey(mail)) || data.reviewed?.includes(mailKey(mail))
    $('outlook-reason').textContent = [links.length ? '연결된 업무 '+links.length+'개' : '연결된 업무 없음',
      skipped.has(mailKey(mail)) ? '자동 분류 제외' : complete ? '확인 완료' : '',
      linked ? reason : '', ...evidence].filter(Boolean).join(' · ')
    $('outlook-reason').title = links.map(item => item.path).join('\n')
    $('outlook-origin').textContent = (data.sources ?? []).find(source => source.storeId === mail.storeId && source.entryId === mail.folderId)?.name ?? data.source?.name ?? ''
    $('outlook-toggle').textContent = linked ? '연결 해제' : '이 업무에 연결'
    $('outlook-reviewed').hidden = links.length > 0 || mail.sent || complete
    const suggestions = $('outlook-reply-folders')
    suggestions.replaceChildren()
    if (mail.conversationId && !skipped.has(mailKey(mail))) {
      const thread = data.messages.filter(other => other.storeId === mail.storeId &&
        other.conversationId === mail.conversationId && mailKey(other) !== mailKey(mail))
      for (const candidate of data.folders) {
        if (isLinked(mail, candidate) || candidate.excluded.includes(mailKey(mail)) ||
            !thread.some(other => isLinked(other, candidate))) continue
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = '같은 대화 · ' + candidate.path.split('\\').at(-1) + '에 연결'
        button.title = candidate.path
        button.onclick = () => run(() => {
          updateFolders(withLink(folderAt(candidate.path), mail, true))
          render()
          status('같은 대화의 업무에 연결했어요.')
        })
        suggestions.append(button)
      }
    }
    $('outlook-relocate').hidden = !linked
    $('outlook-detail-empty').hidden = true
    detail.hidden = false
    for (const button of list.querySelectorAll('[data-id]')) {
      button.setAttribute('aria-pressed', String(button.dataset.id === mailKey(mail)))
    }
  }

  function render() {
    const folder = current()
    $('outlook-source').textContent = (data.sources ?? []).map(source => source.name).join(' · ') || 'Outlook 메일 폴더를 선택해 주세요.'
    $('outlook-updated').textContent = data.refreshedAt
      ? '마지막 읽기 ' + new Date(data.refreshedAt).toLocaleString('ko-KR')
        + (data.sources?.some(source => source.limited) ? ' · 이전 메일 더 있음' : '')
      : ''
    $('outlook-defaults').hidden = $('outlook-connect').hidden = !!data.source
    $('outlook-refresh').hidden = $('outlook-settings-open').hidden = modePicker.hidden = !data.source
    $('outlook-clear').disabled = !data.source
    $('outlook-save-rule').disabled = !data.source
    $('outlook-older').hidden = !data.sources?.some(source => source.limited)
    list.replaceChildren()
    const mode = modePicker.value
    const related = data.messages.filter(mail => isLinked(mail, folder))
    const label = related.length ? `관련 메일 ${related.length}` : '관련 메일'
    $('outlook-tab-active').textContent = label
    launch.textContent = context?.name ? context.name + ' · ' + label : label
    launch.title = context?.path ?? ''
    let mails
    const reviewed = new Set(data.reviewed ?? [])
    if (mode === 'review' || mode === 'done') mails = data.messages.filter(mail => {
      const key = mailKey(mail)
      const done = skipped.has(key) || reviewed.has(key)
      return !mail.sent && done === (mode === 'done') && !data.folders.some(item => isLinked(mail, item))
    })
    else if (mode === 'all') mails = data.messages
    else mails = related
    const bulk = $('outlook-bulk')
    bulk.hidden = mode !== 'review' || !mails.length
    if (!bulk.hidden) {
      bulk.textContent = '불러온 '+mails.length+'통 분류 제외'
      bulk.onclick = () => run(async () => {
        const scope = root
        if (await confirm('현재 불러온 확인 필요 메일 '+mails.length+'통을 연결 없이 완료하고 자동 분류에서 제외할까요? 새 메일과 아직 불러오지 않은 메일은 별도로 확인합니다.') && context?.root === scope) {
          finishReview(mails.map(mailKey), true)
        }
      })
    } else bulk.onclick = null
    $('outlook-undo').hidden = !lastReview
    $('outlook-review-tools').hidden = bulk.hidden && !lastReview
    $('outlook-more-rows').hidden = mails.length <= rowLimit
    for (const mail of [...mails].sort((a,b) => Date.parse(b.received) - Date.parse(a.received)).slice(0,rowLimit)) {
      const row = document.createElement('div')
      row.className = 'outlook-row'
      const select = document.createElement('button')
      select.type = 'button'
      select.dataset.id = mailKey(mail)
      select.setAttribute('aria-pressed', 'false')
      const title = document.createElement('strong')
      title.textContent = mail.subject || '(제목 없음)'
      const summary = document.createElement('small')
      summary.textContent = [mail.sent ? '보냄' : '받음', mail.sent ? mail.recipients?.join(', ') : mail.sender, new Date(mail.received).toLocaleDateString('ko-KR')].filter(Boolean).join(' · ')
      select.append(title, summary)
      select.title = '위쪽 업무 폴더에 끌어 놓으면 바로가기를 만듭니다.'
      select.onpointerdown = event => {
        if (event.button !== 0 || busy || !context?.enabled) return
        const origin = root
        startMailDrag(event, destination => {
          if (context?.root !== origin || root !== origin || !showingMail) return
          void run(() => {
            const folder = folderAt(destination.path)
            if (folder.added.some(item => mailKey(item) === mailKey(mail))) {
              status(destination.name+'에 이미 연결된 메일이에요.')
              return
            }
            updateFolders(withLink(folder, mail, true))
            render()
            status(destination.name+'에 메일 바로가기를 만들었어요.')
          })
        })
      }
      select.onclick = () => showDetail(mail)
      select.ondblclick = () => openOriginal(mail)
      select.onkeydown = event => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        showDetail(mail)
        void openOriginal(mail)
      }
      row.append(select)
      if (mode !== 'related') {
        if (isLinked(mail, folder)) {
          const badge = document.createElement('small')
          badge.className = 'outlook-row-action'
          badge.textContent = '연결됨'
          row.append(badge)
        } else {
          const link = document.createElement('button')
          link.type = 'button'
          link.className = 'outlook-row-action'
          link.textContent = '이 업무에 연결'
          link.setAttribute('aria-label', `${title.textContent} · 이 업무에 연결`)
          link.onclick = () => {
            const index = [...list.children].indexOf(row)
            const scroll = list.scrollTop
            void run(() => changeLink(mail, true)).then(() => {
              list.scrollTop = scroll
              const next = list.children[index] ?? list.lastElementChild
              const focus = next?.querySelector(mode === 'review' ? 'button.outlook-row-action' : '[data-id]') ?? modePicker
              focus.focus()
            })
          }
          if (mode === 'review') {
            const done = document.createElement('button')
            done.className = 'outlook-row-action'
            done.textContent = '확인 완료'
            done.setAttribute('aria-label', title.textContent+' · 연결 없이 완료')
            done.onclick = () => run(() => finishReview([mailKey(mail)], false))
            const actions = document.createElement('div')
            actions.className = 'outlook-row-buttons'
            link.textContent = '연결'
            actions.append(link, done)
            row.append(actions)
          } else row.append(link)
        }
      }
      list.append(row)
    }
    $('outlook-browse-mail').hidden = mode !== 'related' || mails.length > 0 || !data.messages.length
    $('outlook-empty').hidden = mails.length > 0
    $('outlook-empty').textContent = !data.source ? 'Outlook에서 읽을 메일 폴더를 연결하세요.'
      : mode === 'review' ? '확인할 메일이 없어요.'
      : mode === 'done' ? '연결 없이 완료한 메일이 없어요.' : mode === 'all' ? '읽은 메일이 없어요.' : '이 업무 폴더에 연결된 메일이 없어요.'
    const retained = mails.find(mail => selected && mailKey(mail) === mailKey(selected))
    if (retained) showDetail(retained)
    else {
      selected = null
      detail.hidden = true
      $('outlook-detail-empty').hidden = false
    }
  }

  function updateAvailability() {
    const disabled = busy || !context?.enabled
    top.disabled = launch.disabled = disabled
    for (const id of ['outlook-controls', 'outlook-detail', 'outlook-settings-open', 'outlook-mode',
      'outlook-bulk', 'outlook-undo', 'outlook-defaults', 'outlook-connect', 'outlook-refresh', 'outlook-older', 'outlook-more-rows', 'outlook-browse-mail']) {
      $(id).disabled = disabled
    }
    list.inert = disabled
    mailPane.setAttribute('aria-busy', String(busy))
  }

  async function run(task) {
    if (busy || !context?.enabled) return
    busy = true
    updateAvailability()
    try {
      await task()
    } catch (error) {
      status(typeof error === 'string' ? error : '메일 정보를 저장하거나 읽지 못했어요.')
    } finally {
      busy = false
      syncContext()
      updateAvailability()
    }
  }

  const syncInputs = () => {
    for (const [key] of fields) $('outlook-rule-' + key).value = current().rule[key] ?? ''
  }

  async function refresh(sources = data.sources, older = false) {
    const scope = root
    const previous = read(scope)
    const messages = new Map(previous.messages.map(mail => [mailKey(mail), mail]))
    const connected = [...previous.sources]
    let count = 0
    const failures = []
    status('Outlook 목록을 읽는 중…')
    for (const source of sources) {
      const index = connected.findIndex(item => item.entryId === source.entryId && item.storeId === source.storeId)
      const saved = connected[index]
      const generation = older ? saved?.generation : (saved?.generation ?? 0) + 1
      const offset = older ? saved?.nextOffset ?? 0 : 0
      let result
      try {
        result = await request('list', {entryId:source.entryId, storeId:source.storeId, offset, anchor:older ? saved?.anchor : undefined, before:older ? saved?.before : undefined, ties:older ? saved?.ties ?? [] : []})
        if (!Array.isArray(result?.messages)) throw 'Outlook에서 메일 목록을 받지 못했어요.'
      } catch (error) {
        if (context?.root !== scope) return
        failures.push((source.name ?? '편지함') + ' · ' + String(error))
        continue
      }
      if (context?.root !== scope) return
      for (const item of result.messages) {
        const mail = {...item, storeId:source.storeId, folderId:source.entryId, generation}
        messages.set(mailKey(mail), mail)
      }
      count += result.messages.length
      // Sweep only this source, and only after reaching the end of a scan
      // that started at its first page. Other sources retain their own cursor.
      if (!result.limited && generation !== undefined) {
        for (const [key, mail] of messages) {
          if (mail.storeId === source.storeId && mail.folderId === source.entryId && mail.generation !== generation) {
            messages.delete(key)
          }
        }
      }
      const updated = {...source, limited:result.limited, nextOffset:result.nextOffset ?? offset + 100,
        anchor:result.anchor, before:result.before, ties:result.ties, generation}
      if (index < 0) connected.push(updated)
      else connected[index] = updated
      commit({...previous, source:connected[0], sources:[...connected], messages:[...messages.values()], refreshedAt:new Date().toISOString()})
    }
    if (older) rowLimit += count
    if (!previous.source) modePicker.value = 'all'
    render()
    status([`메일 ${count}통을 확인했어요.`, ...failures].join(' · '))
  }

  function openOriginal(mail) {
    return run(async () => {
      status('Outlook에서 원본을 여는 중…')
      await request('open', {entryId: mail.entryId, storeId: mail.storeId})
      status('Outlook에서 원본을 열었어요.')
    })
  }

  function syncContext() {
    if (busy) return
    if (!context?.root || !context.path) {
      if (dialog.open) dialog.close()
      if (showingMail) showWorkspace(false)
      return
    }
    if (context.root === root && context.path === path && data && !invalidated) return
    if (dialog.open) dialog.close()
    if (context.root !== root || !data || invalidated) {
      try {
        data = read(context.root)
      } catch {
        data = empty()
      }
      skipped = new Set(data.skipped ?? [])
      lastReview = null
      invalidated = false
      modePicker.value = 'related'
    }
    rowLimit = 100
    root = context.root
    path = context.path
    selected = null
    $('outlook-path').textContent = $('outlook-settings-path').textContent = path
    $('outlook-path').title = path
    status('')
    syncInputs()
    render()
  }

  launch.onclick = () => {
    if (launch.disabled) return
    modePicker.value = 'related'
    selected = null
    render()
    document.querySelector('main.browse-only .file-work-toggle')?.click()
    showWorkspace(true)
    $('outlook-close').focus()
  }
  $('outlook-tab-active').onclick = () => {
    modePicker.value = 'related'
    render()
  }
  $('outlook-close').onclick = () => {
    showWorkspace(false)
    launch.focus()
  }
  $('outlook-settings-open').onclick = () => {
    if (!dialog.open) dialog.showModal()
  }
  $('outlook-settings-close').onclick = () => dialog.close()
  modePicker.onchange = () => { rowLimit = 100; render() }
  $('outlook-more-rows').onclick = () => { rowLimit += 100; render() }
  $('outlook-browse-mail').onclick = () => {
    modePicker.value = 'all'
    render()
    list.querySelector('[data-id]')?.focus()
  }
  const chooseSource = () => run(async () => {
    const scope = root
    status('Outlook의 폴더 선택 창을 확인해 주세요.')
    const source = await request('pick')
    if (context?.root !== scope) return
    if (!source) return status('폴더 선택을 취소했어요.')
    await refresh([source])
  })
  $('outlook-connect').onclick = async () => {
    await chooseSource()
    if (showingMail && data.source) (list.querySelector('[data-id]') ?? $('outlook-refresh')).focus()
  }
  const connectDefaults = () => run(async () => {
    const scope = root
    const sources = await request('defaults')
    if (scope !== context?.root) return
    if (!Array.isArray(sources) || !sources.length) throw '기본 편지함을 찾지 못했어요. Outlook 폴더를 직접 선택해 주세요.'
    await refresh(sources)
  })
  $('outlook-defaults').onclick = $('outlook-add-defaults').onclick = connectDefaults
  $('outlook-pick').onclick = chooseSource
  $('outlook-older').onclick = () => run(() => refresh(data.sources.filter(source => source.limited), true))
  function finishReview(keys, exclude) {
    const field = exclude ? 'skipped' : 'reviewed'
    const saved = new Set(data[field] ?? [])
    const added = keys.filter(key => !saved.has(key))
    if (!added.length) return
    commit({...data, [field]: [...saved, ...added]})
    lastReview = {field, keys: new Set(added)}
    render()
    status(added.length+'통 '+(exclude ? '자동 분류 제외' : '연결 없이 확인 완료'))
  }
  $('outlook-reviewed').onclick = () => run(() => {
    if (selected) finishReview([mailKey(selected)], false)
  })
  $('outlook-undo').onclick = () => run(() => {
    if (!lastReview) return
    const {field, keys} = lastReview
    commit({...data, [field]:data[field].filter(key => !keys.has(key))})
    lastReview = null
    render()
    status(keys.size+'통의 확인 처리를 되돌렸어요.')
  })
  $('outlook-refresh').onclick = () => run(refresh)
  $('outlook-clear').onclick = () => run(async () => {
    if (!await confirm('이 기준 폴더의 메일 목록·규칙·연결을 지울까요?')) return
    localStorage.removeItem(storageKey(root))
    data = empty()
    skipped.clear(); lastReview = null
    syncInputs()
    render()
    status('이 기준 폴더의 메일 정보를 지웠어요.')
  })
  $('outlook-save-rule').onclick = () => run(() => {
    const rule = Object.fromEntries(fields.map(([key]) => [key, $('outlook-rule-' + key).value.trim()]))
    updateFolders({...current(), rule})
    render()
    status(Object.values(rule).some(Boolean) ? '조건을 저장하고 목록에 적용했어요.' : '자동 연결 조건을 지웠어요.')
  })
  $('outlook-original').onclick = () => selected && openOriginal(selected)
  function changeLink(mail, linked) {
    updateFolders(withLink(current(), mail, linked))
    render()
    status(linked ? '이 업무에 메일을 연결했어요.' : '이 업무의 연결만 해제했어요.')
  }

  $('outlook-toggle').onclick = () => run(() => {
    if (selected) changeLink(selected, !isLinked(selected, current()))
  })
  $('outlook-relocate').onclick = () => {
    if (!selected || busy || !context?.enabled || !isLinked(selected, current())) return
    const origin = {root, path, mail: selected}
    pickFolder({from: path, choose: destination => {
      if (root !== origin.root || path !== origin.path || !showingMail
          || !selected || mailKey(selected) !== mailKey(origin.mail) || !isLinked(origin.mail, current())) return
      void run(() => {
        updateFolders(withLink(current(), origin.mail, false), withLink(folderAt(destination), origin.mail, true))
        render()
        status(`메일 연결 위치를 바꿨어요. · ${destination}`)
      })
    }})
  }

  return {
    setContext(next) {
      context = next
      $('outlook-close').textContent = next.fileCount ? `파일 ${next.fileCount}` : '파일'
      syncContext()
      updateAvailability()
    },
    closeWorkspace() {
      if (showingMail) showWorkspace(false)
    },
    invalidate() {
      invalidated = true
      syncContext()
    },
  }
}
