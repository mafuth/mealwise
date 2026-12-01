const REQUEST_TIMEOUT_MS = 12_000;

export async function fetchLive(
	input: URL | string,
	init: RequestInit = {}
): Promise<Response> {
	const headers = new Headers(init.headers);
	headers.set('Cache-Control', 'no-store, no-cache, max-age=0');
	headers.set('Pragma', 'no-cache');

	return fetch(input, {
		...init,
		headers,
		signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
}

export function cleanStoreText(value: string): string {
	return value.replace(/\s+/g, ' ').trim();
}

export function parseStorePrice(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	if (typeof value !== 'string') return null;

	const normalized = cleanStoreText(value).replace(/,/g, '').replace(/\s+/g, '');
	const match = normalized.match(/\d+(?:\.\d+)?/);
	if (!match) return null;

	const price = Number(match[0]);
	return Number.isFinite(price) ? price : null;
}

export function matchesIngredientName(productName: string, ingredient: string): boolean {
	const normalize = (value: string) =>
		value
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLocaleLowerCase()
			.replace(/[^\p{L}\p{N}]+/gu, ' ')
			.trim();

	const name = normalize(productName);
	const query = normalize(ingredient);
	if (!name || !query) return false;
	if (name.includes(query)) return true;

	const words = query.split(/\s+/).filter((word) => word.length > 1);
	return words.length > 1 && words.every((word) => name.includes(word));
}
