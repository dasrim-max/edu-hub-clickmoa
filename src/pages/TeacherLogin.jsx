import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import EmojiBackground from '../components/EmojiBackground'

export default function TeacherLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate('/dashboard')
    })
  }, [navigate])

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setError('로그인에 실패했습니다. 이메일과 비밀번호를 확인해주세요.')
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
      <EmojiBackground />
      <form onSubmit={handleLogin} className="w-full max-w-sm bg-white border-2 border-kidBlue/30 rounded-4xl p-8 shadow-sm relative z-10">
        <p className="text-3xl mb-2" aria-hidden="true">🍎</p>
        <h1 className="font-display text-2xl text-kidBlue mb-1">교사 로그인</h1>
        <p className="text-sm text-ink/60 mb-6">차시를 관리하려면 로그인하세요.</p>

        <label className="block text-sm mb-1">이메일</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full mb-4 rounded-2xl border-2 border-line px-3 py-2 focus:outline-none focus:ring-4 focus:ring-kidBlue/30 focus:border-kidBlue"
        />

        <label className="block text-sm mb-1">비밀번호</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full mb-6 rounded-2xl border-2 border-line px-3 py-2 focus:outline-none focus:ring-4 focus:ring-kidBlue/30 focus:border-kidBlue"
        />

        {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-kidBlue text-white rounded-full py-2.5 font-display text-lg hover:brightness-105 active:scale-[0.98] transition disabled:opacity-50"
        >
          {loading ? '로그인 중...' : '로그인'}
        </button>
      </form>
    </div>
  )
}
