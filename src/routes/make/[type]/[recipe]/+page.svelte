<script lang="ts">
	import { ArrowLeft, ChevronLeft, ChevronRight, Play } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import * as Button from '#lib/components/ui/button';
	import * as Card from '#lib/components/ui/card';
	import * as Checkbox from '#lib/components/ui/checkbox';
	import {
		getShoppingLists,
		saveShoppingList,
		SHOPPING_LIST_STORAGE_KEY,
		updateShoppingListRecipeIngredientChecked,
		type ShoppingListEntry
	} from '#lib/shopping-list';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let currentStepByRecipe = $state<Record<number, number>>({});
	let checkedIngredients = $state<Record<string, boolean>>({});
	let shoppingLists = $state<ShoppingListEntry[]>([]);
	let swipeStartX: number | null = null;

	const methodSteps = $derived(
		data.recipe.steps?.length
			? data.recipe.steps
			: data.recipe.instructions.trim()
				? [data.recipe.instructions.trim()]
				: []
	);
	const totalSteps = $derived(methodSteps.length + 1);
	const currentStep = $derived(currentStepByRecipe[data.recipe.id] ?? 0);
	const shoppingList = $derived(
		shoppingLists.find((entry) => entry.type === data.recipe.category && entry.recipe.id === data.recipe.id)
	);
	const missingIngredients = $derived(
		data.recipe.ingredients.filter((ingredient) => !isIngredientChecked(ingredient.id))
	);

	onMount(() => {
		shoppingLists = getShoppingLists();
		const handleStorage = (event: StorageEvent) => {
			if (event.key === null || event.key === SHOPPING_LIST_STORAGE_KEY) {
				shoppingLists = getShoppingLists();
			}
		};
		window.addEventListener('storage', handleStorage);
		return () => window.removeEventListener('storage', handleStorage);
	});

	function getShoppingIngredient(ingredientId: number) {
		return shoppingList?.missingIngredients.find((ingredient) => ingredient.id === ingredientId);
	}

	function isIngredientChecked(ingredientId: number): boolean {
		const savedIngredient = getShoppingIngredient(ingredientId);
		if (savedIngredient?.products.length) {
			return savedIngredient.products.every((product) => product.checked);
		}
		if (savedIngredient) return savedIngredient.checked ?? false;
		return (
			shoppingList?.readyIngredientIds?.includes(ingredientId) ??
			checkedIngredients[`${data.recipe.id}:${ingredientId}`] ??
			false
		);
	}

	function hasLinkedProducts(ingredientId: number): boolean {
		return (getShoppingIngredient(ingredientId)?.products.length ?? 0) > 0;
	}

	function setIngredientChecked(ingredientId: number, checked: boolean | 'indeterminate') {
		if (checked === 'indeterminate' || hasLinkedProducts(ingredientId)) return;

		const key = `${data.recipe.id}:${ingredientId}`;
		checkedIngredients[key] = checked;
		if (shoppingList) {
			shoppingLists = updateShoppingListRecipeIngredientChecked(
				data.recipe.category,
				data.recipe.id,
				ingredientId,
				checked
			);
		}
	}

	async function findMissingIngredients() {
		if (!missingIngredients.length) return;

		const recipeSlug = page.params.recipe;
		const previousIngredients = new Map(
			(shoppingList?.missingIngredients ?? []).map((ingredient) => [ingredient.id, ingredient])
		);
		const payload: ShoppingListEntry = {
			type: data.recipe.category,
			recipe: {
				id: data.recipe.id,
				title: data.recipe.title,
				slug: recipeSlug
			},
			missingIngredients: missingIngredients.map(({ id, name, measure }) => {
				const previous = previousIngredients.get(id);
				return previous
					? { ...previous, name, measure }
					: { id, name, measure, products: [], skipped: false, checked: false };
			}),
			readyIngredientIds: data.recipe.ingredients
				.filter((ingredient) => isIngredientChecked(ingredient.id))
				.map((ingredient) => ingredient.id)
		};

		shoppingLists = saveShoppingList(payload);
		await goto('/shopping-list');
	}

	function goToStep(step: number) {
		currentStepByRecipe[data.recipe.id] = Math.max(0, Math.min(totalSteps - 1, step));
	}

	function handlePointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse') return;
		if (event.target instanceof Element && event.target.closest('button, a, input')) return;
		swipeStartX = event.clientX;
		if (event.currentTarget instanceof HTMLElement) {
			event.currentTarget.setPointerCapture(event.pointerId);
		}
	}

	function handlePointerUp(event: PointerEvent) {
		if (swipeStartX === null) return;
		const distance = event.clientX - swipeStartX;
		swipeStartX = null;
		if (Math.abs(distance) < 48) return;
		goToStep(currentStep + (distance < 0 ? 1 : -1));
	}

	function handleCardKeydown(event: KeyboardEvent) {
		if (event.target !== event.currentTarget) return;
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			goToStep(currentStep + 1);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			goToStep(currentStep - 1);
		}
	}
</script>

<svelte:head>
	<title>Make {data.recipe.title} | Mealwise</title>
	<meta name="description" content={`Cook ${data.recipe.title} one step at a time.`} />
</svelte:head>

<main class="make-page">
	<div class="make-shell">
		<header class="make-header">
			<Button.Root href={data.recipeHref} variant="ghost" class="back-link">
				<ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />
				<span>Back to recipe</span>
			</Button.Root>
			<div class="make-header-end">
				<p class="recipe-name">{data.recipe.title}</p>
				{#if data.recipe.tutorial_video}
					<Button.Root
						href={data.recipe.tutorial_video}
						target="_blank"
						rel="noopener noreferrer"
						variant="outline"
						class="tutorial-video-button"
					>
						<Play size={18} aria-hidden="true" />
						<span>Watch tutorial</span>
					</Button.Root>
				{/if}
			</div>
		</header>

		<section class="cooking-flow" aria-label="Step-by-step cooking guide">
			<p class="swipe-hint">Swipe left or right to move between steps</p>
			<div class="step-stage">
				<Button.Root
					variant="outline"
					size="icon-lg"
					class="step-arrow"
					aria-label="Previous step"
					disabled={currentStep === 0}
					onclick={() => goToStep(currentStep - 1)}
				>
					<ChevronLeft size={23} aria-hidden="true" />
				</Button.Root>

				<Card.Root
					class="step-card"
					role="group"
					aria-roledescription="slide"
					aria-label={`Step ${currentStep + 1} of ${totalSteps}`}
					tabindex="0"
					onkeydown={handleCardKeydown}
					onpointerdown={handlePointerDown}
					onpointerup={handlePointerUp}
					onpointercancel={() => (swipeStartX = null)}
				>
					<Card.Header class="step-card-header">
						<div class="card-step-meta">
							<p class="card-step-count">{currentStep + 1} / {totalSteps}</p>
						</div>
						{#if currentStep === 0}<p class="step-kicker">Before you begin</p>{/if}
					</Card.Header>

					<Card.Content class="step-card-content">
						{#if currentStep === 0}
							{#if data.recipe.ingredients.length}
								<div id="ingredient-checklist">
									<ul class="ingredient-checklist" aria-label="Recipe ingredients">
										{#each data.recipe.ingredients as ingredient (ingredient.id)}
												<li
													class={[
														'ingredient-row',
										{ 'ingredient-ready': isIngredientChecked(ingredient.id) }
													]}
												>
													<Checkbox.Root
														class="ingredient-card-checkbox"
														id={`ingredient-${ingredient.id}`}
										checked={isIngredientChecked(ingredient.id)}
										disabled={hasLinkedProducts(ingredient.id)}
										onCheckedChange={(checked) => setIngredientChecked(ingredient.id, checked)}
														aria-labelledby={`ingredient-label-${ingredient.id}`}
													/>
													<span class="ingredient-indicator" aria-hidden="true"></span>
													<div class="ingredient-copy">
														<p id={`ingredient-label-${ingredient.id}`} class="ingredient-name">{ingredient.name}</p>
														{#if ingredient.measure}<p class="ingredient-measure">{ingredient.measure}</p>{/if}
													</div>
												</li>
										{/each}
									</ul>
								</div>
								<Button.Root
									variant="default"
									size="sm"
									class="missing-ingredients-toggle"
									disabled={!missingIngredients.length}
									onclick={findMissingIngredients}
								>
									Find {missingIngredients.length} missing ingredient{missingIngredients.length === 1 ? '' : 's'}
								</Button.Root>
							{:else}
								<p class="empty-ingredients">No ingredient list is available for this recipe.</p>
							{/if}
						{:else}
							<div class="instruction-step">
								<p class="instruction-text">{methodSteps[currentStep - 1]}</p>
							</div>
						{/if}
					</Card.Content>
				</Card.Root>

				<Button.Root
					variant="outline"
					size="icon-lg"
					class="step-arrow"
					aria-label={currentStep === totalSteps - 1 ? 'No more steps' : 'Next step'}
					disabled={currentStep === totalSteps - 1}
					onclick={() => goToStep(currentStep + 1)}
				>
					<ChevronRight size={23} aria-hidden="true" />
				</Button.Root>
			</div>
		</section>
	</div>
</main>

<style>
	.make-page {
		min-height: 100svh;
		background: var(--background);
		color: var(--foreground);
	}

	.make-shell {
		width: min(100% - 2rem, 72rem);
		min-height: 100svh;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
	}

	.make-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1.25rem;
		padding-block: 1rem;
		border-bottom: 1px solid var(--border);
	}

	:global(.back-link) {
		width: fit-content;
		min-height: 2.75rem;
		gap: 0.5rem;
		padding-inline: 1rem;
		color: var(--foreground);
		font-size: 1rem;
	}

	.recipe-name {
		max-width: 62%;
		margin: 0;
		color: var(--muted-foreground);
		font-size: 1rem;
		text-align: right;
		text-wrap: balance;
	}

	.make-header-end {
		display: flex;
		min-width: 0;
		flex: 1;
		align-items: center;
		justify-content: flex-end;
		gap: 1rem;
	}

	:global(.tutorial-video-button) {
		min-height: 2.65rem;
		flex: 0 0 auto;
		gap: 0.45rem;
		white-space: nowrap;
	}

	.cooking-flow {
		width: 100%;
		margin-block: auto;
		padding-block: clamp(2rem, 7vh, 5rem);
	}

	.step-stage {
		display: grid;
		grid-template-columns: 3.5rem minmax(0, 1fr) 3.5rem;
		align-items: center;
		gap: clamp(0.75rem, 2vw, 1.5rem);
	}

	:global(.step-arrow) {
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: var(--card);
		color: var(--primary);
		box-shadow: 0 0.4rem 1.1rem color-mix(in srgb, var(--foreground) 9%, transparent);
	}

	:global(.step-arrow:disabled) {
		opacity: 0.35;
	}

	:global(.step-card) {
		width: min(100%, 52rem);
		min-height: 27rem;
		margin-inline: auto;
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--card);
		box-shadow: 0 1.1rem 2.8rem color-mix(in srgb, var(--foreground) 8%, transparent);
		touch-action: pan-y;
		user-select: none;
		outline: none;
	}

	:global(.step-card:focus-visible) {
		box-shadow: 0 0 0 3px var(--ring), 0 1.1rem 2.8rem color-mix(in srgb, var(--foreground) 8%, transparent);
	}

	:global(.step-card-header) {
		padding: clamp(1.4rem, 4vw, 2.5rem) clamp(1.4rem, 4vw, 3rem) 1rem;
	}

	.step-kicker {
		margin: 0 0 0.6rem;
		color: var(--primary);
		font-size: 0.9rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	:global(.step-card-content) {
		padding: 0 clamp(1.4rem, 4vw, 3rem) clamp(1.4rem, 4vw, 2.5rem);
	}

	.ingredient-checklist {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.65rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ingredient-row {
		position: relative;
		display: flex;
		min-height: 4.25rem;
		align-items: center;
		gap: 0.85rem;
		padding: 0.75rem 0.9rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--background);
		transition: background-color 160ms ease, border-color 160ms ease;
	}

	:global(.ingredient-card-checkbox) {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		opacity: 0;
		cursor: pointer;
	}

	:global(.ingredient-card-checkbox::after) {
		inset: 0;
	}

	.ingredient-row:focus-within {
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}

	.ingredient-indicator {
		display: grid;
		width: 1.25rem;
		height: 1.25rem;
		flex: 0 0 1.25rem;
		place-items: center;
		border: 1px solid var(--input);
		border-radius: 0.25rem;
		background: var(--background);
	}

	.ingredient-ready .ingredient-indicator {
		border-color: var(--primary);
		background: var(--primary);
	}

	.ingredient-ready .ingredient-indicator::after {
		width: 0.35rem;
		height: 0.6rem;
		border: solid var(--primary-foreground);
		border-width: 0 2px 2px 0;
		content: '';
		transform: rotate(45deg) translate(-1px, -1px);
	}

	.ingredient-row.ingredient-ready {
		border-color: color-mix(in srgb, var(--primary) 38%, var(--border));
		background: var(--secondary);
	}

	.ingredient-copy {
		min-width: 0;
	}

	.ingredient-name,
	.ingredient-measure {
		margin: 0;
		line-height: 1.3;
	}

	.ingredient-name {
		color: var(--foreground);
		font-size: 1rem;
	}

	.ingredient-ready .ingredient-name {
		text-decoration: line-through;
		text-decoration-color: color-mix(in srgb, var(--primary) 70%, transparent);
	}

	.ingredient-measure {
		margin-top: 0.15rem;
		color: var(--muted-foreground);
		font-size: 0.9rem;
	}

	.empty-ingredients {
		margin: 0;
		padding: 1rem 0;
		color: var(--muted-foreground);
	}

	.card-step-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}

	.card-step-count {
		margin: 0;
		padding: 0.3rem 0.7rem;
		border-radius: 999px;
		background: var(--secondary);
		color: var(--primary);
		font-size: 0.95rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	:global(.missing-ingredients-toggle) {
		width: fit-content;
		min-height: 2.5rem;
		margin-top: 1rem;
		padding: 0.55rem 0.9rem;
		border-radius: 0.65rem;
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: 0.95rem;
		text-align: center;
		white-space: normal;
	}

	:global(.missing-ingredients-toggle:hover:not(:disabled)) {
		background: color-mix(in srgb, var(--primary) 86%, var(--foreground));
	}

	.instruction-step {
		padding-block: 0 2rem;
	}

	.instruction-text {
		margin: 0;
		color: var(--foreground);
		font-size: clamp(1.15rem, 2.4vw, 1.6rem);
		line-height: 1.65;
		white-space: pre-line;
	}

	.swipe-hint {
		display: none;
		margin: 0;
		color: var(--muted-foreground);
		font-size: 0.85rem;
		text-align: center;
	}

	@media (max-width: 760px) {
		.make-shell {
			width: min(100% - 1.25rem, 42rem);
		}

		.make-header {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.35rem;
			padding-block: 1.15rem 0.8rem;
		}

		.make-header-end {
			width: 100%;
			flex: 0 0 auto;
		}

		.recipe-name {
			display: none;
		}

		.cooking-flow {
			margin-block: 0;
			padding-block: 1.25rem 2rem;
		}

		.step-stage {
			grid-template-columns: minmax(0, 1fr);
		}

		:global(.step-arrow) {
			display: none;
		}

		:global(.step-card) {
			min-height: min(72svh, 38rem);
			border-radius: 0.85rem;
		}

		:global(.step-card-header) {
			padding: 1.45rem 1.2rem 1rem;
		}

		:global(.step-card-content) {
			padding: 0 1.2rem 1.45rem;
		}

		.card-step-meta {
			align-items: stretch;
			flex-direction: column;
			gap: 0.8rem;
			margin-bottom: 1.25rem;
		}

		.card-step-count {
			align-self: flex-start;
			padding: 0.4rem 0.8rem;
			font-size: 1rem;
		}

		:global(.missing-ingredients-toggle) {
			width: 100%;
			min-height: 3rem;
			font-size: 1rem;
		}

		.step-kicker {
			margin-bottom: 0.75rem;
			font-size: 1rem;
		}

		.swipe-hint {
			margin-bottom: 1.25rem;
			font-size: 0.95rem;
		}

		.ingredient-checklist {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.7rem;
		}

		.ingredient-row {
			min-height: 4.5rem;
			gap: 1rem;
			padding: 0.8rem 0.9rem;
		}

		.ingredient-indicator {
			width: 1.5rem;
			height: 1.5rem;
			flex-basis: 1.5rem;
		}

		.ingredient-name {
			font-size: 1.15rem;
		}

		.ingredient-measure {
			font-size: 1rem;
		}

		.instruction-step {
			padding-bottom: 1.25rem;
		}

		.instruction-text {
			font-size: 1.2rem;
		}

		.swipe-hint {
			display: block;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ingredient-row {
			transition: none;
		}
	}
</style>
