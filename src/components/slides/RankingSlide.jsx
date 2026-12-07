import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer } from 'recharts'

export function RankingAnswerForm({ slide, onSubmit }) {
  const [order, setOrder] = useState((slide.options || []).map((o) => o.id))
  const [sent, setSent] = useState(false)

  function move(index, dir) {
    const newIndex = index + dir
    if (newIndex < 0 || newIndex >= order.length) return
    const next = [...order]
    ;[next[index], next[newIndex]] = [next[newIndex], next[index]]
    setOrder(next)
  }

  async function submit() {
    await onSubmit({ order })
    setSent(true)
  }

  if (sent) return <p className="text-center text-kidGreen font-display text-lg py-8">제출 완료! 🎈 다음 질문을 기다려주세요.</p>

  const labelById = Object.fromEntries((slide.options || []).map((o) => [o.id, o.label]))

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink/50">화살표로 순서를 정한 뒤 제출하세요 (1순위가 맨 위)</p>
      <ol className="space-y-2">
        {order.map((id, i) => (
          <li key={id} className="flex items-center justify-between rounded-2xl border-2 border-kidBlue/30 px-4 py-2">
            <span>
              <span className="text-kidBlue font-display mr-2">{i + 1}</span>
              {labelById[id]}
            </span>
            <span className="flex gap-1">
              <button onClick={() => move(i, -1)} className="px-2 py-1 rounded-xl border-2 border-kidBlue/30 hover:bg-canvas">↑</button>
              <button onClick={() => move(i, 1)} className="px-2 py-1 rounded-xl border-2 border-kidBlue/30 hover:bg-canvas">↓</button>
            </span>
          </li>
        ))}
      </ol>
      <button onClick={submit} className="w-full bg-kidBlue text-white rounded-full py-3 font-display text-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition">
        제출 🏆
      </button>
    </div>
  )
}

export function RankingResultView({ slide, responses }) {
  // 각 항목이 1순위로 뽑힌 횟수를 기준으로 집계 (평균 순위도 함께 계산)
  const data = useMemo(() => {
    const labelById = Object.fromEntries((slide.options || []).map((o) => [o.id, o.label]))
    const sums = {}
    const counts = {}
    for (const id of Object.keys(labelById)) {
      sums[id] = 0
      counts[id] = 0
    }
    for (const r of responses) {
      const order = r.answer?.order || []
      order.forEach((id, index) => {
        if (id in sums) {
          sums[id] += index + 1
          counts[id] += 1
        }
      })
    }
    return Object.keys(labelById).map((id) => ({
      name: labelById[id],
      avgRank: counts[id] > 0 ? Number((sums[id] / counts[id]).toFixed(2)) : null,
    }))
      .sort((a, b) => (a.avgRank ?? 999) - (b.avgRank ?? 999))
  }, [slide, responses])

  return (
    <div className="w-full h-56 py-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 24 }}>
          <XAxis type="number" reversed domain={[1, 'auto']} hide />
          <YAxis type="category" dataKey="name" width={140} />
          <Bar dataKey="avgRank" fill="#2F6E5C" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <p className="text-xs text-ink/40 mt-1">막대가 짧을수록(순위 숫자가 낮을수록) 평균적으로 높은 순위</p>
    </div>
  )
}
