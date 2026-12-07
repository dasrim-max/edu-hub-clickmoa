import { supabase } from '../../supabaseClient'

export async function joinRound(roundId, nickname) {
  const { data, error } = await supabase
    .from('participants')
    .insert({ round_id: roundId, nickname: nickname || null })
    .select()
    .single()
  if (error) throw error
  // 학생 기기에 저장해서 새로고침해도 같은 참여자로 유지
  localStorage.setItem(`participant:${roundId}`, data.id)
  return data
}

export function getStoredParticipantId(roundId) {
  return localStorage.getItem(`participant:${roundId}`)
}

export async function countParticipants(roundId) {
  const { count, error } = await supabase
    .from('participants')
    .select('*', { count: 'exact', head: true })
    .eq('round_id', roundId)
  if (error) throw error
  return count ?? 0
}

export async function listParticipants(roundId) {
  const { data, error } = await supabase
    .from('participants')
    .select('*')
    .eq('round_id', roundId)
    .order('joined_at', { ascending: true })
  if (error) throw error
  return data
}

export function subscribeParticipantCount(roundId, onInsert) {
  const channel = supabase
    .channel(`participants:${roundId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'participants', filter: `round_id=eq.${roundId}` },
      (payload) => onInsert(payload.new)
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}
