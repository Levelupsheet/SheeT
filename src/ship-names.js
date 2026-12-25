// Cosmetic names for the catalogue. The server stores a hull as a frame number and a colour
// and never sees these; the owner may rename any of them. "Hull 03" stays the part number.
export const HULL_CLASSES=Object.freeze({1:'Lancet',2:'Halberd',3:'Aurora'});
// Rarity, as the UI kit draws it: a colour and a shape, never the colour alone.
export const RARITY_KIT=Object.freeze({red:'common',green:'uncommon',blue:'rare',orange:'epic',purple:'legendary'});
export const hullClass=ship=>(HULL_CLASSES[ship?.shipNum]||'Hull')+'-class';
export const hullPart=ship=>'Hull 0'+(ship?.shipNum||0);
export const hullName=ship=>hullClass(ship)+' '+hullPart(ship);
