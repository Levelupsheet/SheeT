// Page-wide touch behaviour for the hangar and for flight.
import {guardTouch} from './touch-guard.js';

// Flight controls are pointer driven: the play surface, the dock and the landing prompt
// never hand a touch to Safari. Everything else keeps native taps and scrolling, and only
// loses the double tap that would zoom the page or open the text magnifier.
guardTouch({held:'#gameCanvas,#gameCanvas3d,#dock,#hud-extract,#hud-vignette,.rift,.race-gate,.race-tunnel'});
