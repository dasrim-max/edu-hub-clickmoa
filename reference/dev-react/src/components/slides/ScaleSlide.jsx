import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, LabelList } from 'recharts'

export function ScaleAnswerForm({ slide, onSubmit }) {
  const [sent, setSent] = useState(false)
  const values = []
  for (let v = slide.scale_min; v <= slide.scale_max; v++) values.push(v)

  async function pick(value) {
    await onSubmit({ value })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🎈 다음 질문을 기다려주세요.</p>

  return (
    <div>
      <div className="flex justify-between text-sm text-ink/50 mb-2">
        <span>{slide.scale_min_label}</span>
        <span>{slide.scale_max_label}</span>
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0,1fr))` }}>
        {values.map((v) => (
          <button
            key={v}
            onClick={() => pick(v)}
            className="aspect-square rounded-2xl border-2 border-kidBlue/30 hover:bg-kidBlue hover:text-white hover:border-kidBlue active:scale-95 transition text-lg font-display"
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  )
}

export function ScaleResultView({ slide, responses }) {
  const data = useMemo(() => {
    const counts = {}
    for (let v = slide.scale_min; v <= slide.scale_max; v++) counts[v] = 0
    for (const r of responses) {
      const v = r.answer?.value
      if (v in counts) counts[v] += 1
    }
    return Object.entries(counts).map(([value, count]) => ({ name: value, count }))
  }, [slide, responses])

  return (
    <div className="w-full h-56 py-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <XAxis dataKey="name" />
          <YAxis allowDecimals={false} hide />
          <Bar dataKey="count" fill="#E0A24B" radius={[6, 6, 0, 0]}>
            <LabelList dataKey="count" position="top" className="fill-ink text-sm font-medium" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
