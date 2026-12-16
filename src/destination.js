// Public display fields only. Simulation and rewards stay on the authority.
const legacy=Object.freeze({id:'kestrel-9',version:1,title:'Kestrel IX',
 brief:'Refinery · Vent flares · Keeper core',terrain:'planet-kestrel'});

export function readDestination(html){
 const value=html.match(/name="abyss-world" content="([^"]*)"/)?.[1];
 // A pre-V4 Orbit bundle only shipped a single planet.
 if(value===undefined&&!html.includes('name="abyss-world"'))return legacy;
 const scene=JSON.parse(decodeURIComponent(value));
 const key=k=>typeof k==='string'&&/^[a-z][a-z0-9-]{1,63}$/.test(k);
 const label=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[<>\x00-\x1f]/.test(v);
 if(!key(scene?.id)||!Number.isSafeInteger(scene.version)||scene.version<1||
    !key(scene.terrain)||!scene.terrain.startsWith('planet-')||
    !label(scene.title,40)||!label(scene.brief,90))throw Error('Unknown outpost');
 return Object.freeze(scene);
}

export function readApproach(html){
 const scene=readDestination(html);
 const terrain=html.match(/name="abyss-terrain" content="(\/orbit\/assets\/planet-[\w-]+\.webp)"/)?.[1];
 if(!terrain?.startsWith('/orbit/assets/'+scene.terrain+'-'))throw Error('Mismatched planetary terrain');
 return {scene,terrain};
}
