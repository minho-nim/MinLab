/** Editorial introductions, separate from immutable development records. Sources are reviewed in docs/project-content-review.md. */
export interface ProcessCase {
  title: string;
  problem: string;
  criterion: string;
  change: string;
  result: string;
  logId?: string;
  sourceUrl?: string;
}
export interface ProjectCaseStudy {
  planned?: boolean;
  showcaseIntro?: string;
  audience: string;
  purpose: string;
  flow: string[];
  implementation: string;
  verification: string;
  remaining: string;
  process?: ProcessCase[];
  sources: { label: string; url: string }[];
}
const minovaSource =
  "https://github.com/minho-nim/MINOVA/blob/26fb0859f01f478ebb6c932475f1bdca3c5d69ef/";
const minoffiaSource =
  "https://github.com/minho-nim/minoffia/blob/c2a7452c8301afa30115adbdf44feee4bcfc661a/";
const miniallySource =
  "https://github.com/minho-nim/minially/blob/bf9b6ffd25d70c98ab361fec3799f0d9f4d20455/";
const valuminSource =
  "https://github.com/minho-nim/Valumin/blob/822c28b422867aa0f08ed3d05f0a2a4c4c354950/";
export const projectCaseStudies: Record<string, ProjectCaseStudy> = {
  "proj-minfolder": {
    audience: "공사별 계약·정산·안전 자료와 업무 메일을 함께 관리하는 실무자를 위한 폴더 관리 앱입니다.",
    purpose: "비슷한 이름의 문서가 많아도 원본을 보면서 파일을 옮길 폴더를 고르고 이동을 승인할 수 있게 만들었습니다.",
    flow: ["기준 폴더를 연결하고 지도나 분할 탐색기로 필요한 가지를 엽니다.", "파일을 선택해 추천 위치와 근거를 살펴보고 이동을 승인합니다.", "Windows에서는 클래식 Outlook의 관련 메일도 업무 폴더에서 찾습니다."],
    implementation: "웹에서는 파일명과 상대 경로를 읽습니다. Windows 앱에서는 로컬 파일을 다루고 Outlook을 연결할 수 있습니다.",
    verification: "0.6.2 배포에서 브라우저 통합 테스트와 Windows 앱의 실행·이동 승인 취소를 확인했습니다. 포트폴리오 화면은 예시 업무 자료로 촬영했습니다.",
    remaining: "회사 공유폴더의 응답 속도와 Outlook 사서함 접근 권한은 실제 사용자 환경에서 확인해야 합니다.",
    sources: [
      { label: "MinFolder 포트폴리오", url: "https://minho-nim.github.io/MinLab/apps/minfolder/portfolio/" },
      { label: "0.7.3 릴리스 노트", url: "https://github.com/minho-nim/MinLab/releases/tag/minfolder-v0.7.3" },
    ],
  },
  "proj-crossroads-ai-verdict": {
    audience:
      "AI가 제안한 정책을 직접 선택하며 사람들에게 어떤 영향을 주는지 알아보는 게임입니다.",
    purpose:
      "도시 운영 AI가 효율적이라고 판단한 정책이 시민에게도 좋을까요? 인간 감독관이 되어 정책을 승인하거나 거부하며 시민 신뢰·공정성·개인 자유·사회 안전이 충돌하는 상황을 경험합니다.",
    flow: [
      "세계관과 인물을 살펴보고 감독관의 첫 목표를 확인합니다.",
      "사건 카드의 대사와 선택지 전문을 읽고 좌우 중 하나를 고릅니다.",
      "도시 지표와 판단 기록에서 결과를 확인하고 다음 사건을 검토합니다.",
      "ACT I·II를 마치면 기존 지표와 판단 기록을 그대로 이어서 자유 운영을 시작합니다.",
    ],
    implementation:
      "선택에 따라 후속 사건과 도시 지표가 달라지고 브라우저에 판단 기록이 자동으로 저장됩니다. ACT I·II와 자유 운영은 구현했지만 ACT III는 아직 구현하지 않았습니다. 미리 작성한 사건과 게임 규칙을 쓰므로 외부 AI가 매번 사건을 만들지는 않습니다.",
    verification:
      "2026-11-14 원본 코드의 자동 검사·타입 검사·빌드를 실행했습니다. 로컬 Chromium에서 새 게임, 한 번의 정책 선택, 네 지표 변화와 판단 기록을 확인했습니다. 자유 운영 화면은 원본 엔진의 자동 진행 한 경로로 도달해 촬영했습니다.",
    remaining:
      "모든 분기를 직접 플레이하거나 실제 iOS·Android 기기에서 조작해 보지는 않았습니다. 오래 읽을 때의 피로도와 모든 선택지의 균형도 자유 운영 화면만으로는 알 수 없습니다.",
    process: [
      {
        title: "끝낸 장이 다시 나오지 않도록",
        problem:
          "이전 기록을 보면 ACT I 후반의 사건이 너무 일찍 나오거나 다음 막으로 넘어갈 때와 이어하기를 할 때 진행 순서가 어긋났습니다.",
        criterion:
          "끝낸 사건과 현재 ACT를 기준으로 다음 장면을 고르고 저장을 다시 열어도 진행을 되돌리지 않도록 했습니다.",
        change:
          "스토리 순서를 정하고 각 사건을 끝냈는지 확인합니다. 자유 운영에서는 메인 스토리의 사건을 다시 뽑지 않도록 했습니다.",
        result:
          "과거에 진행 경로를 점검한 기록이 있습니다. 이번에는 원본 엔진으로 ACT I·II를 거쳐 자유 운영까지 한 경로만 실행했습니다. 모든 분기를 직접 플레이하지는 않았습니다.",
        logId:
          "codex:proj-crossroads-ai-verdict:2026-11-11-minova-story-progression",
        sourceUrl: minovaSource + "docs/v0.2-engine.md",
      },
      {
        title: "선택 버튼과 결과가 같은 뜻을 갖도록",
        problem:
          "짧은 승인·거부 표시만으로는 어떤 정책에 동의하는지 충분히 알기 어려웠습니다. 과거 선택에 따라 달라지는 설명도 서로 맞아야 했습니다.",
        criterion:
          "선택할 때 읽은 문구와 나중에 남는 기록이 같은 뜻이어야 합니다.",
        change:
          "분기별 선택 문구를 공통 표시 함수로 묶고 선택지 전문을 별도로 읽을 수 있게 했습니다. 확인되지 않은 피해를 확정 사실로 쓰는 표현도 구분했습니다.",
        result:
          "원본의 선택 정합성 검사와 전체 자동 검사를 통과했습니다. 화면에서도 선택한 뒤 지표와 판단 기록이 바뀌는지 확인했습니다.",
        logId:
          "codex:proj-crossroads-ai-verdict:2026-11-11-minova-concrete-dialogue",
        sourceUrl: minovaSource + "docs/v0.3-decision-consistency.md",
      },
      {
        title: "긴 대사를 작은 화면에서도 읽도록",
        problem:
          "모바일에서 긴 대사와 선택 내용이 잘리거나 다음 카드로 너무 빨리 넘어가면 판단에 필요한 내용을 놓칠 수 있었습니다.",
        criterion:
          "대사를 끝까지 읽을 수 있어야 합니다. 한 번 누른 선택이 두 번 기록돼서도 안 됩니다.",
        change:
          "대사는 한 창 안에서 스크롤하고 선택지 전문을 펼쳐 읽도록 정리했습니다. 카드 전환 중에는 중복 입력을 막습니다.",
        result:
          "기존 문서에는 작은 화면에서 대사를 읽고 입력을 보호하는 기능을 어디까지 확인했는지 적혀 있습니다. 이번에는 데스크톱 Chromium에서 촬영했으므로 실제 휴대폰에서도 읽기 편한지 추가 확인이 필요합니다.",
        logId:
          "codex:proj-crossroads-ai-verdict:2026-10-30-crossroads-mobile-start-guide",
        sourceUrl: minovaSource + "docs/mobile-reading-and-start-guide.md",
      },
    ],
    sources: [
      { label: "게임 구성과 확인 범위", url: minovaSource + "README.md" },
    ],
  },
  "proj-minlab-ai-office": {
    showcaseIntro:
      "PC 체험 모드에서 요청 접수·기획 확인·담당 AI·결과 검토를 살펴봅니다. 결과와 점수는 데모의 고정 예시이며 실제 AI 실행이나 배포 결과가 아닙니다.",
    audience:
      "여러 AI에게 개발 업무를 나눠 맡기고 기획과 결과는 직접 확인하려는 분을 위한 개인용 앱입니다.",
    purpose:
      "AI마다 같은 내용을 다시 설명하고 결과를 옮기다 보면 누구에게 무엇을 맡겼고 어디까지 끝났는지 놓치기 쉽습니다. 요청부터 기획, 역할 분담, 결과 검토까지 한곳에서 보고 필요한 단계마다 직접 승인할 수 있도록 만들었습니다.",
    flow: [
      "할 일을 적어 접수하고 기획 초안을 확인합니다.",
      "기획을 승인한 뒤 담당 AI와 업무 상태를 살펴봅니다.",
      "돌아온 결과와 평가를 확인하고 수정 요청이나 올리기 승인을 선택합니다.",
      "배포 승인과 실행 기록을 구분해 확인합니다.",
    ],
    implementation:
      "원본 문서에는 기획·올리기·배포를 승인하고 역할별로 작업을 넘기는 순서가 나옵니다. 공개 데모에서는 예시 데이터만 사용하며 클라우드 작업이나 AI를 실제로 실행하지 않습니다. 소유자 앱에는 로그인이 필요합니다.",
    verification:
      "2026-11-16 원본 빌드의 PC 체험 모드에서 요청을 접수하고 스킬을 고른 뒤 기획과 결과를 승인하는 과정을 촬영했습니다. 결과 승인 후 데모의 PR·CI 확인 단계까지 진행했습니다. 결과와 점수는 미리 정해 둔 예시입니다. 실제 계정·AI 실행·PR 생성·배포는 검증하지 않았습니다.",
    remaining:
      "원본 상태 문서에 따르면 실제 업무를 다시 시도하거나 넘겨줄 때의 동작과 AI가 저장소 규칙과 스킬을 따르는지는 더 확인해야 합니다. 담당자를 정한 것만으로는 실행 완료로 표시하지 않습니다.",
    process: [
      {
        title: "담당자에게 맡긴 일과 결과가 나온 일 구분하기",
        problem:
          "기획을 저장하고 담당자만 정했는데도 일이 끝났다고 생각하면 결과를 보기 전에 다음 단계를 승인할 수 있습니다.",
        criterion:
          "화면에 보이는 업무와 기획 버전이 승인 기록과 일치해야 합니다.",
        change:
          "기획 버전을 확인하고 같은 일을 두 번 실행하지 않도록 했습니다. 결과를 받지 못했을 때 다시 시도하는 절차도 손봤습니다.",
        result:
          "개발 기록과 현재 문서를 보면 승인 기록과 실행 상태가 따로 표시됩니다. 이번에는 실제로 AI에 일을 맡겨 다시 확인하지는 않았습니다.",
        logId:
          "codex:proj-minlab-ai-office:2026-11-03-ai-office-execution-stability",
        sourceUrl: minoffiaSource + "docs/FLOW.md",
      },
      {
        title: "계획과 담당자 함께 저장하기",
        problem:
          "계획만 남거나 맡긴 업무와 연결이 끊기면 누구에게 어떤 일을 맡겼는지 알기 어려웠습니다.",
        criterion:
          "계획과 담당자 배정은 둘 다 저장하거나 둘 다 취소해야 합니다. 지정한 담당자가 없어도 임의로 다른 곳에 일을 넘기면 안 됩니다.",
        change:
          "계획과 배정을 한 번에 저장하도록 바꿨습니다. 외부에 맡긴 업무와의 연결 정보를 저장하지 못하면 성공으로 표시하지 않습니다.",
        result:
          "당시 기록에서 수정 내용과 반영 보고를 확인했습니다. 앱에 적용한 내용과 별도 서버에 넘긴 일은 따로 기록했습니다. 이번에는 서버에서 실제 업무를 다시 실행하지 않았습니다.",
        logId:
          "codex:proj-minlab-ai-office:2026-11-03-ai-office-plan-assignment-handoff",
      },
    ],
    sources: [
      {
        label: "외부 포트폴리오",
        url: "https://minlab-ai-office.pages.dev/portfolio/",
      },
      {
        label: "업무 진행 순서와 아직 확인할 점",
        url: minoffiaSource + "docs/STATUS.md",
      },
    ],
  },
  "proj-minially": {
    showcaseIntro:
      "PC 달력에서 날짜를 고르고 프리셋으로 제목을 넣은 뒤 할 일을 정리해 봅니다. 미리보기에 나오는 일정은 예시입니다.",
    audience:
      "일정과 할 일, 자주 쓰는 문구를 한곳에 모아 두고 싶은 분을 위한 달력 앱입니다.",
    purpose:
      "달력에서 날짜를 보다가 일정과 할 일을 바로 적고 자주 쓰는 제목은 매번 입력할 필요가 없도록 만들었습니다. PC에서 달력을 열어 쓰는 법과 휴대폰에서 일정을 빨리 등록하는 법을 함께 소개합니다.",
    flow: [
      "달력에서 날짜를 눌러 그날 일정과 할 일을 봅니다.",
      "제목을 직접 적거나 자주 쓰는 제목을 저장해 둔 프리셋을 눌러 등록합니다.",
      "월간 보기와 주간 보기를 오가며 끝낸 할 일은 완료로 표시합니다.",
      "코드를 입력해 로그인하거나 다른 사람에게 보기 전용으로 달력을 공유할 수 있습니다.",
    ],
    implementation:
      "달력에서 할 일과 프리셋을 관리하고 코드 로그인과 보기 전용 공유도 쓸 수 있습니다. 프리셋을 넣은 뒤에도 날짜·시간·메모는 그대로 두고 제목만 다시 고칠 수 있습니다.",
    verification:
      "2026-11-16 원본 빌드의 PC 체험 모드에서 날짜를 열고 프리셋 두 개를 넣어 예시 일정을 등록했습니다. 등록한 일정의 주간 표시와 할 일 목록도 확인하고 촬영했습니다. 실제 두 기기 간 동기화·알림·아이폰 설치는 시험하지 않았습니다.",
    remaining:
      "실제 기기의 입력·스크롤·알림과 동시 편집 상황은 별도 검증이 필요합니다. 공개 예시 일정은 실제 사용자의 일정이 아닙니다.",
    process: [
      {
        title: "프리셋으로 일정 제목만 바꾸기",
        problem:
          "자주 쓰는 제목을 넣으려고 프리셋을 눌렀다가 쓰던 제목이나 다른 내용까지 바뀌면 다시 적어야 했습니다.",
        criterion:
          "제목을 간편하게 입력하더라도 사용자가 정한 날짜·시간·메모는 그대로 남아야 합니다.",
        change:
          "프리셋과 작성 중인 일정을 따로 관리합니다. 제목을 바꾸거나 뒤에 이어 붙일 수 있고 이전 제목으로 되돌릴 수도 있습니다.",
        result:
          "날짜·시간·메모를 유지하는 방식은 기존 개발 기록과 현재 README에서 확인했습니다. 이번 PC 체험에서는 프리셋으로 제목을 넣고 일정을 등록했습니다. 모든 입력값이 그대로 남는지와 실제 계정 동기화는 다시 시험하지 않았습니다.",
        logId:
          "codex:proj-minially:2026-11-10-minially-share-icons-persistent-presets",
        sourceUrl: miniallySource + "README.md",
      },
      {
        title: "못 끝낸 할 일을 다른 날로 옮기기",
        problem:
          "할 일을 하루에 끝내지 못하거나 날짜가 바뀌면 같은 내용을 다시 적다가 목록에 두 번 올릴 수 있었습니다.",
        criterion:
          "기존 할 일의 날짜만 바꾸고 제목·메모·체크리스트·완료 상태는 그대로 남겨야 합니다.",
        change:
          "할 일마다 날짜를 바꾸거나 미완료 항목을 가져올 수 있게 했습니다. 완료로 표시하거나 완료를 취소한 결과도 화면에 반영합니다.",
        result:
          "이전 기록에 따르면 PC와 모바일에서 날짜를 옮겨도 세부 정보가 그대로 남았습니다. 이번 PC 체험에서는 할 일 목록과 완료 표시만 확인했고 날짜를 옮겨 다시 시험하지는 않았습니다.",
        logId:
          "codex:proj-minially:2026-11-04-minially-task-completion-reschedule",
      },
    ],
    sources: [
      {
        label: "외부 포트폴리오",
        url: "https://minially.pages.dev/portfolio/",
      },
      { label: "사용 방법과 저장 방식", url: miniallySource + "README.md" },
    ],
  },
  "proj-1792978415000": {
    audience:
      "물건·구독·회원권을 얼마나 사용했는지 돌아보고 싶은 사람을 위한 소비 기록 앱입니다.",
    purpose:
      "구매 가격만으로 잘 산 물건인지 판단하기 어렵습니다. 사용 횟수·시간·보유 기간으로 비용을 나누어 보고 자신이 정한 사용 목표와 비교하도록 만들었습니다. 실제 절약액이나 객관적인 구매 가치를 판정하는 도구는 아닙니다.",
    flow: [
      "물건이나 구독의 가격과 사용량 기준을 등록합니다.",
      "쓸 때마다 횟수·시간을 추가하거나 날짜별 기록을 확인합니다.",
      "누적 사용 단가와 내가 정한 목표를 비교합니다.",
      "필요하면 JSON 백업을 내려받고 복원합니다.",
    ],
    implementation:
      "소비와 사용 내역을 기록하고 사용 단가를 목표와 비교하거나 백업할 수 있습니다. 샘플은 메모리에서만 다루므로 실제 저장소와 섞이지 않습니다. 계정이나 기기 간 자동 동기화는 없습니다.",
    verification:
      "2026-11-14 Valumin으로 이름을 정리한 실제 빌드에서 등록 양식·사용 횟수 추가·항목 상세를 확인하고 촬영했습니다. 이전 앱이 내보낸 백업을 복원·재다운로드·새로고침해 기록이 유지되는지 비교했습니다. 영수증 PNG·PDF 다운로드도 확인했습니다.",
    remaining:
      "등록 화면은 양식을 여는 단계까지만 촬영했습니다. 새 항목 저장과 모든 계산 경계값은 더 확인해야 합니다. 실제 기기에서 설치 이름이 바뀌는지와 오프라인에서 실행되는지도 아직 확인하지 않았습니다.",
    process: [
      {
        title: "본전의 기준을 사용자가 정하도록",
        problem:
          "추천 단가 하나로는 물건마다 다른 사용 계획과 만족 기준을 담기 어려웠습니다.",
        criterion:
          "사용자가 만족할 사용량을 먼저 정하고 계산값을 실제 절약액과 혼동하지 않도록 했습니다.",
        change:
          "사용량 목표를 정하면 목표 단가를 계산해 줍니다. 단가를 직접 입력할 수도 있습니다. 추천 예시와 직접 정한 목표는 구분해 표시합니다.",
        result:
          "기존 개발 기록과 현재 계산·등록 코드를 대조했습니다. 이번에는 예시 항목의 사용 횟수 추가와 상세 표시를 확인했으며 모든 계산식을 새로 검증한 것은 아닙니다.",
        logId: "codex:proj-1792978415000:2026-10-26-worthit-personal-goals",
        sourceUrl: valuminSource + "README.md",
      },
      {
        title: "이름이 바뀌어도 기록을 이어 쓰도록",
        problem:
          "앱 이름과 함께 저장 위치나 백업 구조까지 바꾸면 이전 기록이 보이지 않을 수 있습니다.",
        criterion: "화면에 보이는 앱 이름과 데이터를 저장하는 기준을 따로 관리합니다.",
        change:
          "헤더·설치 안내·영수증 이름은 Valumin으로 맞추고 기존 주소·저장 키·설치 ID와 백업 구조는 유지했습니다.",
        result:
          "이전 앱이 만든 예시 백업을 수정본에서 읽고 복원·다시 내려받았습니다. 소비·사용 기록·결제 기간이 같았고 새로고침 뒤에도 유지됐습니다. 데모 조작은 개인 저장 데이터에 영향을 주지 않았습니다.",
        sourceUrl: "https://github.com/minho-nim/Valumin/pull/9",
      },
    ],
    sources: [
      { label: "현재 앱의 사용 방식과 한계", url: valuminSource + "README.md" },
    ],
  },
  "proj-1792485558773": {
    audience:
      "여러 개인 프로젝트의 결과와 바뀐 이유를 함께 살펴보려는 방문자를 위한 아카이브입니다.",
    purpose:
      "앱 링크만 모아서는 무엇을 만들었고 왜 고쳤는지 알기 어렵습니다. 소개와 실제 화면은 읽기 쉽게 정리하고 개발일지와 프롬프트 원본은 별도로 보존하는 공간으로 만들고 있습니다.",
    flow: [
      "첫 메뉴에서 홈·프로젝트·개발일지·소개를 고릅니다.",
      "검색·필터와 Grid/List로 프로젝트를 찾습니다.",
      "기능 화면과 제작 과정을 본 뒤 원본 개발 기록을 펼칩니다.",
    ],
    implementation:
      "해시 URL 기반 탐색, 화면 미리보기, 개발 기록과 JSON 백업 기능이 있습니다. 외부 포트폴리오와 MinLab 내부 소개를 구분합니다.",
    verification:
      "MinLab의 기존 회귀 검사와 이번 PR의 검증 결과는 PR에 따로 기록합니다. 소개 문구만으로 서버 인증이나 배포가 검증됐다고 표시하지 않습니다.",
    remaining:
      "관리자 서버에 연결하려면 별도 설정이 필요합니다. 이 브라우저에 초안을 저장해도 GitHub 원본은 자동으로 바뀌지 않습니다.",
    sources: [
      { label: "MinLab 소스", url: "https://github.com/minho-nim/MinLab" },
    ],
  },
  "proj-1792563333333": {
    audience:
      "고민은 있지만 무엇부터 확인할지 정리하기 어려운 사람을 위한 도구입니다.",
    purpose:
      "직접 결론을 내릴 수 있도록 상황과 감정, 원하는 변화와 빠진 정보를 나눠 살펴봅니다.",
    flow: [
      "고민을 적고 필요한 후속 질문에 답하거나 건너뜁니다.",
      "상황·감정·관심사·원하는 변화 요약을 확인하고 고칩니다.",
      "결정 전에 알아볼 내용과 다음 행동을 정리합니다.",
    ],
    implementation:
      "브라우저에서 미리 정한 규칙에 따라 고민을 정리합니다. 외부 언어 모델이나 Gemini API 없이 작동합니다. 심리 진단이나 사실 검증에는 쓸 수 없습니다.",
    verification:
      "2026-11-14 저장소의 README와 MinLab 등록 정보를 대조했습니다. 원본 앱을 다시 실행하거나 기존 검사 수치를 검증하지는 않았습니다.",
    remaining:
      "표현을 문자 그대로 찾다 보면 맥락을 놓칠 수 있어 사용자가 요약을 직접 확인해야 합니다. AI가 판단을 대신한다고 소개하지 않습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/ChoicePilot/blob/main/README.md",
      },
    ],
  },
  "proj-1792558759961": {
    audience: "먹은 식사와 영양 목표를 꾸준히 기록하려는 사람을 위한 앱입니다.",
    purpose:
      "식사 기록을 영양 목표와 연결했습니다. 도감과 밥친구가 달라지는 모습을 보면서 꾸준히 기록하도록 만들었습니다.",
    flow: [
      "식사와 영양 정보를 기록합니다.",
      "목표와 기록을 살펴보고 메뉴 추천을 참고합니다.",
      "음식 도감과 밥친구의 변화를 확인합니다.",
    ],
    implementation:
      "현재 앱에는 식사 검색·섭취량 입력·영양 합계·음식 도감·밥친구가 연결돼 있습니다. AI 사진 분석은 기본 비활성화이며 기록은 브라우저에 저장됩니다.",
    verification:
      "2026-11-16 원본 앱 소스와 공개 저장소가 일치하는지 대조하고 로컬 프로덕션 빌드에서 예시 식단을 확인했습니다. 바나나를 고르고 섭취량을 확인한 뒤 끼니를 저장하고 음식 도감으로 이동하는 과정을 촬영했습니다.",
    remaining:
      "사진 분석이 실제로 작동하는지, 영양 정보가 정확한지는 확인하지 않았습니다. 건강 판단이나 전문적인 식단 처방을 보장하지 않습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/NutriFit-web/blob/main/README.md",
      },
    ],
  },
  "proj-excuseoffice": {
    audience:
      "친구에게 장난으로 보낼 핑계 문서를 만드는 앱입니다.",
    purpose:
      "상황을 적고 이름과 도장, 문서 형식을 바꿔 재미로 문서를 만듭니다. 실제 증명서로 쓸 수는 없습니다.",
    flow: [
      "상황을 적거나 예시를 고릅니다.",
      "이름·도장·결재 정보를 고쳐 문서를 만듭니다.",
      "다른 핑계를 고르거나 글·PNG·PDF로 저장합니다.",
    ],
    implementation:
      "상황에 맞는 로컬 규칙으로 핑계 문서를 만듭니다. 요약·결재 형식을 고르고 이름과 도장을 바꿀 수 있습니다. 만든 문서는 이 브라우저에 보관합니다.",
    verification:
      "2026-11-16 원본 앱 소스와 공개 저장소가 일치하는지 대조했습니다. 로컬 프로덕션 빌드에서 방 청소 예시로 문서를 만들었습니다. PNG 파일로 내려받고 내 문서에 보관할 수 있는지 확인했습니다.",
    remaining:
      "실제 서류나 증명서로 사용할 수 없습니다. PNG 저장은 확인했습니다. PDF 출력과 이미지 복사, 실제 휴대폰에서 공유하기는 시험하지 않았습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/excuseoffice/blob/main/README.md",
      },
    ],
  },
  "proj-snake-race": {
    audience:
      "직접 그린 뱀의 모양에 따라 경주 결과가 어떻게 달라지는지 실험하는 게임입니다.",
    purpose:
      "머리·몸통·꼬리를 직접 그리고 길이·무게·크기를 바꿔 가며 코스를 달립니다.",
    flow: [
      "머리·몸통·꼬리를 그리고 연결점을 조절합니다.",
      "코스와 조작 방식을 골라 CPU와 경주합니다.",
      "완주 기록을 비교하고 친구에게 기록 도전 링크를 보냅니다.",
    ],
    implementation:
      "현재 README에는 그림 편집·체형별 능력치·자동/수동 경주·기록 재생·친구 도전이 설명돼 있습니다. 친구 도전에서는 서로의 기록을 비교합니다. 실시간 대전은 지원하지 않습니다.",
    verification:
      "2026-11-14 저장소의 README와 MinLab 등록 정보를 대조했습니다. 원본 앱을 다시 실행하거나 기존 검사 수치를 검증하지는 않았습니다.",
    remaining:
      "체형 계산은 게임 규칙이며 실제 물성을 측정한 결과가 아닙니다. 실제 기기에서 플레이하거나 오래 플레이할 때 게임 밸런스가 적절한지는 확인하지 않았습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/MinSnakey/blob/main/README.md",
      },
    ],
  },
  "proj-musclemap": {
    audience:
      "운동할 부위를 고르고 루틴과 실제 세트 기록을 비교하는 앱입니다.",
    purpose:
      "근육 지도에서 운동 종목을 찾고 계획한 운동과 실제로 끝낸 세트를 함께 볼 수 있습니다.",
    flow: [
      "근육 지도나 요일별 루틴에서 운동 종목을 고릅니다.",
      "운동을 시작해 중량과 반복 횟수, 완료한 세트를 기록합니다.",
      "휴식 타이머와 부위별 기록을 확인하고 JSON 백업을 보관합니다.",
    ],
    implementation:
      "현재 README에는 근육 지도·종목 안내·세트 기록·루틴 비교·휴식 타이머가 설명돼 있습니다. 정해진 규칙에 따라 운동을 추천하고 기록은 IndexedDB에 저장합니다.",
    verification:
      "2026-11-14 저장소의 README와 MinLab 등록 정보를 대조했습니다. 원본 앱을 다시 실행하거나 기존 검사 수치를 검증하지는 않았습니다.",
    remaining:
      "다른 기기와 자동 동기화되지 않습니다. 운동 안내가 개인에게 적합한지, 실제 기기에서 알림과 진동이 작동하는지는 확인하지 않았습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/musclemap/blob/main/README.md",
      },
    ],
  },
  "proj-minoom": {
    audience:
      "방을 돌아다니고 가구 배치를 바꾸어 보고 싶은 사람을 위한 3D 공간입니다.",
    purpose:
      "가구 사진은 따로 보관합니다. 3D 모델을 옮겨 가며 벽과 가구가 겹치지 않는 자리를 찾을 수 있습니다.",
    flow: [
      "PC 키보드·마우스나 모바일 조작부로 공간을 둘러봅니다.",
      "조감도에서 가구를 선택하고 위치·회전·크기를 조절합니다.",
      "충돌 여부를 확인한 뒤 배치를 저장합니다.",
    ],
    implementation:
      "둘러보기·조감도·가구 배치 편집을 나눴습니다. 이번에는 Supabase 환경변수 없이 로컬에서 실행해 가구와 배치를 브라우저에 저장했습니다.",
    verification:
      "2026-11-16 공개 저장소와 일치하는 앱 소스를 빌드해 Chromium에서 기본 3D 공간을 렌더링했습니다. 조감도로 바꾼 뒤 인테리어 화면에서 의자를 골라 배치를 미리 보는 과정을 촬영했습니다.",
    remaining:
      "원본 문서에 따르면 실제 기기에서 WebGL과 터치 조작은 아직 시험하지 않았습니다. Supabase 계정 두 개로 동시에 접속하는 경우도 마찬가지입니다. 사진에서 3D를 자동 생성하는 기능은 없습니다.",
    sources: [
      {
        label: "현재 사용 방법과 한계",
        url: "https://github.com/minho-nim/minoom/blob/main/README.md",
      },
    ],
  },
  "proj-1792645542246": {
    planned: true,
    audience:
      "보낸 메시지를 상대가 오해할까 걱정하는 사람을 위한 서비스를 구상했습니다.",
    purpose:
      "내가 전하려는 뜻과 상대가 받아들일 수 있는 뜻이 어떻게 다른지 짚고 원래 의도를 살린 표현을 제안하려 합니다.",
    flow: [
      "메시지와 전달하려는 의도를 입력하도록 구상했습니다.",
      "오해할 수 있는 표현과 대안을 나란히 비교하도록 기획했습니다.",
    ],
    implementation:
      "현재 MinLab에는 구상 중인 프로젝트로 등록돼 있습니다. 확인한 자료만으로는 분석 기능이 실제로 작동하는지 알 수 없습니다.",
    verification:
      "등록된 프로젝트 정보만 확인했습니다. 실제 앱 화면·분석 결과·성능은 검증하지 않았습니다.",
    remaining: "작동하는 앱과 실제 사용 사례, 구현·검증 근거가 필요합니다.",
    sources: [],
  },
  "proj-minilog": {
    audience:
      "맛집·카페·체험단 글을 꾸준히 올리는 개인 블로거를 위한 반자동 블로그 관리 도구입니다. 로그인 코드가 있는 사용자만 씁니다.",
    purpose:
      "원고·사진·협찬·제안·일정을 한곳에서 관리합니다. 게시와 답장은 사람이 확인한 뒤 직접 합니다. 자동 게시·자동 답글·네이버 로그인 저장은 하지 않습니다.",
    flow: [
      "원고에 사진을 올리고 사진마다 한 줄 메모와 실제 경험을 적습니다.",
      "AI가 빠진 내용을 먼저 묻고 내 문체로 초안을 씁니다. 메모에 없는 숫자는 사실 확인에 뜹니다.",
      "원고 점검(가이드 키워드·글자 수·광고 표시·AI 요약 대비)을 통과하면 복사해 네이버에 직접 올립니다.",
      "게시 주소를 입력하면 협찬 관리와 월간 보고, 미니허브 비교에 반영됩니다.",
    ],
    implementation:
      "원고와 사진, AI 초안과 문체를 관리하고 협찬 제안서와 제안 메일을 작성할 수 있습니다. 콘텐츠 캘린더를 휴대폰 달력에서 구독하고 내 블로그 RSS를 연결할 수도 있습니다. 월간 보고와 누적 내역, 블로그 구조와 썸네일을 살펴보고 수요 예측을 참고해 한 달 계획을 세웁니다. AI를 쓰려면 본인의 무료 Gemini 키가 필요합니다.",
    verification:
      "2026-11-26 로컬 Cloudflare 서버와 Gemini를 흉내 낸 테스트 도구로 화면 시험 86개를 통과한 기록이 있습니다. 공개 체험 화면이 없어 이번 소개에는 화면을 촬영하지 않았습니다.",
    remaining:
      "운영 환경에서 Gemini가 사진을 얼마나 잘 읽는지 실제 기기로 확인해야 합니다. 휴대폰 사진 공유와 달력 구독 등록도 확인이 필요합니다. 네이버 검색량(데이터랩)을 연결할지는 소유자가 아직 결정하지 않았습니다.",
    process: [
      {
        title: "AI가 지어낸 숫자를 사람이 바로 찾게",
        problem: "AI가 경험 메모에 없는 가격이나 시간을 초안에 넣어도 알아채기 어려웠습니다.",
        criterion: "AI를 다시 호출하지 않고 메모에 없는 숫자만 골라 사람이 확인하게 했습니다.",
        change: "사진별 메모를 초안 자료로 넘기고 본문의 가격·날짜·시간 중 메모에 없는 것을 '사실 확인'으로 표시했습니다.",
        result: "규칙 시험과 화면 시험으로 메모에 없는 숫자만 뜨는 것을 확인했습니다. '근처' 같은 표현은 잡지 못합니다.",
        logId: "codex:proj-minilog:2026-11-25-minilog-photo-notes-fact-check",
        sourceUrl: "https://github.com/minho-nim/minihub/pull/58",
      },
      {
        title: "검색량 없이 내 기록으로 글 올릴 날 정하기",
        problem: "네이버 검색량 데이터는 새 키와 요금 확인이 필요해 바로 쓸 수 없었습니다.",
        criterion: "외부 API 없이 내 글의 게시일·조회수·태그만으로 계산하도록 했습니다.",
        change: "작년 이맘때 반응이 좋았던 글과 다가오는 시기, 꾸준히 인기 있는 태그를 추천 게시일과 함께 보여 줍니다. 여기서 바로 원고를 쓸 수 있습니다.",
        result: "규칙 시험과 화면 시험을 통과했습니다. version.json으로 운영 배포를 확인했습니다. 조회수는 사용자가 입력한 누적 조회수를 씁니다.",
        logId: "codex:proj-minilog:2026-11-26-minilog-demand-forecast",
        sourceUrl: "https://github.com/minho-nim/minihub/pull/74",
      },
    ],
    sources: [
      { label: "경쟁 서비스 비교와 다음 할 일", url: "https://github.com/minho-nim/minihub/blob/d755b7a98b46d4849e889979a7b5741af9ac08eb/docs/MINILOG_BENCHMARK.md" },
      { label: "인계 문서(구현·시험·남은 문제)", url: "https://github.com/minho-nim/minihub/blob/d755b7a98b46d4849e889979a7b5741af9ac08eb/docs/HANDOFF_TO_CODEX.md" },
    ],
  },
  "proj-minihub": {
    audience:
      "미니로그·미니어리를 함께 쓰는 두 사용자를 위한 공통 허브입니다. 로그인 코드가 있는 사용자만 씁니다.",
    purpose:
      "앱마다 따로 있던 로그인과 AI 사용 기록을 한곳에 모았습니다. 두 사람이 각 앱에서 얼마나 활동했는지 비교하려고 만들었습니다. 원고·일정 같은 개인 데이터는 앱마다 따로 두고 숫자만 모읍니다.",
    flow: [
      "로그인 코드로 들어가 미니로그·미니어리로 이동합니다.",
      "통합 대시보드에서 사람별 게시글·수익·AI 사용량을 봅니다.",
      "월간 보고와 12개월 비교에서 두 사람의 활동이 어떻게 달라졌는지 나란히 봅니다.",
    ],
    implementation:
      "로그인 코드의 해시로 사용자를 확인하고 세션을 유지합니다. 사용자별로 Gemini를 연결해 사용량을 기록합니다. 통합 대시보드와 월간 보고, 월별 비교, 오늘 Gemini 사용 내역도 볼 수 있습니다. 설정에서 이름과 테마를 바꿀 수 있습니다.",
    verification:
      "2026-11-26 로컬 Cloudflare 서버로 화면 시험 18개를 통과한 기록이 있습니다. 공개 체험 화면이 없어 화면을 촬영하지 않았습니다.",
    remaining:
      "어떤 통계를 미노피아에 보낼지는 소유자가 정해야 합니다. 사용자가 늘면 화면 권한을 나눠야 합니다.",
    process: [
      {
        title: "앱은 나누고 숫자만 모으기",
        problem: "통합 로그인을 하면 앱 데이터까지 섞일 수 있었습니다.",
        criterion: "로그인은 함께 쓰되 앱별 데이터는 따로 두고 허브는 숫자만 다루게 했습니다.",
        change: "세션마다 앱을 확인하고 모든 쿼리에 사용자 조건을 넣었습니다. 월별 비교에서는 미니로그와 같은 방식으로 각 사용자의 수치를 계산했습니다.",
        result: "두 사람의 수치가 각자의 월간 보고와 일치하는지 시험했습니다.",
        logId: "codex:proj-minihub:2026-11-26-minihub-history-compare",
        sourceUrl: "https://github.com/minho-nim/minihub/pull/64",
      },
    ],
    sources: [
      { label: "인계 문서(구조·인증·시험)", url: "https://github.com/minho-nim/minihub/blob/d755b7a98b46d4849e889979a7b5741af9ac08eb/docs/HANDOFF_TO_CODEX.md" },
    ],
  },
};
