// Cosmetic names for the catalogue. The server stores a hull as a frame number and a colour
// and never sees these; the owner may rename any of them. "Hull 03" stays the part number.
export const HULL_CLASSES=Object.freeze({1:'Lancet',2:'Halberd',3:'Aurora'});
// Rarity, as the UI kit draws it: a colour and a shape, never the colour alone.
export const RARITY_KIT=Object.freeze({red:'common',green:'uncommon',blue:'rare',orange:'epic',purple:'legendary'});
export const hullClass=ship=>(HULL_CLASSES[ship?.shipNum]||'Hull')+'-class';
export const hullPart=ship=>'Hull 0'+(ship?.shipNum||0);
export const hullName=ship=>hullClass(ship)+' '+hullPart(ship);
// A rarity's variant name, beside the colour and the shape the kit draws for it.
export const RARITY_MARKS=Object.freeze({red:'Mark I',green:'Mark II',blue:'Mark III',orange:'Mark IV',purple:'Mark V'});
export const rarityMark=ship=>RARITY_MARKS[ship?.color]||'';
// One line of fiction per frame. It says what the frame is, never a number: the figures on a
// nameplate come from the loadout table.
export const HULL_LINES=Object.freeze({1:'Interceptor frame, first off the station line.',2:'Strike frame, built around its gun deck.',3:'Long-range frame for the deep sectors.'});
export const hullLine=ship=>HULL_LINES[ship?.shipNum]||'';
