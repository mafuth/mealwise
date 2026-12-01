import type { RequestHandler } from './$types';
import { getRecipeWithIngredients } from '../../../../lib/recipe';
import { loadRecipeCatalog } from '../../../../lib/server/recipe-catalog';
import { jsonNoStore } from '../../../../lib/server/no-store';

export const GET: RequestHandler = async ({ params }) => {
	if (!/^\d+$/.test(params.id)) {
		return jsonNoStore({ error: 'Recipe ID must be a positive integer.' }, { status: 400 });
	}

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id < 1) {
		return jsonNoStore({ error: 'Recipe ID must be a positive integer.' }, { status: 400 });
	}

	try {
		const catalog = await loadRecipeCatalog();
		const recipe = getRecipeWithIngredients(catalog, id);
		if (!recipe) return jsonNoStore({ error: 'Recipe not found.' }, { status: 404 });
		return jsonNoStore(recipe);
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : 'Unknown recipe lookup error';
		return jsonNoStore({ error: message }, { status: 500 });
	}
};
