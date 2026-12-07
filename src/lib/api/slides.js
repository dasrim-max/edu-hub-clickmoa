import { supabase } from '../../supabaseClient'

export async function listSlides(questionSetId) {
  const { data, error } = await supabase
    .from('slides')
    .select('*')
    .eq('question_set_id', questionSetId)
    .order('order_index', { ascending: true })
  if (error) throw error
  return data
}

export async function createSlide({ questionSetId, orderIndex, type, question, options, scaleMin, scaleMax, scaleMinLabel, scaleMaxLabel, displayFormat }) {
  const { data, error } = await supabase
    .from('slides')
    .insert({
      question_set_id: questionSetId,
      order_index: orderIndex,
      type,
      question,
      options: options ?? null,
      scale_min: scaleMin ?? null,
      scale_max: scaleMax ?? null,
      scale_min_label: scaleMinLabel ?? null,
      scale_max_label: scaleMaxLabel ?? null,
      display_format: displayFormat ?? 'cloud',
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateSlide(id, patch) {
  const { data, error } = await supabase.from('slides').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function reorderSlides(orderedIds) {
  // orderedIds: 새 순서대로 정렬된 slide id 배열
  const updates = orderedIds.map((id, index) =>
    supabase.from('slides').update({ order_index: index }).eq('id', id)
  )
  const results = await Promise.all(updates)
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
}

export async function deleteSlide(id) {
  const { error } = await supabase.from('slides').delete().eq('id', id)
  if (error) throw error
}
