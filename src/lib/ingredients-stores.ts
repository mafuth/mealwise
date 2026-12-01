import { extractEuroStorePrices } from './prices/euro-store.server';
import { extractBlackGoldFoodsPrices } from './prices/blackgold-foods.server';
import { extractIhsaanFihaaraPrices } from './prices/ihsaan-fihaara.server';
import { extractMuExpressPrices } from './prices/mu-express.server';
import { extractStoEstorePrices } from './prices/sto-estore.server';
import { extractVillaMartPrices } from './prices/villa-mart.server';
import { isPriceStoreId, PRICE_STORES } from './prices/store-catalog';
import type { PriceStoreId } from './prices/store-catalog';
import type { IngredientStoreProduct } from './prices/types';
import { getIngredientSearchVariations } from './ingredient-search';

export { isPriceStoreId };
export type { PriceStoreId };

const MAX_INGREDIENT_LENGTH = 120;

const storeExtractors = {
	'sto-estore': { source: 'STO eStore', extract: extractStoEstorePrices },
	'villa-mart': { source: 'Villa Mart', extract: extractVillaMartPrices },
	'ihsaan-fihaara': { source: 'Ihsaan Fihaara', extract: extractIhsaanFihaaraPrices },
	'euro-store': { source: 'Euro Store', extract: extractEuroStorePrices },
	'mu-express': { source: 'MuExpress', extract: extractMuExpressPrices },
	'blackgold-foods': { source: 'Black Gold Foods', extract: extractBlackGoldFoodsPrices }
} as const;

type StoreExtractor = (typeof storeExtractors)[PriceStoreId];
type StoreEntry = [PriceStoreId, StoreExtractor];

function comparePrices(a: IngredientStoreProduct, b: IngredientStoreProduct): number {
	if (a.price === null && b.price !== null) return 1;
	if (a.price !== null && b.price === null) return -1;
	if (a.price !== null && b.price !== null && a.price !== b.price) return a.price - b.price;
	return a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
}

function hideOutOfStock(products: IngredientStoreProduct[]): IngredientStoreProduct[] {
	return products.filter((product) => product.availability !== 'out_of_stock');
}

function deduplicateProducts(products: IngredientStoreProduct[]): IngredientStoreProduct[] {
	const uniqueProducts = new Map<string, IngredientStoreProduct>();
	for (const product of products) {
		const key = `${product.source}:${product.storeProductId ?? product.productUrl}:${product.name}`;
		if (!uniqueProducts.has(key)) uniqueProducts.set(key, product);
	}
	return [...uniqueProducts.values()];
}

async function searchStoreWithVariations(
	store: StoreExtractor,
	variations: string[]
): Promise<IngredientStoreProduct[]> {
	let lastError: unknown;
	for (const variation of variations) {
		try {
			const products = hideOutOfStock(await store.extract(variation));
			if (products.length) return products;
		} catch (cause) {
			lastError = cause;
		}
	}
	if (lastError) throw lastError;
	return [];
}

async function searchAllStoresWithVariations(
	entries: StoreEntry[],
	variations: string[]
): Promise<IngredientStoreProduct[]> {
	const failedSources = new Map<PriceStoreId, unknown>();
	let anySuccessfulLookup = false;

	for (const variation of variations) {
		const outcomes = await Promise.allSettled(
			entries.map(([, store]) => store.extract(variation))
		);
		const products: IngredientStoreProduct[] = [];

		for (let index = 0; index < outcomes.length; index += 1) {
			const outcome = outcomes[index];
			const [storeId, store] = entries[index];
			if (outcome.status === 'fulfilled') {
				anySuccessfulLookup = true;
				failedSources.delete(storeId);
				products.push(...hideOutOfStock(outcome.value));
			} else {
				failedSources.set(storeId, outcome.reason);
			}
		}

		if (products.length) return deduplicateProducts(products.sort(comparePrices));
	}

	for (const [storeId, cause] of failedSources) {
		console.error(`Price lookup failed for ${storeExtractors[storeId].source}:`, cause);
	}
	if (!anySuccessfulLookup) {
		throw new AggregateError([...failedSources.values()], 'All store price lookups failed.');
	}
	return [];
}

export async function getIngredientStores(ingredientName: string): Promise<IngredientStoreProduct[]> {
	const ingredient = ingredientName.trim();
	if (!ingredient) throw new Error('Ingredient name is required.');
	if (ingredient.length > MAX_INGREDIENT_LENGTH) {
		throw new Error(`Ingredient name must be ${MAX_INGREDIENT_LENGTH} characters or fewer.`);
	}
	const variations = getIngredientSearchVariations(ingredient);

	const entries = PRICE_STORES.map((store) => [store.id, storeExtractors[store.id]] as StoreEntry);
	return searchAllStoresWithVariations(entries, variations);
}

export async function getStoreIngredientPrices(
	storeId: PriceStoreId,
	ingredientName: string
): Promise<IngredientStoreProduct[]> {
	const ingredient = ingredientName.trim();
	if (!ingredient) throw new Error('Ingredient name is required.');
	if (ingredient.length > MAX_INGREDIENT_LENGTH) {
		throw new Error(`Ingredient name must be ${MAX_INGREDIENT_LENGTH} characters or fewer.`);
	}

	const store = storeExtractors[storeId];
	return deduplicateProducts(
		(await searchStoreWithVariations(store, getIngredientSearchVariations(ingredient))).sort(comparePrices)
	);
}
