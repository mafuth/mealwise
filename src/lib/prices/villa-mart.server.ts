import { fetchLive, parseStorePrice } from './http.server';
import type { IngredientStoreProduct, PriceAvailability } from './types';

const API_ORIGIN = 'https://base.villamart.mv';
const PRODUCT_ORIGIN = 'https://villamart.mv';
const IMAGE_ORIGIN = 'https://villamart.sgp1.cdn.digitaloceanspaces.com';
const PAGE_SIZE = 50;
const MAX_PAGES = 20;

interface VillaMartProduct {
	id?: number | string;
	bc_item_number?: string;
	bc_inventory?: number | string;
	bc_base_uom?: string;
	uom?: string;
	title?: string;
	bc_unit_price?: string | number;
	in_stock?: boolean;
}

interface VillaMartResponse {
	data?: VillaMartProduct[];
	meta?: { pager?: { total_pages?: number } };
}

function mapProduct(item: VillaMartProduct, checkedAt: string): IngredientStoreProduct | null {
	const name = item.title?.trim();
	const itemNumber = item.bc_item_number?.trim();
	if (!name || !itemNumber) return null;

	const availability: PriceAvailability =
		typeof item.in_stock === 'boolean'
			? item.in_stock
				? 'in_stock'
				: 'out_of_stock'
			: 'unknown';

	return {
		source: 'Villa Mart',
		storeProductId: String(item.id ?? itemNumber),
		name,
		productUrl: `${PRODUCT_ORIGIN}/product/${encodeURIComponent(itemNumber)}`,
		productLinkType: 'product',
		imageUrl: `${IMAGE_ORIGIN}/site/products/${encodeURIComponent(itemNumber)}.jpg`,
		price: parseStorePrice(item.bc_unit_price),
		currency: 'MVR',
		availability,
		sellingUnit: item.uom ?? item.bc_base_uom ?? null,
		checkedAt
	};
}

export async function extractVillaMartPrices(ingredient: string): Promise<IngredientStoreProduct[]> {
	const products: IngredientStoreProduct[] = [];
	let totalPages = 1;

	for (let page = 1; page <= totalPages && page <= MAX_PAGES; page += 1) {
		const url = new URL('/api/products', API_ORIGIN);
		url.search = new URLSearchParams({
			q: ingredient.trim(),
			page: String(page),
			limit: String(PAGE_SIZE)
		}).toString();

		const response = await fetchLive(url, { headers: { Accept: 'application/json' } });
		if (!response.ok) throw new Error(`Villa Mart returned HTTP ${response.status}`);

		const body = (await response.json()) as VillaMartResponse;
		if (!Array.isArray(body.data)) throw new Error('Villa Mart returned an unexpected product response');

		const checkedAt = new Date().toISOString();
		products.push(...body.data.map((item) => mapProduct(item, checkedAt)).filter(
			(item): item is IngredientStoreProduct => item !== null
		));

		const reportedPages = Number(body.meta?.pager?.total_pages);
		if (Number.isInteger(reportedPages) && reportedPages > 0) totalPages = reportedPages;
		else if (body.data.length < PAGE_SIZE) break;
	}

	return products;
}
