const mascotAnimations = [
	'idle',
	'searching',
	'wave',
	'loading',
	'checking-prices',
	'waiting',
	'cooking',
	'looking',
	'celebrating',
	'empty',
	'error',
	'shopping-list',
	'explore-meals',
	'explore-drinks',
	'present-meals',
	'present-drinks',
	'button-peek',
	'start-cooking',
	'mixing-drink',
	'sad-sigh'
] as const;

export const mascotSpriteSheets = mascotAnimations.map(
	(animation) => `/spritesheets/mealwise-mascot-${animation}-sheet.png`
);
