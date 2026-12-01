import { fetchLive, matchesIngredientName, parseStorePrice } from './http.server';
import type { IngredientStoreProduct, PriceAvailability } from './types';

const API_URL = 'https://eurostoremv.com/api/public/products';
const STORE_ORIGIN = 'https://eurostoremv.com';

interface EuroStoreProduct {
	id?: number | string;
	name?: string;
	code?: string;
	price?: string | number;
	image?: string;
	stock?: number | string;
	status?: string;
	category?: { name?: string };
}

interface EuroStoreResponse {
	data?: EuroStoreProduct[];
}

export async function extractEuroStorePrices(
	ingredient: string
): Promise<IngredientStoreProduct[]> {
	const response = await fetchLive(API_URL, { headers: { Accept: 'application/json' } });
	if (!response.ok) throw new Error(`Euro Store returned HTTP ${response.status}`);

	const body = (await response.json()) as EuroStoreResponse;
	if (!Array.isArray(body.data)) throw new Error('Euro Store returned an unexpected product response');

	const checkedAt = new Date().toISOString();
	return body.data.flatMap((item): IngredientStoreProduct[] => {
		const name = item.name?.trim();
		if (!name || !matchesIngredientName(name, ingredient)) return [];

		const stock = Number(item.stock);
		const availability: PriceAvailability = Number.isFinite(stock)
			? stock > 0 && item.status?.toLocaleLowerCase() === 'active'
				? 'in_stock'
				: 'out_of_stock'
			: 'unknown';
		const searchUrl = new URL('/', STORE_ORIGIN);
		searchUrl.searchParams.set('search', name);

		return [
			{
				source: 'Euro Store',
				storeProductId: String(item.id ?? item.code ?? name),
				name,
				productUrl: searchUrl.toString(),
				productLinkType: 'search',
				imageUrl: item.image
					? new URL(`/storage/images/${encodeURIComponent(item.image)}`, STORE_ORIGIN).toString()
					: null,
				price: parseStorePrice(item.price),
				currency: 'MVR',
				availability,
				sellingUnit: null,
				checkedAt
			}
		];
	});
}
