import { useMemo, useRef, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LabelList } from 'recharts'

export function QuizAnswerForm({ slide, onSubmit }) {
  const [sent, setSent] = useState(false)
  const startedAt = useRef(Date.now())

  async function pick(option) {
    const responseTimeMs = Date.now() - startedAt.current
    await onSubmit({ answer: { option_id: option.id }, isCorrect: !!option.correct, responseTimeMs })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🌟 결과를 확인해보세요.</p>

  const KID_COLORS = [
    { bg: 'bg-kidBlue', border: 'border-kidBlue' },
    { bg: 'bg-kidGreen', border: 'border-kidGreen' },
    { bg: 'bg-kidYellow', border: 'border-kidYellow' },
    { bg: 'bg-kidPink', border: 'border-kidPink' },
    { bg: 'bg-kidPurple', border: 'border-kidPurple' },
  ]

  return (
    <div className="grid grid-cols-2 gap-3">
      {slide.options?.map((o, i) => {
        const c = KID_COLORS[i % KID_COLORS.length]
        return (
          <button
            key={o.id}
            onClick={() => pick(o)}
            className={`rounded-2xl border-2 ${c.border} px-4 py-6 font-display text-lg text-white ${c.bg} shadow-sm hover:brightness-105 active:scale-[0.97] transition`}
          >
            {i + 1}. {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function QuizResultView({ slide, responses }) {
  const data = useMemo(() => {
    const counts = {}
    for (const o of slide.options || []) counts[o.id] = 0
    for (const r of responses) {
      const id = r.answer?.option_id
      if (id in counts) counts[id] += 1
    }
    return (slide.options || []).map((o) => ({ name: o.label, count: counts[o.id], correct: o.correct }))
  }, [slide, responses])

  const correctCount = responses.filter((r) => r.is_correct).length
  const total = responses.length

  return (
    <div className="py-4">
      <p className="text-sm text-ink/50 mb-2">
        정답률: {total > 0 ? Math.round((correctCount / total) * 100) : 0}% ({correctCount}/{total})
      </p>
      <div className="w-full h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 24 }}>
            <XAxis type="number" allowDecimals={false} hide />
            <YAxis type="category" dataKey="name" width={140} />
            <Bar dataKey="count" radius={[0, 6, 6, 0]}>
              <LabelList dataKey="count" position="right" className="fill-ink text-sm font-medium" />
              {data.map((d, i) => (
                <Cell key={i} fill={d.correct ? '#2F6E5C' : '#C6BFAE'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
