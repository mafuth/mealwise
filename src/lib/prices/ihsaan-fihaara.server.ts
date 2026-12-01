import { fetchLive, parseStorePrice } from './http.server';
import type { IngredientStoreProduct, PriceAvailability } from './types';

const API_URL = 'https://app.ihsaanfihaara.com/api/v1/delivery/web/v2.php';
const STOREFRONT_URL = 'https://delivery.ihsaanfihaara.com/';
const PAGE_SIZE = 24;
const MAX_PAGES = 10;

interface IhsaanProduct {
	itemId?: string | number;
	itemCode?: string;
	description?: string;
	alternativeDescription?: string;
	price?: string | number;
	stockout?: number | string;
	imageUrl?: string;
	images?: Array<{ image_url?: string }>;
}

interface IhsaanResponse {
	status?: number;
	products?: IhsaanProduct[];
}

function mapProduct(item: IhsaanProduct, checkedAt: string): IngredientStoreProduct | null {
	const name = item.alternativeDescription?.trim() || item.description?.trim();
	if (!name) return null;

	const stockout = Number(item.stockout);
	const availability: PriceAvailability = Number.isFinite(stockout)
		? stockout === 0
			? 'in_stock'
			: 'out_of_stock'
		: 'unknown';

	return {
		source: 'Ihsaan Fihaara',
		storeProductId: String(item.itemId ?? item.itemCode ?? name),
		name,
		// The public catalog API does not expose an individual item page route.
		productUrl: STOREFRONT_URL,
		productLinkType: 'storefront',
		imageUrl: item.imageUrl ?? item.images?.[0]?.image_url ?? null,
		price: parseStorePrice(item.price),
		currency: 'MVR',
		availability,
		sellingUnit: null,
		checkedAt
	};
}

export async function extractIhsaanFihaaraPrices(
	ingredient: string
): Promise<IngredientStoreProduct[]> {
	const products: IngredientStoreProduct[] = [];

	for (let page = 0; page < MAX_PAGES; page += 1) {
		const form = new URLSearchParams({
			task: 'search-product-paginated',
			searchText: ingredient.trim(),
			categoryId: '',
			start: String(page * PAGE_SIZE)
		});
		const response = await fetchLive(API_URL, {
			method: 'POST',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/x-www-form-urlencoded'
			},
			body: form.toString()
		});
		if (!response.ok) throw new Error(`Ihsaan Fihaara returned HTTP ${response.status}`);

		const body = (await response.json()) as IhsaanResponse;
		if (body.status !== 1 || !Array.isArray(body.products)) {
			throw new Error('Ihsaan Fihaara returned an unexpected product response');
		}

		const checkedAt = new Date().toISOString();
		products.push(...body.products.map((item) => mapProduct(item, checkedAt)).filter(
			(item): item is IngredientStoreProduct => item !== null
		));

		if (body.products.length < PAGE_SIZE) break;
	}

	return products;
}
