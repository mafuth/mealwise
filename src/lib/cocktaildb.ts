/** TheCocktailDB free V1 API client (development test key 1). */

export const COCKTAILDB_API_KEY = '1';
export const COCKTAILDB_BASE_URL = `https://www.thecocktaildb.com/api/json/v1/${COCKTAILDB_API_KEY}`;

export type CocktailSummary = {
	idDrink: string;
	strDrink: string;
	strDrinkThumb: string | null;
};

export type Cocktail = {
	idDrink: string;
	strDrink: string;
	strDrinkAlternate: string | null;
	strTags: string | null;
	strVideo: string | null;
	strCategory: string | null;
	strIBA: string | null;
	strAlcoholic: string | null;
	strGlass: string | null;
	strInstructions: string | null;
	strDrinkThumb: string | null;
	strImageSource: string | null;
	strImageAttribution: string | null;
	strCreativeCommonsConfirmed: string | null;
	[key: string]: string | null;
};

export type CocktailListKind = 'c' | 'g' | 'i' | 'a';

export type CocktailDbCollection = {
	source: 'TheCocktailDB V1 free API';
	apiKey: '1';
	collectedAt: string;
	coverage: {
		method: string;
		lettersSearched: Array<{ letter: string; results: number }>;
		listSearches: Record<CocktailListKind, number>;
		filterSearches: Record<CocktailListKind, number>;
		discovered: number;
		fetched: number;
		failedLookups: Array<{ idDrink: string; error: string }>;
		filterErrors: Array<{ kind: CocktailListKind; value: string; error: string }>;
		limitation: string;
	};
	drinks: Cocktail[];
};

type ApiResponse<T> = { drinks: T[] | null };
type FetchLike = typeof fetch;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function endpoint(path: string, params: Record<string, string>): string {
	const url = new URL(`${COCKTAILDB_BASE_URL}/${path}`);
	for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
	return url.toString();
}

async function request<T>(url: string, fetcher: FetchLike): Promise<T> {
	let lastError: unknown;
	for (let attempt = 0; attempt < 3; attempt += 1) {
		try {
			const response = await fetcher(url, { headers: { accept: 'application/json' } });
			if (response.status === 429 && attempt < 2) {
				const retryAfterSeconds = Number(response.headers.get('retry-after'));
				const waitMs = retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 10_000 * (attempt + 1);
				await new Promise((resolve) => setTimeout(resolve, waitMs));
				continue;
			}
			if (!response.ok) throw new Error(`TheCocktailDB returned HTTP ${response.status}`);
			return (await response.json()) as T;
		} catch (error) {
			lastError = error;
			if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** List categories, glasses, ingredients, or alcoholic classifications. */
export async function getCocktailDbList(kind: CocktailListKind, fetcher: FetchLike = fetch): Promise<Record<string, string>[]> {
	const response = await request<ApiResponse<Record<string, string>>>(endpoint('list.php', { [kind]: 'list' }), fetcher);
	return response.drinks ?? [];
}

/** Search cocktail names beginning with one English letter. */
export async function searchCocktailsByLetter(letter: string, fetcher: FetchLike = fetch): Promise<Cocktail[]> {
	const normalized = letter.trim().toLowerCase();
	if (!/^[a-z]$/.test(normalized)) throw new TypeError('letter must be a single English letter from a to z');
	const response = await request<ApiResponse<Cocktail>>(endpoint('search.php', { f: normalized }), fetcher);
	return response.drinks ?? [];
}

/** Filter cocktail summaries by one free V1 list value. */
export async function filterCocktails(
	kind: CocktailListKind,
	value: string,
	fetcher: FetchLike = fetch
): Promise<CocktailSummary[]> {
	const response = await request<ApiResponse<CocktailSummary>>(endpoint('filter.php', { [kind]: value }), fetcher);
	return response.drinks ?? [];
}

/** Fetch the complete cocktail record for an ID. */
export async function getCocktailById(id: string, fetcher: FetchLike = fetch): Promise<Cocktail | null> {
	const response = await request<ApiResponse<Cocktail>>(endpoint('lookup.php', { i: id }), fetcher);
	return response.drinks?.[0] ?? null;
}

export type CocktailCollectionOptions = {
	fetcher?: FetchLike;
	delayMs?: number;
	onProgress?: (progress: { phase: 'discover' | 'fetch'; completed: number; total: number }) => void;
};

/** Discover cocktails using every free V1 browse route, then hydrate all unique IDs. */
export async function collectAccessibleCocktails(options: CocktailCollectionOptions = {}): Promise<CocktailDbCollection> {
	const fetcher = options.fetcher ?? fetch;
	const delayMs = Math.max(0, options.delayMs ?? 250);
	const kinds: CocktailListKind[] = ['c', 'g', 'i', 'a'];
	const lists = {} as Record<CocktailListKind, Record<string, string>[]>;
	for (const kind of kinds) lists[kind] = await getCocktailDbList(kind, fetcher);

	const nameFields: Record<CocktailListKind, string> = {
		c: 'strCategory',
		g: 'strGlass',
		i: 'strIngredient1',
		a: 'strAlcoholic'
	};
	const values = {} as Record<CocktailListKind, string[]>;
	for (const kind of kinds) {
		values[kind] = [...new Set(lists[kind].map((row) => row[nameFields[kind]]).filter((value): value is string => Boolean(value)))];
	}

	const discovered = new Map<string, CocktailSummary>();
	const lettersSearched: CocktailDbCollection['coverage']['lettersSearched'] = [];
	for (let index = 0; index < LETTERS.length; index += 1) {
		const letter = LETTERS[index];
		const cocktails = await searchCocktailsByLetter(letter, fetcher);
		for (const cocktail of cocktails) discovered.set(cocktail.idDrink, cocktail);
		lettersSearched.push({ letter, results: cocktails.length });
		options.onProgress?.({ phase: 'discover', completed: index + 1, total: LETTERS.length + kinds.reduce((sum, kind) => sum + values[kind].length, 0) });
		if (delayMs > 0 && index < LETTERS.length - 1) await sleep(delayMs);
	}

	const filterSearches: Record<CocktailListKind, number> = { c: 0, g: 0, i: 0, a: 0 };
	const filterErrors: CocktailDbCollection['coverage']['filterErrors'] = [];
	const totalFilters = kinds.reduce((sum, kind) => sum + values[kind].length, 0);
	let filterCompleted = 0;
	for (const kind of kinds) {
		for (const value of values[kind]) {
			try {
				for (const cocktail of await filterCocktails(kind, value, fetcher)) discovered.set(cocktail.idDrink, cocktail);
				filterSearches[kind] += 1;
			} catch (error) {
				filterErrors.push({ kind, value, error: error instanceof Error ? error.message : String(error) });
			}
			filterCompleted += 1;
			options.onProgress?.({ phase: 'discover', completed: LETTERS.length + filterCompleted, total: LETTERS.length + totalFilters });
			if (delayMs > 0 && filterCompleted < totalFilters) await sleep(delayMs);
		}
	}

	const ids = [...discovered.keys()];
	const drinks: Cocktail[] = [];
	const failedLookups: CocktailDbCollection['coverage']['failedLookups'] = [];
	for (let index = 0; index < ids.length; index += 1) {
		const idDrink = ids[index];
		try {
			const cocktail = await getCocktailById(idDrink, fetcher);
			if (cocktail) drinks.push(cocktail);
			else failedLookups.push({ idDrink, error: 'No cocktail returned for this ID' });
		} catch (error) {
			failedLookups.push({ idDrink, error: error instanceof Error ? error.message : String(error) });
		}
		options.onProgress?.({ phase: 'fetch', completed: index + 1, total: ids.length });
		if (delayMs > 0 && index < ids.length - 1) await sleep(delayMs);
	}

	return {
		source: 'TheCocktailDB V1 free API',
		apiKey: '1',
		collectedAt: new Date().toISOString(),
		coverage: {
			method: 'Searched all English first letters and every value returned by the free category, glass, ingredient, and alcoholic-type lists; then looked up every discovered ID.',
			lettersSearched,
			listSearches: { c: lists.c.length, g: lists.g.length, i: lists.i.length, a: lists.a.length },
			filterSearches,
			discovered: discovered.size,
			fetched: drinks.length,
			failedLookups,
			filterErrors,
			limitation: 'The free test key does not provide the premium full-database listing endpoint. This export includes all unique cocktails discoverable through free V1 letter searches and browse filters, but cannot be verified as the entire TheCocktailDB library.'
		},
		drinks
	};
}
