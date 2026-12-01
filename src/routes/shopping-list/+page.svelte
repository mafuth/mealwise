<script lang="ts">
	import { ArrowLeft, Plus, Search, ShoppingCart, Trash2 } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import * as Button from '#lib/components/ui/button';
	import * as Checkbox from '#lib/components/ui/checkbox';
	import * as Drawer from '#lib/components/ui/drawer';
	import CustomCartProductPicker from '#lib/components/CustomCartProductPicker.svelte';
	import Mascot from '#lib/components/Mascot.svelte';
	import ProductQuantityControl from '#lib/components/ProductQuantityControl.svelte';
	import { PRICE_STORES } from '#lib/prices/store-catalog';
	import type { IngredientStoreProduct } from '#lib/prices/types';
	import {
		addCustomCartProduct,
		addShoppingListProduct,
		getShoppingListProductId,
		getCustomCartProducts,
		getShoppingLists,
		removeCustomCartProduct,
		removeShoppingList,
		removeShoppingListProduct,
		updateCustomCartProductChecked,
		updateCustomCartProductQuantity,
		updateShoppingListIngredientChecked,
		updateShoppingListProductChecked,
		updateShoppingListProductQuantity,
		type ShoppingListEntry,
		type ShoppingListIngredient,
		type ShoppingListProduct
	} from '#lib/shopping-list';

	type CartLine = {
		key: string;
		kind: 'recipe' | 'custom';
		type?: ShoppingListEntry['type'];
		recipeId?: number;
		recipeTitle: string;
		recipeSlug?: string;
		ingredient: ShoppingListIngredient | null;
		product: ShoppingListProduct | null;
	};
	type ProductSearchRequest = { id: number; term: string };

	let shoppingLists = $state<ShoppingListEntry[]>([]);
	let customCartProducts = $state<ShoppingListProduct[]>([]);
	let customPickerOpen = $state(false);
	let desktopSearchRequest = $state<ProductSearchRequest | null>(null);
	let mobileSearchRequest = $state<ProductSearchRequest | null>(null);
	let searchRequestId = 0;
	let productSearchTarget = $state<CartLine | null>(null);
	const linkedTarget = $derived(productSearchTarget?.kind === 'recipe' && productSearchTarget.ingredient
		? { ingredient: productSearchTarget.ingredient.name, recipe: productSearchTarget.recipeTitle }
		: null);

	const cartItems = $derived.by(() =>
		[
			...shoppingLists.flatMap((list) =>
			list.missingIngredients.flatMap((ingredient) =>
				ingredient.products.length
					? ingredient.products.map((product) => ({
					key: `${list.type}:${list.recipe.id}:${ingredient.id}:${product.id}`,
					kind: 'recipe' as const,
					type: list.type,
					recipeId: list.recipe.id,
					recipeTitle: list.recipe.title,
					recipeSlug: list.recipe.slug,
					ingredient,
					product
					}))
					: [{
							key: `${list.type}:${list.recipe.id}:${ingredient.id}:ingredient`,
							kind: 'recipe' as const,
							type: list.type,
							recipeId: list.recipe.id,
							recipeTitle: list.recipe.title,
							recipeSlug: list.recipe.slug,
							ingredient,
							product: null
						}]
			)
			),
			...customCartProducts.map((product) => ({
				key: `custom:${product.id}`,
				kind: 'custom' as const,
				recipeTitle: 'Custom items',
				ingredient: null,
				product
			}))
		]
	);

	const pickerProducts = $derived.by(() => {
		const target = productSearchTarget;
		if (target?.kind !== 'recipe' || !target.type || target.recipeId === undefined || !target.ingredient) {
			return customCartProducts;
		}
		return shoppingLists
			.find((list) => list.type === target.type && list.recipe.id === target.recipeId)
			?.missingIngredients.find((ingredient) => ingredient.id === target.ingredient?.id)
			?.products ?? [];
	});
	const addedProductIds = $derived(pickerProducts.map((product) => product.id));
	const productQuantities = $derived(
		Object.fromEntries(pickerProducts.map((product) => [product.id, product.quantity]))
	);

	const storeGroups = $derived.by(() => {
		const stores: { storeName: string; items: CartLine[] }[] = [];
		for (const item of cartItems) {
			const storeName = item.product?.storeName ?? 'Store not specified';
			let store = stores.find((group) => group.storeName === storeName);
			if (!store) {
				store = { storeName, items: [] };
				stores.push(store);
			}
			store.items.push(item);
		}

		return stores
			.sort((a, b) => Number(a.storeName === 'Store not specified') - Number(b.storeName === 'Store not specified'))
			.map(({ storeName, items }) => {
			const recipes: {
				key: string;
				title: string;
				slug?: string;
				type?: ShoppingListEntry['type'];
				recipeId?: number;
				ingredientGroups: {
					key: string;
					ingredient: ShoppingListIngredient | null;
					items: CartLine[];
				}[];
			}[] = [];
			for (const item of items) {
				const key = item.kind === 'custom'
					? 'custom-items'
					: `${item.type}:${item.recipeId}`;
				let recipe = recipes.find((group) => group.key === key);
				if (!recipe) {
					recipe = {
						key,
						title: item.recipeTitle,
						...(item.kind === 'recipe'
							? { recipeId: item.recipeId, slug: item.recipeSlug, type: item.type }
							: {}),
						ingredientGroups: []
					};
					recipes.push(recipe);
				}
				const ingredientKey = item.ingredient
					? `ingredient:${item.ingredient.id}`
					: `item:${item.key}`;
				let ingredientGroup = recipe.ingredientGroups.find((group) => group.key === ingredientKey);
				if (!ingredientGroup) {
					ingredientGroup = {
						key: ingredientKey,
						ingredient: item.ingredient,
						items: []
					};
					recipe.ingredientGroups.push(ingredientGroup);
				}
				ingredientGroup.items.push(item);
			}

				return { storeName, recipes };
			});
	});

	const cartTotal = $derived(
		cartItems.reduce((sum, item) => sum + (item.product?.price ?? 0) * (item.product?.quantity ?? 1), 0)
	);

	onMount(() => {
		shoppingLists = getShoppingLists();
		customCartProducts = getCustomCartProducts();
		void hydrateLegacyProductDetails();
	});

	async function hydrateLegacyProductDetails() {
		const targets = getShoppingLists().flatMap((list) =>
			list.missingIngredients.flatMap((ingredient) =>
				ingredient.products
					.filter((product) => product.needsDetailsLookup && product.productLink)
					.map((product) => ({ list, ingredient, product }))
			)
		);
		const queue = [...targets];
		const worker = async () => {
			while (queue.length) {
				const target = queue.shift();
				if (target) await refreshLegacyProduct(target.list, target.ingredient, target.product);
			}
		};
		await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
	}

	async function refreshLegacyProduct(
		list: ShoppingListEntry,
		ingredient: ShoppingListIngredient,
		savedProduct: ShoppingListProduct
	) {
		const store = PRICE_STORES.find((candidate) => candidate.name === savedProduct.storeName);
		if (!store || !savedProduct.productLink) return;

		try {
			const response = await fetch(
				`/api/prices/stores/${store.id}?ingredient=${encodeURIComponent(ingredient.name)}`
			);
			if (!response.ok) return;
			const results: unknown = await response.json();
			if (!Array.isArray(results)) return;
			const product = (results as IngredientStoreProduct[]).find(
				(result) => result.productUrl === savedProduct.productLink
			);
			if (!product) return;

			const current = getShoppingLists()
				.find((entry) => entry.type === list.type && entry.recipe.id === list.recipe.id)
				?.missingIngredients.find((entry) => entry.id === ingredient.id)
				?.products.find((entry) => entry.id === savedProduct.id);
			if (!current?.needsDetailsLookup || current.productLink !== savedProduct.productLink) return;

			shoppingLists = addShoppingListProduct(list.type, list.recipe.id, ingredient.id, {
				id: savedProduct.id,
				storeProductId: product.storeProductId,
				productLink: product.productUrl,
				storeName: product.source,
				name: product.name,
				imageUrl: product.imageUrl,
				price: product.price,
				currency: product.currency,
				sellingUnit: product.sellingUnit
			});
		} catch {
			// Keep the saved cart product visible if a store cannot be reached.
		}
	}

	function formatPrice(price: number): string {
		return new Intl.NumberFormat('en-MV', { style: 'currency', currency: 'MVR' }).format(price);
	}

	function setItemChecked(item: CartLine, checked: boolean | 'indeterminate') {
		if (checked === 'indeterminate') return;
		if (item.kind === 'custom' && item.product) {
			customCartProducts = updateCustomCartProductChecked(item.product.id, checked);
			return;
		}
		if (!item.type || item.recipeId === undefined || !item.ingredient) return;
		if (!item.product) {
			shoppingLists = updateShoppingListIngredientChecked(
				item.type,
				item.recipeId,
				item.ingredient.id,
				checked
			);
			return;
		}
		shoppingLists = updateShoppingListProductChecked(
			item.type,
			item.recipeId,
			item.ingredient.id,
			item.product.id,
			checked
		);
	}

	function removeItem(item: CartLine) {
		if (!item.product) return;
		if (item.kind === 'custom') {
			customCartProducts = removeCustomCartProduct(item.product.id);
			return;
		}
		if (!item.type || item.recipeId === undefined || !item.ingredient) return;
		shoppingLists = removeShoppingListProduct(
			item.type,
			item.recipeId,
			item.ingredient.id,
			item.product.id
		);
	}

	function setItemQuantity(item: CartLine, quantity: number) {
		if (!item.product) return;
		if (quantity <= 0) {
			removeItem(item);
			return;
		}
		if (item.kind === 'custom') {
			customCartProducts = updateCustomCartProductQuantity(item.product.id, quantity);
			return;
		}
		if (!item.type || item.recipeId === undefined || !item.ingredient) return;
		shoppingLists = updateShoppingListProductQuantity(
			item.type,
			item.recipeId,
			item.ingredient.id,
			item.product.id,
			quantity
		);
	}

	function findProductForItem(item: CartLine) {
		const term = (item.ingredient?.name ?? item.product?.name ?? '').trim();
		if (!term) return;

		productSearchTarget = item;
		const request = { id: ++searchRequestId, term };
		if (window.matchMedia('(max-width: 1000px)').matches) {
			mobileSearchRequest = request;
			customPickerOpen = true;
			return;
		}

		desktopSearchRequest = request;
	}

	function findMoreProducts(items: CartLine[]) {
		const target = items.find((item) => item.product && item.product.price !== null)
			?? items.find((item) => item.product)
			?? items[0];
		if (target) findProductForItem(target);
	}

	function openCustomPicker() {
		productSearchTarget = null;
		customPickerOpen = true;
	}

	function clearProductSearchTarget() {
		productSearchTarget = null;
	}

	function setPickerProductQuantity(product: IngredientStoreProduct, quantity: number) {
		const productId = getShoppingListProductId({
			storeName: product.source,
			storeProductId: product.storeProductId,
			productLink: product.productUrl,
			name: product.name
		});

		const target = productSearchTarget;
		if (target?.kind === 'recipe' && target.type && target.recipeId !== undefined && target.ingredient) {
			shoppingLists = quantity <= 0
				? removeShoppingListProduct(target.type, target.recipeId, target.ingredient.id, productId)
				: updateShoppingListProductQuantity(target.type, target.recipeId, target.ingredient.id, productId, quantity);
			return;
		}
		customCartProducts = quantity <= 0
			? removeCustomCartProduct(productId)
			: updateCustomCartProductQuantity(productId, quantity);
	}

	function removeRecipe(type: ShoppingListEntry['type'], recipeId: number) {
		shoppingLists = removeShoppingList(type, recipeId);
	}

	function addCustomProduct(product: IngredientStoreProduct) {
		customCartProducts = addCustomCartProduct({
			storeProductId: product.storeProductId,
			productLink: product.productUrl,
			storeName: product.source,
			name: product.name,
			imageUrl: product.imageUrl,
			price: product.price,
			currency: product.currency,
			sellingUnit: product.sellingUnit
		});
	}

	function addFoundProduct(product: IngredientStoreProduct) {
		const target = productSearchTarget;
		const productInput = {
			storeProductId: product.storeProductId,
			productLink: product.productUrl,
			storeName: product.source,
			name: product.name,
			imageUrl: product.imageUrl,
			price: product.price,
			currency: product.currency,
			sellingUnit: product.sellingUnit
		};

		if (target?.kind === 'recipe' && target.type && target.recipeId !== undefined && target.ingredient) {
			if (target.product?.price === null) {
				shoppingLists = removeShoppingListProduct(
					target.type,
					target.recipeId,
					target.ingredient.id,
					target.product.id
				);
			}
			shoppingLists = addShoppingListProduct(
				target.type,
				target.recipeId,
				target.ingredient.id,
				productInput
			);
			return;
		}

		if (target?.kind === 'custom' && target.product?.price === null) {
			customCartProducts = removeCustomCartProduct(target.product.id);
			customCartProducts = addCustomCartProduct(productInput);
			productSearchTarget = null;
			return;
		}

		addCustomProduct(product);
	}

	function isCollected(item: CartLine): boolean {
		return item.product?.checked ?? item.ingredient?.checked ?? false;
	}

	function productName(item: CartLine): string {
		return item.product?.name ?? item.ingredient?.name ?? 'Cart item';
	}
</script>

<svelte:head>
	<title>Cart | Mealwise</title>
	<meta name="description" content="Your selected recipe products, grouped by store." />
</svelte:head>

<Drawer.Root bind:open={customPickerOpen} direction="bottom" shouldScaleBackground={false}>
	<main class="cart-page">
		<header class="cart-header">
			<Button.Root href="/" variant="ghost" class="back-link">
				<ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />
				<span>Back to home</span>
			</Button.Root>
		</header>

		<div class="cart-layout">
			<section class="cart-main-column" aria-label="Cart items">
				<div class="cart-toolbar">
					<p class="cart-total" aria-label="Total">
						<span>Total</span>
						<strong>{formatPrice(cartTotal)}</strong>
					</p>
					<Button.Root class="open-picker-button" onclick={openCustomPicker}>
						<Plus size={18} aria-hidden="true" />
						<span>Add products</span>
					</Button.Root>
				</div>

				{#if cartItems.length}
					<div class="store-list">
						{#each storeGroups as store (store.storeName)}
							<section class="store-group" aria-label={`Shopping list for ${store.storeName}`}>
								<header class="store-heading"><h2>{store.storeName}</h2></header>
								{#each store.recipes as recipe (`${store.storeName}:${recipe.key}`)}
									<section class="recipe-group" aria-label={`For ${recipe.title}`}>
										<div class="recipe-heading">
											<h3>
												{#if recipe.type && recipe.slug}
									<a class="recipe-link" href={`/make/${recipe.type}/${recipe.slug}`}>{recipe.title}</a>
												{:else}{recipe.title}{/if}
											</h3>
											{#if recipe.type && recipe.recipeId !== undefined}
												<Button.Root
													variant="ghost"
													class="remove-recipe-button"
													title={`Remove ${recipe.title} from cart`}
													aria-label={`Remove ${recipe.title} from cart`}
													onclick={() => removeRecipe(recipe.type!, recipe.recipeId!)}
												>
													<Trash2 size={16} aria-hidden="true" /><span>Remove</span>
												</Button.Root>
											{/if}
										</div>
										{#each recipe.ingredientGroups as ingredientGroup (ingredientGroup.key)}
											<section class="ingredient-product-group" aria-label={ingredientGroup.ingredient?.name ?? 'Custom item'}>
												{#if ingredientGroup.ingredient}
													<header class="ingredient-group-heading">
													<div class="ingredient-heading-copy">
														<h4>{ingredientGroup.ingredient.name}</h4>
														<p>Needed: {ingredientGroup.ingredient.measure || 'quantity not specified'}</p>
													</div>
													{#if ingredientGroup.items.some((item) => item.product)}
														<Button.Root
															variant="outline"
															size="sm"
															class="find-more-products-button"
															onclick={() => findMoreProducts(ingredientGroup.items)}
														>
															<Search size={14} aria-hidden="true" />
															Find more products
														</Button.Root>
													{/if}
													</header>
												{/if}
												<ul class="product-list">
													{#each ingredientGroup.items as item (item.key)}
												<li class={['product-row', { collected: isCollected(item), 'without-product': !item.product }]}>
													<Checkbox.Root
														class="product-checkbox"
														checked={isCollected(item)}
														onCheckedChange={(checked) => setItemChecked(item, checked)}
														aria-label={`Mark ${productName(item)} as collected`}
													/>
													{#if item.product?.imageUrl}
														<img class="product-photo" src={item.product.imageUrl} alt={productName(item)} loading="lazy" />
													{:else if item.product}
														<div class="product-photo-placeholder" aria-hidden="true"><ShoppingCart size={20} /></div>
													{/if}
													<div class="product-info">
														{#if !item.ingredient || item.product}
															<div class="product-name-row">
																{#if item.product?.productLink}
																	<a class="product-name" href={item.product.productLink} target="_blank" rel="noreferrer">
																	{productName(item)}
																	</a>
																{:else}<span class="product-name">{productName(item)}</span>{/if}
															</div>
														{/if}
														<div class="product-bottom-row">
															{#if item.product}
																<ProductQuantityControl
																	value={item.product.quantity}
																	label={productName(item)}
																	onChange={(quantity) => setItemQuantity(item, quantity)}
																/>
															{/if}
															{#if item.product && item.product.price !== null}
																<div class="product-total">
																	<strong>{formatPrice(item.product.price * item.product.quantity)}</strong>
																</div>
															{/if}
															{#if !item.product || (!item.ingredient && item.product.price === null)}
																<Button.Root
																	variant="outline"
																	size="sm"
																	class="find-product-button"
																	onclick={() => findProductForItem(item)}
																>
																	<Search size={14} aria-hidden="true" />
																	Find a product
																</Button.Root>
															{/if}
														</div>
													</div>
											</li>
											{/each}
										</ul>
										</section>
									{/each}
									</section>
								{/each}
							</section>
						{/each}
					</div>
				{:else}
					<section class="empty-cart" aria-label="Empty cart">
						<div class="empty-cart-mascot-window">
							<div class="empty-cart-mascot-breath motion-opt-in">
								<Mascot animation="sadSigh" size={300} fps={12} playWhenReducedMotion decorative />
							</div>
						</div>
					</section>
				{/if}
			</section>

			<aside class="desktop-picker" aria-label="Add products to list">
				<CustomCartProductPicker
					id="desktop-custom-cart-picker"
					{addedProductIds}
					{productQuantities}
					searchRequest={desktopSearchRequest}
					{linkedTarget}
					onAdd={addFoundProduct}
					onUnlink={clearProductSearchTarget}
					onQuantityChange={setPickerProductQuantity}
				/>
			</aside>
		</div>
	</main>

	<Drawer.Content class="custom-picker-drawer">
		<div class="custom-picker-drawer-inner">
			<div class="custom-picker-drawer-body">
				<CustomCartProductPicker
					id="mobile-custom-cart-picker"
					{addedProductIds}
					{productQuantities}
					searchRequest={mobileSearchRequest}
					{linkedTarget}
					onAdd={addFoundProduct}
					onUnlink={clearProductSearchTarget}
					onQuantityChange={setPickerProductQuantity}
				/>
			</div>
		</div>
	</Drawer.Content>
</Drawer.Root>

<style>
	.cart-page {
		min-height: 100svh;
		padding: max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) 3rem max(1rem, env(safe-area-inset-left));
		background: var(--background);
		color: var(--foreground);
	}

	@media (min-width: 761px) {
		.cart-page {
			padding-inline: clamp(2rem, 3vw, 3.25rem);
		}
	}

	.cart-header {
		padding-block: 0.65rem 1rem;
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

	.cart-layout {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: clamp(1.25rem, 3vw, 2.5rem);
		width: min(100%, 68rem);
		margin-inline: auto;
		padding-top: clamp(1.5rem, 4vw, 3rem);
	}

	.cart-main-column {
		min-width: 0;
	}

	.store-list,
	.store-group,
	.recipe-group,
	.ingredient-product-group,
	.product-list {
		min-width: 0;
	}

	.cart-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1.35rem;
	}

	:global(.open-picker-button) {
		display: none;
		flex: 0 0 auto;
		min-height: 2.75rem;
		gap: 0.45rem;
		padding-inline: 0.9rem;
	}

	.desktop-picker {
		position: sticky;
		top: 1rem;
		display: flex;
		min-width: 0;
		max-height: calc(100svh - 2rem);
		flex-direction: column;
		margin-top: 5rem;
		padding: 1rem;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: 0.9rem;
		background: var(--card);
		box-shadow: 0 0.75rem 2rem color-mix(in srgb, var(--foreground) 6%, transparent);
	}

	.desktop-picker :global(.picker) {
		min-height: 0;
	}

	.desktop-picker :global(.picker-results) {
		flex: 0 1 auto;
		max-height: calc(100svh - 13rem);
		overflow: auto;
		overscroll-behavior: contain;
		padding: 0.15rem;
	}

	:global(.desktop-picker:has(.product-grid)) {
		height: calc(100svh - 2rem);
	}

	:global(.desktop-picker:has(.product-grid) .picker) {
		height: 100%;
	}

	:global(.desktop-picker:has(.product-grid) .picker-results) {
		max-height: none;
		flex: 1;
	}

	h2,
	h3,
	p {
		margin: 0;
	}

	.cart-total {
		display: grid;
		justify-items: start;
		gap: 0.12rem;
		min-width: 0;
		margin: 0;
	}

	.cart-total span {
		font-size: 0.88rem;
		color: var(--muted-foreground);
	}

	.cart-total strong {
		font-family: var(--font-heading);
		font-size: 1.8rem;
		line-height: 1.2;
	}

	.store-list {
		display: grid;
		gap: 1.25rem;
	}

	.store-group {
		padding: 1.25rem 1.5rem;
		border: 1px solid var(--border);
		border-radius: 0.9rem;
		background: var(--card);
		box-shadow: 0 0.75rem 2rem color-mix(in srgb, var(--foreground) 6%, transparent);
	}

	.store-heading {
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--border);
	}

	.store-heading h2 {
		font-family: var(--font-subheading);
		font-size: 1.35rem;
		font-weight: 600;
	}

	.recipe-group {
		margin-top: 1rem;
		padding: 1rem;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--background);
	}

	.recipe-group + .recipe-group {
		margin-top: 0.75rem;
	}

	.recipe-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 0.75rem;
	}

	.recipe-group h3 {
		min-width: 0;
		font-family: var(--font-subheading);
		font-size: 1.04rem;
	}

	.recipe-link {
		color: inherit;
		text-decoration: none;
	}

	.recipe-link:hover {
		color: var(--primary);
		text-decoration: underline;
		text-underline-offset: 0.16em;
	}

	.ingredient-product-group {
		padding: 0.7rem;
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		background: var(--card);
	}

	.ingredient-product-group + .ingredient-product-group {
		margin-top: 0.65rem;
	}

	.ingredient-group-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin: 0 0 0.55rem;
	}

	.ingredient-heading-copy {
		display: grid;
		gap: 0.05rem;
		min-width: 0;
	}

	.ingredient-heading-copy h4 {
		min-width: 0;
		margin: 0;
		font-family: var(--font-subheading);
		font-size: 0.98rem;
		font-weight: 600;
	}

	.ingredient-heading-copy p {
		min-width: 0;
		overflow-wrap: anywhere;
		margin: 0;
		color: var(--muted-foreground);
		font-size: 0.82rem;
		text-align: left;
	}

	:global(.find-more-products-button) {
		min-height: 2.1rem;
		gap: 0.35rem;
		padding-inline: 0.55rem;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	:global(.remove-recipe-button) {
		flex: 0 0 auto;
		min-height: 2.25rem;
		gap: 0.35rem;
		padding-inline: 0.55rem;
		color: var(--muted-foreground);
		font-size: 0.82rem;
	}

	:global(.remove-recipe-button:hover) {
		color: var(--destructive);
	}

	.product-list {
		display: grid;
		gap: 0.55rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.product-row {
		display: grid;
		min-width: 0;
		grid-template-columns: auto 5rem minmax(0, 1fr);
		grid-template-areas: 'check photo info';
		align-items: center;
		column-gap: 1rem;
		min-height: 6.5rem;
		padding: 0.7rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--card);
		transition: opacity 160ms ease, background-color 160ms ease;
	}

	.product-row.without-product {
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas: 'check info';
		min-height: 3.5rem;
	}

	.product-row.without-product .product-info {
		min-height: 0;
	}

	.product-row.collected {
		opacity: 0.58;
	}

	.product-photo,
	.product-photo-placeholder {
		grid-area: photo;
		width: 5rem;
		height: 5rem;
		border-radius: 0.4rem;
	}

	.product-photo {
		display: block;
		object-fit: cover;
		background: var(--muted);
	}

	.product-photo-placeholder {
		display: grid;
		place-items: center;
		color: var(--muted-foreground);
		background: var(--muted);
	}

	.product-info {
		grid-area: info;
		display: flex;
		min-width: 0;
		min-height: 5rem;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.55rem;
	}

	.product-name-row {
		min-width: 0;
	}

	:global(.product-checkbox) {
		grid-area: check;
	}

	.product-bottom-row {
		display: flex;
		flex-wrap: wrap;
		min-width: 0;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		margin-top: auto;
	}

	.product-name {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		max-width: 100%;
		overflow-wrap: anywhere;
		color: var(--foreground);
		font-size: 1rem;
		font-weight: 650;
		text-decoration: none;
	}

	.product-name:hover {
		color: var(--primary);
		text-decoration: underline;
		text-underline-offset: 0.16em;
	}

	.product-row.collected .product-name {
		text-decoration: line-through;
	}

	.product-total {
		flex: 0 0 auto;
		margin-left: auto;
		text-align: right;
		font-size: 0.92rem;
	}

	.product-total strong {
		font-size: 1rem;
		white-space: nowrap;
	}

	:global(.find-product-button) {
		min-height: 2.2rem;
		gap: 0.35rem;
		padding-inline: 0.55rem;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	.empty-cart {
		position: relative;
		display: grid;
		align-content: end;
		justify-items: center;
		width: 100%;
		height: 14rem;
		min-height: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: var(--card);
		color: var(--muted-foreground);
	}

	.empty-cart-mascot-window {
		display: flex;
		align-items: flex-start;
		justify-content: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}

	.empty-cart-mascot-breath {
		display: flex;
		justify-content: center;
		animation: empty-cart-breath 2.8s ease-in-out infinite;
	}

	:global([data-slot='drawer-content'].custom-picker-drawer) {
		width: 100%;
		height: auto;
		max-height: 88dvh;
		border-color: var(--border);
		border-radius: 0.9rem 0.9rem 0 0;
		background: var(--card);
		color: var(--foreground);
		box-shadow: 0 -1rem 3rem color-mix(in srgb, var(--foreground) 14%, transparent);
	}

	.custom-picker-drawer-inner {
		display: flex;
		flex: 0 1 auto;
		flex-direction: column;
		padding-bottom: env(safe-area-inset-bottom);
	}

	:global([data-slot='drawer-content'].custom-picker-drawer:has(.product-grid)) {
		height: min(88dvh, 54rem);
	}

	:global([data-slot='drawer-content'].custom-picker-drawer:has(.product-grid)) .custom-picker-drawer-inner {
		min-height: 0;
		flex: 1;
	}

	.custom-picker-drawer-body {
		flex: 0 1 auto;
		overflow: visible;
		padding: 1rem;
	}

	.custom-picker-drawer-body :global(.picker) {
		height: auto;
	}

	.custom-picker-drawer-body :global(.picker-results) {
		flex: 0 1 auto;
		max-height: none;
		overflow: visible;
		overscroll-behavior: contain;
		padding: 0.15rem;
	}

	:global([data-slot='drawer-content'].custom-picker-drawer:has(.product-grid)) .custom-picker-drawer-body {
		min-height: 0;
		flex: 1;
		overflow: hidden;
	}

	:global(.custom-picker-drawer-body:has(.product-grid) .picker) {
		height: 100%;
	}

	:global(.custom-picker-drawer-body:has(.product-grid) .picker-results) {
		min-height: 0;
		flex: 1;
		overflow: auto;
	}

	@keyframes empty-cart-breath {
		0%, 100% { transform: translateY(0) scale(1); }
		50% { transform: translateY(3px) scale(1.01); }
	}

	@media (min-width: 761px) and (max-width: 1000px) {
		.cart-layout {
			grid-template-columns: minmax(0, 1fr);
		}

		.desktop-picker {
			display: none;
		}

		:global(.open-picker-button) {
			display: inline-flex;
		}
	}

	@media (max-width: 760px) {
		.cart-layout {
			grid-template-columns: minmax(0, 1fr);
			width: 100%;
			padding-top: 1.4rem;
		}

		.desktop-picker {
			display: none;
		}

		.cart-toolbar {
			flex-wrap: wrap;
			margin-bottom: 1rem;
		}

		:global(.open-picker-button) {
			display: inline-flex;
		}

		.store-group {
			padding: 1rem 0.6rem;
		}

		.recipe-group {
			padding: 0.65rem;
		}

		.ingredient-product-group {
			padding: 0.55rem;
		}

		.store-heading h2 { font-size: 1.15rem; }

		.product-row {
			grid-template-columns: auto 3.8rem minmax(0, 1fr);
			column-gap: 0.65rem;
			min-height: 5.5rem;
			padding: 0.6rem;
		}

		.product-photo,
		.product-photo-placeholder {
			width: 3.8rem;
			height: 3.8rem;
		}

		.product-info {
			min-height: 3.8rem;
			gap: 0.4rem;
		}

		.product-bottom-row {
			gap: 0.4rem;
		}

		:global(.open-picker-button) {
			max-width: 100%;
		}

		.empty-cart {
			min-height: 16rem;
		}

		.empty-cart-mascot-window {
			height: 13rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.empty-cart-mascot-breath:not(.motion-opt-in) {
			animation: none;
		}
	}
</style>
