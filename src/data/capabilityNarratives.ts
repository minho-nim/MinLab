export interface CapabilityNarrative {
  problem: string;
  criterion: string;
  work: string;
  logId: string;
}
const office = "codex:proj-minlab-ai-office:";
const calendar = "codex:proj-minially:";
export const capabilityNarratives: Record<
  string,
  Partial<Record<string, CapabilityNarrative>>
> = {
  "proj-minlab-ai-office": {
    planning: {
      problem: "같은 요청을 여러 AI에 다시 설명하고 업무를 옮겨야 했습니다.",
      criterion:
        "요청부터 기획, 역할 분담, 승인까지 각 단계에서 같은 버전의 기획서를 보도록 했습니다.",
      work: "기획과 배정의 저장 순서, 업무 추적과 인수인계를 정리했습니다.",
      logId: office + "2026-11-03-ai-office-plan-assignment-handoff",
    },
    development: {
      problem:
        "업무를 배정했다는 표시만으로는 실제 실행 여부를 알기 어려웠습니다.",
      criterion: "업무 배정과 실행, 결과 도착, 사람의 승인을 따로 표시했습니다.",
      work: "기획 버전을 확인하고 중복 실행을 막도록 했습니다. 결과를 다시 요청하는 과정도 손봤습니다. 실제 클라우드 실행은 다시 확인하지 않았습니다.",
      logId: office + "2026-11-03-ai-office-execution-stability",
    },
    validation: {
      problem: "지난 기획의 결과나 같은 일을 두 번 실행한 결과가 승인 대상에 섞일 수 있었습니다.",
      criterion:
        "업무·기획 버전·실행 상태를 대조한 뒤 다음 단계로 넘기도록 했습니다.",
      work: "실행 안정성 기록과 현재 상태 문서를 연결했습니다. 구현한 기능 중 실제 업무에서 아직 확인하지 못한 항목을 구분해 볼 수 있습니다.",
      logId: office + "2026-11-03-ai-office-execution-stability",
    },
  },
  "proj-minially": {
    planning: {
      problem:
        "일정·할 일·반복 문구가 따로 있어 같은 내용을 다시 적어야 했습니다.",
      criterion:
        "달력에서 날짜를 눌러 바로 등록하고 카테고리는 필요할 때만 쓰도록 했습니다.",
      work: "첫 화면에 달력을 두고 카테고리를 비워 둔 채 시작할 수 있게 했습니다.",
      logId: calendar + "2026-11-11-minially-start-calendar",
    },
    development: {
      problem:
        "PC와 휴대폰의 기록을 따로 옮기고, 다른 사람 일정도 별도로 확인해야 했습니다.",
      criterion: "편집 권한과 보기 전용 공유를 구분하도록 했습니다.",
      work: "코드 로그인·보기 전용 공유·설치 앱을 보완했습니다. 두 기기 간 동기화는 이번에 다시 시험하지 않았습니다.",
      logId: calendar + "2026-11-11-minially-code-login-sharing-and-reminders",
    },
    experience: {
      problem:
        "프리셋을 눌러도 쓰던 내용을 다시 입력할 필요가 없어야 했습니다.",
      criterion:
        "제목을 빠르게 넣더라도 날짜·시간·메모와 사용자의 수정 내용을 유지하도록 했습니다.",
      work: "프리셋으로 제목을 바꾸거나 뒤에 붙일 수 있게 하고 이전 제목을 복구하는 방법도 정리했습니다. 입력한 내용이 유지되는지도 기록했습니다.",
      logId: calendar + "2026-11-10-minially-share-icons-persistent-presets",
    },
    validation: {
      problem:
        "화면을 바꾸면서 간편 등록과 설정이 이전처럼 작동하지 않았습니다.",
      criterion:
        "화면이 제대로 뜨는지, 실제로 등록과 설정이 되는지 따로 확인하도록 했습니다.",
      work: "등록·설정 오류를 고치고 회귀 검사를 정비했습니다. 당시 검사 결과는 원본 기록에서 따로 확인할 수 있습니다.",
      logId: calendar + "2026-11-11-minially-registration-regression-fixes",
    },
  },
};
