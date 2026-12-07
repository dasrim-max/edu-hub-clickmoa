import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getQuestionSet } from '../lib/api/questionSets'
import { listSlides, createSlide, updateSlide, deleteSlide, reorderSlides } from '../lib/api/slides'
import EmojiBackground from '../components/EmojiBackground'

const TYPE_LABELS = {
  word_cloud: '워드 클라우드',
  multiple_choice: '객관식 투표',
  scale: '척도',
  open_ended: '주관식',
  quiz: '퀴즈',
  ranking: '순위 매기기',
}

function emptyDraft(type) {
  const base = { type, question: '' }
  if (type === 'multiple_choice' || type === 'quiz' || type === 'ranking') {
    base.optionsText = ''
    if (type === 'quiz') base.correctIndex = 0
  }
  if (type === 'scale') {
    base.scaleMin = 1
    base.scaleMax = 5
    base.scaleMinLabel = ''
    base.scaleMaxLabel = ''
  }
  if (type === 'word_cloud') {
    base.displayFormat = 'cloud'
  }
  return base
}

export default function SlideEditor() {
  const { id } = useParams()
  const [set, setSet] = useState(null)
  const [slides, setSlides] = useState([])
  const [draft, setDraft] = useState(emptyDraft('word_cloud'))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    refresh()
  }, [id])

  async function refresh() {
    setLoading(true)
    try {
      const [s, sl] = await Promise.all([getQuestionSet(id), listSlides(id)])
      setSet(s)
      setSlides(sl)
    } finally {
      setLoading(false)
    }
  }

  function updateDraft(patch) {
    setDraft((d) => ({ ...d, ...patch }))
  }

  async function handleAddSlide(e) {
    e.preventDefault()
    if (!draft.question.trim()) return

    let options = null
    if (draft.type === 'multiple_choice' || draft.type === 'ranking') {
      options = draft.optionsText.split('\n').map((t) => t.trim()).filter(Boolean).map((label, i) => ({ id: `opt_${i}`, label }))
    }
    if (draft.type === 'quiz') {
      const rawOptions = draft.optionsText.split('\n').map((t) => t.trim()).filter(Boolean)
      options = rawOptions.map((label, i) => ({ id: `opt_${i}`, label, correct: i === Number(draft.correctIndex) }))
    }

    await createSlide({
      questionSetId: id,
      orderIndex: slides.length,
      type: draft.type,
      question: draft.question.trim(),
      options,
      scaleMin: draft.type === 'scale' ? Number(draft.scaleMin) : null,
      scaleMax: draft.type === 'scale' ? Number(draft.scaleMax) : null,
      scaleMinLabel: draft.type === 'scale' ? draft.scaleMinLabel : null,
      scaleMaxLabel: draft.type === 'scale' ? draft.scaleMaxLabel : null,
      displayFormat: draft.type === 'word_cloud' ? draft.displayFormat : null,
    })
    setDraft(emptyDraft(draft.type))
    refresh()
  }

  async function handleDelete(slideId) {
    if (!confirm('이 질문을 삭제할까요? 삭제하면 되돌릴 수 없습니다.')) return
    const previous = slides
    setSlides((prev) => prev.filter((s) => s.id !== slideId))
    try {
      await deleteSlide(slideId)
    } catch (err) {
      setSlides(previous)
      alert(`질문을 삭제하지 못했습니다: ${err.message ?? '알 수 없는 오류'}`)
    }
  }

  async function move(index, dir) {
    const newIndex = index + dir
    if (newIndex < 0 || newIndex >= slides.length) return
    const reordered = [...slides]
    ;[reordered[index], reordered[newIndex]] = [reordered[newIndex], reordered[index]]
    setSlides(reordered)
    await reorderSlides(reordered.map((s) => s.id))
    refresh()
  }

  if (loading) return <p className="p-8 text-ink/50">불러오는 중...</p>

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 relative">
      <EmojiBackground />
      <Link to="/dashboard" className="text-sm text-ink/50 hover:text-ink">
        ← 대시보드로
      </Link>
      <h1 className="font-display text-3xl text-kidBlue mt-2 mb-1">{set?.title}</h1>
      <p className="text-sm text-ink/50 mb-8">이 질문 세트는 여러 차시에 걸쳐 그대로 재사용됩니다.</p>

      <ul className="space-y-2 mb-8">
        {slides.map((s, i) => (
          <li key={s.id} className="border-2 border-kidBlue/20 rounded-3xl p-4 bg-white flex items-start justify-between">
            <div>
              <span className="text-xs uppercase tracking-wide text-kidBlue font-bold">{TYPE_LABELS[s.type]}</span>
              <p className="font-display text-lg text-ink">{s.question}</p>
              {s.options && (
                <p className="text-sm text-ink/50 mt-1">
                  {s.options.map((o) => o.label).join(' / ')}
                </p>
              )}
            </div>
            <div className="flex gap-1 text-sm shrink-0">
              <button onClick={() => move(i, -1)} className="px-2 py-1 rounded-full border-2 border-line hover:bg-canvas">↑</button>
              <button onClick={() => move(i, 1)} className="px-2 py-1 rounded-full border-2 border-line hover:bg-canvas">↓</button>
              <button onClick={() => handleDelete(s.id)} className="px-2 py-1 rounded-full border-2 border-line text-red-500 hover:bg-red-50">삭제</button>
            </div>
          </li>
        ))}
        {slides.length === 0 && <p className="text-ink/50">아직 질문이 없습니다. 아래에서 추가해보세요.</p>}
      </ul>

      <form onSubmit={handleAddSlide} className="border-2 border-kidGreen/30 rounded-3xl p-5 bg-white space-y-3">
        <h2 className="font-display text-xl text-kidGreen">새 질문 추가 ✏️</h2>

        <select
          value={draft.type}
          onChange={(e) => setDraft(emptyDraft(e.target.value))}
          className="w-full rounded-2xl border-2 border-line px-3 py-2"
        >
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <input
          value={draft.question}
          onChange={(e) => updateDraft({ question: e.target.value })}
          placeholder="질문 내용"
          className="w-full rounded-2xl border-2 border-line px-3 py-2"
        />

        {(draft.type === 'multiple_choice' || draft.type === 'ranking' || draft.type === 'quiz') && (
          <textarea
            value={draft.optionsText}
            onChange={(e) => updateDraft({ optionsText: e.target.value })}
            placeholder={'보기를 한 줄에 하나씩 입력하세요\n예)\n고체\n액체\n기체'}
            rows={4}
            className="w-full rounded-2xl border-2 border-line px-3 py-2"
          />
        )}

        {draft.type === 'quiz' && draft.optionsText && (
          <div>
            <label className="text-sm text-ink/60">정답 보기 선택</label>
            <select
              value={draft.correctIndex}
              onChange={(e) => updateDraft({ correctIndex: e.target.value })}
              className="w-full rounded-2xl border-2 border-line px-3 py-2 mt-1"
            >
              {draft.optionsText
                .split('\n')
                .map((t) => t.trim())
                .filter(Boolean)
                .map((label, i) => (
                  <option key={i} value={i}>
                    {label}
                  </option>
                ))}
            </select>
          </div>
        )}

        {draft.type === 'scale' && (
          <div className="grid grid-cols-2 gap-3">
            <input type="number" value={draft.scaleMin} onChange={(e) => updateDraft({ scaleMin: e.target.value })} className="rounded-2xl border-2 border-line px-3 py-2" placeholder="최소값" />
            <input type="number" value={draft.scaleMax} onChange={(e) => updateDraft({ scaleMax: e.target.value })} className="rounded-2xl border-2 border-line px-3 py-2" placeholder="최대값" />
            <input value={draft.scaleMinLabel} onChange={(e) => updateDraft({ scaleMinLabel: e.target.value })} className="rounded-2xl border-2 border-line px-3 py-2" placeholder="최소값 설명 (예: 전혀 아니다)" />
            <input value={draft.scaleMaxLabel} onChange={(e) => updateDraft({ scaleMaxLabel: e.target.value })} className="rounded-2xl border-2 border-line px-3 py-2" placeholder="최대값 설명 (예: 매우 그렇다)" />
          </div>
        )}

        {draft.type === 'word_cloud' && (
          <div>
            <label className="text-sm text-ink/60">결과 표시 방식</label>
            <div className="flex gap-2 mt-1">
              <button
                type="button"
                onClick={() => updateDraft({ displayFormat: 'cloud' })}
                className={`flex-1 rounded-full border-2 px-3 py-2 text-sm ${
                  draft.displayFormat === 'cloud' ? 'border-kidBlue bg-kidBlue/10 text-kidBlue font-bold' : 'border-line'
                }`}
              >
                워드클라우드
              </button>
              <button
                type="button"
                onClick={() => updateDraft({ displayFormat: 'bar' })}
                className={`flex-1 rounded-full border-2 px-3 py-2 text-sm ${
                  draft.displayFormat === 'bar' ? 'border-kidBlue bg-kidBlue/10 text-kidBlue font-bold' : 'border-line'
                }`}
              >
                막대그래프
              </button>
            </div>
          </div>
        )}

        <button type="submit" className="bg-kidGreen text-white rounded-full px-4 py-2 font-display text-lg hover:brightness-105 active:scale-[0.98] transition">
          질문 추가
        </button>
      </form>

      <div className="mt-8">
        <Link to={`/sets/${id}/present`} className="inline-block bg-accent2 text-white rounded-full px-5 py-2.5 font-display text-lg hover:brightness-105 active:scale-[0.98] transition">
          질문 진행하러 가기 →
        </Link>
      </div>
    </div>
  )
}
