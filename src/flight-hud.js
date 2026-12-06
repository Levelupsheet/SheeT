export function updateFlightHud(score,stage){
 const scoreEl=document.getElementById('flight-score-value'),stageEl=document.getElementById('flight-stage-value');
 const a=String(score),b=String(stage);
 if(scoreEl.textContent!==a)scoreEl.textContent=a;
 if(stageEl.textContent!==b)stageEl.textContent=b;
}
