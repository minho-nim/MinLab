const views = {
  map: ['가지가 갈라지는 위치까지', '상위 폴더에서 필요한 가지만 가로로 펼칩니다. 이동할 곳을 둘러보는 동안에도 아래에는 정리하던 원본 파일이 남습니다.', '업무자료에서 공사별 작업절차서 폴더로 이어지는 지도와 아래쪽 원본 파일 목록'],
  windows: ['원본과 목적지를 나란히', '최대 네 창에서 각자 다른 경로를 탐색합니다. 두 창은 좌우 또는 상하로 놓고, 창 제목을 끌어 자리를 바꿀 수 있습니다.', '왼쪽 폴더 트리 옆에 두 탐색 창을 나란히 배치한 화면'],
  graph: ['다른 폴더에 있는 관련 자료까지', '읽은 파일과 폴더가 점으로 나타납니다. 연결이 많은 항목은 큰 원이 되고, 점을 선택하면 어떤 이름이나 경로 때문에 이어졌는지 확인할 수 있습니다.', '세 공사의 작업 문서가 연결선과 크기가 다른 점으로 모인 관계 그래프'],
  tiles: ['자료가 모인 폴더부터', '파일 수 트리맵에서는 읽은 파일이 많은 폴더가 넓게 보입니다. 이름으로 찾을 때는 같은 크기의 이름순 카드로 바꿀 수 있습니다.', '읽은 파일 수에 따라 서로 다른 면적으로 나타난 업무 폴더 타일'],
};
for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => {
    const key = button.dataset.view;
    const [title, copy, alt] = views[key];
    for (const option of document.querySelectorAll('[data-view]')) option.setAttribute('aria-pressed', String(option === button));
    document.querySelector('#view-title').textContent = title;
    document.querySelector('#view-copy').textContent = copy;
    const src = 'screens/' + key + '.webp';
    const shot = document.querySelector('#shot');
    shot.alt = alt;
    shot.src = src;
    for (const link of document.querySelectorAll('#full, #shot-link')) link.href = src;
  });
}
