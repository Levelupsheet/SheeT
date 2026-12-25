// Keep the action and cost visible, including over the modal inventory on iOS.
export function askPilot(title,detail,action){
 return new Promise(resolve=>{
  const sheet=document.createElement('dialog');
  // The UI kit's sheet: the same panel, type and buttons as Settings and the field guide.
  sheet.className='hub-sheet ak-root pilot-dialog';
  sheet.setAttribute('aria-label',title);
  const heading=document.createElement('h2'),description=document.createElement('p');
  const yes=document.createElement('button'),no=document.createElement('button');
  const head=document.createElement('header'),body=document.createElement('div'),foot=document.createElement('footer');
  head.className='hub-sheet__head';body.className='hub-sheet__body';foot.className='hub-sheet__foot hub-brief__foot';
  heading.className='ak-panel__title';description.className='ak-body';
  heading.textContent=title;description.textContent=detail;
  no.className='ak-btn ak-btn--quiet';no.textContent='Cancel';no.autofocus=true;no.onclick=()=>sheet.close('cancel');
  yes.className='ak-btn ak-btn--primary primary';yes.textContent=action;yes.onclick=()=>sheet.close('accept');
  sheet.onclose=()=>{sheet.remove();resolve(sheet.returnValue==='accept');};
  head.append(heading);body.append(description);foot.append(no,yes);
  sheet.append(head,body,foot);
  document.body.append(sheet);
  sheet.showModal();
 });
}
