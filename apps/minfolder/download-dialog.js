// The original release link remains usable before the dialog is initialized.
const trigger = document.querySelector('[data-windows-installer]');
if (trigger && typeof HTMLDialogElement !== 'undefined') {
  const dialog = document.createElement('dialog');
  dialog.className = 'mf-install';
  dialog.setAttribute('aria-labelledby', 'mf-install-title');
  dialog.innerHTML = `
    <div class="mf-cover">
      <form method="dialog"><button class="mf-close" aria-label="다운로드 창 닫기" autofocus>×</button></form>
      <img class="mf-mark" alt="" width="70" height="70">
      <span class="mf-wordmark" lang="en">MinFolder</span>
    </div>
    <div class="mf-body">
      <h2 id="mf-install-title">Windows 앱 다운로드</h2>
      <p class="mf-spec"></p>
      <a class="mf-get">설치 파일 받기 <span aria-hidden="true">↓</span></a>
      <p class="mf-help">받은 <strong>MinFolder-Setup.exe</strong>를 실행하고, 앱에서 업무 폴더를 연결하세요.</p>
      <details><summary>회사 PC에서 설치할 때</summary><p>게시자 인증서가 없어 Windows 확인 창이 뜰 수 있어요. 설치 가능 여부는 사내 프로그램 설치 정책을 확인하세요.</p></details>
    </div>`;
  dialog.querySelector('.mf-mark').src = new URL('./icon.png', import.meta.url).href;
  const version = trigger.href.match(/minfolder-v([\d.]+)\//)?.[1];
  dialog.querySelector('.mf-spec').textContent = ['Windows 10·11', '64비트', version && 'v' + version].filter(Boolean).join('  ·  ');
  dialog.querySelector('.mf-get').href = trigger.href;
  document.body.append(dialog);
  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.showModal();
  });
  dialog.addEventListener('close', () => trigger.focus());
}
