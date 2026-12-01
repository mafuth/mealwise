import type { RequestHandler } from './$types';
import {
	suggestRecipesByIngredients,
	type IngredientSuggestionOptions,
	type RecipeCategory
} from '../../../../lib/recipe';
import { loadRecipeCatalog } from '../../../../lib/server/recipe-catalog';
import { jsonNoStore } from '../../../../lib/server/no-store';

const MAX_INGREDIENTS = 100;
const MAX_LIMIT = 100;

function optionalString(body: Record<string, unknown>, key: string): string | undefined {
	const value = body[key];
	if (value === undefined || value === null) return undefined;
	if (typeof value !== 'string') throw new Error(`${key} must be a string.`);
	return value.trim() || undefined;
}

function optionalInteger(
	body: Record<string, unknown>,
	key: string,
	fallback: number,
	minimum: number,
	maximum: number
): number {
	const value = body[key];
	if (value === undefined || value === null) return fallback;
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
		throw new Error(`${key} must be an integer from ${minimum} to ${maximum}.`);
	}
	return value;
}

export const POST: RequestHandler = async ({ request }) => {
	let body: Record<string, unknown>;
	try {
		const parsed: unknown = await request.json();
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			return jsonNoStore({ error: 'Request body must be a JSON object.' }, { status: 400 });
		}
		body = parsed as Record<string, unknown>;
	} catch {
		return jsonNoStore({ error: 'Request body must contain valid JSON.' }, { status: 400 });
	}

	const rawIngredients = body.ingredients;
	if (!Array.isArray(rawIngredients) || rawIngredients.length === 0 || rawIngredients.length > MAX_INGREDIENTS) {
		return jsonNoStore(
			{ error: `Provide between 1 and ${MAX_INGREDIENTS} ingredient names.` },
			{ status: 400 }
		);
	}
	if (rawIngredients.some((value) => typeof value !== 'string' || !value.trim())) {
		return jsonNoStore({ error: 'Every ingredient must be a non-empty string.' }, { status: 400 });
	}

	let options: IngredientSuggestionOptions;
	let limit: number;
	let offset: number;
	try {
		const categoryValue = optionalString(body, 'category');
		if (categoryValue && categoryValue !== 'meal' && categoryValue !== 'drink') {
			throw new Error('Category must be "meal" or "drink".');
		}

		const haramValue = body.haram;
		if (haramValue !== undefined && haramValue !== null && typeof haramValue !== 'boolean') {
			throw new Error('haram must be a boolean.');
		}

		const minMatches = optionalInteger(body, 'minMatches', 1, 1, MAX_INGREDIENTS);
		limit = optionalInteger(body, 'limit', 20, 1, MAX_LIMIT);
		offset = optionalInteger(body, 'offset', 0, 0, Number.MAX_SAFE_INTEGER);
		options = {
			category: categoryValue as RecipeCategory | undefined,
			subcategory: optionalString(body, 'subcategory'),
			country: optionalString(body, 'country'),
			tag: optionalString(body, 'tag'),
			haram: typeof haramValue === 'boolean' ? haramValue : undefined,
			minMatches
		};
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Invalid suggestion options';
		return jsonNoStore({ error: message }, { status: 400 });
	}

	try {
		const catalog = await loadRecipeCatalog();
		const matches = suggestRecipesByIngredients(
			catalog,
			(rawIngredients as string[]).map((ingredient) => ingredient.trim()),
			options
		);
		return jsonNoStore({
			items: matches.slice(offset, offset + limit),
			total: matches.length,
			limit,
			offset
		});
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Unknown recipe suggestion error';
		return jsonNoStore({ error: message }, { status: 500 });
	}
};
