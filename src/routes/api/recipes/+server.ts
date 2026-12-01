import type { RequestHandler } from './$types';
import {
	queryRecipes,
	type RecipeCategory,
	type RecipeFilters
} from '../../../lib/recipe';
import { loadRecipeCatalog } from '../../../lib/server/recipe-catalog';
import { jsonNoStore } from '../../../lib/server/no-store';

const MAX_LIMIT = 200;

function parseInteger(value: string | null, fallback: number, minimum: number, maximum?: number) {
	if (value === null) return { value: fallback };
	if (!/^\d+$/.test(value)) return { error: 'Expected a non-negative integer.' };

	const parsed = Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < minimum || (maximum !== undefined && parsed > maximum)) {
		return { error: `Value must be between ${minimum} and ${maximum ?? 'the maximum safe integer'}.` };
	}
	return { value: parsed };
}

export const GET: RequestHandler = async ({ url }) => {
	const categoryValue = url.searchParams.get('category');
	if (categoryValue && categoryValue !== 'meal' && categoryValue !== 'drink') {
		return jsonNoStore({ error: 'Category must be "meal" or "drink".' }, { status: 400 });
	}

	const haramValue = url.searchParams.get('haram');
	if (haramValue !== null && haramValue !== 'true' && haramValue !== 'false') {
		return jsonNoStore({ error: 'Haram must be "true" or "false".' }, { status: 400 });
	}

	const limitResult = parseInteger(url.searchParams.get('limit'), 50, 1, MAX_LIMIT);
	if ('error' in limitResult) {
		return jsonNoStore({ error: `Invalid limit. ${limitResult.error}` }, { status: 400 });
	}
	const offsetResult = parseInteger(url.searchParams.get('offset'), 0, 0);
	if ('error' in offsetResult) {
		return jsonNoStore({ error: `Invalid offset. ${offsetResult.error}` }, { status: 400 });
	}

	try {
		const catalog = await loadRecipeCatalog();
		const filters: RecipeFilters = {
			search: url.searchParams.get('search') ?? undefined,
			category: categoryValue ? (categoryValue as RecipeCategory) : undefined,
			subcategory: url.searchParams.get('subcategory') ?? undefined,
			country: url.searchParams.get('country') ?? undefined,
			tag: url.searchParams.get('tag') ?? undefined,
			ingredient: url.searchParams.get('ingredient') ?? undefined,
			haram: haramValue === null ? undefined : haramValue === 'true'
		};
		const matches = queryRecipes(catalog, filters);
		const total = matches.length;
		const limit = limitResult.value!;
		const offset = offsetResult.value!;

		return jsonNoStore({
			items: matches.slice(offset, offset + limit),
			total,
			limit,
			offset
		});
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Unknown recipe query error';
		return jsonNoStore({ error: message }, { status: 500 });
	}
};
