import { load } from 'cheerio';
import { cleanStoreText, fetchLive, parseStorePrice } from './http.server';
import type { IngredientStoreProduct, PriceAvailability } from './types';

const STORE_ORIGIN = 'https://www.muexpress.mv';

function toAbsoluteUrl(value: string | undefined): string | null {
	if (!value) return null;
	try {
		return new URL(value, STORE_ORIGIN).toString();
	} catch {
		return null;
	}
}

export async function extractMuExpressPrices(ingredient: string): Promise<IngredientStoreProduct[]> {
	const searchUrl = new URL('/shop', STORE_ORIGIN);
	searchUrl.searchParams.set('search', cleanStoreText(ingredient));
	const response = await fetchLive(searchUrl, {
		headers: { Accept: 'text/html,application/xhtml+xml' }
	});
	if (!response.ok) throw new Error(`MuExpress returned HTTP ${response.status}`);

	const markup = await response.text();
	if (!markup.includes('o_wsale_products_page') || !markup.includes('o_searchbar_form')) {
		throw new Error('MuExpress returned an unexpected product listing response');
	}

	const $ = load(markup, null, false);
	const checkedAt = new Date().toISOString();
	const products: IngredientStoreProduct[] = [];

	$('.oe_product_cart').each((_, element) => {
		const card = $(element);
		const link = card.find('a[itemprop="url"][href*="/shop/"]').first();
		const productUrl = toAbsoluteUrl(link.attr('href')?.split('?')[0]);
		const name = cleanStoreText(card.find('[itemprop="name"]').first().text());
		if (!name || !productUrl) return;

		const priceValue = card.find('[itemprop="price"]').first().text();
		const imagePath = card.find('img[itemprop="image"]').first().attr('src');
		const availability: PriceAvailability = /no\s+stock|not\s+available/i.test(card.text())
			? 'out_of_stock'
			: 'in_stock';

		products.push({
			source: 'MuExpress',
			storeProductId: new URL(productUrl).pathname.split('/').filter(Boolean).at(-1) ?? null,
			name,
			productUrl,
			productLinkType: 'product',
			imageUrl: toAbsoluteUrl(imagePath),
			price: parseStorePrice(priceValue),
			currency: 'MVR',
			availability,
			sellingUnit: null,
			checkedAt
		});
	});

	return products;
}
