import { useState } from "react";
import "./flowComparison.css";

export function FlowComparison() {
  const [open, setOpen] = useState(false);
  const base = import.meta.env.BASE_URL + "try/";
  return (
    <details className="flow-compare" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>미노피아 체험 화면 변경 전후 비교</summary>
      {open && <div>
        <p>두 명씩 넘겨 보던 업무를 접수부터 배포까지 한 줄로 펼쳤어요. 슬라이더를 움직여 두 화면을 비교해 보세요.</p>
        <div className="flow-pair">
          <img width="480" height="372" src={base+"before.jpg"} alt="변경 전, 두 담당자씩 수동 이동" />
          <img width="480" height="372" src={base+"after.jpg"} alt="변경 후, 여섯 단계 자동 전달" />
          <i aria-hidden="true" />
        </div>
        <label>이전<input type="range" aria-label="변경 후 화면 비율" defaultValue={50}
          onInput={e => e.currentTarget.parentElement?.parentElement?.style.setProperty('--split', e.currentTarget.value+'%')} />이후</label>
      </div>}
    </details>
  );
}
