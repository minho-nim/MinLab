// Evidence labels describe the actual rule/approval result, never an invented score.
export function transferRecommendation({count,manual,dropped=false,record,matches,resolve}){
 if(!count)return null
 if(manual)return {label:'직접 지정',reason:dropped?'드래그로 목적지를 지정했어요.':'직접 지정한 목적지예요.'}
 if(record?.pending)return {label:'추천 확인 중',reason:'파일명과 승인 기록을 확인하고 있어요.',pending:true}
 if(!record)return {label:'위치 확인',reason:count>1?'여러 파일은 추천 위치에서 각각 확인하거나 목적지를 직접 고르세요.':'지도에서 이동할 폴더를 고르세요.'}
 return {label:matches?(record.origin==='common'?'공통 추천':record.origin==='approval'?'승인 기록 추천':'파일명 규칙 추천'):'위치 확인 필요',reason:record.reason||'추천할 위치를 확인하지 못했어요.',candidates:(record.candidates??[]).map(resolve).filter(Boolean).slice(0,3)}
}
