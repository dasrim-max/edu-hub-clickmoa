import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getQuestionSet } from '../lib/api/questionSets'
import { listSlides } from '../lib/api/slides'
import { listRounds } from '../lib/api/rounds'
import { listResponsesAcrossRounds } from '../lib/api/responses'
import { SLIDE_REGISTRY } from '../components/slides/registry'
import EmojiBackground from '../components/EmojiBackground'

export default function RoundCompare() {
  const { id } = useParams()
  const [set, setSet] = useState(null)
  const [slides, setSlides] = useState([])
  const [roundIds, setRoundIds] = useState([])
  const [selectedSlideId, setSelectedSlideId] = useState(null)
  const [responses, setResponses] = useState([])
  const [viewFormat, setViewFormat] = useState('cloud')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    init()
  }, [id])

  useEffect(() => {
    if (selectedSlideId && roundIds.length > 0) loadResponses(selectedSlideId)
    else setResponses([])
  }, [selectedSlideId, roundIds])

  useEffect(() => {
    const s = slides.find((sl) => sl.id === selectedSlideId)
    setViewFormat(s?.display_format || 'cloud')
  }, [selectedSlideId, slides])

  async function init() {
    setLoading(true)
    try {
      const [s, sl, rd] = await Promise.all([getQuestionSet(id), listSlides(id), listRounds(id)])
      setSet(s)
      setSlides(sl)
      setRoundIds(rd.filter((r) => r.status === 'ended' || r.status === 'running').map((r) => r.id))
      if (sl[0]) setSelectedSlideId(sl[0].id)
    } finally {
      setLoading(false)
    }
  }

  // 모든 차시(회차)의 응답을 차시 구분 없이 하나로 합쳐서 보여줍니다.
  async function loadResponses(slideId) {
    const all = await listResponsesAcrossRounds(slideId, roundIds)
    setResponses(all)
  }

  if (loading) return <p className="p-8 text-ink/50">불러오는 중...</p>

  const selectedSlide = slides.find((s) => s.id === selectedSlideId)
  const ResultView = selectedSlide ? SLIDE_REGISTRY[selectedSlide.type]?.ResultView : null

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 relative">
      <EmojiBackground />
      <Link to="/dashboard" className="text-sm text-ink/50 hover:text-ink">
        ← 대시보드로
      </Link>
      <div className="flex items-center gap-3 mt-2 mb-6">
        <h1 className="font-display text-3xl text-kidGreen">{set?.title} — 결과보기</h1>
        {selectedSlideId && (
          <span
            title="응답한 학생 수"
            className="inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-full bg-kidGreen text-white text-sm font-display"
          >
            {responses.length}
          </span>
        )}
      </div>

      <select
        value={selectedSlideId || ''}
        onChange={(e) => setSelectedSlideId(e.target.value)}
        className="w-full mb-6 rounded-2xl border-2 border-line px-3 py-2"
      >
        {slides.map((s) => (
          <option key={s.id} value={s.id}>
            {s.question}
          </option>
        ))}
      </select>

      {roundIds.length === 0 ? (
        <p className="text-ink/50">아직 진행된 질문이 없습니다.</p>
      ) : (
        <div className="border-2 border-kidGreen/30 rounded-3xl p-6 bg-white">
          {selectedSlide?.type === 'word_cloud' && (
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setViewFormat('cloud')}
                className={`px-3 py-1.5 rounded-full border-2 text-sm ${
                  viewFormat === 'cloud' ? 'border-kidBlue bg-kidBlue/10 text-kidBlue font-bold' : 'border-line text-ink/60'
                }`}
              >
                워드클라우드로 보기
              </button>
              <button
                onClick={() => setViewFormat('bar')}
                className={`px-3 py-1.5 rounded-full border-2 text-sm ${
                  viewFormat === 'bar' ? 'border-kidBlue bg-kidBlue/10 text-kidBlue font-bold' : 'border-line text-ink/60'
                }`}
              >
                막대그래프로 보기
              </button>
            </div>
          )}
          {ResultView && <ResultView slide={{ ...selectedSlide, display_format: viewFormat }} responses={responses} />}
        </div>
      )}
    </div>
  )
}
