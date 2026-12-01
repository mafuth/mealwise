<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import * as Button from '#lib/components/ui/button';
	import ProductQuantityControl from '#lib/components/ProductQuantityControl.svelte';
	import type { IngredientStoreProduct } from '#lib/prices/types';

	interface Props {
		product: IngredientStoreProduct;
		added?: boolean;
		quantity?: number;
		onAdd: (product: IngredientStoreProduct) => void;
		onQuantityChange?: (quantity: number) => void;
	}

	let { product, added = false, quantity = 1, onAdd, onQuantityChange }: Props = $props();
</script>

<article class="product-card">
	<div class="product-image-wrap">
		{#if product.imageUrl}
			<img class="product-photo" src={product.imageUrl} alt={product.name} loading="lazy" />
		{:else}
			<div class="product-image-placeholder" aria-hidden="true"></div>
		{/if}
	</div>

	<div class="product-card-copy">
		<p class="product-store">{product.source}</p>
		<h3>{product.name}</h3>
		{#if product.price !== null}
			<p class="product-price">
				{product.price.toFixed(2)} {product.currency}{product.sellingUnit ? ` / ${product.sellingUnit}` : ''}
			</p>
		{/if}
		<div class="product-card-actions">
			{#if added && onQuantityChange}
				<ProductQuantityControl value={quantity} label={product.name} onChange={onQuantityChange} />
			{:else}
				<Button.Root class="choose-product-button" disabled={added} onclick={() => onAdd(product)}>
					{added ? 'Added' : 'Add to list'}
				</Button.Root>
			{/if}
			<a href={product.productUrl} target="_blank" rel="noreferrer" aria-label={`View ${product.name} at ${product.source}`}>
				<ExternalLink size={16} aria-hidden="true" />
			</a>
		</div>
	</div>
</article>

<style>
	.product-card {
		display: flex;
		min-width: 0;
		height: 100%;
		flex-direction: column;
		padding: 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--card);
		transition: border-color 160ms ease, transform 180ms ease;
	}

	.product-card:hover,
	.product-card:focus-within {
		border-color: color-mix(in srgb, var(--border) 65%, var(--primary));
		transform: translateY(-2px);
	}

	.product-image-wrap {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
		min-height: 0;
		overflow: hidden;
		border-radius: 0.6rem;
		background: var(--background);
	}

	.product-photo {
		position: absolute;
		inset: 0.5rem;
		display: block;
		width: calc(100% - 1rem);
		height: calc(100% - 1rem);
		object-fit: contain;
		object-position: center;
	}

	.product-image-placeholder {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 2.75rem;
		height: 2.75rem;
		border: 2px solid color-mix(in srgb, var(--primary) 35%, transparent);
		border-radius: 50%;
		transform: translate(-50%, -50%);
	}

	.product-card-copy {
		display: flex;
		min-width: 0;
		flex: 1;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.25rem;
		padding: 0.55rem 0.1rem 0.1rem;
	}

	.product-store,
	.product-price {
		margin: 0;
	}

	.product-store {
		color: var(--muted-foreground);
		font-size: 0.78rem;
		font-weight: 600;
	}

	h3 {
		display: -webkit-box;
		overflow: hidden;
		width: 100%;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		margin: 0;
		color: var(--foreground);
		font-family: var(--font-subheading);
		font-size: 0.95rem;
		font-weight: 400;
		line-height: 1.2;
	}

	.product-price {
		color: var(--primary);
		font-size: 0.86rem;
		font-weight: 600;
	}

	.product-card-actions {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 0.4rem;
		margin-top: auto;
		padding-top: 0.5rem;
	}

	.product-card-actions :global(.choose-product-button) {
		min-width: 0;
		min-height: 2.65rem;
		flex: 1;
		padding-inline: 0.5rem;
		font-size: 0.9rem;
	}

	.product-card-actions a {
		display: grid;
		width: 2.65rem;
		height: 2.65rem;
		flex: 0 0 auto;
		place-items: center;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		color: var(--foreground);
	}

	.product-card-actions a:hover {
		border-color: var(--primary);
		background: var(--secondary);
	}
</style>
