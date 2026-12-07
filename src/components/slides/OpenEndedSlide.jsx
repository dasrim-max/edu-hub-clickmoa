import { useMemo, useState } from 'react'

export function OpenEndedAnswerForm({ onSubmit }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!text.trim()) return
    await onSubmit({ text: text.trim().slice(0, 300) })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🎈 다음 질문을 기다려주세요.</p>

  return (
    <form onSubmit={submit} className="space-y-4">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        rows={4}
        placeholder="자유롭게 의견을 입력하세요"
        className="w-full rounded-2xl border-2 border-kidPink/30 px-4 py-3 focus:outline-none focus:ring-4 focus:ring-kidPink/30 focus:border-kidPink"
      />
      <button type="submit" className="w-full bg-kidPink text-white rounded-full py-3 font-display text-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition">
        제출 💬
      </button>
    </form>
  )
}

export function OpenEndedResultView({ responses }) {
  const grouped = useMemo(() => {
    const map = new Map()
    for (const r of responses) {
      const text = r.answer?.text?.trim()
      if (!text) continue
      const key = text.toLowerCase()
      if (!map.has(key)) map.set(key, { text, count: 0, latest: r.created_at })
      const entry = map.get(key)
      entry.count += 1
      if (new Date(r.created_at) > new Date(entry.latest)) entry.latest = r.created_at
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || new Date(b.latest) - new Date(a.latest))
  }, [responses])

  return (
    <div className="grid sm:grid-cols-2 gap-3 py-4 max-h-96 overflow-y-auto">
      {grouped.length === 0 && <p className="text-ink/40">아직 응답이 없습니다</p>}
      {grouped.map((g) => (
        <div key={g.text} className="bg-canvas border border-line rounded-lg px-4 py-3 text-sm flex items-center justify-between gap-2">
          <span>{g.text}</span>
          {g.count > 1 && (
            <span className="shrink-0 inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-full bg-accent text-white text-xs font-semibold">
              {g.count}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
