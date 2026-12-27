/**
 * Shows the page once all of it has arrived. React sends a long page in a hidden
 * container and reveals it in an animation frame, but Safari runs none while a
 * page is blank, so it stayed blank until the scripts had loaded. `$RB` is
 * React's list of what to reveal and `$RV` reveals it. Without them it waits.
 */
export const revealScript =
	'addEventListener("DOMContentLoaded",()=>{self.$RB?.length&&self.$RV?.($RB)})';
