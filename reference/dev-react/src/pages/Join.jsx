import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { getRoundByJoinCode } from '../lib/api/rounds'
import EmojiBackground from '../components/EmojiBackground'

export default function Join() {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const attemptJoin = useCallback(async (rawCode) => {
    setError('')
    setLoading(true)
    try {
      const round = await getRoundByJoinCode(rawCode.trim())
      if (!round) {
        setError('진행 중인 차시를 찾을 수 없습니다. 코드를 다시 확인해주세요.')
        return
      }
      navigate(`/play/${round.id}`)
    } catch {
      setError('입장 중 오류가 발생했습니다. 다시 시도해주세요.')
    } finally {
      setLoading(false)
    }
  }, [navigate])

  // QR코드로 접속하면 ?code=123456 파라미터가 붙어 있어 자동으로 입장 시도
  useEffect(() => {
    const codeFromQr = searchParams.get('code')
    if (codeFromQr) {
      setCode(codeFromQr)
      attemptJoin(codeFromQr)
    }
  }, [searchParams, attemptJoin])

  function handleSubmit(e) {
    e.preventDefault()
    attemptJoin(code)
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
      <EmojiBackground />

      <form onSubmit={handleSubmit} className="w-full max-w-sm text-center relative z-10 bg-white rounded-4xl border-4 border-kidBlue/40 shadow-sm px-6 py-8">
        <p className="text-4xl mb-2" aria-hidden="true">🙋</p>
        <h1 className="font-display text-3xl text-kidBlue mb-1">참여 코드 입력</h1>
        <p className="text-sm text-ink/60 mb-6">선생님이 알려준 6자리 코드를 입력하세요.</p>
        <input
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          placeholder="123456"
          className="w-full mb-4 text-center text-3xl tracking-[0.5em] rounded-2xl border-2 border-kidBlue/30 px-3 py-4 focus:outline-none focus:ring-4 focus:ring-kidBlue/30 focus:border-kidBlue"
        />
        {error && <p className="text-sm text-red-500 mb-4">{error}</p>}
        <button
          type="submit"
          disabled={loading || code.length < 4}
          className="w-full bg-kidBlue text-white rounded-full py-3 font-display text-lg shadow-sm hover:brightness-105 active:scale-[0.98] transition disabled:opacity-40"
        >
          {loading ? '확인 중...' : '입장하기 🚀'}
        </button>

        <Link to="/teacher" className="block mt-6 text-sm text-ink/40 hover:text-ink/70">
          선생님이신가요? 로그인
        </Link>
      </form>
    </div>
  )
}
