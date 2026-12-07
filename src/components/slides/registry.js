import { WordCloudAnswerForm, WordCloudResultView } from './WordCloudSlide'
import { MultipleChoiceAnswerForm, MultipleChoiceResultView } from './MultipleChoiceSlide'
import { ScaleAnswerForm, ScaleResultView } from './ScaleSlide'
import { OpenEndedAnswerForm, OpenEndedResultView } from './OpenEndedSlide'
import { QuizAnswerForm, QuizResultView } from './QuizSlide'
import { RankingAnswerForm, RankingResultView } from './RankingSlide'

export const SLIDE_REGISTRY = {
  word_cloud: { AnswerForm: WordCloudAnswerForm, ResultView: WordCloudResultView, label: '워드 클라우드' },
  multiple_choice: { AnswerForm: MultipleChoiceAnswerForm, ResultView: MultipleChoiceResultView, label: '객관식 투표' },
  scale: { AnswerForm: ScaleAnswerForm, ResultView: ScaleResultView, label: '척도' },
  open_ended: { AnswerForm: OpenEndedAnswerForm, ResultView: OpenEndedResultView, label: '주관식' },
  quiz: { AnswerForm: QuizAnswerForm, ResultView: QuizResultView, label: '퀴즈' },
  ranking: { AnswerForm: RankingAnswerForm, ResultView: RankingResultView, label: '순위 매기기' },
}
