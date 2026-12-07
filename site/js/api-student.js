// 학생용 저장소: 학생은 DB 를 직접 쓰지 못하고 서버 함수 clickmoa-student 만 부른다(me.call: 세션·입장 시간·오류 문구는 공통 모듈이 맡아요).
const FN = "clickmoa-student";

/** 열려 있는 세트에 대한 호출. setId 는 content_id 로 보내요(서버가 이 학생의 선생님 세트인지 확인) */
export function createStudentApi({ me, setId }) {
  const call = (action, body = {}) => me.call(FN, { ...body, action, content_id: setId });
  return {
    /** 지금 질문·내가 답했는지·(공개된 경우) 결과 */
    state: () => call("state"),
    /** 답 내기. 서버가 지금 질문인지·글자 수·정답 여부를 다시 검사하고, 돌려주는 값은 state 와 같아요 */
    answer: (questionId, answer) => call("answer", { question_id: questionId, answer }),
  };
}
