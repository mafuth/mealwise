<script lang="ts">
	import { Search } from '@lucide/svelte';
	import * as Button from '#lib/components/ui/button';
	import * as Input from '#lib/components/ui/input';
	import StoreProductCard from '#lib/components/StoreProductCard.svelte';
	import type { IngredientStoreProduct } from '#lib/prices/types';
	import { getShoppingListProductId } from '#lib/shopping-list';

	interface Props {
		addedProductIds: string[];
		productQuantities: Record<string, number>;
		searchRequest?: { id: number; term: string } | null;
		onAdd: (product: IngredientStoreProduct) => void;
		onQuantityChange: (product: IngredientStoreProduct, quantity: number) => void;
		linkedTarget?: { ingredient: string; recipe: string } | null;
		onUnlink?: () => void;
		id?: string;
	}

	let {
		addedProductIds,
		productQuantities,
		searchRequest = null,
		onAdd,
		onQuantityChange,
		linkedTarget = null,
		onUnlink,
		id = 'custom-cart-picker'
	}: Props = $props();
	const searchId = $derived(`${id}-search`);
	let query = $state('');
	let products = $state<IngredientStoreProduct[]>([]);
	let loading = $state(false);
	let searched = $state(false);
	let error = $state<string | null>(null);
	let requestId = 0;
	let lastSearchRequestId = 0;

	async function searchFor(searchQuery: string) {
		const searchTerm = searchQuery.trim();
		if (!searchTerm) {
			products = [];
			searched = false;
			error = 'Enter a product or ingredient to search.';
			return;
		}

		const currentRequest = ++requestId;
		loading = true;
		searched = false;
		error = null;
		products = [];

		try {
			const response = await fetch(`/api/prices/ingredients?ingredient=${encodeURIComponent(searchTerm)}`);
			const payload: unknown = await response.json();
			if (currentRequest !== requestId) return;
			if (!response.ok) {
				const message =
					typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
						? payload.error
						: 'Could not search connected stores. Try again.';
				throw new Error(message);
			}
			if (!Array.isArray(payload)) throw new Error('Could not read store results. Try again.');
			products = (payload as IngredientStoreProduct[])
				.filter((product) => product.availability !== 'out_of_stock')
				.sort((a, b) => {
					if (a.price === null && b.price !== null) return 1;
					if (a.price !== null && b.price === null) return -1;
					return (a.price ?? 0) - (b.price ?? 0) || a.name.localeCompare(b.name);
				});
			searched = true;
		} catch (cause) {
			if (currentRequest !== requestId) return;
			error = cause instanceof Error ? cause.message : 'Could not search connected stores.';
		} finally {
			if (currentRequest === requestId) loading = false;
		}
	}

	function search(event: SubmitEvent) {
		event.preventDefault();
		void searchFor(query);
	}

	$effect(() => {
		const request = searchRequest;
		if (!request || request.id === lastSearchRequestId) return;

		lastSearchRequestId = request.id;
		query = request.term;
		void searchFor(request.term);
	});

	function productKey(product: IngredientStoreProduct): string {
		return getShoppingListProductId({
			storeName: product.source,
			storeProductId: product.storeProductId,
			productLink: product.productUrl,
			name: product.name
		});
	}
</script>


<section class="picker" aria-label="Search products to add to your list">
	{#if linkedTarget}
		<div class="linked-target">
			<p>Adding to <strong>{linkedTarget.ingredient}</strong> · {linkedTarget.recipe}</p>
			<Button.Root variant="outline" size="sm" onclick={onUnlink} aria-label={`Unlink from ${linkedTarget.ingredient}`}>Unlink</Button.Root>
		</div>
	{/if}

	<form class="picker-search" onsubmit={search}>
		<label class="sr-only" for={searchId}>Search connected stores</label>
		<Input.Root id={searchId} type="search" bind:value={query} maxlength={120} placeholder="Search products or ingredients" />
		<Button.Root type="submit" disabled={loading} aria-label="Search products">
			<Search size={17} aria-hidden="true" />
			<span>Search</span>
		</Button.Root>
	</form>

	<div class="picker-results" aria-live="polite" aria-busy={loading}>
		{#if loading}
			<ul class="product-grid skeleton-grid" aria-label="Loading products" aria-busy="true">
				{#each Array(4) as _, index (index)}
					<li class="skeleton-card" aria-hidden="true">
						<div class="skeleton-block skeleton-image"></div>
						<div class="skeleton-copy">
							<div class="skeleton-block skeleton-store"></div>
							<div class="skeleton-block skeleton-name"></div>
							<div class="skeleton-block skeleton-price"></div>
						</div>
						<div class="skeleton-actions">
							<div class="skeleton-block skeleton-add"></div>
							<div class="skeleton-block skeleton-link"></div>
						</div>
					</li>
				{/each}
			</ul>
		{:else if error}
			<p class="result-message error" role="alert">{error}</p>
		{:else if products.length}
			<ul class="product-grid" aria-label={`Products matching ${query}`}>
				{#each products as product (`${product.source}:${product.storeProductId ?? product.productUrl}:${product.name}`)}
					<li>
						<StoreProductCard
							{product}
							added={addedProductIds.includes(productKey(product))}
							quantity={productQuantities[productKey(product)] ?? 1}
							onAdd={onAdd}
							onQuantityChange={(quantity) => onQuantityChange(product, quantity)}
						/>
					</li>
				{/each}
			</ul>
		{:else if searched}
			<p class="result-message">No products found for “{query}”.</p>
		{:else}
			<p class="result-message">Search for an ingredient or product to add it to your list.</p>
		{/if}
	</div>
</section>

<style>
	.picker {
		display: flex;
		min-height: 0;
		min-width: 0;
		flex-direction: column;
		gap: 1rem;
	}

	.linked-target {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.65rem 0.75rem;
		border-radius: 0.75rem;
		background: var(--secondary);
	}

	.linked-target p { margin: 0; min-width: 0; }
	.linked-target strong { color: var(--primary); }

	.picker-search {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.5rem;
	}

	.picker-search :global(input) {
		min-width: 0;
		min-height: 2.75rem;
		border-color: var(--border);
		background: var(--background);
	}

	.picker-search :global([data-slot='button']) {
		min-height: 2.75rem;
		gap: 0.4rem;
	}

	.picker-results {
		min-height: 0;
	}

	.product-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
		align-items: stretch;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.product-grid > li {
		min-width: 0;
	}

	.skeleton-grid {
		margin-top: 0.15rem;
	}

	.skeleton-card {
		display: flex;
		min-width: 0;
		height: 100%;
		flex-direction: column;
		padding: 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--card);
	}

	.skeleton-block {
		position: relative;
		overflow: hidden;
		border-radius: 0.45rem;
		background: color-mix(in srgb, var(--secondary) 72%, var(--border));
	}

	.skeleton-block::after {
		position: absolute;
		inset: 0;
		background: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--background) 78%, transparent) 50%, transparent 80%);
		content: '';
		transform: translateX(-100%);
		animation: skeleton-shimmer 1.35s ease-in-out infinite;
	}

	.skeleton-image {
		width: 100%;
		aspect-ratio: 1;
		border-radius: 0.6rem;
		background: color-mix(in srgb, var(--secondary) 62%, var(--background));
	}

	.skeleton-copy {
		display: grid;
		gap: 0.45rem;
		padding: 0.55rem 0.1rem 0.65rem;
	}

	.skeleton-store {
		width: 40%;
		height: 0.8rem;
	}

	.skeleton-name {
		width: 88%;
		height: 1rem;
	}

	.skeleton-price {
		width: 52%;
		height: 0.85rem;
	}

	.skeleton-actions {
		display: flex;
		gap: 0.4rem;
		margin-top: auto;
		padding-top: 0.4rem;
	}

	.skeleton-add {
		min-width: 0;
		height: 2.65rem;
		flex: 1;
		border-radius: var(--radius);
	}

	.skeleton-link {
		width: 2.65rem;
		height: 2.65rem;
		flex: 0 0 auto;
	}

	@keyframes skeleton-shimmer {
		100% { transform: translateX(100%); }
	}

	.result-message {
		margin: 0;
		padding: 0.9rem;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		color: var(--muted-foreground);
		font-size: 0.94rem;
	}

	.result-message.error {
		border-color: color-mix(in srgb, var(--destructive) 40%, var(--border));
		color: var(--destructive);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (max-width: 420px) {
		:global(.picker-search [data-slot='button'] span) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
		}

		.product-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.55rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.skeleton-block::after {
			animation: none;
		}
	}
</style>
