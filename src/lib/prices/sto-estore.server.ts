import { load } from 'cheerio';
import { cleanStoreText, fetchLive, parseStorePrice } from './http.server';
import type { IngredientStoreProduct, PriceAvailability } from './types';

const STO_ESTORE_ORIGIN = 'https://estore.mv';
const STORE_SITE = 'S001';
const MAX_PAGES_PER_SEARCH = 20;

export interface StoEstorePage {
	query: string;
	page: number;
	nextPage: number | null;
	checkedAt: string;
	products: IngredientStoreProduct[];
}

function toAbsoluteUrl(value: string | undefined): string | null {
	if (!value) return null;
	try {
		return new URL(value, STO_ESTORE_ORIGIN).toString();
	} catch {
		return null;
	}
}

function parseProducts(markup: string, checkedAt: string): {
	products: IngredientStoreProduct[];
	nextPage: number | null;
} {
	const $ = load(markup, null, false);
	const products: IngredientStoreProduct[] = [];

	$('.card.product-card').each((_, element) => {
		const card = $(element);
		const productLink =
			card.find('h3.product-title a[href*="/Product/Index/"]').first().attr('href') ??
			card.find('a.card-img-top[href*="/Product/Index/"]').first().attr('href');
		const productUrl = toAbsoluteUrl(productLink?.split('?')[0]);
		const name = cleanStoreText(card.find('h3.product-title').first().text());

		if (!name || !productUrl) return;

		const rawPrice = cleanStoreText(card.find('.product-price .text-accent').first().text());
		const imagePath =
			card.find('.card-img-top img').first().attr('data-src') ??
			card.find('.card-img-top img').first().attr('src');
		const availability: PriceAvailability = /out\s+of\s+stock/i.test(card.text())
			? 'out_of_stock'
			: 'in_stock';
		const storeProductId = new URL(productUrl).pathname.split('/').filter(Boolean).at(-1) ?? null;

		products.push({
			source: 'STO eStore',
			storeProductId,
			name,
			productUrl,
			productLinkType: 'product',
			imageUrl: toAbsoluteUrl(imagePath),
			price: parseStorePrice(rawPrice),
			currency: 'MVR',
			availability,
			sellingUnit: cleanStoreText(card.find('.product-price .text-muted').first().text()) || null,
			checkedAt
		});
	});

	const nextPageValue = $('a.estore-page-nav-item[aria-label="Next"]').last().attr('data-page');
	const parsedNextPage = Number(nextPageValue);
	const nextPage = Number.isInteger(parsedNextPage) && parsedNextPage > 0 ? parsedNextPage : null;

	return { products, nextPage };
}

export async function searchStoEstorePage(query: string, page = 1): Promise<StoEstorePage> {
	const normalizedQuery = cleanStoreText(query);
	const checkedAt = new Date().toISOString();
	const params = new URLSearchParams({
		site: STORE_SITE,
		q: normalizedQuery,
		view: '0',
		channels: '',
		categories: '',
		min: '0',
		max: '999999',
		brands: '',
		tags: '',
		page: String(page)
	});
	const listingUrl = new URL(`/Shop?${params.toString()}`, STO_ESTORE_ORIGIN);
	const referer = new URL(
		`/Shop?site=${STORE_SITE}&q=${encodeURIComponent(normalizedQuery)}&view=0`,
		STO_ESTORE_ORIGIN
	);

	const response = await fetchLive(listingUrl, {
		headers: {
			Accept: 'text/html,application/xhtml+xml',
			Referer: referer.toString(),
			'X-Requested-With': 'XMLHttpRequest'
		}
	});

	if (!response.ok) throw new Error(`STO eStore returned HTTP ${response.status}`);

	const markup = await response.text();
	if (!markup.includes('<!-- Toolbar-->') || markup.includes('<html')) {
		throw new Error('STO eStore returned an unexpected listing response');
	}

	const parsed = parseProducts(markup, checkedAt);
	return { query: normalizedQuery, page, nextPage: parsed.nextPage, checkedAt, products: parsed.products };
}

export async function extractStoEstorePrices(ingredient: string): Promise<IngredientStoreProduct[]> {
	const products: IngredientStoreProduct[] = [];
	const visitedPages = new Set<number>();
	let page: number | null = 1;

	for (let count = 0; page !== null && count < MAX_PAGES_PER_SEARCH; count += 1) {
		if (visitedPages.has(page)) break;
		visitedPages.add(page);
		const result = await searchStoEstorePage(ingredient, page);
		products.push(...result.products);
		page = result.nextPage;
	}

	return products;
}
