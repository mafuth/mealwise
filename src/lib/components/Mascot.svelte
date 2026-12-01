<script lang="ts">
	type Sheet = {
		src: string;
		columns: number;
		rows: number;
		width?: number;
		height?: number;
	};

	const sheets = {
		idle: { src: '/spritesheets/mealwise-mascot-idle-sheet.png', columns: 3, rows: 4 },
		searching: { src: '/spritesheets/mealwise-mascot-searching-sheet.png', columns: 3, rows: 4 },
		wave: { src: '/spritesheets/mealwise-mascot-wave-sheet.png', columns: 3, rows: 4 },
		loading: { src: '/spritesheets/mealwise-mascot-loading-sheet.png', columns: 3, rows: 4 },
		checkingPrices: { src: '/spritesheets/mealwise-mascot-checking-prices-sheet.png', columns: 3, rows: 4 },
		waiting: { src: '/spritesheets/mealwise-mascot-waiting-sheet.png', columns: 3, rows: 4 },
		cooking: { src: '/spritesheets/mealwise-mascot-cooking-sheet.png', columns: 3, rows: 4 },
		looking: { src: '/spritesheets/mealwise-mascot-looking-sheet.png', columns: 4, rows: 3 },
		celebrating: { src: '/spritesheets/mealwise-mascot-celebrating-sheet.png', columns: 3, rows: 4 },
		empty: { src: '/spritesheets/mealwise-mascot-empty-sheet.png', columns: 3, rows: 4 },
		error: { src: '/spritesheets/mealwise-mascot-error-sheet.png', columns: 3, rows: 4 },
		shoppingList: { src: '/spritesheets/mealwise-mascot-shopping-list-sheet.png', columns: 3, rows: 4 },
		exploreMeals: { src: '/spritesheets/mealwise-mascot-explore-meals-sheet.png', columns: 3, rows: 4 },
		exploreDrinks: { src: '/spritesheets/mealwise-mascot-explore-drinks-sheet.png', columns: 3, rows: 4 },
		presentMeals: { src: '/spritesheets/mealwise-mascot-present-meals-sheet.png', columns: 3, rows: 4 },
		presentDrinks: { src: '/spritesheets/mealwise-mascot-present-drinks-sheet.png', columns: 3, rows: 4 },
		buttonPeek: { src: '/spritesheets/mealwise-mascot-button-peek-sheet.png', columns: 3, rows: 4 },
		startCooking: { src: '/spritesheets/mealwise-mascot-start-cooking-sheet.png', columns: 3, rows: 4 },
		mixingDrink: { src: '/spritesheets/mealwise-mascot-mixing-drink-sheet.png', columns: 3, rows: 4 },
		sadSigh: {
			src: '/spritesheets/mealwise-mascot-sad-sigh-sheet.png',
			columns: 3,
			rows: 4,
			width: 1055,
			height: 1491
		}
	} as const satisfies Record<string, Sheet>;

	const descriptions: Record<keyof typeof sheets, string> = {
		idle: 'idle',
		searching: 'searching for recipes',
		wave: 'waving hello',
		loading: 'loading',
		checkingPrices: 'checking prices',
		waiting: 'waiting',
		cooking: 'cooking',
		looking: 'looking around',
		celebrating: 'celebrating',
		empty: 'showing no results',
		error: 'showing an error',
		shoppingList: 'holding a shopping list',
		exploreMeals: 'presenting a meal',
		exploreDrinks: 'presenting a drink',
		presentMeals: 'presenting a meal',
		presentDrinks: 'presenting a drink',
		buttonPeek: 'peeking with a side-eye',
		startCooking: 'stirring while cooking',
		mixingDrink: 'holding a refreshing drink',
		sadSigh: 'letting out a gentle sad sigh'
	};

	export type MascotAnimation = keyof typeof sheets;

	interface Props {
		animation?: MascotAnimation;
		size?: number;
		fps?: number;
		paused?: boolean;
		playWhenReducedMotion?: boolean;
		alt?: string;
		decorative?: boolean;
		class?: string;
	}

	let {
		animation = 'idle',
		size = 192,
		fps = 12,
		paused = false,
		playWhenReducedMotion = false,
		alt,
		decorative = false,
		class: className = ''
	}: Props = $props();

	let sheet = $derived(sheets[animation]);
	let gridClass = $derived(
		animation === 'sadSigh'
			? 'grid-sad-sigh'
			: sheet.columns === 4
				? 'grid-four-columns'
				: 'grid-three-columns'
	);
	let frameAspectRatio = $derived(
		((sheet.width ?? 1086) / sheet.columns) / ((sheet.height ?? 1448) / sheet.rows)
	);
	let duration = $derived(`${12 / Math.max(1, fps)}s`);
</script>

{#key animation}
	<div
		class={`mealwise-mascot ${gridClass} ${playWhenReducedMotion ? 'motion-opt-in' : ''} ${className}`}
		role={decorative ? undefined : 'img'}
		aria-label={decorative ? undefined : alt ?? `Mealwise mascot ${descriptions[animation]}`}
		aria-hidden={decorative ? 'true' : undefined}
		data-animation={animation}
		style:width={`${size * frameAspectRatio}px`}
		style:height={`${size}px`}
		style:background-image={`url('${sheet.src}')`}
		style:background-size={`${sheet.columns * 100}% ${sheet.rows * 100}%`}
		style:animation-duration={duration}
		style:animation-play-state={paused ? 'paused' : 'running'}
	></div>
{/key}

<style>
	.mealwise-mascot {
		display: inline-block;
		flex: none;
		background-repeat: no-repeat;
		background-color: transparent;
	}

	.grid-three-columns {
		animation-name: sprite-three-columns;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	.grid-four-columns {
		animation-name: sprite-four-columns;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	.grid-sad-sigh {
		animation-name: sprite-sad-sigh;
		animation-timing-function: steps(1, end);
		animation-iteration-count: infinite;
	}

	@keyframes sprite-three-columns {
		0%, 8.332% { background-position: 0% 0%; }
		8.333%, 16.665% { background-position: 50% 0%; }
		16.666%, 24.999% { background-position: 100% 0%; }
		25%, 33.332% { background-position: 0% 33.333%; }
		33.333%, 41.665% { background-position: 50% 33.333%; }
		41.666%, 49.999% { background-position: 100% 33.333%; }
		50%, 58.332% { background-position: 0% 66.667%; }
		58.333%, 66.665% { background-position: 50% 66.667%; }
		66.666%, 74.999% { background-position: 100% 66.667%; }
		75%, 83.332% { background-position: 0% 100%; }
		83.333%, 91.665% { background-position: 50% 100%; }
		91.666%, 100% { background-position: 100% 100%; }
	}

	@keyframes sprite-four-columns {
		0%, 8.332% { background-position: 0% 0%; }
		8.333%, 16.665% { background-position: 33.333% 0%; }
		16.666%, 24.999% { background-position: 66.667% 0%; }
		25%, 33.332% { background-position: 100% 0%; }
		33.333%, 41.665% { background-position: 0% 50%; }
		41.666%, 49.999% { background-position: 33.333% 50%; }
		50%, 58.332% { background-position: 66.667% 50%; }
		58.333%, 66.665% { background-position: 100% 50%; }
		66.666%, 74.999% { background-position: 0% 100%; }
		75%, 83.332% { background-position: 33.333% 100%; }
		83.333%, 91.665% { background-position: 66.667% 100%; }
		91.666%, 100% { background-position: 100% 100%; }
	}

	@keyframes sprite-sad-sigh {
		0%, 8.332% { background-position: 0% 0%; transform: translateX(-2.99%); }
		8.333%, 16.665% { background-position: 50% 0%; transform: translateX(0.14%); }
		16.666%, 24.999% { background-position: 100% 0%; transform: translateX(2.7%); }
		25%, 33.332% { background-position: 0% 33.333%; transform: translateX(-2.99%); }
		33.333%, 41.665% { background-position: 50% 33.333%; transform: translateX(0.14%); }
		41.666%, 49.999% { background-position: 100% 33.333%; transform: translateX(2.7%); }
		50%, 58.332% { background-position: 0% 66.667%; transform: translateX(-3.13%); }
		58.333%, 66.665% { background-position: 50% 66.667%; transform: translateX(0.14%); }
		66.666%, 74.999% { background-position: 100% 66.667%; transform: translateX(2.7%); }
		75%, 83.332% { background-position: 0% 100%; transform: translateX(-3.13%); }
		83.333%, 91.665% { background-position: 50% 100%; transform: translateX(0%); }
		91.666%, 99.999% { background-position: 100% 100%; transform: translateX(2.7%); }
		100% { background-position: 0% 0%; transform: translateX(-2.99%); }
	}

	@media (prefers-reduced-motion: reduce) {
		.mealwise-mascot:not(.motion-opt-in) {
			animation-play-state: paused !important;
			background-position: 0% 0% !important;
		}

		.grid-sad-sigh:not(.motion-opt-in) {
			transform: translateX(-2.99%) !important;
		}
	}
</style>
