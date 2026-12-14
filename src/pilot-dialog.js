// Keep the action and cost visible, including over the modal inventory on iOS.
export function askPilot(title,detail,action){
 return new Promise(resolve=>{
  const sheet=document.createElement('dialog');
  sheet.className='abyss-sheet pilot-dialog';
  sheet.setAttribute('aria-label',title);
  const heading=document.createElement('h2'),description=document.createElement('p');
  const yes=document.createElement('button'),no=document.createElement('button');
  heading.textContent=title;description.textContent=detail;
  no.textContent='Cancel';no.autofocus=true;no.onclick=()=>sheet.close('cancel');
  yes.className='primary';yes.textContent=action;yes.onclick=()=>sheet.close('accept');
  sheet.onclose=()=>{sheet.remove();resolve(sheet.returnValue==='accept');};
  sheet.append(heading,description,yes,no);
  document.body.append(sheet);
  sheet.showModal();
 });
}
