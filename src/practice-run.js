// Local flights never write account scores or earn SP. Keep legacy engine exports.
let finishing=null;
export function practiceLabel(){return 'Score';}
export function abandonPractice(){}
export async function beginPractice(){finishing=null;return 0;}
export function finishPractice(_score,level,outcome){
 if(finishing)return finishing;
 renderFlightReport({level,outcome,runId:null,receipt:null});
 return finishing=Promise.resolve();
}
export function renderFlightReport({level,outcome,runId,receipt}){
 const screen=document.getElementById('startScreen');
 document.body.classList.remove('playing');document.getElementById('flightControls').hidden=true;
 screen.style.display='flex';
 const title=outcome==='completed'?'Mission complete':outcome==='timeout'?'Time expired':outcome==='death'?'Game over':'Flight interrupted';
 screen.innerHTML='<section class="run-results" data-outcome="'+outcome+'"><div class="run-kicker">SHEETY ABYSS · FLIGHT REPORT</div><div class="run-emblem" aria-hidden="true">✦</div><h1>'+title+'</h1><div class="run-score-label">SHEET POINTS EARNED</div><strong class="run-score" id="run-points">—</strong><div class="run-metrics"><div><span>Level reached</span><b id="run-level"></b></div><div><span>SP balance</span><b id="run-balance">—</b></div></div><div class="run-ledger"><span>Session ID</span><code id="run-id"></code><p id="run-save-status" role="status"></p></div><button data-restart>Restart ↻</button></section>';
 screen.querySelector('#run-level').textContent=String(level);
 screen.querySelector('#run-id').textContent=runId||'Local flight';
 updateFlightReceipt(receipt,runId);
 return screen;
}
export function updateFlightReceipt(receipt,runId){
 const screen=document.getElementById('startScreen'),status=screen.querySelector('#run-save-status');
 if(receipt?.status==='saved'){
  screen.querySelector('#run-points').textContent='+'+receipt.points.toLocaleString()+' SP';
  screen.querySelector('#run-balance').textContent=receipt.balance.toLocaleString()+' SP';
  status.textContent='✓ SP saved to your account';
 }else if(receipt?.status==='pending'){status.textContent='Saving SP…';}
 else {status.textContent=runId?'No SP awarded for this flight.':'Sign in when SP earning is available.';}
}
