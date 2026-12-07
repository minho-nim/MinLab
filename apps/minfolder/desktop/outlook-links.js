const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase()
const fields = [
  ['subject', '제목'],
  ['sender', '보낸 사람 주소'],
  ['attachment', '첨부파일명'],
]

function matchingFields(mail, rule) {
  const configured = fields.filter(([key]) => normalize(rule[key]))
  const values = {
    subject: [mail.subject],
    sender: [mail.sender],
    attachment: mail.attachments ?? [],
  }
  if (!configured.length || !configured.every(([key]) =>
    values[key].some(value => normalize(value).includes(normalize(rule[key]))),
  )) return []
  return configured.map(([, label]) => label)
}

const empty = () => ({source: null, messages: [], folders: [], refreshedAt: null, limited: false})
const storageKey = root => 'minfolder.outlook-links.v1:' + root
const read = root => JSON.parse(localStorage.getItem(storageKey(root))) ?? empty()
const write = (root, data) => localStorage.setItem(storageKey(root), JSON.stringify(data))

export function relocateMailFolders(root, from, to) {
  const data = read(root)
  const match = folder => folder.path === from || folder.path.startsWith(from + '\\')
  if (!data.folders.some(match)) return
  data.folders = data.folders.map(folder => match(folder)
    ? {...folder, path: to + folder.path.slice(from.length)} : folder)
  write(root, data)
}

export function setupOutlookLinks({invoke, isNative, selectedFolder, confirm}) {
  const $ = id => document.getElementById(id)
  const launch = $('outlook-links-open')
  launch.hidden = !isNative
  if (!isNative) return
  const dialog = $('outlook-links')
  const list = $('outlook-list')
  const detail = $('outlook-detail')
  let root, path, data, selected
  let busy = false

  const status = message => { $('outlook-status').textContent = message }
  const request = (action, ids = {}) => invoke('outlook_request', {request: {action, ...ids}})
  const current = () => data.folders.find(folder => folder.path === path)
    ?? {path, rule: {}, added: [], excluded: []}
  const isLinked = (mail, folder) => !folder.excluded.includes(mail.entryId)
    && (folder.added.some(item => item.entryId === mail.entryId)
      || matchingFields(mail, folder.rule).length > 0)

  function commit(next) {
    write(root, next)
    data = next
  }

  function updateFolder(folder) {
    commit({...data, folders: [...data.folders.filter(item => item.path !== path), folder]})
  }

  function showDetail(mail) {
    selected = mail
    const folder = current()
    const linked = isLinked(mail, folder)
    const manual = folder.added.some(item => item.entryId === mail.entryId)
    const reason = manual ? '직접 연결' : linked ? matchingFields(mail, folder.rule).join(' · ') + ' 일치' : '연결 확인 필요'
    $('outlook-subject').textContent = mail.subject || '(제목 없음)'
    $('outlook-metadata').textContent = [
      mail.sender || '보낸 사람 정보 미수신',
      new Date(mail.received).toLocaleString('ko-KR'),
      reason,
    ].join(' · ')
    const attachments = folder.rule.attachment && linked && !manual
      ? mail.attachments?.filter(name => normalize(name).includes(normalize(folder.rule.attachment)))
      : mail.attachments
    $('outlook-attachments').textContent = attachments == null
      ? '첨부 정보 미수신' : attachments.join(' · ') || '첨부 없음'
    $('outlook-toggle').textContent = linked ? '연결 해제' : '이 업무에 연결'
    detail.hidden = false
    for (const row of list.children) row.setAttribute('aria-pressed', String(row.dataset.id === mail.entryId))
  }

  function render() {
    const folder = current()
    $('outlook-source').textContent = data.source?.name ?? 'Outlook 메일 폴더를 선택해 주세요.'
    $('outlook-updated').textContent = data.refreshedAt
      ? '마지막 읽기 ' + new Date(data.refreshedAt).toLocaleString('ko-KR')
        + (data.limited ? ' · 최근 최대 100개 항목' : '')
      : ''
    $('outlook-refresh').disabled = !data.source
    $('outlook-clear').disabled = !data.source
    $('outlook-save-rule').disabled = !data.source
    list.replaceChildren()
    const mode = $('outlook-mode').value
    const latest = new Map(data.messages.map(mail => [mail.entryId, mail]))
    const all = new Map(folder.added.map(mail => [mail.entryId, latest.get(mail.entryId) ?? mail]))
    for (const mail of data.messages) all.set(mail.entryId, mail)
    let mails
    if (mode === 'review') mails = data.messages.filter(mail => !data.folders.some(item => isLinked(mail, item)))
    else if (mode === 'all') mails = data.messages
    else mails = [...all.values()].filter(mail => isLinked(mail, folder))
    for (const mail of mails) {
      const row = document.createElement('button')
      row.type = 'button'
      row.dataset.id = mail.entryId
      row.setAttribute('aria-pressed', 'false')
      const title = document.createElement('strong')
      title.textContent = mail.subject || '(제목 없음)'
      const summary = document.createElement('small')
      summary.textContent = [mail.sender, new Date(mail.received).toLocaleDateString('ko-KR')].filter(Boolean).join(' · ')
      row.append(title, summary)
      row.onclick = () => showDetail(mail)
      row.ondblclick = () => openOriginal(mail)
      row.onkeydown = event => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        showDetail(mail)
        void openOriginal(mail)
      }
      list.append(row)
    }
    $('outlook-empty').hidden = mails.length > 0
    $('outlook-empty').textContent = mode === 'review' ? '확인할 메일이 없어요.' : '이 업무 폴더에 연결된 메일이 없어요.'
    const retained = mails.find(mail => mail.entryId === selected?.entryId)
    if (retained) showDetail(retained)
    else {
      selected = null
      detail.hidden = true
    }
  }

  async function run(task) {
    if (busy) return
    busy = true
    $('outlook-controls').disabled = true
    dialog.setAttribute('aria-busy', 'true')
    try {
      await task()
    } catch (error) {
      status(typeof error === 'string' ? error : '메일 정보를 저장하거나 읽지 못했어요.')
    } finally {
      busy = false
      $('outlook-controls').disabled = false
      dialog.removeAttribute('aria-busy')
    }
  }

  const syncInputs = () => {
    for (const [key] of fields) $('outlook-rule-' + key).value = current().rule[key] ?? ''
  }

  const refresh = async () => {
    status('Outlook 목록을 읽는 중…')
    const {entryId, storeId} = data.source
    const result = await request('list', {entryId, storeId})
    commit({...data, ...result, refreshedAt: new Date().toISOString()})
    render()
    status(`메일 ${result.messages.length}통을 확인했어요.`)
  }

  function openOriginal(mail) {
    return run(async () => {
      status('Outlook에서 원본을 여는 중…')
      await request('open', {entryId: mail.entryId, storeId: data.source.storeId})
      status('Outlook에서 원본을 열었어요.')
    })
  }

  launch.onclick = () => {
    if (busy) return
    const folder = selectedFolder()
    if (!folder) return
    root = folder.root
    path = folder.path
    try {
      data = read(root)
    } catch {
      data = empty()
    }
    selected = null
    $('outlook-path').textContent = path
    $('outlook-mode').value = 'related'
    status('')
    syncInputs()
    render()
    dialog.showModal()
  }
  $('outlook-close').onclick = () => dialog.close()
  $('outlook-mode').onchange = render
  $('outlook-pick').onclick = () => run(async () => {
    status('Outlook의 폴더 선택 창을 확인해 주세요.')
    const source = await request('pick')
    if (!source) return status('폴더 선택을 취소했어요.')
    const same = source.entryId === data.source?.entryId && source.storeId === data.source?.storeId
    if (!same && data.source && !await confirm('원본 폴더를 바꾸면 이 기준 폴더의 메일 연결과 목록이 초기화돼요. 바꿀까요?')) {
      return status('기존 연결을 유지했어요.')
    }
    if (!same) commit({...empty(), source})
    syncInputs()
    render()
    await refresh()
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
    updateFolder({...current(), rule})
    render()
    status(Object.values(rule).some(Boolean) ? '조건을 저장하고 목록에 적용했어요.' : '자동 연결 조건을 지웠어요.')
  })
  $('outlook-original').onclick = () => selected && openOriginal(selected)
  $('outlook-toggle').onclick = () => run(() => {
    if (!selected) return
    const folder = current()
    const mail = selected
    const id = mail.entryId
    const linked = isLinked(mail, folder)
    const added = folder.added.filter(item => item.entryId !== id)
    const excluded = folder.excluded.filter(item => item !== id)
    if (linked) excluded.push(id)
    else added.push(mail)
    updateFolder({...folder, added, excluded})
    render()
    status(linked ? '이 업무의 연결만 해제했어요.' : '이 업무에 메일을 연결했어요.')
  })

  return {
    setAvailable(available) { launch.disabled = !available },
  }
}
