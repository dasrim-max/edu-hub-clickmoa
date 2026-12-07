import { supabase } from '../../supabaseClient'

export async function listMyQuestionSets() {
  const { data, error } = await supabase
    .from('question_sets')
    .select('*, rounds(id, round_number, status)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createQuestionSet({ title }) {
  const { data: userData } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('question_sets')
    .insert({ title, teacher_id: userData.user.id })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function getQuestionSet(id) {
  const { data, error } = await supabase
    .from('question_sets')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function deleteQuestionSet(id) {
  const { error } = await supabase.from('question_sets').delete().eq('id', id)
  if (error) throw error
}
