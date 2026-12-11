# Photo PPT Toolkit

**상태: 코드·아이디어 보관 / 고도화 보류**

[아이디어와 확장 방향](../../ideas/photo-ppt-toolkit.md)

브라우저 사진 편집과 편집 가능한 PPT 출력을 위한 작은 JavaScript 예제입니다.
회사 자료, 로고, 업무 양식, 실제 현장 사진은 포함하지 않습니다.

## 실행

빠른 실행: `python build_standalone.py`로 단일 HTML을 만든 뒤, 생성된 `Photo-PPT-Toolkit.html`을 더블 클릭합니다.

모듈 소스를 개발할 때는 아래 서버를 실행합니다. Python 3가 필요합니다.

```sh
python -m http.server 8000
```

브라우저에서 http://localhost:8000/examples/ 를 엽니다. 모듈 버전인 `examples/index.html`은 ES 모듈을 사용하므로 HTTP 서버로 엽니다.
처리는 브라우저 안에서 수행하며 외부 서버로 사진을 보내지 않습니다. JSZip도 프로젝트 안에 포함되어 있습니다.

## 구조

- `photo-editor/editor.js`: 원본을 유지하며 자르기 → 회전 → 맞춤 → 확대 순서로 처리
- `ppt-tools/presentation.js`: 텍스트·사진 개체가 분리된 PPTX 생성, 슬라이드·미디어 수 조회
- `ppt-tools/base.js`: python-pptx로 새로 만든 빈 범용 PPT를 Base64로 포함
- `examples/`: 샘플 일러스트를 사용하는 실행 예제
- `tests/`: 실제 브라우저 동작 및 PPT 패키지 점검
- `build_standalone.py`: 모듈 소스를 단일 HTML로 묶기
- `vendor/`: JSZip 3.10.1, 라이선스 별도 표기

## 사용 예

```js
import { PhotoEditor } from './photo-editor/editor.js';
import { createPresentation, download } from './ppt-tools/presentation.js';

const editor = new PhotoEditor();
await editor.load(file); // File 또는 이미지 URL
editor.setCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
editor.rotate(); // 시계 방향 90도
const data = editor.toDataURL({ width: 700, height: 800, fit: 'contain' });
const ppt = await createPresentation({
  title: '사진 기록', description: '설명', photos: [{ data, caption: '사진 1' }]
});
download(ppt, 'example.pptx');
```

호스트 페이지에서 `vendor/jszip.min.js`를 먼저 불러오거나 JSZip 인스턴스를 두 번째 인자로 전달합니다.
사진은 최대 3개를 한 슬라이드에 넣습니다. 4개 이상이면 명시적으로 오류를 반환합니다. 입력은 PNG data URL입니다.
API는 1~3장 배치를 지원하며 현재 실행 화면에서는 사진 1장을 편집·출력합니다.

## 사진 맞춤

- `contain`: 전체 보이기. 비율을 유지하며 남는 부분은 여백입니다.
- `cover`: 영역 채우기. 비율을 유지하며 가장자리가 잘릴 수 있습니다.
- `stretch`: 고정 크기. 전체 영역을 채우며 사진 비율이 달라질 수 있습니다.
- 확대율이 100%를 넘으면 프레임 밖은 제외됩니다.
- 원본 파일은 편집 상태와 분리해 유지합니다. 출력 사진에는 편집 결과를 반영합니다.
- PPT의 텍스트와 사진은 별도 개체입니다. 사진 편집 기록 자체를 PPT에 저장하지는 않습니다.

## 범위와 확인

이 버전은 사진 편집과 한 장의 범용 PPT 생성 예제입니다. 기존 회사 양식 변환과 PPT 취합 기능은 포함하지 않습니다.
검증은 Chromium, PPTX 관계 파일 검사, python-pptx 열기, LibreOffice 변환으로 수행합니다.
Windows Microsoft PowerPoint의 직접 실행 검증은 하지 않았습니다.

## 라이선스

직접 작성한 코드와 샘플 일러스트는 MIT License입니다. JSZip은 별도 라이선스가 적용됩니다(`vendor/LICENSE-JSZip.txt`).

## 실사용 점검 후 보완

- 일반 ZIP을 PPTX로 오인하지 않도록 필수 파트와 슬라이드 관계를 확인합니다. 이 함수는 완전한 OOXML 검증기는 아닙니다.
- XML에서 금지된 제어문자를 제거합니다. 일반 특수문자·이모지는 보존합니다.
- 사진 개수 초과, 잘못된 좌표·맞춤 방식·출력 크기는 오류로 알립니다.
- 긴 텍스트는 폰트를 줄이며 최소 크기로도 들어가지 않으면 요약을 요청하는 오류를 반환합니다. 배치 미리보기와 PowerPoint의 글꼴·줄바꿈은 달라질 수 있습니다.
- 출력 캔버스는 한 변 최대 8192px, 총 3200만 픽셀입니다. 확대율은 0.25~4입니다.
- 원본 크기의 보조 회전 캔버스를 없애고 출력 캔버스에 직접 그립니다.
- 느린 이전 사진 업로드가 나중 선택을 덮어쓰지 않도록 처리합니다.

## 용도

사진 규격 통일과 PPT 이미지 삽입을 다른 웹 도구에 연결할 때 재사용하기 좋습니다.
현재 데모에는 다중 페이지 작성, 작업 상태 저장·복원, PPT 취합, 사용자 지정 양식 불러오기가 없습니다.
공개 저장소에서는 이 범위를 명시한 코드 예제로 소개하는 것이 적절합니다.

## 테스트 실행

서버 실행 후 별도 터미널에서 다음을 실행합니다. 테스트는 로컬 Chromium을 사용합니다.

```sh
pip install -r tests/requirements.txt
python tests/check_example.py
python tests/check_practical.py
```

테스트 서버는 포트 3001에서 열어야 합니다: `python -m http.server 3001`.
Chromium 경로는 테스트의 `executable_path`에서 환경에 맞게 수정합니다.
