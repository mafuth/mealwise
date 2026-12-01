/**
 * Small client for TheMealDB's free V1 API (test key 1).
 *
 * The free API has no endpoint that returns every meal ID. `collectAccessibleMeals`
 * uses the documented first-letter search endpoint to discover the meals exposed
 * by key 1, then fetches each full record with lookup.php. The result must not be
 * described as the entire TheMealDB database: full database listing is premium.
 */

export const MEALDB_API_KEY = '1';
export const MEALDB_BASE_URL = `https://www.themealdb.com/api/json/v1/${MEALDB_API_KEY}`;

export type MealSummary = {
	idMeal: string;
	strMeal: string;
	strMealThumb: string;
};

export type Meal = {
	idMeal: string;
	strMeal: string;
	strDrinkAlternate: string | null;
	strCategory: string | null;
	strArea: string | null;
	strInstructions: string | null;
	strMealThumb: string | null;
	strTags: string | null;
	strYoutube: string | null;
	strSource: string | null;
	strImageSource: string | null;
	strCreativeCommonsConfirmed: string | null;
	dateModified: string | null;
	[key: string]: string | null;
};

export type MealDbCollection = {
	source: 'TheMealDB V1 free API';
	apiKey: '1';
	collectedAt: string;
	coverage: {
		method: string;
		lettersSearched: string[];
		discovered: number;
		fetched: number;
		failedLookups: Array<{ idMeal: string; error: string }>;
		categorySearches?: number;
		areaSearches?: number;
		ingredientSearches?: number;
		categoryNames?: string[];
		areaNames?: string[];
		ingredientNames?: string[];
		filterMealsDiscovered?: number;
		additionalRecipesFound?: number;
		filterErrors?: Array<{ kind: string; value: string; error: string }>;
		limitation: string;
	};
	meals: Meal[];
};

type ApiResponse<T> = { meals: T[] | null };
type FetchLike = typeof fetch;

export type MealDbOptions = {
	fetcher?: FetchLike;
	delayMs?: number;
	letters?: string[];
	onProgress?: (progress: { phase: 'discover' | 'fetch'; completed: number; total?: number; idMeal?: string }) => void;
};

const DEFAULT_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function endpoint(path: string, params: Record<string, string>): string {
	const url = new URL(`${MEALDB_BASE_URL}/${path}`);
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
				const waitMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
					? retryAfterSeconds * 1000
					: 10_000 * (attempt + 1);
				await new Promise((resolve) => setTimeout(resolve, waitMs));
				continue;
			}
			if (!response.ok) throw new Error(`TheMealDB returned HTTP ${response.status}`);
			return (await response.json()) as T;
		} catch (error) {
			lastError = error;
			if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** Search meals by their full name. */
export async function searchMeals(query: string, fetcher: FetchLike = fetch): Promise<MealSummary[]> {
	const result = await request<ApiResponse<MealSummary>>(endpoint('search.php', { s: query }), fetcher);
	return result.meals ?? [];
}

/** Search meals whose names begin with a letter (a-z). */
export async function searchMealsByLetter(letter: string, fetcher: FetchLike = fetch): Promise<MealSummary[]> {
	const normalized = letter.trim().toLowerCase();
	if (!/^[a-z]$/.test(normalized)) throw new TypeError('letter must be a single English letter from a to z');
	const result = await request<ApiResponse<MealSummary>>(endpoint('search.php', { f: normalized }), fetcher);
	return result.meals ?? [];
}

/** Fetch a complete recipe record by TheMealDB meal ID. */
export async function getMealById(id: string, fetcher: FetchLike = fetch): Promise<Meal | null> {
	const result = await request<ApiResponse<Meal>>(endpoint('lookup.php', { i: id }), fetcher);
	return result.meals?.[0] ?? null;
}

/** Fetch browse lists from free V1. */
export async function getMealDbList(kind: 'c' | 'a' | 'i', fetcher: FetchLike = fetch): Promise<Record<string, string>[]> {
	const result = await request<ApiResponse<Record<string, string>>>(endpoint('list.php', { [kind]: 'list' }), fetcher);
	return result.meals ?? [];
}

/** Fetch category summaries. */
export async function getMealCategories(fetcher: FetchLike = fetch): Promise<Record<string, string>[]> {
	const result = await request<ApiResponse<Record<string, string>>>(endpoint('categories.php', {}), fetcher);
	return result.meals ?? [];
}

/** Fetch meal summaries using one free V1 category, area, or ingredient filter. */
export async function filterMeals(
	kind: 'c' | 'a' | 'i',
	value: string,
	fetcher: FetchLike = fetch
): Promise<MealSummary[]> {
	const result = await request<ApiResponse<MealSummary>>(endpoint('filter.php', { [kind]: value }), fetcher);
	return result.meals ?? [];
}

/**
 * Collect every meal discoverable through the free first-letter endpoint and
 * hydrate each with its complete recipe record. Writes are the caller's job.
 */
export async function collectAccessibleMeals(options: MealDbOptions = {}): Promise<MealDbCollection> {
	const fetcher = options.fetcher ?? fetch;
	const delayMs = Math.max(0, options.delayMs ?? 100);
	const letters = options.letters ?? DEFAULT_LETTERS;
	const summaries = new Map<string, MealSummary>();

	for (let index = 0; index < letters.length; index += 1) {
		const letter = letters[index];
		const meals = await searchMealsByLetter(letter, fetcher);
		for (const meal of meals) summaries.set(meal.idMeal, meal);
		options.onProgress?.({ phase: 'discover', completed: index + 1, total: letters.length });
		if (delayMs > 0 && index < letters.length - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
	}

	const meals: Meal[] = [];
	const failedLookups: MealDbCollection['coverage']['failedLookups'] = [];
	const ids = [...summaries.keys()];
	for (let index = 0; index < ids.length; index += 1) {
		const idMeal = ids[index];
		try {
			const meal = await getMealById(idMeal, fetcher);
			if (meal) meals.push(meal);
			else failedLookups.push({ idMeal, error: 'No meal returned for this ID' });
		} catch (error) {
			failedLookups.push({ idMeal, error: error instanceof Error ? error.message : String(error) });
		}
		options.onProgress?.({ phase: 'fetch', completed: index + 1, total: ids.length, idMeal });
		if (delayMs > 0 && index < ids.length - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
	}

	return {
		source: 'TheMealDB V1 free API',
		apiKey: '1',
		collectedAt: new Date().toISOString(),
		coverage: {
			method: 'Searched each English first letter with search.php?f= and hydrated discovered IDs with lookup.php?i=.',
			lettersSearched: [...letters],
			discovered: summaries.size,
			fetched: meals.length,
			failedLookups,
			limitation: 'Key 1 does not provide the premium full-database listing endpoint. This file contains all unique meals discoverable through the free first-letter searches, not a verified complete export of TheMealDB.',
		},
		meals,
	};
}
