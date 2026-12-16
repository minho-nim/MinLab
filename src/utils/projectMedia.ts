import type { Project, ProjectScreenshot } from "../types";
export interface ResolvedMedia {
  id: string;
  src: string;
  label: string;
  description?: string;
  action?: string;
  outcome?: string;
  rationale?: string;
  notice?: string;
  featureId?: string;
  processLogId?: string;
  version?: string;
  fit: "contain" | "cover";
  section?: number;
}
export const bundledScreens: Record<string, ResolvedMedia[]> = {
  "proj-1792558759961": [
    {
      id: "nutrifit-home",
      src: "media/nutrifit-home.jpg",
      label: "밥친구와 영양 목표",
      action: "홈에서 밥친구의 상태와 선택한 날짜의 식사·영양 합계를 봅니다.",
      outcome: "기록한 식사와 하루 목표를 한곳에서 확인합니다.",
      rationale: "영양 수치를 기록하면서 밥친구도 함께 키울 수 있게 했습니다.",
      notice:
        "앱의 기본 예시 프로필과 식단입니다. 실제 건강 기록이나 식단 처방이 아닙니다.",
      fit: "contain",
    },
    {
      id: "nutrifit-meal",
      src: "media/nutrifit-meal.jpg",
      label: "음식과 섭취량 기록",
      action: "음식을 검색해 고르고 섭취량을 조절한 뒤 끼니에 저장합니다.",
      outcome: "입력한 중량에 맞춰 환산한 영양 정보를 확인합니다.",
      rationale: "식품 기준량과 실제 먹은 양을 구분해 기록하도록 했습니다.",
      notice:
        "예시로 바나나를 선택한 실제 화면입니다. AI 사진 분석은 사용하지 않았습니다.",
      fit: "contain",
    },
    {
      id: "nutrifit-collection",
      src: "media/nutrifit-collection.jpg",
      label: "식사 기록을 도감으로 보기",
      action: "음식 도감에서 그동안 기록한 음식과 횟수를 확인하고 다시 기록합니다.",
      outcome: "먹어 본 음식과 아직 기록하지 않은 음식을 구분합니다.",
      rationale:
        "지난 식사 기록을 돌아보며 새로운 음식도 찾아볼 수 있게 했습니다.",
      notice:
        "기본 예시 식단에 바나나를 추가한 화면입니다. 실제 사용자의 식습관이 아닙니다.",
      fit: "contain",
    },
  ],
  "proj-excuseoffice": [
    {
      id: "excuse-compose",
      src: "media/excuse-compose.jpg",
      label: "상황과 문서 형식 고르기",
      action: "상황을 적거나 예시를 고르고 이름·도장·문서 형식을 정합니다.",
      outcome: "입력한 내용이 문서 미리보기에 반영됩니다.",
      rationale: "상황 한 줄에서 시작하고 필요한 정보만 바꾸도록 했습니다.",
      notice: "앱에 미리 넣어 둔 가상의 이름과 예시 상황입니다. 재미로만 쓰는 문서입니다.",
      fit: "contain",
    },
    {
      id: "excuse-document",
      src: "media/excuse-document.jpg",
      label: "핑계 문서 만들고 저장하기",
      action: "핑계 문서를 만들고 요약 형식으로 바꿔 이미지 저장을 누릅니다.",
      outcome: "입력한 상황으로 만든 문서를 PNG 파일로 내려받습니다.",
      rationale: "문서를 친구에게 보내기 편하도록 글과 파일 저장을 나눴습니다.",
      notice:
        "방 청소를 미루는 예시입니다. 실제 증명서·허가서로 사용할 수 없습니다.",
      fit: "contain",
    },
    {
      id: "excuse-archive",
      src: "media/excuse-archive.jpg",
      label: "만든 문서 다시 보기",
      action: "내 문서에서 이전에 만든 핑계를 찾아봅니다.",
      outcome: "이 브라우저에 저장한 문서를 다시 열 수 있습니다.",
      rationale: "한 번 만든 내용을 매번 다시 입력하지 않게 했습니다.",
      notice:
        "촬영할 때 만든 예시 문서입니다. 다른 기기와 동기화한 화면은 아닙니다.",
      fit: "contain",
    },
  ],
  "proj-minoom": [
    {
      id: "minoom-room",
      src: "media/minoom-room.jpg",
      label: "집 안 둘러보기",
      action: "둘러보기에서 방 안을 보고 생활 모드를 이용합니다.",
      outcome: "가구가 배치된 집을 눈높이에서 살펴봅니다.",
      rationale:
        "평면 배치와 함께 집 안에서 가구가 어떻게 보이는지도 확인할 수 있게 했습니다.",
      notice:
        "기본 3D 공간을 로컬로 실행한 화면입니다. 온라인 연결은 사용하지 않았습니다.",
      fit: "contain",
    },
    {
      id: "minoom-overview",
      src: "media/minoom-overview.jpg",
      label: "조감도로 전체 배치 보기",
      action: "조감도 보기를 눌러 집 전체를 보고 인테리어 하기로 들어갑니다.",
      outcome: "방과 가구의 위치를 위에서 확인합니다.",
      rationale: "집 안을 걷는 시점과 가구 배치를 보는 시점을 나눴습니다.",
      notice:
        "기본 가구를 불러온 실제 3D 화면입니다. 사진에서 자동 생성한 공간이 아닙니다.",
      fit: "contain",
    },
    {
      id: "minoom-placement",
      src: "media/minoom-placement.jpg",
      label: "가구 배치 미리보기",
      action: "가구 목록에서 의자를 고르고 위치·회전·크기를 조절합니다.",
      outcome: "가구를 놓을 수 있는 자리인지 확인한 뒤 확정하거나 취소합니다.",
      rationale: "저장하기 전에 다른 가구와 겹치는지 확인할 수 있게 했습니다.",
      notice:
        "원목 라운지 체어를 추가로 선택한 미리보기입니다. 온라인 저장·공유는 검증하지 않았습니다.",
      fit: "contain",
    },
  ],

  "proj-1792563333333": [
    {
      id: "choicepilot-input",
      src: "media/choicepilot-input.jpg",
      label: "고민 적기",
      featureId: "feat-1792571798822",
      fit: "contain",
      action:
        "지금의 고민을 적고 필요하면 선택지와 시간·비용 조건을 덧붙입니다.",
      outcome: "적은 내용을 바탕으로 필요한 질문을 확인합니다.",
      rationale:
        "처음부터 모든 조건을 채우기보다 한 문장으로 시작하게 했습니다.",
      notice: "예시 고민을 입력한 실제 앱 화면입니다.",
    },
    {
      id: "choicepilot-question",
      src: "media/choicepilot-question.jpg",
      label: "필요한 질문에 답하기",
      featureId: "feat-1792571807554",
      fit: "contain",
      action:
        "추가 질문에 답하거나 건너뜁니다. 요약이 내 뜻과 다르면 직접 고칩니다.",
      outcome: "확인하거나 수정한 내용으로 결과를 정리합니다.",
      rationale:
        "글에서 찾은 표현이 내 뜻과 맞는지 사용자가 확인할 수 있게 했습니다.",
      notice:
        "예시 입력 화면입니다. 브라우저에 저장된 규칙에 따라 질문과 요약을 만듭니다.",
    },
    {
      id: "choicepilot-result",
      src: "media/choicepilot-result.jpg",
      label: "고민을 한눈에 보기",
      featureId: "feat-1792571819586",
      fit: "contain",
      action:
        "핵심 고민, 중요하게 생각하는 것, 아직 모르는 내용을 함께 읽습니다.",
      outcome: "지금 확인할 정보와 바로 해 볼 만한 일 한 가지를 살펴봅니다.",
      rationale:
        "앱의 점수를 정답으로 받아들이기보다 스스로 판단할 근거를 찾게 했습니다.",
      notice:
        "예시 입력으로 촬영했습니다. 언어 모델의 추천 점수나 심리 진단 결과가 아닙니다.",
    },
    {
      id: "choicepilot-details",
      src: "media/choicepilot-details.jpg",
      label: "상세 정리 펼치기",
      featureId: "feat-1792571827375",
      fit: "contain",
      action: "상세 정리를 펼쳐 고민의 배경과 확인이 필요한 내용을 읽습니다.",
      outcome: "추가로 알아볼 정보와 다음 행동을 구분합니다.",
      rationale:
        "먼저 짧은 결과를 보여 주고 필요할 때 설명을 펼쳐 읽을 수 있게 했습니다.",
      notice: "같은 예시 고민의 상세 정리를 실제로 펼친 화면입니다.",
    },
    {
      id: "choicepilot-plan",
      src: "media/choicepilot-plan.jpg",
      label: "7일 계획 살펴보기",
      featureId: "feat-1792571838878",
      fit: "contain",
      action: "필요하면 7일 계획을 열어 날짜별로 할 일과 완료 기준을 읽습니다.",
      outcome:
        "입력한 목표와 사용 가능한 시간을 반영한 계획 초안을 확인합니다.",
      rationale:
        "정보가 부족한 상황에서도 작게 시도해 볼 행동부터 정하도록 했습니다.",
      notice:
        "예시 입력에 맞춘 계획입니다. 실제로 7일간 실행한 성과를 뜻하지 않습니다.",
    },
    {
      id: "choicepilot-copy",
      src: "media/choicepilot-copy.jpg",
      label: "계획 복사와 완료 표시",
      featureId: "feat-1792571847207",
      fit: "contain",
      action: "마친 일을 체크하고 계획 복사를 눌러 내용을 복사합니다.",
      outcome: "완료한 날짜가 표시되고 복사 성공 안내가 나타납니다.",
      rationale:
        "계획을 실행하면서 다시 확인하고 마친 일을 표시할 수 있게 했습니다.",
      notice:
        "예시 계획의 1일차를 체크하고 실제 텍스트 복사를 확인한 화면입니다.",
    },
  ],
  "proj-minlab-ai-office": [
    {
      id: "minoffia-portfolio-0",
      src: "media/minoffia-pc-office.jpg",
      label: "사무실 전체 보기",
      description: "역할을 나눈 AI와 업무 상태를 사무실에서 살펴봅니다.",
      action: "방과 말풍선을 보고 어느 AI에게 일이 몰려 있는지 확인합니다.",
      outcome: "같은 요청에 참여하는 AI와 현재 상태를 한곳에서 봅니다.",
      rationale:
        "여러 AI에게 같은 설명을 반복하지 않아도 되도록 업무 진행 상황을 한곳에 모았습니다.",
      notice:
        "PC에서 실행한 로컬 체험 화면입니다. 예시 데이터만 사용하며 실제 서버·AI는 호출하지 않습니다.",
      fit: "contain",
    },
    {
      id: "minoffia-portfolio-2",
      src: "media/minoffia-pc-intake.jpg",
      label: "요청 접수와 스킬 선택",
      description:
        "요청을 어느 프로젝트에 접수할지 확인하고 작업에 쓸 스킬을 고릅니다.",
      action: "프로젝트가 맞는지 확인한 뒤 필요한 스킬을 선택합니다.",
      outcome: "요청과 그 일에 쓸 스킬이 함께 기록됩니다.",
      rationale:
        "지정한 프로젝트에만 요청을 보내고 계획과 담당 업무를 함께 저장하도록 했습니다.",
      notice:
        "PC에서 실행한 로컬 체험 화면입니다. 예시 데이터만 사용하며 실제 서버·AI는 호출하지 않습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minlab-ai-office:2026-11-03-ai-office-plan-assignment-handoff",
    },
    {
      id: "minoffia-portfolio-3",
      src: "media/minoffia-pc-plan.jpg",
      label: "기획 확인과 승인",
      description: "체험 업무의 기획서에서 바꿀 범위와 확인 기준을 읽습니다.",
      action: "내 차례에 기획서를 열어 읽고 승인하거나 수정을 요청합니다.",
      outcome: "직접 판단할 일과 AI가 진행 중인 일을 구분합니다.",
      rationale:
        "AI에게 맡긴 일을 이미 끝난 일로 오해하지 않도록 사람이 기획을 검토하는 단계를 뒀습니다.",
      notice:
        "PC에서 실행한 로컬 체험 화면입니다. 예시 데이터만 사용하며 실제 서버·AI는 호출하지 않습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minlab-ai-office:2026-11-03-ai-office-execution-stability",
    },
    {
      id: "minoffia-portfolio-4",
      src: "media/minoffia-pc-team.jpg",
      label: "담당 AI와 상태 확인",
      description: "팀 화면에서 각 AI의 역할과 맡은 업무를 확인합니다.",
      action: "담당 AI의 상태와 연결된 업무를 살펴봅니다.",
      outcome: "일을 맡은 AI가 실제로 실행했는지 확인합니다.",
      rationale:
        "담당 AI가 정해진 일과 결과가 돌아온 일을 구분하도록 배정과 실행 상태를 따로 표시했습니다.",
      notice:
        "PC에서 실행한 로컬 체험 화면입니다. 예시 데이터만 사용하며 실제 서버·AI는 호출하지 않습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minlab-ai-office:2026-11-03-ai-office-plan-assignment-handoff",
    },
    {
      id: "minoffia-portfolio-1",
      src: "media/minoffia-pc-result.jpg",
      label: "결과 검토 · 데모",
      description: "체험 업무의 결과와 평가를 보고 다음 승인을 결정합니다.",
      action: "결과를 확인한 뒤 결과 승인을 누릅니다.",
      outcome: "데모에서 PR·CI를 확인하는 단계로 넘어갑니다. 배포는 따로 승인해야 합니다.",
      rationale: "결과를 받은 뒤 공개 여부를 따로 결정할 수 있게 했습니다.",
      notice:
        "로컬 체험의 고정 예시 결과입니다. 화면의 평가 점수는 실제 AI 성능이나 테스트 결과가 아니며 실제 PR·배포도 실행하지 않았습니다.",
      fit: "contain",
    },
  ],
  "proj-minially": [
    {
      id: "minially-portfolio-0",
      src: "media/minially-pc-calendar.jpg",
      label: "PC 달력에서 일정 보기",
      description: "넓은 달력에서 날짜별 일정과 시간을 함께 봅니다.",
      action: "월간 달력을 넘기고 확인할 날짜를 누릅니다.",
      outcome: "그날 일정을 확인하고 새 일정을 간편 등록할 수 있습니다.",
      rationale:
        "PC에서도 달력을 보며 바로 일정을 적을 수 있게 했습니다.",
      notice:
        "PC 체험 모드의 예시 일정입니다. 이 기기에만 저장하며 실제 계정·다른 기기와 연결하지 않았습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minially:2026-10-30-minially-date-menu-desktop-entry",
    },
    {
      id: "minially-portfolio-2",
      src: "media/minially-pc-register.jpg",
      label: "날짜에서 바로 등록하기",
      description: "날짜를 누르면 그날 일정과 할 일이 함께 열립니다.",
      action: "선택한 날짜의 입력창에 제목과 필요한 정보를 적어 등록합니다.",
      outcome: "등록한 내용을 같은 날짜에서 다시 확인합니다.",
      rationale:
        "다른 화면에서 날짜를 다시 고를 필요 없이 보고 있던 날짜에 바로 등록할 수 있게 했습니다.",
      notice:
        "PC 체험 모드의 예시 일정입니다. 이 기기에만 저장하며 실제 계정·다른 기기와 연결하지 않았습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minially:2026-10-30-minially-date-menu-desktop-entry",
    },
    {
      id: "minially-portfolio-3",
      src: "media/minially-pc-presets.jpg",
      label: "프리셋으로 제목 넣기",
      description: "자주 쓰는 문구를 눌러 제목에 넣고 필요하면 다시 고칩니다.",
      action: "제목에 ‘영어’와 ‘학원’ 프리셋을 차례로 넣어 등록합니다.",
      outcome: "선택한 날짜에 ‘예시 일정 영어 학원’이 등록됩니다.",
      rationale:
        "프리셋을 눌러도 쓰던 내용이 가려지거나 입력이 끊기지 않아야 했습니다.",
      notice:
        "PC 체험 모드의 예시 일정입니다. 이 기기에만 저장하며 실제 계정·다른 기기와 연결하지 않았습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minially:2026-11-10-minially-share-icons-persistent-presets",
    },
    {
      id: "minially-portfolio-4",
      src: "media/minially-pc-tasks.jpg",
      label: "날짜별 할 일 확인하기",
      description: "할 일을 날짜별로 보고 끝낸 일과 남은 일을 구분합니다.",
      action: "할 일 화면에서 날짜와 완료 여부를 골라 목록을 봅니다.",
      outcome: "끝낸 일과 남은 일을 같은 날짜의 목록에서 구분합니다.",
      rationale:
        "날짜를 바꾸면 같은 일이 두 번 생기지 않도록 기존 항목을 옮기게 했습니다.",
      notice:
        "PC 체험 모드의 예시 일정입니다. 이 기기에만 저장하며 실제 계정·다른 기기와 연결하지 않았습니다.",
      fit: "contain",
      processLogId:
        "codex:proj-minially:2026-11-04-minially-task-completion-reschedule",
    },
    {
      id: "minially-portfolio-1",
      src: "media/minially-pc-week.jpg",
      label: "주간 달력으로 바꿔 보기",
      description: "월간에서 주간으로 바꿔 이번 주에 잡힌 일정을 봅니다.",
      action: "달력 위의 주간 버튼을 누릅니다.",
      outcome:
        "방금 등록한 일정을 포함해 일주일 치 일정이 보입니다.",
      rationale:
        "한 달 일정을 훑어보다가 이번 주 계획만 따로 볼 수 있게 했습니다.",
      notice:
        "PC 체험 모드의 예시 일정입니다. 이번 촬영에서 프리셋으로 등록한 예시 일정이 포함돼 있습니다.",
      fit: "contain",
    },
  ],
  "proj-snake-race": [
    {
      id: "minsnakey-sample",
      src: "media/minsnakey.webp",
      label: "앱 내 샘플 경기 준비 화면",
      fit: "contain",
    },
  ],
  "proj-1792978415000": [
    {
      id: "worthit-demo",
      src: "media/valumin-overview.webp?v=822c28b",
      label: "소비와 목표 살펴보기",
      description: "",
      action: "샘플 체험에서 물건·구독·회원권의 가격과 현재 단가를 봅니다.",
      outcome: "항목마다 다른 사용 기준과 내가 정한 목표를 비교합니다.",
      rationale:
        "물건을 얼마에 샀는지, 얼마나 자주 썼는지 함께 돌아볼 수 있게 했습니다.",
      notice: "실제 저장소와 분리된 예시 데이터 화면입니다.",
      fit: "contain",
    },
    {
      id: "valumin-register",
      src: "media/valumin-register.webp?v=822c28b",
      label: "내 사용 목표로 등록하기",
      description: "",
      action: "소비 항목의 이름과 가격, 기록 방식을 정하고 목표 사용량을 입력합니다.",
      outcome: "입력한 사용량을 기준으로 목표 단가를 계산합니다.",
      rationale:
        "얼마나 써야 본전을 뽑을지 사용자가 직접 정하도록 했습니다.",
      notice:
        "원본 앱의 등록 화면입니다. 새 항목이 저장되는지까지는 확인하지 않았습니다.",
      fit: "contain",
    },
    {
      id: "valumin-usage",
      src: "media/valumin-usage.webp?v=822c28b",
      label: "쓸 때마다 기록하기",
      description: "",
      action: "항목의 +1회 사용을 눌러 사용 횟수를 추가합니다.",
      outcome: "누적 사용량과 현재 사용 단가가 함께 갱신됩니다.",
      rationale:
        "나중에 기억을 더듬어 한꺼번에 적지 않아도 되도록 쓸 때마다 간단히 기록하게 했습니다.",
      notice: "실제 저장소와 분리된 샘플 체험의 사용 기록 화면입니다.",
      fit: "contain",
    },
    {
      id: "valumin-detail",
      src: "media/valumin-detail.webp?v=822c28b",
      label: "단가와 목표 확인하기",
      description: "",
      action: "소비 항목의 상세보기를 열어 사용 기록과 목표를 확인합니다.",
      outcome: "현재 단가와 남은 목표를 기록과 함께 볼 수 있습니다.",
      rationale:
        "낮아진 단가를 실제 절약액으로 오해하지 않도록 사용 기준과 목표를 함께 보여줍니다.",
      notice: "예시 데이터입니다. 화면에는 앱의 예전 이름이 표시됩니다.",
      fit: "contain",
    },
  ],
  "proj-crossroads-ai-verdict": [
    {
      id: "crossroads-start",
      src: "media/minova-intro.webp",
      label: "도시와 인물 만나기",
      description: "",
      action: "세계관과 주요 인물을 읽고 감독관으로 취임합니다.",
      outcome: "첫 목표와 조작 방법을 확인한 뒤 사건 검토를 시작합니다.",
      rationale:
        "감독관은 AI의 제안을 그대로 따르기보다 사람들의 서로 다른 입장을 검토해야 한다는 점을 먼저 알렸습니다.",
      notice: "",
      fit: "contain",
    },
    {
      id: "minova-choice",
      src: "media/minova-choice.webp",
      label: "사건 읽고 선택하기",
      description: "",
      action:
        "사건의 대사와 선택지 전문을 읽고 왼쪽·오른쪽 정책 중 하나를 고릅니다.",
      outcome: "선택을 저장하면 고른 정책에 따라 다음 사건이 달라집니다.",
      rationale:
        "승인이나 거부를 고르기 전에 정책 내용을 먼저 읽도록 했습니다.",
      notice: "",
      fit: "contain",
    },
    {
      id: "minova-values",
      src: "media/minova-values.webp",
      label: "네 가지 가치의 변화 보기",
      description: "",
      action:
        "선택 전 예상 영향을 살피고, 결정 후 바뀐 시민 신뢰·공정성·개인 자유·사회 안전을 확인합니다.",
      outcome:
        "같은 정책을 골라도 어떤 지표는 오르고 다른 지표는 내려갈 수 있습니다.",
      rationale:
        "점수 하나로 선택을 평가하기보다 어떤 가치를 얻고 잃는지 보여 주고 싶었습니다.",
      notice: "",
      fit: "contain",
    },
    {
      id: "minova-history",
      src: "media/minova-history.webp",
      label: "판단 기록 돌아보기",
      description: "",
      action: "기록·목표를 열어 앞서 고른 정책과 그 결과를 다시 읽습니다.",
      outcome:
        "그때 선택한 내용과 지표 변화를 다음 판단의 근거로 참고할 수 있습니다.",
      rationale:
        "결과가 나타난 뒤에도 당시 왜 그런 결정을 내렸는지 돌아볼 수 있게 했습니다.",
      notice: "",
      fit: "contain",
    },
    {
      id: "minova-freeplay",
      src: "media/minova-freeplay.webp",
      label: "ACT 이후 자유 운영",
      description: "",
      action: "ACT I·II의 이야기를 마친 뒤 기존 도시 상태로 운영을 이어갑니다.",
      outcome:
        "메인 이야기를 반복하지 않고 도시 정책과 조건부 사건을 검토합니다.",
      rationale:
        "이야기가 끝난 뒤에도 그동안의 선택이 반영된 도시를 계속 운영할 수 있게 했습니다.",
      notice:
        "원본 엔진의 자동 진행 한 경로로 도달한 예시 플레이입니다. ACT III 화면이 아닙니다.",
      fit: "contain",
    },
  ],
  "proj-musclemap": [
    {
      id: "musclemap-home",
      src: "media/musclemap.webp",
      label: "운동 관리 화면",
      fit: "contain",
      section: 0,
    },
    {
      id: "musclemap-map",
      src: "media/musclemap-map.webp",
      label: "근육 지도",
      fit: "contain",
      section: 2,
    },
  ],
};
export function imageUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(https?:\/\/|\/(?!\/)|\.\.?\/|data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$)/i.test(
      value,
    )
  );
}
export function parseScreenshots(value: unknown): ProjectScreenshot[] {
  if (!Array.isArray(value)) throw Error("스크린샷은 배열이어야 합니다.");
  const seen = new Set<string>();
  return value.map((item) => {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      !item.id ||
      seen.has(item.id) ||
      !imageUrl(item.url) ||
      typeof item.label !== "string"
    )
      throw Error("스크린샷 ID·이미지 주소·설명을 확인해 주세요.");
    seen.add(item.id);
    return {
      id: item.id,
      url: item.url,
      label: item.label,
      ...(typeof item.version === "string" && item.version
        ? { version: item.version }
        : {}),
      fit: item.fit === "cover" ? "cover" : "contain",
      ...(typeof item.featureId === "string" && item.featureId
        ? { featureId: item.featureId }
        : {}),
    };
  });
}
export function resolveProjectMedia(
  project: Project,
  base = "/",
): ResolvedMedia[] {
  const custom = (project.screenshots || [])
    .filter((s) => imageUrl(s.url))
    .map(
      (s) =>
        ({
          id: s.id,
          src: s.url,
          label: s.label || project.name,
          fit: s.fit || "contain",
          featureId: s.featureId,
          version: s.version,
        }) as ResolvedMedia,
    );
  if (
    project.thumbnailUrl &&
    imageUrl(project.thumbnailUrl) &&
    !project.thumbnailUrl.includes("images.unsplash.com") &&
    !custom.some((s) => s.src === project.thumbnailUrl)
  )
    custom.push({
      id: "legacy-thumbnail",
      src: project.thumbnailUrl,
      label: "대표 화면",
      fit: "contain",
    });
  const all = [
    ...custom,
    ...(bundledScreens[project.id] || []).map((s) => ({
      ...s,
      src: base + s.src,
    })),
  ];
  const cover = all.find((s) => s.id === project.coverImageId);
  return cover ? [cover, ...all.filter((s) => s !== cover)] : all;
}
