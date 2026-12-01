import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { isRecipeAllowed, type Ingredient, type Recipe, type RecipeDataset } from '#lib/recipe';
import { slugify } from '#lib/recipe-listing';

type ListedRecipe = Pick<Recipe, 'id' | 'title' | 'category' | 'subcategory' | 'country' | 'tags' | 'thumbnail'>;
type SearchIngredient = Pick<Ingredient, 'recipe_id' | 'name'>;

export const load: PageLoad = async ({ fetch, params }) => {
	const category = params.category;
	if (category !== 'meal' && category !== 'drink') error(404, 'Recipe category not found');

	const source = category === 'meal' ? '/data/meals.json' : '/data/drinks.json';
	const response = await fetch(source);
	if (!response.ok) error(500, 'Recipes could not be loaded');

	const dataset = (await response.json()) as RecipeDataset;
	const recipes = dataset.recipes
		.filter((recipe) => recipe.category === category && isRecipeAllowed(recipe))
		.map(({ id, title, category: recipeCategory, subcategory, country, tags, thumbnail }): ListedRecipe => ({
			id, title, category: recipeCategory, subcategory, country, tags, thumbnail
		}));
	const allowedRecipeIds = new Set(recipes.map((recipe) => recipe.id));

	return {
		category,
		recipes,
		categoryGroups: buildCategoryGroups(recipes),
		ingredients: dataset.ingredients
			.filter((ingredient) => allowedRecipeIds.has(ingredient.recipe_id))
			.map(({ recipe_id, name }): SearchIngredient => ({ recipe_id, name }))
	};
};

function buildCategoryGroups(recipes: ListedRecipe[]) {
	const groups = new Map<string, ListedRecipe[]>();
	for (const recipe of recipes) {
		const name = recipe.subcategory?.trim() || 'Other';
		const group = groups.get(name) ?? [];
		group.push(recipe);
		groups.set(name, group);
	}
	return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, groupedRecipes]) => ({
		name,
		count: groupedRecipes.length,
		image: groupedRecipes[Math.floor(Math.random() * groupedRecipes.length)],
		slug: slugify(name)
	}));
}


