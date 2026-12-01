import type { RecipeCategory } from './recipe';

export interface ShoppingListProduct {
	id: string;
	storeProductId: string | null;
	productLink: string | null;
	storeName: string | null;
	name: string;
	imageUrl: string | null;
	price: number | null;
	currency: 'MVR';
	sellingUnit: string | null;
	quantity: number;
	checked: boolean;
	needsDetailsLookup: boolean;
}

export type ShoppingListProductInput = Omit<ShoppingListProduct, 'id' | 'checked' | 'needsDetailsLookup' | 'quantity'> & {
	id?: string;
	checked?: boolean;
	quantity?: number;
};

export interface ShoppingListIngredient {
	id: number;
	name: string;
	measure: string | null;
	products: ShoppingListProduct[];
	skipped: boolean;
	checked?: boolean;
}

export interface ShoppingListEntry {
	type: RecipeCategory;
	recipe: {
		id: number;
		title: string;
		slug: string;
	};
	missingIngredients: ShoppingListIngredient[];
	readyIngredientIds?: number[];
}

export const SHOPPING_LIST_STORAGE_KEY = 'mealwise-shopping-lists';
export const CUSTOM_CART_STORAGE_KEY = 'mealwise-custom-cart-products';

/** Stable product identity shared by recipe selections and standalone cart items. */
export function getShoppingListProductId(product: {
	storeName?: string | null;
	storeProductId?: string | null;
	productLink?: string | null;
	name: string;
}): string {
	return `${product.storeName ?? 'store'}:${product.storeProductId ?? product.productLink ?? product.name}:${product.name}`;
}

function normalizeProductQuantity(quantity: number | undefined): number {
	if (typeof quantity !== 'number' || !Number.isFinite(quantity)) return 1;
	return Math.min(99, Math.max(1, Math.floor(quantity)));
}

export function getCustomCartProducts(
	storage: Pick<Storage, 'getItem'> = window.localStorage
): ShoppingListProduct[] {
	try {
		const serialized = storage.getItem(CUSTOM_CART_STORAGE_KEY);
		if (!serialized) return [];
		const parsed: unknown = JSON.parse(serialized);
		return Array.isArray(parsed) && parsed.every((product) => isLegacyProduct(product, true))
			? parsed.map(normalizeProduct)
			: [];
	} catch {
		return [];
	}
}

export function addCustomCartProduct(
	product: ShoppingListProductInput,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListProduct[] {
	const products = getCustomCartProducts(storage);
	const id = product.id ?? getShoppingListProductId(product);
	const existing = products.find((saved) => saved.id === id);
	const next = {
		...product,
		id,
	quantity: existing?.quantity ?? normalizeProductQuantity(product.quantity),
		checked: existing?.checked ?? product.checked ?? false,
		needsDetailsLookup: false
	};
	const updated = existing
		? products.map((saved) => (saved.id === id ? next : saved))
		: [...products, next];
	storage.setItem(CUSTOM_CART_STORAGE_KEY, JSON.stringify(updated));
	return updated;
}

export function removeCustomCartProduct(
	productId: string,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListProduct[] {
	const updated = getCustomCartProducts(storage).filter((product) => product.id !== productId);
	storage.setItem(CUSTOM_CART_STORAGE_KEY, JSON.stringify(updated));
	return updated;
}

export function updateCustomCartProductChecked(
	productId: string,
	checked: boolean,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListProduct[] {
	const updated = getCustomCartProducts(storage).map((product) =>
		product.id === productId ? { ...product, checked } : product
	);
	storage.setItem(CUSTOM_CART_STORAGE_KEY, JSON.stringify(updated));
	return updated;
}

export function updateCustomCartProductQuantity(
	productId: string,
	quantity: number,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListProduct[] {
	const normalizedQuantity = normalizeProductQuantity(quantity);
	const updated = getCustomCartProducts(storage).map((product) =>
		product.id === productId ? { ...product, quantity: normalizedQuantity } : product
	);
	storage.setItem(CUSTOM_CART_STORAGE_KEY, JSON.stringify(updated));
	return updated;
}

export function getShoppingLists(
	storage: Pick<Storage, 'getItem'> = window.localStorage
): ShoppingListEntry[] {
	try {
		const serialized = storage.getItem(SHOPPING_LIST_STORAGE_KEY);
		if (!serialized) return [];

		const parsed: unknown = JSON.parse(serialized);
		return Array.isArray(parsed) && parsed.every(isShoppingListEntry)
			? parsed.map((entry) => ({
					...entry,
					missingIngredients: entry.missingIngredients.map(normalizeIngredient)
				}))
			: [];
	} catch {
		return [];
	}
}

/** Store one list per recipe while preserving shopping lists for other recipes. */
export function saveShoppingList(
	entry: ShoppingListEntry,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	const lists = getShoppingLists(storage).filter(
		(saved) => saved.type !== entry.type || saved.recipe.id !== entry.recipe.id
	);
	lists.push(entry);
	storage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(lists));
	return lists;
}

/** Remove one recipe's shopping list while preserving lists for other recipes. */
export function removeShoppingList(
	type: RecipeCategory,
	recipeId: number,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	const lists = getShoppingLists(storage).filter(
		(entry) => entry.type !== type || entry.recipe.id !== recipeId
	);
	storage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(lists));
	return lists;
}

/** Add a store product to an ingredient without replacing its other products. */
export function addShoppingListProduct(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	product: ShoppingListProductInput,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	const id = product.id ?? getShoppingListProductId(product);
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => {
			const existing = ingredient.products.find((saved) => saved.id === id);
			const nextProduct = {
				...product,
				id,
				quantity: existing?.quantity ?? normalizeProductQuantity(product.quantity),
				checked: existing?.checked ?? product.checked ?? false,
				needsDetailsLookup: false
			};
			return {
				...ingredient,
				products: existing
					? ingredient.products.map((saved) => (saved.id === id ? nextProduct : saved))
					: [...ingredient.products, nextProduct],
				skipped: false
			};
		},
		storage
	);
}

export function removeShoppingListProduct(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	productId: string,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => ({
			...ingredient,
			products: ingredient.products.filter((product) => product.id !== productId)
		}),
		storage
	);
}

export function updateShoppingListProductChecked(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	productId: string,
	checked: boolean,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => ({
			...ingredient,
			products: ingredient.products.map((product) =>
				product.id === productId ? { ...product, checked } : product
			)
		}),
		storage
	);
}

export function updateShoppingListProductQuantity(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	productId: string,
	quantity: number,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	const normalizedQuantity = normalizeProductQuantity(quantity);
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => ({
			...ingredient,
			products: ingredient.products.map((product) =>
				product.id === productId ? { ...product, quantity: normalizedQuantity } : product
			)
		}),
		storage
	);
}

/** Mark an ingredient as skipped when no suitable store product is available. */
export function updateShoppingListIngredientSkipped(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	skipped: boolean,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => ({ ...ingredient, skipped }),
		storage
	);
}

/** Mark an ingredient as collected when it has no linked store product. */
export function updateShoppingListIngredientChecked(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	checked: boolean,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	return updateIngredient(
		type,
		recipeId,
		ingredientId,
		(ingredient) => ({ ...ingredient, checked }),
		storage
	);
}

/** Update a make-page ingredient check while keeping linked product checks authoritative. */
export function updateShoppingListRecipeIngredientChecked(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	checked: boolean,
	storage: Pick<Storage, 'getItem' | 'setItem'> = window.localStorage
): ShoppingListEntry[] {
	const lists = getShoppingLists(storage).map((entry) => {
		if (entry.type !== type || entry.recipe.id !== recipeId) return entry;

		const savedIngredient = entry.missingIngredients.find((ingredient) => ingredient.id === ingredientId);
		if (savedIngredient?.products.length) return entry;
		if (savedIngredient) {
			return {
				...entry,
				missingIngredients: entry.missingIngredients.map((ingredient) =>
					ingredient.id === ingredientId ? { ...ingredient, checked } : ingredient
				)
			};
		}

		const readyIngredientIds = new Set(entry.readyIngredientIds ?? []);
		if (checked) readyIngredientIds.add(ingredientId);
		else readyIngredientIds.delete(ingredientId);
		return { ...entry, readyIngredientIds: [...readyIngredientIds] };
	});

	storage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(lists));
	return lists;
}

function updateIngredient(
	type: RecipeCategory,
	recipeId: number,
	ingredientId: number,
	update: (ingredient: ShoppingListIngredient) => ShoppingListIngredient,
	storage: Pick<Storage, 'getItem' | 'setItem'>
): ShoppingListEntry[] {
	const lists = getShoppingLists(storage).map((entry) =>
		entry.type === type && entry.recipe.id === recipeId
			? {
					...entry,
					missingIngredients: entry.missingIngredients.map((ingredient) =>
						ingredient.id === ingredientId ? update(ingredient) : ingredient
					)
				}
			: entry
	);
	storage.setItem(SHOPPING_LIST_STORAGE_KEY, JSON.stringify(lists));
	return lists;
}

function normalizeIngredient(ingredient: LegacyShoppingListIngredient): ShoppingListIngredient {
	const products = Array.isArray(ingredient.products)
		? ingredient.products.map(normalizeProduct)
		: ingredient.productLink
			? [
					normalizeProduct({
				id: getLegacyProductId(ingredient),
						storeProductId: null,
						productLink: ingredient.productLink,
						storeName: ingredient.storeName ?? null,
						name: ingredient.product?.name ?? ingredient.name,
						imageUrl: ingredient.product?.imageUrl ?? null,
						price: ingredient.product?.price ?? null,
						currency: ingredient.product?.currency ?? 'MVR',
						sellingUnit: ingredient.product?.sellingUnit ?? null,
						checked: ingredient.checked ?? false,
						needsDetailsLookup: !ingredient.product
					})
				]
			: [];

	return {
		id: ingredient.id,
		name: ingredient.name,
		measure: ingredient.measure,
		products,
		skipped: ingredient.skipped ?? false,
		checked: ingredient.checked ?? false
	};
}

function normalizeProduct(product: LegacyShoppingListProduct): ShoppingListProduct {
	const normalized = {
		id: product.id ?? getShoppingListProductId(product),
		storeProductId: product.storeProductId ?? null,
		productLink: product.productLink ?? null,
		storeName: product.storeName ?? null,
		name: product.name,
		imageUrl: product.imageUrl ?? null,
		price: typeof product.price === 'number' ? product.price : null,
		currency: 'MVR' as const,
		sellingUnit: product.sellingUnit ?? null,
		quantity: normalizeProductQuantity(product.quantity),
		checked: product.checked ?? false,
		needsDetailsLookup: product.needsDetailsLookup ?? false
	};
	return normalized;
}

function getLegacyProductId(ingredient: LegacyShoppingListIngredient): string {
	return `${ingredient.storeName ?? 'store'}:${ingredient.productLink ?? ingredient.name}:${ingredient.product?.name ?? ingredient.name}`;
}

interface LegacyShoppingListProduct {
	id?: string;
	storeProductId?: string | null;
	productLink?: string | null;
	storeName?: string | null;
	name: string;
	imageUrl?: string | null;
	price?: number | null;
	currency?: 'MVR';
	sellingUnit?: string | null;
	quantity?: number;
	checked?: boolean;
	needsDetailsLookup?: boolean;
}

interface LegacyShoppingListIngredient {
	id: number;
	name: string;
	measure: string | null;
	products?: LegacyShoppingListProduct[];
	productLink?: string | null;
	product?: Omit<
		ShoppingListProduct,
		'id' | 'storeProductId' | 'productLink' | 'storeName' | 'quantity' | 'checked' | 'needsDetailsLookup'
	> | null;
	storeName?: string | null;
	skipped?: boolean;
	checked?: boolean;
}

function isShoppingListEntry(value: unknown): value is ShoppingListEntry & { missingIngredients: LegacyShoppingListIngredient[] } {
	if (typeof value !== 'object' || value === null) return false;
	const entry = value as Partial<ShoppingListEntry>;
	if (entry.type !== 'meal' && entry.type !== 'drink') return false;
	if (typeof entry.recipe !== 'object' || entry.recipe === null) return false;
	if (
		typeof entry.recipe.id !== 'number' ||
		typeof entry.recipe.title !== 'string' ||
		typeof entry.recipe.slug !== 'string' ||
		!Array.isArray(entry.missingIngredients) ||
		(entry.readyIngredientIds !== undefined &&
			(!Array.isArray(entry.readyIngredientIds) ||
				!entry.readyIngredientIds.every((ingredientId) => typeof ingredientId === 'number')))
	) {
		return false;
	}

	return entry.missingIngredients.every(isLegacyIngredient);
}

function isLegacyIngredient(value: unknown): value is LegacyShoppingListIngredient {
	if (typeof value !== 'object' || value === null) return false;
	const ingredient = value as Partial<LegacyShoppingListIngredient>;
	return (
		typeof ingredient.id === 'number' &&
		typeof ingredient.name === 'string' &&
		(ingredient.measure === null || typeof ingredient.measure === 'string') &&
		(ingredient.checked === undefined || typeof ingredient.checked === 'boolean') &&
		(ingredient.productLink === undefined || ingredient.productLink === null || typeof ingredient.productLink === 'string') &&
		(ingredient.storeName === undefined || ingredient.storeName === null || typeof ingredient.storeName === 'string') &&
		(ingredient.skipped === undefined || typeof ingredient.skipped === 'boolean') &&
		(ingredient.product === undefined || ingredient.product === null || isLegacyProduct(ingredient.product, false)) &&
		(ingredient.products === undefined || (Array.isArray(ingredient.products) && ingredient.products.every((product) => isLegacyProduct(product, true))))
	);
}

function isLegacyProduct(value: unknown, hasProductId: boolean): value is LegacyShoppingListProduct {
	if (typeof value !== 'object' || value === null) return false;
	const product = value as Partial<LegacyShoppingListProduct>;
	return (
		(!hasProductId || typeof product.id === 'string') &&
		typeof product.name === 'string' &&
		(product.storeProductId === undefined || product.storeProductId === null || typeof product.storeProductId === 'string') &&
		(product.productLink === undefined || product.productLink === null || typeof product.productLink === 'string') &&
		(product.storeName === undefined || product.storeName === null || typeof product.storeName === 'string') &&
		(product.imageUrl === undefined || product.imageUrl === null || typeof product.imageUrl === 'string') &&
		(product.price === undefined || product.price === null || typeof product.price === 'number') &&
		(product.currency === undefined || product.currency === 'MVR') &&
		(product.sellingUnit === undefined || product.sellingUnit === null || typeof product.sellingUnit === 'string') &&
		(product.quantity === undefined || (typeof product.quantity === 'number' && Number.isFinite(product.quantity))) &&
		(product.checked === undefined || typeof product.checked === 'boolean') &&
		(product.needsDetailsLookup === undefined || typeof product.needsDetailsLookup === 'boolean')
	);
}
