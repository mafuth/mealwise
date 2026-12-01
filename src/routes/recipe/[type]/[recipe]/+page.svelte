<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import Mascot from '#lib/components/Mascot.svelte';
	import * as Button from '#lib/components/ui/button';
	import { getMakeHref } from '#lib/recipe';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.recipe.title} | Mealwise</title>
	<meta name="description" content={`${data.recipe.title} recipe on Mealwise.`} />
</svelte:head>

{#snippet startCookingButton()}
	<div class="start-cooking-stage">
		<Button.Root
			href={getMakeHref(data.recipe)}
			size="lg"
			class="start-cooking-button h-16 w-full rounded-xl pl-16 text-xl"
		>
			{data.recipe.category === 'drink' ? 'Start mixing' : 'Start cooking'}
		</Button.Root>
		<div class="start-cooking-mascot-layer" aria-hidden="true">
			<Mascot
				animation={data.recipe.category === 'drink' ? 'mixingDrink' : 'startCooking'}
				size={108}
				fps={10}
				decorative
			/>
		</div>
	</div>
{/snippet}

<main class="recipe-detail-page">
	<div class="detail-shell">
		<header class="detail-toolbar">
			<Button.Root href={`/list/${data.recipe.category}`} variant="ghost" class="back-link">
				<ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
				<span>Back to {data.recipe.category === 'meal' ? 'meals' : 'drinks'}</span>
			</Button.Root>
		</header>

		<article>
			<section class="recipe-hero" aria-labelledby="recipe-title">
				<div class="recipe-image-frame">
					{#if data.recipe.thumbnail}
						<img src={data.recipe.thumbnail} alt={data.recipe.title} />
					{:else}
						<div class="recipe-image-empty" aria-hidden="true">
							<span>{data.recipe.title.slice(0, 1)}</span>
						</div>
					{/if}
					<div class="mobile-image-toolbar">
						<Button.Root
							href={`/list/${data.recipe.category}`}
							variant="outline"
							size="icon"
							class="photo-icon-button"
							aria-label={`Back to ${data.recipe.category === 'meal' ? 'meals' : 'drinks'}`}
						>
							<ArrowLeft size={19} strokeWidth={2} aria-hidden="true" />
						</Button.Root>
					</div>
				</div>

				<div class="recipe-intro">
					<h1 id="recipe-title">{data.recipe.title}</h1>
					<div class="desktop-start-cooking">{@render startCookingButton()}</div>
				</div>
			</section>

			<div class="mobile-recipe-sections">
				<section class="mobile-content-section" aria-labelledby="mobile-ingredients-title">
					<h2 id="mobile-ingredients-title">Ingredients</h2>
					<ul class="ingredient-list">
						{#each data.recipe.ingredients as ingredient (ingredient.id)}
							<li>
								<span>{ingredient.name}</span>
								{#if ingredient.measure}<span class="ingredient-measure">{ingredient.measure}</span>{/if}
							</li>
						{/each}
					</ul>
				</section>

				<section class="mobile-content-section" aria-labelledby="mobile-method-title">
					<h2 id="mobile-method-title">How to Make It</h2>
					{#if data.recipe.steps?.length}
						<ol class="method-steps">
							{#each data.recipe.steps as step, index (index)}
								<li>
									<span class="method-step-number" aria-hidden="true">{index + 1}</span>
									<p>{step}</p>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="recipe-instructions">{data.recipe.instructions || 'No method instructions are available yet.'}</p>
					{/if}
				</section>
			</div>
			<div class="recipe-sections">
				<section class="ingredients-section" aria-labelledby="ingredients-title">
					<h2 id="ingredients-title">Ingredients</h2>
					<ul class="ingredient-list">
						{#each data.recipe.ingredients as ingredient (ingredient.id)}
							<li>
								<span>{ingredient.name}</span>
								{#if ingredient.measure}<span class="ingredient-measure">{ingredient.measure}</span>{/if}
							</li>
						{/each}
					</ul>
				</section>

				<section class="method-section" aria-labelledby="method-title">
					<h2 id="method-title">Method</h2>
					{#if data.recipe.steps?.length}
						<ol class="method-steps">
							{#each data.recipe.steps as step, index (index)}
								<li>
									<span class="method-step-number" aria-hidden="true">{index + 1}</span>
									<p>{step}</p>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="recipe-instructions">{data.recipe.instructions || 'No method instructions are available yet.'}</p>
					{/if}
				</section>
			</div>
		</article>
	</div>
	<div class="mobile-sticky-cooking">{@render startCookingButton()}</div>
</main>

<style>
	.recipe-detail-page {
		min-height: 100svh;
		background: var(--background);
		color: var(--foreground);
	}

	.mobile-image-toolbar,
	.mobile-recipe-sections,
	.mobile-sticky-cooking {
		display: none;
	}

	.detail-shell {
		width: min(100% - 2rem, 76rem);
		margin-inline: auto;
		padding-block: 1rem 4rem;
	}

	.detail-toolbar {
		padding-block: 0 0.5rem;
	}

	:global(.back-link) {
		width: fit-content;
		gap: 0.5rem;
		padding-inline: 0.8rem;
		color: var(--foreground);
	}

	.recipe-hero {
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) minmax(18rem, 0.95fr);
		align-items: center;
		gap: clamp(1.5rem, 4vw, 4rem);
		padding-block: 1rem 2.5rem;
	}

	.recipe-image-frame {
		position: relative;
		overflow: hidden;
		aspect-ratio: 1.2;
		border-radius: 0.7rem;
		background: var(--secondary);
	}

	.recipe-image-frame img {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
	}

	.recipe-image-empty {
		display: grid;
		width: 100%;
		height: 100%;
		place-items: center;
		color: var(--primary);
		font-family: var(--font-heading);
		font-size: clamp(5rem, 12vw, 9rem);
	}

	.recipe-intro {
		min-width: 0;
	}

	.start-cooking-stage {
		position: relative;
		width: min(100%, 32rem);
		margin-top: 3rem;
	}

	:global(.start-cooking-button) {
		position: relative;
		overflow: visible;
	}

	.start-cooking-mascot-layer {
		position: absolute;
		inset-block-end: 0;
		inset-inline-start: 1rem;
		z-index: 2;
		pointer-events: none;
	}

	.start-cooking-mascot-layer :global(.mealwise-mascot) {
		position: absolute;
		inset-block-end: 0;
		inset-inline-start: 0;
		width: 108px !important;
		height: 108px !important;
	}


	h1 {
		margin: 0;
		color: var(--foreground);
		font-family: var(--font-heading);
		font-size: clamp(2.2rem, 5vw, 4.25rem);
		font-weight: 400;
		line-height: 1.08;
		text-wrap: balance;
	}



	.recipe-sections {
		display: grid;
		grid-template-columns: minmax(15rem, 0.7fr) minmax(0, 1.3fr);
		gap: clamp(1rem, 2.5vw, 2rem);
		align-items: start;
	}

	.recipe-sections section {
		min-width: 0;
		padding: 1.25rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--card);
	}

	h2 {
		margin: 0 0 0.9rem;
		color: var(--foreground);
		font-family: var(--font-subheading);
		font-size: 1.6rem;
		font-weight: 400;
	}

	.ingredient-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ingredient-list li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.55rem;
		border-bottom: 1px solid var(--border);
		font-size: 1rem;
	}

	.ingredient-list li:last-child { border-bottom: 0; }
	.ingredient-measure { color: var(--muted-foreground); text-align: right; }

	.recipe-instructions {
		margin: 0;
		color: var(--foreground);
		font-size: 1rem;
		line-height: 1.65;
		white-space: pre-line;
	}

	.method-steps {
		display: grid;
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.method-steps li {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr);
		align-items: start;
		gap: 0.8rem;
	}

	.method-step-number {
		display: grid;
		width: 2rem;
		aspect-ratio: 1;
		place-items: center;
		border-radius: 50%;
		background: var(--secondary);
		color: var(--primary);
		font-weight: 700;
	}

	.method-steps p {
		margin: 0;
		font-size: 1rem;
		line-height: 1.65;
	}

	@media (max-width: 700px) {
		.detail-shell {
			width: 100%;
			padding: 0 0 10rem;
		}

		.detail-toolbar { display: none; }

		.recipe-hero {
			display: block;
			gap: 0;
			padding: 0;
		}

		.recipe-image-frame {
			width: 100%;
			height: clamp(18rem, 82vw, 25rem);
			aspect-ratio: auto;
			border-radius: 0 0 0.7rem 0.7rem;
		}

		.mobile-image-toolbar {
			position: absolute;
			inset-block-start: max(1rem, env(safe-area-inset-top));
			inset-inline: 1rem;
			z-index: 2;
			display: flex;
			align-items: center;
			justify-content: flex-start;
		}

		:global(.photo-icon-button) {
			width: 2.75rem;
			height: 2.75rem;
			padding: 0;
			border-color: #fff;
			border-radius: 50%;
			background: #fff;
			color: #000;
		}

		:global(.photo-icon-button:hover) {
			background: #fff;
			color: #000;
		}

		.recipe-intro {
			position: relative;
			z-index: 1;
			width: 100%;
			margin-top: -1.45rem;
			padding: 1.3rem 1.25rem 1.1rem;
			border-radius: 1.3rem 1.3rem 0 0;
			background: var(--background);
			box-shadow: none;
		}

		.desktop-start-cooking {
			display: none;
		}

		.recipe-intro h1 {
			margin-block: 0.35rem 0.75rem;
			font-size: clamp(1.7rem, 6.4vw, 2.3rem);
			line-height: 1.15;
			text-align: center;
		}

		.mobile-recipe-sections {
			display: block;
			padding-inline: 1.25rem;
			background: var(--background);
		}

		.recipe-sections { display: none; }

		.mobile-content-section {
			padding-block: 1.15rem 1.25rem;
			border-top: 1px solid var(--border);
		}

		.mobile-content-section h2 {
			margin: 0 0 0.9rem;
			font-family: var(--font-subheading);
			font-size: 1.3rem;
			font-weight: 400;
		}

		.mobile-content-section:last-child {
			padding-bottom: 1rem;
			border-bottom: 1px solid var(--border);
		}

		.mobile-sticky-cooking {
			position: fixed;
			inset-inline: 0;
			inset-block-end: 0;
			z-index: 20;
			display: block;
			padding: 3.25rem 1.25rem calc(1rem + env(safe-area-inset-bottom));
			background: var(--background);
			box-shadow: 0 -0.75rem 1.5rem color-mix(in srgb, var(--foreground) 12%, transparent);
		}

		.mobile-sticky-cooking .start-cooking-stage {
			width: min(100%, 32rem);
			margin: 0 auto;
		}

		.recipe-hero,
		.recipe-sections { grid-template-columns: minmax(0, 1fr); }
		.recipe-sections section { padding: 1rem; }
	}
</style>
