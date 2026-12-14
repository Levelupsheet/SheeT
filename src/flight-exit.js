const link=document.getElementById('universe-return');
link?.addEventListener('click',event=>{
 if(!document.body.classList.contains('playing'))return;
 event.preventDefault();
 const dialog=document.createElement('dialog');dialog.className='ship-replace-dialog';
 const title=document.createElement('h2');title.textContent='Exit flight?';
 const text=document.createElement('p');text.textContent='Unbanked shards are lost if you leave the flight.';
 const exit=document.createElement('button');exit.textContent='Return to Universe';exit.onclick=()=>location.assign(link.href);
 const cancel=document.createElement('button');cancel.textContent='Continue flight';cancel.onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();dialog.append(title,text,exit,cancel);document.body.append(dialog);dialog.showModal();
});
