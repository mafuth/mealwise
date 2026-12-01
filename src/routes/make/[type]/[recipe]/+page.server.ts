import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getRecipeHref, getRecipeWithIngredients } from '#lib/recipe';
import { loadRecipeCatalog } from '#lib/server/recipe-catalog';

export const load: PageServerLoad = async ({ params }) => {
	if (params.type !== 'meal' && params.type !== 'drink') {
		error(404, 'Recipe not found');
	}

	const idText = params.recipe.match(/(?:^|-)(\d+)$/)?.[1];
	const id = Number(idText);
	if (!idText || !Number.isSafeInteger(id) || id < 1) error(404, 'Recipe not found');

	const catalog = await loadRecipeCatalog();
	const recipe = getRecipeWithIngredients(catalog, id);
	if (!recipe || recipe.category !== params.type) error(404, 'Recipe not found');

	return { recipe, recipeHref: getRecipeHref(recipe) };
};
