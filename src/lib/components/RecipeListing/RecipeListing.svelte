<script lang="ts">
	import { ArrowLeft, Search } from '@lucide/svelte';
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import * as Button from '#lib/components/ui/button';
	import * as Input from '#lib/components/ui/input';
	import RecipeCard from '#lib/components/RecipeCard.svelte';
	import { parseRecipeSearchTerms, type Recipe } from '#lib/recipe';

	type SearchableRecipe = Pick<Recipe, 'title' | 'country' | 'subcategory' | 'tags'>;

	function fieldScore(value: string | null, term: string, weight: number): number {
		if (!value) return 0;
		const words = value.split(/[^\p{L}\p{N}]+/u);
		if (value === term) return weight * 1.5;
		if (words.includes(term)) return weight;
		if (words.some((word) => word.startsWith(term))) return weight * .75;
		return value.includes(term) ? weight * .5 : 0;
	}

	function recipeSearchScore(recipe: SearchableRecipe, ingredients: string[], terms: string[]): number {
		const title = recipe.title.toLocaleLowerCase();
		const phrase = terms.join(' ');
		let score = title === phrase ? 500 : title.startsWith(phrase) ? 250 : title.includes(phrase) ? 120 : 0;
		for (const term of terms) {
			const fields = [
				fieldScore(title, term, 120),
				fieldScore(recipe.subcategory?.toLocaleLowerCase() ?? null, term, 65),
				fieldScore(recipe.country?.toLocaleLowerCase() ?? null, term, 55),
				fieldScore(recipe.tags?.toLocaleLowerCase() ?? null, term, 45),
				...ingredients.map((name) => fieldScore(name, term, 50))
			];
			const best = Math.max(...fields);
			if (!best) return -1;
			score += best + Math.min(25, (fields.filter((value) => value > 0).length - 1) * 5);
		}
		return score;
	}

	interface ListingData {
		category: 'meal' | 'drink';
		recipes: Array<Pick<Recipe, 'id' | 'title' | 'category' | 'subcategory' | 'country' | 'tags' | 'thumbnail'>>;
		ingredients: Array<{ recipe_id: number; name: string }>;
		categoryGroups: Array<{
			name: string;
			slug: string;
			count: number;
			image: Pick<Recipe, 'id' | 'title' | 'category' | 'thumbnail'>;
		}>;
		selectedSubcategory?: string;
	}
	let { data }: { data: ListingData } = $props();
	let query = $state('');
	const PAGE_SIZE = 48;
	let visibleRecipeCount = $state(PAGE_SIZE);
	let currentPath = $derived(page.url.pathname);
	$effect(() => {
		currentPath;
		visibleRecipeCount = PAGE_SIZE;
		visibleGroupCount = 36;
		query = '';
	});

	let heading = $derived(data.selectedSubcategory ?? (data.category === 'meal' ? 'Meals to make' : 'Drinks to mix'));
	let categoryName = $derived(data.category === 'meal' ? 'meal' : 'drink');
	let searchPrompts = $derived.by(() => {
		const recipeIds = new Set(data.recipes.map((recipe) => recipe.id));
		const ingredient = data.ingredients.find((item) => recipeIds.has(item.recipe_id))?.name;
		const country = data.recipes.find((recipe) => recipe.country)?.country;
		const subcategory = data.recipes.find((recipe) => recipe.subcategory)?.subcategory;

		return [
			ingredient && `Ingredient · ${ingredient}`,
			data.recipes[0]?.title && `Recipe · ${data.recipes[0].title}`,
			country && `Country · ${country}`,
			subcategory && `Subcategory · ${subcategory}`
		].filter((prompt): prompt is string => Boolean(prompt));
	});
	let searchTerms = $derived(parseRecipeSearchTerms(query));
	let ingredientsByRecipe = $derived.by(() => {
		const grouped = Object.create(null) as Record<number, string[]>;
		for (const ingredient of data.ingredients) {
			const names = grouped[ingredient.recipe_id] ?? [];
			names.push(ingredient.name.toLocaleLowerCase());
			grouped[ingredient.recipe_id] = names;
		}
		return grouped;
	});

	let filteredRecipes = $derived.by(() => {
		if (!searchTerms.length) return [];

		return data.recipes
			.map((recipe) => ({ recipe, score: recipeSearchScore(recipe, ingredientsByRecipe[recipe.id] ?? [], searchTerms) }))
			.filter(({ score }) => score >= 0)
			.sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title))
			.map(({ recipe }) => recipe);
	});
	let visibleGroupCount = $state(36);
	let visibleRecipes = $derived(filteredRecipes.slice(0, visibleRecipeCount));
	let visibleCategoryGroups = $derived(data.categoryGroups.slice(0, visibleGroupCount));
	let loadMoreTarget: HTMLDivElement | undefined = $state();
	let observer: IntersectionObserver | undefined;

	$effect(() => {
		if (!loadMoreTarget || typeof IntersectionObserver === 'undefined') return;
		observer = new IntersectionObserver((entries) => {
			if (!entries[0]?.isIntersecting) return;
			if (data.selectedSubcategory) visibleRecipeCount += PAGE_SIZE;
			else visibleGroupCount += 24;
		}, { rootMargin: '700px 0px' });
		observer.observe(loadMoreTarget);
		return () => observer?.disconnect();
	});

	onDestroy(() => observer?.disconnect());
</script>

<svelte:head>
	<title>{heading} | Mealwise</title>
	<meta name="description" content={`Browse and search ${data.category} recipes on Mealwise.`} />
</svelte:head>

<main class="recipe-list-page">
	<div class="list-shell">
		<header class="list-toolbar">
			<Button.Root href={data.selectedSubcategory ? `/list/${data.category}` : '/'} variant="ghost" class="home-link">
				<ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
				<span>{data.selectedSubcategory ? 'All categories' : 'Back'}</span>
			</Button.Root>

			<div class="search-area" role="search">
				<label class="sr-only" for="recipe-search">
					Search {categoryName} recipes by ingredient, recipe name, country, subcategory, or tag. Separate terms with commas to combine them.
				</label>
				<div class="search-field">
					<Search class="search-icon" size={19} strokeWidth={2} aria-hidden="true" />
					<Input.Root
						id="recipe-search"
						type="search"
						bind:value={query}
						placeholder=""
						class="search-input rounded-full border-border/80 bg-card shadow-sm"
						autocomplete="off"
					/>
					{#if !searchTerms.length && searchPrompts.length}
						<span
							class="search-prompt"
							aria-hidden="true"
			style={`--prompt-duration: ${searchPrompts.length * 2.6}s;`}
						>
							{#each searchPrompts as prompt, index (prompt)}
				<span class="search-prompt-item" style={`--prompt-delay: ${index * 2.6}s;`}>{prompt}</span>
							{/each}
						</span>
					{/if}
				</div>
			</div>
		</header>

		<h1 class="sr-only">{heading}</h1>
	</div>

	{#if searchTerms.length}
		<section class="recipe-results" aria-label={`${heading} search results`}>
			{#if filteredRecipes.length}
				<div class="recipe-grid">
					{#each visibleRecipes as recipe (recipe.id)}
						<RecipeCard {recipe} />
					{/each}
				</div>
			{:else}
				<div class="empty-results">
					<p>No recipes match “{query.trim()}”. Add or remove a term, or try an ingredient, recipe name, country, subcategory, or tag.</p>
				</div>
			{/if}
		</section>
	{:else}
		{#if data.selectedSubcategory}
			<section class="recipe-results" aria-label={`${heading} recipes`}>
				<div class="recipe-grid">
					{#each data.recipes.slice(0, visibleRecipeCount) as recipe (recipe.id)}
						<RecipeCard {recipe} />
					{/each}
				</div>
			</section>
		{:else}
			<section class="category-results" aria-label={`${heading} categories`}>
					{#each visibleCategoryGroups as group (group.slug)}
					<a class="category-card" href={`/list/${data.category}/${group.slug}`} aria-label={`View ${group.count} recipes in ${group.name}`}>
						<div class="category-image">
							{#if group.image.thumbnail}
								<img src={group.image.thumbnail} alt="" loading="lazy" />
							{:else}
								<div class="category-image-empty" aria-hidden="true">{group.name.slice(0, 1)}</div>
							{/if}
						</div>
						<div class="category-card-copy">
							<h2>{group.name}</h2>
							<span>{group.count} {group.count === 1 ? 'recipe' : 'recipes'}</span>
						</div>
					</a>
				{/each}
			</section>
		{/if}
	{/if}
</main>
	{#if (data.selectedSubcategory && data.recipes.length > visibleRecipeCount) || (!data.selectedSubcategory && data.categoryGroups.length > visibleGroupCount)}
		<div bind:this={loadMoreTarget} class="load-more-sentinel" aria-hidden="true"></div>
	{/if}

<style>
	.recipe-list-page {
		min-height: 100svh;
		background: var(--background);
		color: var(--foreground);
	}

	.list-shell {
		width: min(100% - 2rem, 80rem);
		margin-inline: auto;
	}

	.list-toolbar {
		position: sticky;
		top: 0;
		z-index: 10;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
		padding-block: 1.5rem 0.85rem;
		background: color-mix(in srgb, var(--background) 90%, transparent);
		backdrop-filter: blur(14px);
		-webkit-backdrop-filter: blur(14px);
	}

	:global(.home-link) {
		height: 2.5rem;
		width: fit-content;
		gap: 0.4rem;
		padding-inline: 0.85rem;
		border-radius: 0.75rem;
		color: var(--foreground);
		font-size: 1rem;
	}

	.search-area,
	.search-field {
		position: relative;
		width: 100%;
	}

	:global(.search-icon) {
		position: absolute;
		top: 50%;
		left: 0.9rem;
		z-index: 1;
		width: 1.25rem;
		height: 1.25rem;
		color: var(--muted-foreground);
		transform: translateY(-50%);
		pointer-events: none;
	}

	.search-prompt {
		position: absolute;
		top: 50%;
		left: 3rem;
		z-index: 2;
		display: block;
		width: calc(100% - 4.25rem);
		height: 1.2em;
		overflow: hidden;
		color: var(--muted-foreground);
		font-family: var(--font-sans);
		font-size: 1rem;
		line-height: 1.2;
		text-overflow: ellipsis;
		transform: translateY(-50%);
		white-space: nowrap;
		pointer-events: none;
	}

	.search-prompt-item {
		position: absolute;
		inset: 0;
		overflow: hidden;
		opacity: 0;
		text-overflow: ellipsis;
		animation: search-prompt-cycle var(--prompt-duration) ease-in-out infinite;
		animation-delay: var(--prompt-delay);
	}

	@keyframes search-prompt-cycle {
		0% { opacity: 0; translate: 0 0.25rem; }
		2%, 23% { opacity: 1; translate: 0 0; }
		25%, 100% { opacity: 0; translate: 0 -0.2rem; }
	}

	:global(.search-input) {
		height: 3rem;
		padding-left: 3rem;
		font-family: var(--font-sans);
		font-size: 1rem;
	}

	.recipe-results,
	.category-results {
		position: relative;
		z-index: 1;
		width: min(100% - 2rem, 80rem);
		margin: 0 auto;
		padding: 1.25rem 0 3rem;
	}
	.category-results { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(0.8rem, 1.5vw, 1.25rem); }
	.category-card { min-width: 0; color: inherit; text-decoration: none; }
	.category-card:focus-visible { outline: 3px solid var(--ring); outline-offset: 4px; border-radius: 0.8rem; }
	.category-image { overflow: hidden; aspect-ratio: 1.25; border-radius: 0.8rem; background: var(--secondary); }
	.category-image img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 180ms ease; }
	.category-card:hover .category-image img { transform: scale(1.035); }
	.category-image-empty { display: grid; width: 100%; height: 100%; place-items: center; color: var(--primary); font: 4rem var(--font-heading); }
	.category-card-copy { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; padding-top: 0.55rem; }
	.category-card-copy h2 { overflow: hidden; margin: 0; font: 400 clamp(1rem, 1.7vw, 1.35rem)/1.2 var(--font-subheading); text-overflow: ellipsis; }
	.category-card-copy span { flex: 0 0 auto; color: var(--muted-foreground); font-size: 0.88rem; }

	.recipe-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: clamp(0.6rem, 1.2vw, 1rem);
	}

	.empty-results {
		padding: 2.5rem 1.5rem;
		border: 1px solid var(--border);
		border-radius: 0.85rem;
		background: var(--card);
		color: var(--muted-foreground);
		text-align: center;
	}

	.empty-results p { margin: 0; }
	.load-more-sentinel { height: 1px; }

	@media (min-width: 640px) {
		.recipe-results, .category-results { width: min(100% - 4rem, 80rem); }
		.recipe-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
		.category-results { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	}

	@media (min-width: 1024px) {
		.recipe-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
		.category-results { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	}

	@media (max-width: 639px) {
		.list-shell {
			width: min(100% - 1.25rem, 80rem);
		}

		.recipe-results, .category-results { width: min(100% - 1.25rem, 80rem); }

		.list-toolbar {
			display: flex;
			flex-direction: column;
			align-items: stretch;
			gap: 1rem;
			padding-block: 1.25rem 0.85rem;
		}

		:global(.home-link) {
			height: 3rem;
			gap: 0.5rem;
			padding-inline: 1rem;
			font-size: 1.1rem;
		}

		:global(.search-input) {
			height: 4rem;
			padding-left: 3.5rem;
			font-size: 1.2rem;
		}

		:global(.search-icon) {
			left: 1rem;
			width: 1.5rem;
			height: 1.5rem;
		}

		.search-prompt {
			left: 3.5rem;
			width: calc(100% - 4.75rem);
			font-size: 1.2rem;
		}
		.category-card-copy { display: block; }

	}

	@media (prefers-reduced-motion: reduce) {
		.search-prompt-item { animation: none; }
		.search-prompt-item:first-child { opacity: 1; }
	}

</style>
