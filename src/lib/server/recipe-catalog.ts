import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isRecipeAllowed, normalizeRecipeSteps, type RecipeCatalog, type RecipeDataset } from '../recipe';

let catalogPromise: Promise<RecipeCatalog> | undefined;

async function readDataset(filename: string): Promise<RecipeDataset> {
	const path = resolve(process.cwd(), 'static', 'data', filename);
	const contents = await readFile(path, 'utf8');
	return JSON.parse(contents) as RecipeDataset;
}

/** Load the git-tracked static datasets directly, without an HTTP round-trip to the server itself. */
export function loadRecipeCatalog(): Promise<RecipeCatalog> {
	if (!catalogPromise) {
		catalogPromise = Promise.all([readDataset('meals.json'), readDataset('drinks.json')]).then(
			([meals, drinks]) => ({
				recipes: [...meals.recipes, ...drinks.recipes].filter(isRecipeAllowed).map((recipe) => {
					const suppliedSteps = recipe.steps?.map((step) => step.trim()).filter(Boolean) ?? [];
					return {
						...recipe,
						steps: suppliedSteps.length ? suppliedSteps : normalizeRecipeSteps(recipe.instructions)
					};
				}),
				ingredients: [...meals.ingredients, ...drinks.ingredients]
			})
		);
	}
	return catalogPromise;
}
