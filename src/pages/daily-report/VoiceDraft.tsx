import { useEffect, useRef, useState } from 'react'
import type { ReportSection } from '../../domain'
import { REPORT_SECTION_LABELS, REPORT_SECTION_ORDER } from '../../service/daily-report'

type Segment = {start:number; end:number; text:string}
function classify(text:string):ReportSection {
  if (/待办|明天|明日|需要|跟进|尚未/.test(text)) return 'pending_items'
  if (/已经|已安排|已处理|完成了/.test(text)) return 'actions_taken'
  if (/客人|顾客|投诉|建议/.test(text)) return 'customer_feedback'
  if (/清洁|卫生|消毒/.test(text)) return 'hygiene'
  if (/营收|收入|客流/.test(text)) return 'business'
  return 'overview'
}
const time = (n:number) => [Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':')
const btn = 'rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-100 disabled:opacity-50'

export function VoiceDraft({append}:{append:(section:ReportSection,text:string)=>boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [file,setFile] = useState<File>()
  const [rows,setRows] = useState<Segment[]>([])
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{
    if (!file || !player.current) return
    const url=URL.createObjectURL(file)
    player.current.src=url
    return ()=>URL.revokeObjectURL(url)
  },[file])
  async function recognize(){
    if (!file) return
    setBusy(true); setError(''); setRows([])
    try {
      const res=await fetch('/api/transcribe',{method:'POST',body:file})
      if (!res.headers.get('content-type')?.includes('application/json')) throw Error('请使用 start.cmd 启动本地识别服务。')
      const result=await res.json()
      if (!res.ok) throw Error(result.detail || '识别失败')
      setRows(result.segments)
    } catch(e){ setError(e instanceof Error?e.message:'识别失败') }
    finally { setBusy(false) }
  }
  return <>
    <button type="button" className={btn} onClick={()=>dialog.current?.showModal()}>从录音起草</button>
    <dialog ref={dialog} className="m-auto max-h-[85vh] w-[640px] rounded-2xl p-6 shadow-xl backdrop:bg-black/40">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">从录音起草日报</h2>
        <button type="button" className={btn} onClick={()=>dialog.current?.close()}>关闭</button></div>
      <p className="my-3 text-sm text-stone-600">仅使用已获授权的中文音频，最长 90 秒、15 MB。录音在本机识别，不保存原文件。请回听核对，所选文字和时间段会追加到草稿，保存后留在本机。</p>
      <input type="file" accept="audio/*" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]);setRows([]);setError('')}} />
      <button type="button" className={btn} disabled={!file||busy} onClick={recognize}>{busy?'正在本地识别…':'识别音频'}</button>
      <audio className="my-3 w-full" ref={player} controls hidden={!file}/>
      <p role="alert" className="text-sm text-red-700">{error}</p>
      {rows.map((r,i)=><div key={i} className="mt-4 rounded-xl bg-stone-50 p-4">
        <button type="button" className="text-sm text-teal-800" onClick={()=>{if(player.current){player.current.currentTime=r.start;void player.current.play()}}}>▶ 回听 {time(r.start)} – {time(r.end)}</button>
        <textarea className="my-2 w-full rounded border border-stone-300 p-2" aria-label="核对转写" value={r.text} onChange={e=>setRows(rows.map(x=>x===r?{...r,text:e.target.value}:x))}/>
        <form onSubmit={e=>{e.preventDefault()
          const section=new FormData(e.currentTarget).get('section') as ReportSection
          if (append(section,'〔'+time(r.start)+'–'+time(r.end)+'〕'+r.text.trim())) dialog.current?.close()
          else setError('请先保存其他改动，或缩短文字以免超过段落上限。')
        }}>
          <select name="section" aria-label="建议栏目" className="mr-3 p-2" defaultValue={classify(r.text)}>
            {REPORT_SECTION_ORDER.map(s=><option key={s} value={s}>{REPORT_SECTION_LABELS[s]}</option>)}
          </select>
          <button className={btn} disabled={!r.text.trim()}>确认并追加到草稿</button>
        </form>
      </div>)}
    </dialog>
  </>
}
