import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getQuestionSet } from '../lib/api/questionSets'
import { listSlides } from '../lib/api/slides'
import { listRounds, startNextRound, setCurrentSlide, endRound } from '../lib/api/rounds'
import { listResponses, subscribeResponses } from '../lib/api/responses'
import { subscribeParticipantCount, countParticipants, listParticipants } from '../lib/api/participants'
import { SLIDE_REGISTRY } from '../components/slides/registry'
import QrCode from '../components/QrCode'
import EmojiBackground from '../components/EmojiBackground'

export default function Present() {
  const { id } = useParams()
  const [set, setSet] = useState(null)
  const [slides, setSlides] = useState([])
  const [round, setRound] = useState(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const [responses, setResponses] = useState([])
  const [participantCount, setParticipantCount] = useState(0)
  const [participants, setParticipants] = useState([])
  const [resultsRevealed, setResultsRevealed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    init()
  }, [id])

  async function init() {
    setLoading(true)
    try {
      const [s, sl, rounds] = await Promise.all([getQuestionSet(id), listSlides(id), listRounds(id)])
      setSet(s)
      setSlides(sl)
      const running = rounds.find((r) => r.status === 'running')
      if (running) {
        setRound(running)
        const idx = sl.findIndex((s) => s.id === running.current_slide_id)
        if (idx >= 0) setSlideIndex(idx)
        setParticipantCount(await countParticipants(running.id))
        setParticipants(await listParticipants(running.id))
      }
    } finally {
      setLoading(false)
    }
  }

  const currentSlide = slides[slideIndex]

  const loadResponses = useCallback(async () => {
    if (!round || !currentSlide) return
    setResponses(await listResponses(round.id, currentSlide.id))
  }, [round, currentSlide])

  useEffect(() => {
    loadResponses()
  }, [loadResponses])

  useEffect(() => {
    if (!round) return
    const unsubR = subscribeResponses(round.id, currentSlide?.id, () => loadResponses())
    const unsubP = subscribeParticipantCount(round.id, (newParticipant) => {
      setParticipantCount((c) => c + 1)
      setParticipants((prev) => (prev.some((p) => p.id === newParticipant.id) ? prev : [...prev, newParticipant]))
    })

    // Realtime(웹소켓)이 학교 네트워크에서 막히는 경우를 대비해 3초마다 직접 갱신
    const interval = setInterval(() => {
      loadResponses()
      countParticipants(round.id).then(setParticipantCount).catch(() => {})
      listParticipants(round.id).then(setParticipants).catch(() => {})
    }, 3000)

    return () => {
      unsubR()
      unsubP()
      clearInterval(interval)
    }
  }, [round, currentSlide, loadResponses])

  async function handleStartRound() {
    const newRound = await startNextRound(id)
    setRound(newRound)
    setSlideIndex(0)
    setParticipantCount(0)
    setParticipants([])
    setResultsRevealed(false)
    if (slides[0]) await setCurrentSlide(newRound.id, slides[0].id)
  }

  async function goToSlide(index) {
    if (index < 0 || index >= slides.length) return
    setSlideIndex(index)
    setResultsRevealed(false)
    if (round) await setCurrentSlide(round.id, slides[index].id)
  }

  async function handleEndRound() {
    if (!round) return
    await endRound(round.id)
    setRound(null)
  }

  if (loading) return <p className="p-8 text-ink/50">불러오는 중...</p>

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 relative">
      <EmojiBackground />
      <Link to="/dashboard" className="text-sm text-ink/50 hover:text-ink">
        ← 대시보드로
      </Link>
      <h1 className="font-display text-3xl text-kidBlue mt-2 mb-6">{set?.title}</h1>

      {!round ? (
        <div className="border-2 border-kidBlue/30 rounded-4xl p-8 bg-white text-center">
          <p className="text-4xl mb-3" aria-hidden="true">🚀</p>
          <p className="text-ink/60 mb-4">지금 새 질문을 시작하면 학생들이 참여 코드로 접속할 수 있습니다.</p>
          <button onClick={handleStartRound} className="bg-kidBlue text-white rounded-full px-6 py-3 font-display text-lg hover:brightness-105 active:scale-[0.98] transition">
            질문 시작하기
          </button>
        </div>
      ) : (
        <div>
          <div className="bg-white border-2 border-kidBlue/30 rounded-3xl px-6 py-4 mb-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-5">
                <QrCode
                  value={`${window.location.origin}/join?code=${round.join_code}`}
                  size={100}
                  className="rounded-xl border-2 border-kidBlue/30 shrink-0"
                />
                <div>
                  <p className="text-sm text-ink/50">참여 코드</p>
                  <p className="font-display text-3xl text-kidBlue tracking-widest">{round.join_code}</p>
                  <p className="text-xs text-ink/40 mt-1">QR을 스캔하면 코드 입력 없이 바로 참여됩니다</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-ink/50">참여 인원</p>
                <p className="font-display text-2xl text-kidGreen">{participantCount}명</p>
              </div>
              <button onClick={handleEndRound} className="text-sm px-4 py-2 rounded-full border-2 border-line hover:bg-canvas">
                질문 종료
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-line">
              <p className="text-sm font-bold text-kidPurple mb-3">접속한 학생 ({participants.length}명)</p>
              {participants.length === 0 ? (
                <p className="text-sm text-ink/40">아직 접속한 학생이 없습니다.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {participants.map((p) => {
                    const answered = responses.some((r) => r.participant_id === p.id)
                    return (
                      <span
                        key={p.id}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm border-2 ${
                          answered ? 'bg-kidGreen/10 border-kidGreen text-kidGreen' : 'bg-canvas border-line text-ink/60'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${answered ? 'bg-kidGreen' : 'bg-ink/20'}`} />
                        {p.nickname?.trim() || '이름 없음'}
                      </span>
                    )
                  })}
                </div>
              )}
              {participants.length > 0 && (
                <p className="text-xs text-ink/40 mt-3">색이 채워진 학생은 현재 질문에 응답을 제출했습니다.</p>
              )}
            </div>
          </div>

          {currentSlide && (
            <div className="bg-white border-2 border-kidYellow/40 rounded-3xl p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wide text-accent font-bold mb-0.5">
                    {SLIDE_REGISTRY[currentSlide.type]?.label} · {slideIndex + 1} / {slides.length}
                  </p>
                  <h2 className="font-display text-lg text-ink">{currentSlide.question}</h2>
                  <p className="text-xs text-ink/40 mt-0.5">응답 중 · 답변 내용은 공개 전까지 보이지 않습니다</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-display text-lg text-kidGreen">{responses.length}명</span>
                  <button
                    onClick={() => setResultsRevealed(true)}
                    className="bg-kidYellow text-ink rounded-full px-4 py-2 text-sm font-display hover:brightness-105 active:scale-[0.98] transition"
                  >
                    결과 공개하기 🎉
                  </button>
                </div>
              </div>
            </div>
          )}

          {resultsRevealed && currentSlide && (() => {
            const ResultView = SLIDE_REGISTRY[currentSlide.type]?.ResultView
            return (
              <div className="fixed inset-0 z-50 bg-canvas overflow-y-auto">
                <div className="max-w-4xl mx-auto px-6 py-8 min-h-screen flex flex-col">
                  <div className="flex justify-end mb-6">
                    <button
                      onClick={() => setResultsRevealed(false)}
                      className="px-4 py-2 rounded-full border-2 border-line bg-white hover:bg-canvas text-sm font-bold"
                    >
                      결과 숨기기
                    </button>
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center">
                    <p className="text-sm uppercase tracking-wide text-accent font-bold mb-2">
                      {SLIDE_REGISTRY[currentSlide.type]?.label}
                    </p>
                    <div className="flex items-center gap-3 mb-8">
                      <h2 className="font-display text-3xl text-ink text-center">{currentSlide.question}</h2>
                      <span
                        title="응답한 학생 수"
                        className="inline-flex items-center justify-center min-w-[2.25rem] h-9 px-2 rounded-full bg-kidGreen text-white text-base font-display"
                      >
                        {responses.length}
                      </span>
                    </div>
                    <div className="w-full bg-white border-2 border-kidGreen/30 rounded-3xl p-8">
                      {ResultView && <ResultView slide={currentSlide} responses={responses} />}
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}

          <div className="flex justify-between mt-4">
            <button
              onClick={() => goToSlide(slideIndex - 1)}
              disabled={slideIndex === 0}
              className="px-4 py-2 rounded-full border-2 border-line disabled:opacity-30"
            >
              ← 이전 질문
            </button>
            <button
              onClick={() => goToSlide(slideIndex + 1)}
              disabled={slideIndex >= slides.length - 1}
              className="px-4 py-2 rounded-full bg-kidBlue text-white font-display disabled:opacity-30"
            >
              다음 질문 →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
