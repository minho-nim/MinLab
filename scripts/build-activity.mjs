// Keep the full archive available on demand. The landing page only needs log metadata.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const root = new URL('../dist/',import.meta.url)
const {drafts} = JSON.parse(await readFile(new URL('data/github-drafts.json',root),'utf8'))
const logs = Object.create(null)
for (const {kind,projectId,record} of drafts) {
  if (kind !== 'log' || !projectId || !record) continue
  const {date,title,createdAt,version} = record
  ;(logs[projectId] ??= []).push({date,title,createdAt,version})
}
const data = JSON.stringify(logs)
const hash = createHash('sha256').update(data).digest('hex').slice(0,12)
const page = new URL('server-room/index.html',root)
const source = await readFile(page,'utf8')
const marker = "const activityURL='';"
if (!source.includes(marker)) throw Error('Missing landing page activity URL')
await writeFile(new URL('data/activity.json',root),data)
await writeFile(page,source.replace(marker,"const activityURL='../data/activity.json?v="+hash+"';"))
