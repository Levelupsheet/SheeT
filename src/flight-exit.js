const link=document.getElementById('universe-return');
link?.addEventListener('click',event=>{if(document.body.classList.contains('playing')&&!window.confirm('Exit this flight? An unfinished session does not award SP.'))event.preventDefault();});
