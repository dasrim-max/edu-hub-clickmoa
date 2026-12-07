import { supabase } from '../../supabaseClient'

function generateJoinCode() {
  // 참여자가 입력하기 쉬운 6자리 숫자 코드
  return String(Math.floor(100000 + Math.random() * 900000))
}

export async function listRounds(questionSetId) {
  const { data, error } = await supabase
    .from('rounds')
    .select('*')
    .eq('question_set_id', questionSetId)
    .order('round_number', { ascending: true })
  if (error) throw error
  return data
}

// 다음 차시 번호를 계산해서 새 라운드를 시작합니다.
export async function startNextRound(questionSetId) {
  const existing = await listRounds(questionSetId)
  const nextNumber = existing.length > 0 ? Math.max(...existing.map((r) => r.round_number)) + 1 : 1

  const { data, error } = await supabase
    .from('rounds')
    .insert({
      question_set_id: questionSetId,
      round_number: nextNumber,
      join_code: generateJoinCode(),
      status: 'running',
      started_at: new Date().toISOString(),
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function getRoundByJoinCode(joinCode) {
  const { data, error } = await supabase
    .from('rounds')
    .select('*, question_sets(title)')
    .eq('join_code', joinCode)
    .eq('status', 'running')
    .maybeSingle()
  if (error) throw error
  return data
}

export async function getRound(id) {
  const { data, error } = await supabase.from('rounds').select('*').eq('id', id).single()
  if (error) throw error
  return data
}

export async function setCurrentSlide(roundId, slideId) {
  const { data, error } = await supabase
    .from('rounds')
    .update({ current_slide_id: slideId })
    .eq('id', roundId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function endRound(roundId) {
  const { data, error } = await supabase
    .from('rounds')
    .update({ status: 'ended', ended_at: new Date().toISOString() })
    .eq('id', roundId)
    .select()
    .single()
  if (error) throw error
  return data
}

// 라운드 변경(참여자 입장/응답 수 등)을 실시간으로 구독
export function subscribeRound(roundId, onChange) {
  const channel = supabase
    .channel(`round:${roundId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter: `id=eq.${roundId}` }, onChange)
    .subscribe()
  return () => supabase.removeChannel(channel)
}
