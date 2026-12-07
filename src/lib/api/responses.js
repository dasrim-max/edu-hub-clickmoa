import { supabase } from '../../supabaseClient'

export async function submitResponse({ roundId, slideId, participantId, answer, isCorrect, responseTimeMs }) {
  const { data, error } = await supabase
    .from('responses')
    .insert({
      round_id: roundId,
      slide_id: slideId,
      participant_id: participantId,
      answer,
      is_correct: isCorrect ?? null,
      response_time_ms: responseTimeMs ?? null,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function listResponses(roundId, slideId) {
  const { data, error } = await supabase
    .from('responses')
    .select('*')
    .eq('round_id', roundId)
    .eq('slide_id', slideId)
  if (error) throw error
  return data
}

// 여러 차시(rounds)에 걸친 동일 슬라이드 응답을 한 번에 조회 (차시 비교용)
export async function listResponsesAcrossRounds(slideId, roundIds) {
  const { data, error } = await supabase
    .from('responses')
    .select('*, rounds!inner(round_number)')
    .eq('slide_id', slideId)
    .in('round_id', roundIds)
  if (error) throw error
  return data
}

export function subscribeResponses(roundId, slideId, onInsert) {
  const channel = supabase
    .channel(`responses:${roundId}:${slideId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'responses', filter: `round_id=eq.${roundId}` },
      (payload) => {
        if (payload.new.slide_id === slideId) onInsert(payload.new)
      }
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}
