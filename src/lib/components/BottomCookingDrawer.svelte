<script lang="ts">
	import { ShoppingCart } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import * as Drawer from '#lib/components/ui/drawer';
	import * as Card from '#lib/components/ui/card';
	import * as Button from '#lib/components/ui/button';
	import Mascot from '#lib/components/Mascot.svelte';
	import { getCustomCartProducts, getShoppingLists } from '#lib/shopping-list';

	let open = $state(true);
	let shoppingListCount = $state(0);

	onMount(() => {
		function refreshShoppingListCount() {
			shoppingListCount = getShoppingLists().reduce(
				(count, list) => count + list.missingIngredients.reduce(
					(ingredientCount, ingredient) => ingredientCount + Math.max(1, ingredient.products.length), 0
				), 0
			) + getCustomCartProducts().length;
		}

		refreshShoppingListCount();
		window.addEventListener('storage', refreshShoppingListCount);
		return () => window.removeEventListener('storage', refreshShoppingListCount);
	});
</script>

<Drawer.Root bind:open modal={false} dismissible={false} shouldScaleBackground={false}>
	<Drawer.Content
		class="mx-auto w-[calc(100%-1.25rem)] max-w-2xl border-border bg-card/90 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-2 text-card-foreground backdrop-blur-xl data-[vaul-drawer-direction=bottom]:rounded-t-xl sm:pb-[calc(3rem+env(safe-area-inset-bottom))]"
		style="bottom: max(0px, env(safe-area-inset-bottom)); box-shadow: 0 -14px 40px color-mix(in srgb, var(--brand-charcoal) 12%, transparent);"
	>
		<Drawer.Header class="drawer-heading relative p-0 pb-5 pt-16 text-center">
			<Button.Root
				href="/shopping-list"
				variant="outline"
			size="lg"
				class="absolute right-0 top-2 h-12 gap-2 px-5 text-base"
				aria-label={`Open shopping list, ${shoppingListCount} ${shoppingListCount === 1 ? 'item' : 'items'}`}
			>
				<ShoppingCart size={20} aria-hidden="true" />
				<span>Shopping list</span>
				<span class="inline-flex min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground" aria-hidden="true">{shoppingListCount}</span>
			</Button.Root>
			<Drawer.Title
				class="text-foreground"
				style="font-size: clamp(2.25rem, 7vw, 3.25rem); line-height: 1.05;"
			>
				What’s cooking?
			</Drawer.Title>
		</Drawer.Header>
		<div class="drawer-inner">
			<a href="/list/meal" class="category-link group" aria-label="Browse meal recipes">
				<Card.Root class="category-card border-border/70 bg-secondary/70 transition-transform duration-200 group-hover:-translate-y-1">
					<Card.Header class="category-header p-0">
						<Card.Title
							class="text-foreground"
							style="font-family: var(--font-sans); font-size: clamp(1.35rem, 4vw, 1.5rem); line-height: 1.1;"
						>
							Meal
						</Card.Title>
					</Card.Header>
					<div class="character">
						<Mascot animation="presentMeals" size={280} fps={12} decorative />
					</div>
				</Card.Root>
			</a>

			<a href="/list/drink" class="category-link group" aria-label="Browse drink recipes">
				<Card.Root class="category-card border-border/70 bg-secondary/70 transition-transform duration-200 group-hover:-translate-y-1">
					<Card.Header class="category-header p-0">
						<Card.Title
							class="text-foreground"
							style="font-family: var(--font-sans); font-size: clamp(1.35rem, 4vw, 1.5rem); line-height: 1.1;"
						>
							Drink
						</Card.Title>
					</Card.Header>
					<div class="character">
						<Mascot animation="presentDrinks" size={280} fps={12} decorative />
					</div>
				</Card.Root>
			</a>
		</div>
		<div class="drawer-actions">
			<div class="button-stage">
				<Button.Root href="/suggest" size="lg" class="h-16 w-full rounded-xl pl-16 text-xl">
					Get ideas
				</Button.Root>
				<div class="peek-layer" aria-hidden="true">
					<Mascot animation="buttonPeek" size={108} fps={10} decorative />
				</div>
			</div>
		</div>
	</Drawer.Content>
</Drawer.Root>

<style>
	.drawer-inner {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		width: min(100%, 42rem);
		margin-inline: auto;
		gap: clamp(0.65rem, 2vw, 1.25rem);
		padding-top: 0.75rem;
	}

	.category-link {
		display: block;
		min-width: 0;
		border-radius: 0.85rem;
		text-decoration: none;
	}

	.category-link:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 4px;
	}

	.drawer-actions {
		display: flex;
		justify-content: center;
		padding-top: 3.5rem;
	}

	.button-stage {
		position: relative;
		width: min(100%, 32rem);
	}

	.peek-layer {
		position: absolute !important;
		bottom: 0;
		left: 2rem;
		z-index: 2;
		pointer-events: none;
	}

	.peek-layer :global(.mealwise-mascot) {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 108px !important;
		height: 108px !important;
	}

	:global(.category-card) {
		display: flex;
		min-width: 0;
		min-height: 14.5rem;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		padding: 0.85rem 0.5rem 0;
		border-radius: 0.85rem;
	}

	.character {
		display: flex;
		width: 100%;
		height: 11rem;
		margin-top: auto;
		flex: none;
		overflow: hidden;
		align-items: flex-start;
		justify-content: center;
	}

	.character :global(.mealwise-mascot) {
		width: clamp(230px, 32vw, 280px) !important;
		height: clamp(230px, 32vw, 280px) !important;
	}

	:global(.category-header) { width: 100%; flex: none; text-align: center; }

	@media (max-width: 420px) {
		.drawer-actions { padding-top: 3rem; }
		:global(.category-card) { min-height: 11.5rem; }
		.character { height: 8rem; }
		.character :global(.mealwise-mascot) {
			width: clamp(180px, 50vw, 200px) !important;
			height: clamp(180px, 50vw, 200px) !important;
		}
	}
</style>
