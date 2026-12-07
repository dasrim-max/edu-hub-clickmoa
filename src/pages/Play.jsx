import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { getRound, subscribeRound } from '../lib/api/rounds'
import { joinRound, getStoredParticipantId, listParticipants, subscribeParticipantCount } from '../lib/api/participants'
import { submitResponse, listResponses, subscribeResponses } from '../lib/api/responses'
import { listSlides } from '../lib/api/slides'
import { SLIDE_REGISTRY } from '../components/slides/registry'
import QrCode from '../components/QrCode'
import EmojiBackground from '../components/EmojiBackground'

export default function Play() {
  const { roundId } = useParams()
  const [round, setRound] = useState(null)
  const [currentSlide, setCurrentSlide] = useState(null)
  const [totalSlides, setTotalSlides] = useState(null)
  const [participantId, setParticipantId] = useState(null)
  const [nickname, setNickname] = useState('')
  const [needsNickname, setNeedsNickname] = useState(false)
  const [participants, setParticipants] = useState([])
  const [slideResponses, setSlideResponses] = useState([])
  const [allDone, setAllDone] = useState(false)

  useEffect(() => {
    init()
  }, [roundId])

  useEffect(() => {
    const unsub = subscribeRound(roundId, (payload) => {
      applyRoundUpdate(payload.new)
    })

    // Realtime(웹소켓)이 학교 네트워크 방화벽 등으로 막혀 신호를 못 받는 경우를 대비해,
    // 3초마다 라운드 상태를 직접 확인하는 폴백을 함께 둡니다.
    const interval = setInterval(async () => {
      try {
        const r = await getRound(roundId)
        applyRoundUpdate(r)
      } catch {
        // 일시적 네트워크 오류는 다음 폴링에서 다시 시도
      }
    }, 3000)

    return () => {
      unsub()
      clearInterval(interval)
    }
  }, [roundId])

  // 접속한 학생 명단: 실시간 구독 + 3초 폴링 폴백
  useEffect(() => {
    listParticipants(roundId).then(setParticipants).catch(() => {})

    const unsub = subscribeParticipantCount(roundId, (newParticipant) => {
      setParticipants((prev) => (prev.some((p) => p.id === newParticipant.id) ? prev : [...prev, newParticipant]))
    })
    const interval = setInterval(() => {
      listParticipants(roundId).then(setParticipants).catch(() => {})
    }, 3000)

    return () => {
      unsub()
      clearInterval(interval)
    }
  }, [roundId])

  // 현재 질문에 대한 응답 현황: 자신의 이름이 "응답함"으로 바뀌는지 확인용
  const loadSlideResponses = useCallback(async () => {
    if (!currentSlide) {
      setSlideResponses([])
      return
    }
    setSlideResponses(await listResponses(roundId, currentSlide.id))
  }, [roundId, currentSlide])

  useEffect(() => {
    loadSlideResponses()
  }, [loadSlideResponses])

  useEffect(() => {
    if (!currentSlide) return
    const unsub = subscribeResponses(roundId, currentSlide.id, () => loadSlideResponses())
    const interval = setInterval(() => loadSlideResponses(), 3000)
    return () => {
      unsub()
      clearInterval(interval)
    }
  }, [roundId, currentSlide, loadSlideResponses])

  function applyRoundUpdate(newRound) {
    setRound((prev) => {
      if (prev && prev.current_slide_id === newRound.current_slide_id && prev.status === newRound.status) {
        return prev
      }
      loadCurrentSlide(newRound.current_slide_id)
      return newRound
    })
  }

  async function init() {
    const r = await getRound(roundId)
    setRound(r)
    await loadCurrentSlide(r.current_slide_id)

    listSlides(r.question_set_id)
      .then((sl) => setTotalSlides(sl.length))
      .catch(() => {})

    const stored = getStoredParticipantId(roundId)
    if (stored) {
      setParticipantId(stored)
    } else {
      setNeedsNickname(true)
    }
  }

  async function loadCurrentSlide(slideId) {
    if (!slideId) {
      setCurrentSlide(null)
      return
    }
    const { data } = await supabase.from('slides').select('*').eq('id', slideId).single()
    setCurrentSlide(data)
  }

  async function handleJoin(e) {
    e.preventDefault()
    if (!nickname.trim()) return
    const p = await joinRound(roundId, nickname.trim())
    setParticipantId(p.id)
    setNeedsNickname(false)
  }

  async function handleAnswer(payload) {
    if (!currentSlide) return
    await submitResponse({
      roundId,
      slideId: currentSlide.id,
      participantId,
      answer: payload.answer ?? payload,
      isCorrect: payload.isCorrect,
      responseTimeMs: payload.responseTimeMs,
    })
    loadSlideResponses()

    // 마지막 질문까지 답했다면 종료 안내만 표시합니다.
    if (totalSlides != null && currentSlide.order_index === totalSlides - 1) {
      setAllDone(true)
    }
  }

  if (round?.status === 'ended') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 text-center relative overflow-hidden">
        <EmojiBackground />
        <p className="text-4xl mb-3" aria-hidden="true">🎊</p>
        <p className="text-ink/60">이 차시는 종료되었습니다. 참여해주셔서 감사합니다!</p>
      </div>
    )
  }

  if (allDone) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 text-center relative overflow-hidden">
        <EmojiBackground />
        <div className="bg-white rounded-4xl border-4 border-kidGreen/40 px-8 py-10 max-w-sm relative z-10">
          <p className="text-5xl mb-3" aria-hidden="true">🎉</p>
          <p className="font-display text-2xl text-kidGreen mb-2">질문에 모두 응답했습니다!</p>
          <p className="text-ink/60">결과 공개를 기다리세요.</p>
          <p className="text-ink/60 mt-1">이제 화면을 닫으셔도 됩니다.</p>
        </div>
      </div>
    )
  }

  if (needsNickname) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
        <EmojiBackground />
        <form onSubmit={handleJoin} className="w-full max-w-sm text-center bg-white rounded-4xl border-4 border-kidPink/40 px-6 py-8 relative z-10">
          <p className="text-4xl mb-2" aria-hidden="true">😊</p>
          <h1 className="font-display text-2xl text-kidPink mb-4">이름을 입력해주세요</h1>
          <input
            autoFocus
            required
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="예: 사자모둠 민준"
            className="w-full mb-4 rounded-2xl border-2 border-kidPink/30 px-3 py-3 text-center focus:outline-none focus:ring-4 focus:ring-kidPink/30 focus:border-kidPink"
          />
          <button
            type="submit"
            disabled={!nickname.trim()}
            className="w-full bg-kidPink text-white rounded-full py-3 font-display text-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition disabled:opacity-40"
          >
            참여 시작 🙌
          </button>
        </form>
      </div>
    )
  }

  const AnswerForm = currentSlide ? SLIDE_REGISTRY[currentSlide.type]?.AnswerForm : null

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-6 relative overflow-hidden">
      <EmojiBackground />
      <div className="w-full max-w-md relative z-10">
        {/* 참여 코드/QR 표시 — 기능은 유지, 화면 표시만 비활성화. 다시 보이게 하려면 false를 true로 바꾸세요. */}
        {false && round && (
          <div className="flex items-center gap-4 bg-white border-2 border-kidBlue/30 rounded-3xl p-4 mb-5">
            <QrCode
              value={`${window.location.origin}/join?code=${round.join_code}`}
              size={110}
              className="rounded-xl border-2 border-kidBlue/30 shrink-0"
            />
            <div>
              <p className="text-xs text-ink/50">참여 코드</p>
              <p className="font-display text-2xl text-kidBlue tracking-widest">{round.join_code}</p>
            </div>
          </div>
        )}

        <div className="min-h-[220px] flex items-center justify-center">
          {!currentSlide ? (
            <div className="text-center">
              <p className="text-4xl mb-3" aria-hidden="true">⏳</p>
              <p className="text-ink/60">곧 첫 질문이 시작됩니다. 잠시만 기다려주세요...</p>
            </div>
          ) : (
            <div className="w-full bg-white border-2 border-kidYellow/40 rounded-3xl p-5">
              <p className="text-xs uppercase tracking-wide text-kidYellow font-bold mb-1 text-center">
                {SLIDE_REGISTRY[currentSlide.type]?.label}
              </p>
              <h1 className="font-display text-xl text-ink mb-6 text-center">{currentSlide.question}</h1>
              {AnswerForm && (
                <AnswerForm
                  key={currentSlide.id}
                  slide={currentSlide}
                  onSubmit={handleAnswer}
                />
              )}
            </div>
          )}
        </div>

        {/* 접속한 학생 명단 표시 — 기능은 유지, 화면 표시만 비활성화. 다시 보이게 하려면 false를 true로 바꾸세요. */}
        {false && (
          <div className="bg-white border-2 border-kidPurple/30 rounded-3xl p-4 mt-5">
            <p className="text-sm font-bold text-kidPurple mb-3">접속한 학생 ({participants.length}명)</p>
            {participants.length === 0 ? (
              <p className="text-sm text-ink/40">아직 접속한 학생이 없습니다.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {participants.map((p) => {
                  const answered = slideResponses.some((r) => r.participant_id === p.id)
                  const isMe = p.id === participantId
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm border-2 ${
                        answered ? 'bg-kidGreen/10 border-kidGreen text-kidGreen' : 'bg-canvas border-line text-ink/60'
                      } ${isMe ? 'ring-2 ring-kidYellow' : ''}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${answered ? 'bg-kidGreen' : 'bg-ink/20'}`} />
                      {p.nickname?.trim() || '이름 없음'}
                      {isMe && ' (나)'}
                    </span>
                  )
                })}
              </div>
            )}
            {currentSlide && (
              <p className="text-xs text-ink/40 mt-3">색이 채워지면 응답이 등록된 거예요. 내 이름은 노란 테두리로 표시됩니다.</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
