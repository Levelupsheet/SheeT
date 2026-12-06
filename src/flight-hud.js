export function updateFlightHud(score,stage){
 const scoreEl=document.getElementById('flight-score-value'),stageEl=document.getElementById('flight-stage-value');
 const a=String(score),b=String(stage);
 if(scoreEl.textContent!==a)scoreEl.textContent=a;
 if(stageEl.textContent!==b)stageEl.textContent=b;
}
export function updateFlightArmor(hp,maxHP){
 const bar=document.getElementById('healthBar'),value=document.getElementById('flight-armor-value');
 const percent=Math.max(0,Math.min(100,hp/Math.max(1,maxHP)*100)),width=percent+'%';
 if(bar.style.width!==width)bar.style.width=width;
 const background=percent<=35?'#f35443':percent<=70?'#e99b39':'#d9a760';
 if(bar.style.backgroundColor!==background)bar.style.backgroundColor=background;
 const text=hp+'/'+maxHP;if(value.textContent!==text)value.textContent=text;
}
