<script lang="ts">
	import { onMount } from 'svelte';

	type BackgroundImage = { id: number; category: 'meal' | 'drink'; thumbnail: string };
	type ImageTile = { id: string; thumbnail: string };
	type Tile = { id: string; thumbnail: string; size: 'small' | 'wide' | 'tall' | 'large'; };
	const sizes: Tile['size'][] = ['large', 'small', 'wide', 'small', 'tall', 'small', 'wide', 'small', 'large', 'small', 'tall', 'small', 'wide', 'small', 'small', 'large', 'tall', 'small', 'wide', 'small', 'large', 'small', 'tall', 'wide'];
	const imagesPerCategory = 12;
	const tileCount = 48;
	let tiles = $state<Tile[]>([]);

	onMount(() => {
		let disposed = false;
		const loadRecipes = async () => {
			try {
				const response = await fetch('/data/home-background.json');
				if (!response.ok) return;

				const images = (await response.json()) as BackgroundImage[];
				if (disposed) return;

				const mealImages = shuffle(images.filter((image) => image.category === 'meal'))
					.slice(0, imagesPerCategory)
					.map(({ id, thumbnail }) => ({ id: `meal-${id}`, thumbnail }));
				const drinkImages = shuffle(images.filter((image) => image.category === 'drink'))
					.slice(0, imagesPerCategory)
					.map(({ id, thumbnail }) => ({ id: `drink-${id}`, thumbnail }));
				const pool = [...mealImages, ...drinkImages];
				tiles = Array.from({ length: tileCount }, (_, index) => ({
					...pool[index % pool.length],
					size: sizes[index % sizes.length]
				}));
			} catch (error) {
			console.error('Could not load the home background images.', error);
			}
		};

		void loadRecipes();
		return () => { disposed = true; };
	});

	function shuffle<T>(items: T[]): T[] {
		for (let index = items.length - 1; index > 0; index -= 1) {
			const other = Math.floor(Math.random() * (index + 1));
			[items[index], items[other]] = [items[other], items[index]];
		}
		return items;
	}
</script>

<div class="background" aria-hidden="true">
	{#if tiles.length}
		<div class="track">
			{#each [0, 1] as copy (copy)}
				<div class="mosaic">
					{#each tiles as tile, index (`${copy}-${index}-${tile.id}`)}
						<div class={`tile ${tile.size}`}>
							<img src={tile.thumbnail} alt="" loading="lazy" decoding="async" fetchpriority="low" />
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.background {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		pointer-events: none;
		isolation: isolate;
		background: color-mix(in srgb, var(--background) 72%, transparent);
	}

	.background::after {
		position: absolute;
		inset: 0;
		z-index: 1;
		content: '';
		background: color-mix(in srgb, var(--background) 56%, transparent);
		backdrop-filter: blur(5px);
		-webkit-backdrop-filter: blur(5px);
	}

	.track {
		position: absolute;
		top: 0;
		left: 50%;
		width: 150vw;
		min-width: 100%;
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		animation: upward 900s linear infinite;
	}

	.mosaic {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		grid-auto-rows: clamp(2.5rem, 4vw, 4.5rem);
		grid-auto-flow: dense;
		gap: 0.7rem;
		padding: 0.75rem;
		flex: none;
		transform: rotateX(3deg) rotateY(-1.5deg) scale(1.04);
		transform-origin: center center;
	}

	.tile {
		position: relative;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		border-radius: 0.55rem;
		background: var(--muted);
		box-shadow: 0 0.45rem 1rem color-mix(in srgb, var(--brand-charcoal) 16%, transparent),
			0 0.12rem 0.25rem color-mix(in srgb, var(--brand-charcoal) 12%, transparent);
	}

	.tile.small { grid-column: span 2; grid-row: span 2; }
	.tile.wide { grid-column: span 4; grid-row: span 2; }
	.tile.tall { grid-column: span 2; grid-row: span 4; }
	.tile.large { grid-column: span 4; grid-row: span 4; }

	.tile img {
		display: block;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform: scale(1.015);
	}

	@keyframes upward {
		to { transform: translate(-50%, -50%); }
	}

	@media (max-width: 700px) {
		.track { width: 150vw; }
		.background::after {
			backdrop-filter: blur(2px);
			-webkit-backdrop-filter: blur(2px);
		}
		.mosaic {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			grid-auto-rows: clamp(2.75rem, 12vw, 5rem);
			gap: 0.5rem;
			padding: 0.5rem;
			transform: none;
		}
		.tile.wide { grid-column: span 2; grid-row: span 2; }
		.tile.tall { grid-column: span 2; grid-row: span 3; }
		.tile.large { grid-column: span 2; grid-row: span 3; }
	}

	@media (prefers-reduced-motion: reduce) {
		.track { animation: none; }
	}
</style>
