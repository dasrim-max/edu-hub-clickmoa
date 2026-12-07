import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, LabelList } from 'recharts'

export function WordCloudAnswerForm({ onSubmit }) {
  const [word, setWord] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!word.trim()) return
    await onSubmit({ word: word.trim().slice(0, 20) })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🎈 다음 질문을 기다려주세요.</p>

  return (
    <form onSubmit={submit} className="space-y-4">
      <input
        autoFocus
        value={word}
        onChange={(e) => setWord(e.target.value)}
        maxLength={20}
        placeholder="한 단어로 입력하세요"
        className="w-full rounded-2xl border-2 border-kidPurple/30 px-4 py-3 text-lg text-center focus:outline-none focus:ring-4 focus:ring-kidPurple/30 focus:border-kidPurple"
      />
      <button type="submit" className="w-full bg-kidPurple text-white rounded-full py-3 font-display text-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition">
        제출 ✏️
      </button>
    </form>
  )
}

// 멘티미터 스타일: 자주 나온 단어일수록 크게 + 서로 다른 색으로 구분
const CLOUD_PALETTE = ['#2F6E5C', '#E0A24B', '#7C3F58', '#3B6E91', '#B0552F', '#4C7A3D']

export function WordCloudResultView({ slide, responses }) {
  const counts = useMemo(() => {
    const map = {}
    for (const r of responses) {
      const w = r.answer?.word
      if (!w) continue
      map[w] = (map[w] || 0) + 1
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [responses])

  const max = counts[0]?.[1] || 1

  if (slide?.display_format === 'bar') {
    const data = counts.slice(0, 15).map(([word, count]) => ({ name: word, count }))
    return (
      <div className="w-full h-64 py-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 24 }}>
            <XAxis type="number" allowDecimals={false} hide />
            <YAxis type="category" dataKey="name" width={140} />
            <Bar dataKey="count" fill="#2F6E5C" radius={[0, 6, 6, 0]}>
              <LabelList dataKey="count" position="right" className="fill-ink text-sm font-medium" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        {data.length === 0 && <p className="text-ink/40 text-center -mt-40">아직 응답이 없습니다</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 py-8 min-h-[200px]">
      {counts.length === 0 && <p className="text-ink/40">아직 응답이 없습니다</p>}
      {counts.map(([word, count], i) => {
        const size = 14 + (count / max) * 46
        const color = CLOUD_PALETTE[i % CLOUD_PALETTE.length]
        return (
          <span key={word} style={{ fontSize: `${size}px`, color }} className="font-bold leading-none">
            {word}
            <sup className="text-xs ml-0.5 font-semibold opacity-70">{count}</sup>
          </span>
        )
      })}
    </div>
  )
}
