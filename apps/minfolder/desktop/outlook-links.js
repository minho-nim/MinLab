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

export function setupOutlookLinks({invoke, isNative, confirm, pickFolder}) {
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
      || matchingFields(mail, folder.rule).length > 0)

  function commit(next) {
    write(root, next)
    data = next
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
    $('outlook-reason').textContent = [reason, ...evidence].join(' · ')
    $('outlook-origin').textContent = (data.sources ?? []).find(source => source.storeId === mail.storeId && source.entryId === mail.folderId)?.name ?? data.source?.name ?? ''
    $('outlook-toggle').textContent = linked ? '연결 해제' : '이 업무에 연결'
    $('outlook-reviewed').hidden = linked || mail.sent || data.reviewed?.includes(mailKey(mail))
    const suggestions = $('outlook-reply-folders')
    suggestions.replaceChildren()
    if (mail.conversationId) {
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
    const latest = new Map(data.messages.map(mail => [mailKey(mail), mail]))
    const all = new Map(folder.added.map(mail => [mailKey(mail), latest.get(mailKey(mail)) ?? mail]))
    for (const mail of data.messages) all.set(mailKey(mail), mail)
    const related = [...all.values()].filter(mail => isLinked(mail, folder))
    const label = related.length ? `관련 메일 ${related.length}` : '관련 메일'
    $('outlook-tab-active').textContent = label
    launch.textContent = context?.name ? context.name + ' · ' + label : label
    launch.title = context?.path ?? ''
    let mails
    if (mode === 'review') mails = data.messages.filter(mail => !mail.sent && !data.reviewed?.includes(mailKey(mail)) && !data.folders.some(item => isLinked(mail, item)))
    else if (mode === 'all') mails = data.messages
    else mails = related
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
          row.append(link)
        }
      }
      list.append(row)
    }
    $('outlook-browse-mail').hidden = mode !== 'related' || mails.length > 0 || !data.messages.length
    $('outlook-empty').hidden = mails.length > 0
    $('outlook-empty').textContent = !data.source ? 'Outlook에서 읽을 메일 폴더를 연결하세요.'
      : mode === 'review' ? '확인할 메일이 없어요.'
      : mode === 'all' ? '읽은 메일이 없어요.' : '이 업무 폴더에 연결된 메일이 없어요.'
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
      'outlook-defaults', 'outlook-connect', 'outlook-refresh', 'outlook-older', 'outlook-more-rows', 'outlook-browse-mail']) {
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
    status('Outlook 목록을 읽는 중…')
    for (const source of sources) {
      const index = connected.findIndex(item => item.entryId === source.entryId && item.storeId === source.storeId)
      const saved = connected[index]
      const offset = older ? saved?.nextOffset ?? 0 : 0
      const result = await request('list', {entryId:source.entryId, storeId:source.storeId, offset, anchor:older ? saved?.anchor : undefined})
      if (context?.root !== scope) return
      if (!Array.isArray(result?.messages)) throw 'Outlook에서 메일 목록을 받지 못했어요.'
      for (const item of result.messages) {
        const mail = {...item, storeId:source.storeId, folderId:source.entryId}
        messages.set(mailKey(mail), mail)
      }
      count += result.messages.length
      const updated = {...source, limited:result.limited, nextOffset:result.nextOffset ?? offset + 100}
      // Resume at the previous page boundary when a refresh overlaps the cache.
      if (!older && saved?.anchor && result.limited &&
          result.messages.some(mail => previous.messages.some(old => old.storeId === source.storeId &&
            old.folderId === source.entryId && old.entryId === mail.entryId))) {
        updated.anchor = saved.anchor
        updated.limited = saved.limited
        updated.nextOffset = saved.nextOffset
      } else updated.anchor = result.anchor
      if (index < 0) connected.push(updated)
      else connected[index] = updated
    }
    commit({...previous, source:connected[0], sources:connected, messages:[...messages.values()], refreshedAt:new Date().toISOString()})
    if (older) rowLimit += count
    if (!previous.source) modePicker.value = 'all'
    render()
    status(`메일 ${count}통을 확인했어요.`)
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
  $('outlook-reviewed').onclick = () => run(() => {
    if (!selected) return
    commit({...data, reviewed:[...new Set([...(data.reviewed ?? []), mailKey(selected)])]})
    render()
    status('연결 없이 확인 완료했어요.')
  })
  $('outlook-refresh').onclick = () => run(refresh)
  $('outlook-clear').onclick = () => run(async () => {
    if (!await confirm('이 기준 폴더의 메일 목록·규칙·연결을 지울까요?')) return
    localStorage.removeItem(storageKey(root))
    data = empty()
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
