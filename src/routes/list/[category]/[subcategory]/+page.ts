import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { isRecipeAllowed, type Ingredient, type Recipe, type RecipeDataset } from '#lib/recipe';
import { slugify } from '#lib/recipe-listing';

type ListedRecipe = Pick<Recipe, 'id' | 'title' | 'category' | 'subcategory' | 'country' | 'tags' | 'thumbnail'>;
type SearchIngredient = Pick<Ingredient, 'recipe_id' | 'name'>;

export const load: PageLoad = async ({ fetch, params }) => {
	const category = params.category;
	if (category !== 'meal' && category !== 'drink') error(404, 'Recipe category not found');
	const response = await fetch(category === 'meal' ? '/data/meals.json' : '/data/drinks.json');
	if (!response.ok) error(500, 'Recipes could not be loaded');
	const dataset = (await response.json()) as RecipeDataset;
	const allRecipes = dataset.recipes
		.filter((recipe) => recipe.category === category && isRecipeAllowed(recipe))
		.map(({ id, title, category: recipeCategory, subcategory, country, tags, thumbnail }): ListedRecipe => ({
			id, title, category: recipeCategory, subcategory, country, tags, thumbnail
		}));
	const selectedSubcategory = allRecipes.find((recipe) => slugify(recipe.subcategory?.trim() || 'Other') === params.subcategory)?.subcategory?.trim() || (params.subcategory === 'other' ? 'Other' : null);
	if (!selectedSubcategory) error(404, 'Recipe category not found');
	const recipes = allRecipes.filter((recipe) => (recipe.subcategory?.trim() || 'Other') === selectedSubcategory);
	const allowedRecipeIds = new Set(recipes.map((recipe) => recipe.id));

	return {
		category,
		recipes,
		selectedSubcategory,
		categoryGroups: [],
		ingredients: dataset.ingredients
			.filter((ingredient) => allowedRecipeIds.has(ingredient.recipe_id))
			.map(({ recipe_id, name }): SearchIngredient => ({ recipe_id, name }))
	};
};
