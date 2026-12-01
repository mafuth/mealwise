<script lang="ts">
	import * as Card from '#lib/components/ui/card';
	import { getRecipeHref, type Recipe } from '#lib/recipe';

	type RecipeSummary = Pick<Recipe, 'id' | 'title' | 'category' | 'thumbnail'>;

	interface Props {
		recipe: RecipeSummary;
	}

	let { recipe }: Props = $props();
</script>

<article class="recipe-entry">
	<a class="recipe-link" href={getRecipeHref(recipe)} aria-label={`View ${recipe.title} recipe`}>
		<Card.Root class="recipe-card border-border/70 bg-card">
			<div class="recipe-photo-frame">
				{#if recipe.thumbnail}
					<img class="recipe-photo" src={recipe.thumbnail} alt="" loading="lazy" />
				{:else}
					<div class="recipe-photo recipe-photo-empty" aria-hidden="true">
						<span>{recipe.title.slice(0, 1)}</span>
					</div>
				{/if}
			</div>

			<Card.Content class="recipe-copy">
				<h2 class="recipe-title">{recipe.title}</h2>
			</Card.Content>
		</Card.Root>
	</a>
</article>

<style>
	.recipe-entry {
		min-width: 0;
		height: 100%;
	}

	.recipe-link {
		display: block;
		height: 100%;
		color: inherit;
		text-decoration: none;
	}

	.recipe-link:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 3px;
	}

	:global(.recipe-card) {
		gap: 0;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: transparent;
		box-shadow: none;
		transition: transform 180ms ease;
	}

	.recipe-link:hover :global(.recipe-card) {
		transform: translateY(-3px);
	}

	.recipe-photo-frame {
		position: relative;
		overflow: hidden;
		aspect-ratio: 1;
		border-radius: 0.65rem;
		background: var(--secondary);
	}

	.recipe-photo {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
	}

	.recipe-photo-empty {
		display: grid;
		place-items: center;
		color: var(--primary);
		font-family: var(--font-heading);
		font-size: clamp(3rem, 8vw, 5rem);
	}

	:global(.recipe-copy) {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: flex-start;
		padding: 0.45rem 0 0.5rem !important;
	}

	.recipe-title {
		display: -webkit-box;
		overflow: hidden;
		width: 100%;
		margin: 0;
		color: var(--card-foreground);
		font-family: var(--font-subheading);
		font-size: clamp(0.88rem, 1vw, 1.02rem);
		font-weight: 400;
		line-height: 1.16;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.recipe-card) {
			transition: none;
		}
	}
</style>
