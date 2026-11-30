# MinFolder 화면 깜빡임 진단

1. MinFolder를 정상 종료합니다. 파일 이동 중에는 종료하지 마세요.
2. ZIP을 전부 압축 해제하고 `MinFolder-graphics-diagnostic.cmd`를 일반 권한으로 실행합니다. **관리자 권한으로 실행하지 마세요.** 관리자 실행은 WebView2가 진단 환경변수를 무시하므로 도구가 실행을 거부합니다.
3. 설치 위치를 찾지 못하면 설치된 `minfolder.exe`를 CMD 파일 위로 끌어다 놓습니다. 설치 프로그램은 사용하지 않습니다.
4. 앱을 켤 때와 폴더를 탐색할 때 **모니터 전체가 검게 깜빡이는지** 확인합니다.
5. 종료 후 평소 바로가기로 실행하면 원래 그래픽 설정으로 돌아옵니다.

이 실행에만 WebView2의 `--disable-gpu --disable-gpu-compositing` 진단 옵션을 추가합니다. 시스템 설정·레지스트리·파일·앱 저장 데이터는 변경하지 않습니다. 이미 실행 중인 앱은 종료시키지 않고 실행을 거부합니다. 회사의 PowerShell 실행 정책이 차단하면 정책을 우회하지 말고 안내 문구를 알려주세요.

도구 폴더의 `MinFolder-graphics-report.json`에는 앱/OS 버전, GPU 이름/드라이버 버전, 실행 PID, 진단 옵션 확인 여부만 기록합니다. 파일명·업무 경로·사용자 이름을 수집하거나 보고서를 업로드하지 않습니다. `observedDisableGpu`와 `observedDisableGpuCompositing`이 모두 `true`여야 옵션 적용이 확인된 것입니다. 옵션 확인은 실제 모니터 깜빡임 해결 여부를 의미하지 않습니다.

Microsoft는 이 옵션을 개발·진단용으로 설명합니다. 상시 사용 설정으로 배포하지 않습니다. 참고: https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/webview-features-flags

Windows CI는 관리자 실행 환경이라 옵션이 무시되는 것을 확인했습니다. CI에서는 관리자 실행 거부와 기본 렌더링의 앱 시작·종료·파일 탐색을 검증하며, 소프트웨어 렌더링 적용·물리 모니터 깜빡임 해결 여부는 일반 권한의 실제 PC에서 확인해야 합니다.
