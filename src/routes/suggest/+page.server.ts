import { loadRecipeCatalog } from '#lib/server/recipe-catalog';
import { getDefaultIngredientSuggestions, getSuggestionQuestions } from '#lib/suggestion-quiz';

export async function load() {
	const catalog = await loadRecipeCatalog();
	return { catalog, questions: getSuggestionQuestions([], 5), defaultIngredients: getDefaultIngredientSuggestions(catalog) };
}
