import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, LabelList } from 'recharts'

export function MultipleChoiceAnswerForm({ slide, onSubmit }) {
  const [sent, setSent] = useState(false)

  async function pick(optionId) {
    await onSubmit({ option_id: optionId })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🎈 다음 질문을 기다려주세요.</p>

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
            onClick={() => pick(o.id)}
            className={`rounded-2xl border-2 ${c.border} px-4 py-6 font-display text-lg text-white ${c.bg} shadow-sm hover:brightness-105 active:scale-[0.97] transition`}
          >
            {i + 1}. {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function MultipleChoiceResultView({ slide, responses }) {
  const data = useMemo(() => {
    const counts = {}
    for (const o of slide.options || []) counts[o.id] = 0
    for (const r of responses) {
      const id = r.answer?.option_id
      if (id in counts) counts[id] += 1
    }
    return (slide.options || []).map((o) => ({ name: o.label, count: counts[o.id] }))
  }, [slide, responses])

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
    </div>
  )
}
