// Original, deterministic release media. Historical third-party files are kept in Git.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const svg = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + body + '</svg>';
const colors = { red:'#f75a65', green:'#6fe6a0', blue:'#3dcaff', orange:'#ffad50', purple:'#bc83ff', black:'#73869e' };

function ship(color, variant, enemy=false) {
  const wing = [
    'M50 4 68 35 96 70 77 86 60 65 50 95 40 65 23 86 4 70 32 35Z',
    'M50 5 63 29 90 40 96 83 67 70 50 92 33 70 4 83 10 40 37 29Z',
    'M50 4 77 26 92 59 78 87 55 76 50 94 45 76 22 87 8 59 23 26Z'
  ][variant % 3];
  const hull = '<path d="'+wing+'" fill="#20334c" stroke="'+color+'" stroke-width="3"/>'+
    '<path d="M50 10 63 53 50 81 37 53Z" fill="'+color+'"/>'+
    '<path d="M50 22 58 47 50 55 42 47Z" fill="#d7f7ff"/>'+
    '<path d="M18 65 36 48 35 72 25 78Z M82 65 64 48 65 72 75 78Z" fill="'+color+'"/>'+
    '<path d="M44 82 50 98 56 82Z" fill="#8aefff"/>';
  return svg(enemy?'<g transform="rotate(180 50 50)">'+hull+'</g>':hull);
}

function rock(fill, rogue=false) {
  const core='<path d="M18 14 49 4 77 16 94 41 81 74 55 95 20 79 5 47Z" fill="'+fill+'" stroke="#c9a78b" stroke-width="2"/>'+
    '<path d="M18 14 46 36 77 16 49 4Z M46 36 55 95 81 74 94 41Z M5 47 46 36 20 79Z" fill="#151724" opacity=".34"/>'+
    '<path d="M34 22 46 36 30 46Z M61 49 78 42 68 72Z" fill="#241c28" opacity=".6"/>';
  return svg(rogue?'<circle cx="50" cy="50" r="47" fill="#ff6c29" opacity=".35"/><g transform="translate(10 10) scale(.8)">'+core+'</g>':core);
}

function makeWav(seconds, sample) {
  const rate=22050, n=Math.round(seconds*rate), buf=Buffer.alloc(44+n*2);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);
  buf.write('data',36);buf.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++) buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,sample(i/rate,seconds)))*32767),44+i*2);
  return buf;
}
const tone=(frequency,t)=>Math.sin(2*Math.PI*frequency*t);
const effect=(start,end,t,d)=>.38*Math.sin(2*Math.PI*(start*t+(end-start)*t*t/(2*d)))*Math.sin(Math.PI*t/d);

export async function writeReleaseMedia(dir) {
  for(const folder of ['Sprites','Levels','Sounds']) await mkdir(join(dir,folder),{recursive:true});
  const put=(folder,name,body)=>writeFile(join(dir,folder,name),body);
  for(const [name,color] of Object.entries(colors)) {
    if(name!=='black') for(let i=1;i<=3;i++) await put('Sprites','playerShip'+i+'_'+name+'.svg',ship(color,i-1));
  }
  for(const [name,color] of Object.entries(colors)) {
    const label=name[0].toUpperCase()+name.slice(1);
    for(let i=1;i<=5;i++) await put('Sprites','enemy'+label+i+'.svg',ship(color,i-1,true));
  }
  for(const [name,fill] of [['meteorGrey','#8b94a5'],['meteorBrown','#90694e']]) {
    for(const variant of ['tiny1','small2','med2','med3','big1','big2']) await put('Sprites',name+'_'+variant+'.svg',rock(fill));
  }
  await put('Sprites','METEORITE-ELEMENTONLY-s.svg',rock('#a44f36',true));
  await put('Sprites','Blank.svg',svg('<path d="M50 0 60 37 100 50 60 63 50 100 40 63 0 50 40 37Z" fill="#ffc676"/>'));
  for(const [name,color] of [['laserRed01',colors.red],['laserGreen12',colors.green]]) {
    await put('Sprites',name+'.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 60"><rect x="1" width="10" height="60" rx="5" fill="'+color+'"/><rect x="4" width="4" height="60" rx="2" fill="#f1fbff"/></svg>');
  }
  for(const [name,color,path] of [
    ['powerupBlue_bolt',colors.blue,'M56 16 25 55 48 55 41 84 75 43 51 43Z'],
    ['powerupGreen_star',colors.green,'M50 15 61 38 86 41 68 58 72 84 50 72 28 84 32 58 14 41 39 38Z']
  ]) await put('Sprites',name+'.svg',svg('<circle cx="50" cy="50" r="45" fill="#192c43" stroke="'+color+'" stroke-width="5"/><path d="'+path+'" fill="'+color+'"/>'));
  const palettes=['#282751','#1c5262','#60452e','#452f70','#69324b','#732f2a'];
  for(let i=0;i<palettes.length;i++) {
    let seed=1234+i;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    let stars='';
    for(let j=0;j<340;j++) stars+='<circle cx="'+Math.floor(random()*1600)+'" cy="'+Math.floor(random()*960)+'" r="'+(.4+random()*1.3).toFixed(1)+'" fill="#d8e8ff" opacity="'+(.15+random()*.7).toFixed(2)+'"/>';
    const image='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 960"><defs><radialGradient id="nebula"><stop stop-color="'+palettes[i]+'"/><stop offset="1" stop-color="#040711"/></radialGradient></defs><rect width="1600" height="960" fill="url(#nebula)"/>'+stars+'</svg>';
    await put('Levels','stage'+(i+1)+'.svg',image);
  }
  for(const [name,start,end,duration] of [['sfx_laser1',1250,160,.16],['sfx_lose',240,45,.4],['sfx_shieldDown',430,90,.22],['sfx_shieldUp',180,700,.3]]) {
    await put('Sounds',name+'.wav',makeWav(duration,(t,d)=>effect(start,end,t,d)));
  }
  await put('Sounds','abyss-theme.wav',makeWav(16,(t,d)=>{
    const notes=[55,65.406,73.416,49]; const f=notes[Math.floor(t/4)%notes.length];
    const envelope=Math.sin(Math.PI*t/d)**.3;
    return envelope*(.11*tone(f,t)+.065*tone(f*2,t)+.035*tone(f*3,t))* (.75+.25*tone(.5,t));
  }));
}
