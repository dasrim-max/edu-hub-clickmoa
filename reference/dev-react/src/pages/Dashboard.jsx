import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { listMyQuestionSets, createQuestionSet, deleteQuestionSet } from '../lib/api/questionSets'
import EmojiBackground from '../components/EmojiBackground'

export default function Dashboard() {
  const [sets, setSets] = useState([])
  const [loading, setLoading] = useState(true)
  const [newTitle, setNewTitle] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) navigate('/teacher')
    })
    refresh()
  }, [])

  async function refresh() {
    setLoading(true)
    try {
      setSets(await listMyQuestionSets())
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!newTitle.trim()) return
    const created = await createQuestionSet({ title: newTitle.trim() })
    setNewTitle('')
    navigate(`/sets/${created.id}/edit`)
  }

  async function handleDelete(id, title) {
    if (!confirm(`"${title}" 질문 세트를 삭제할까요? 관련된 모든 차시와 응답 기록도 함께 삭제되며 되돌릴 수 없습니다.`)) return
    await deleteQuestionSet(id)
    refresh()
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/teacher')
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 relative">
      <EmojiBackground />
      <div className="flex items-center justify-between mb-8">
        <h1 className="font-display text-3xl text-kidBlue flex items-center gap-2">
          <span aria-hidden="true">📚</span> 내 질문 세트
        </h1>
        <button
          onClick={handleLogout}
          className="text-sm px-4 py-2 rounded-full border-2 border-kidPink/40 text-kidPink bg-white hover:bg-kidPink hover:text-white hover:border-kidPink transition"
        >
          로그아웃
        </button>
      </div>

      <form onSubmit={handleCreate} className="flex gap-2 mb-8">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="새 질문 세트 이름 (예: 3학년 과학 - 물의 상태 변화)"
          className="flex-1 rounded-2xl border-2 border-line px-3 py-2 focus:outline-none focus:ring-4 focus:ring-kidBlue/30 focus:border-kidBlue"
        />
        <button type="submit" className="bg-kidBlue text-white rounded-full px-5 py-2 font-display text-lg hover:brightness-105 active:scale-[0.98] transition">
          만들기
        </button>
      </form>

      {loading ? (
        <p className="text-ink/50">불러오는 중...</p>
      ) : sets.length === 0 ? (
        <p className="text-ink/50">아직 질문 세트가 없습니다. 위에서 새로 만들어보세요.</p>
      ) : (
        <ul className="space-y-3">
          {sets.map((s, i) => {
            const completedRounds = s.rounds?.filter((r) => r.status === 'ended').length ?? 0
            const runningRound = s.rounds?.find((r) => r.status === 'running')
            const KID_BORDERS = ['border-kidBlue/30', 'border-kidGreen/30', 'border-kidYellow/40', 'border-kidPink/30', 'border-kidPurple/30']
            return (
              <li key={s.id} className={`border-2 ${KID_BORDERS[i % KID_BORDERS.length]} rounded-3xl p-4 bg-white flex items-center justify-between`}>
                <div>
                  <p className="font-display text-lg text-ink">{s.title}</p>
                  <p className="text-sm text-ink/50">
                    {completedRounds}차시 진행됨
                    {runningRound && <span className="ml-2 text-kidGreen font-bold">진행 중 (코드: {runningRound.join_code})</span>}
                  </p>
                </div>
                <div className="flex gap-2 text-sm">
                  <Link to={`/sets/${s.id}/edit`} className="px-3 py-1.5 rounded-full border-2 border-line hover:bg-canvas">
                    질문 편집
                  </Link>
                  <Link to={`/sets/${s.id}/present`} className="px-3 py-1.5 rounded-full bg-kidBlue text-white hover:brightness-105">
                    질문 진행
                  </Link>
                  <Link to={`/sets/${s.id}/compare`} className="px-3 py-1.5 rounded-full border-2 border-line hover:bg-canvas">
                    결과보기
                  </Link>
                  <button
                    onClick={() => handleDelete(s.id, s.title)}
                    className="px-3 py-1.5 rounded-full border-2 border-line text-red-500 hover:bg-red-50"
                  >
                    삭제
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
