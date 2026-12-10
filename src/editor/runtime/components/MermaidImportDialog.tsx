import { useEffect, useRef, useState } from 'react'
import { useCanvasI18n } from '../../../i18n/context'
import type { readMermaidFlowchart } from '../thinking/mermaidFlowchart'

export function MermaidImportDialog({ insert, close }: {
  insert(chart: Awaited<ReturnType<typeof readMermaidFlowchart>>): void
  close(): void
}) {
  const t = useCanvasI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const active = useRef(false)
  const [source, setSource] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    active.current = true
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    return () => { active.current = false }
  }, [])
  const dismiss = () => {
    active.current = false
    close()
  }
  const submit = async () => {
    if (busy || !source.trim()) return
    setBusy(true)
    setError('')
    try {
      const { readMermaidFlowchart } = await import('../thinking/mermaidFlowchart')
      const chart = await readMermaidFlowchart(source)
      if (!active.current) return
      insert(chart)
      dismiss()
    } catch (failure) {
      if (!active.current) return
      setBusy(false)
      setError(failure instanceof Error ? failure.message.slice(0, 350) : t('mermaid.importError'))
    }
  }
  return <dialog ref={dialog} className="canvas-mermaid-import" onPointerDown={event => event.stopPropagation()} aria-label={t('mermaid.import')}
    onCancel={event => { event.preventDefault(); dismiss() }} onKeyDown={event => event.stopPropagation()}>
    <form onSubmit={event => { event.preventDefault(); void submit() }}>
      <h2>{t('mermaid.import')}</h2>
      <label htmlFor="canvas-mermaid-import-source">{t('mermaid.importHint')}</label>
      <textarea id="canvas-mermaid-import-source" autoFocus rows={9} spellCheck={false}
        placeholder={'flowchart LR\n  A --> B'} value={source}
        onChange={event => { setSource(event.target.value); setError('') }} />
      {error && <p role="alert">{t('mermaid.importError')} {error}</p>}
      <footer>
        <button type="button" onClick={dismiss}>{t('mermaid.cancel')}</button>
        <button type="submit" disabled={busy || !source.trim()}>{t('mermaid.insert')}</button>
      </footer>
    </form>
  </dialog>
}
