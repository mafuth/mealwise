import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Ingredient, Recipe, RecipeDataset, RecipeCategory } from '../src/lib/recipe.ts';
import { filterLonumedhuInstructions } from './filter-lonumedhu-instructions.ts';

type SourceRecord = Record<string, string | null>;
type SourceEnvelope = {
	meals?: SourceRecord[];
	drinks?: SourceRecord[];
};
type LonumedhuIngredient = string | { raw: string; name: string; measure: string | null };
type LonumedhuRecipe = {
	title: string;
	url: string;
	image: string | null;
	instructions: string[];
	ingredients: LonumedhuIngredient[];
	categories: string[];
};
type LonumedhuEnvelope = { recipes?: LonumedhuRecipe[] };

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = resolve(projectRoot, 'raw');
const outputDir = resolve(projectRoot, 'static/data');

function value(record: SourceRecord, key: string): string | null {
	const raw = record[key];
	return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function hasHaramSignal(record: SourceRecord, category: RecipeCategory, ingredientCount: number): boolean {
	if (category === 'drink' && value(record, 'strAlcoholic')?.toLocaleLowerCase() === 'alcoholic') return true;

	const sourceCategory = value(record, 'strCategory') ?? '';
	const ingredientNames = Array.from({ length: ingredientCount }, (_, index) => value(record, `strIngredient${index + 1}`) ?? '');
	const allSourceText = [sourceCategory, ...ingredientNames].join(' ').toLocaleLowerCase();
	const porkSignal = /\b(pork|bacon|ham|lard|pancetta|prosciutto)\b/.test(allSourceText);
	const alcoholSignal = /\b(alcohol|beer|wine|rum|vodka|gin|whisky|whiskey|bourbon|brandy|cognac|liqueur|tequila|sake|sherry|vermouth)\b/.test(allSourceText);

	return porkSignal || alcoholSignal;
}

function makeDataset(
	rows: SourceRecord[],
	category: RecipeCategory,
	ingredientCount: number,
	firstRecipeId: number,
	firstIngredientId: number
): { dataset: RecipeDataset; nextRecipeId: number; nextIngredientId: number } {
	let recipeId = firstRecipeId;
	let ingredientId = firstIngredientId;
	const recipes: Recipe[] = [];
	const ingredients: Ingredient[] = [];

	for (const row of rows) {
		const id = recipeId++;
		const title = value(row, category === 'meal' ? 'strMeal' : 'strDrink');
		if (!title) continue;

		recipes.push({
			id,
			title,
			category,
			subcategory: value(row, 'strCategory'),
			country: value(row, 'strCountry'),
			instructions: value(row, 'strInstructions') ?? '',
			tags: value(row, 'strTags'),
			thumbnail: value(row, category === 'meal' ? 'strMealThumb' : 'strDrinkThumb'),
			tutorial_video: value(row, category === 'meal' ? 'strYoutube' : 'strVideo'),
			haram: hasHaramSignal(row, category, ingredientCount),
			glass_type: category === 'drink' ? value(row, 'strGlass') : null
		});

		for (let slot = 1; slot <= ingredientCount; slot++) {
			const name = value(row, `strIngredient${slot}`);
			if (!name) continue;
			ingredients.push({
				id: ingredientId++,
				recipe_id: id,
				position: slot,
				name,
				measure: value(row, `strMeasure${slot}`)
			});
		}
	}

	return {
		dataset: { recipes, ingredients },
		nextRecipeId: recipeId,
		nextIngredientId: ingredientId
	};
}

async function readSource(path: string, collectionKey: 'meals' | 'drinks'): Promise<SourceRecord[]> {
	const envelope = JSON.parse(await readFile(path, 'utf8')) as SourceEnvelope;
	const rows = envelope[collectionKey];
	if (!Array.isArray(rows)) throw new Error(`Expected ${collectionKey} array in ${path}`);
	return rows;
}

async function readLonumedhu(): Promise<LonumedhuRecipe[]> {
	try {
		const envelope = JSON.parse(await readFile(resolve(rawDir, 'lonumedhu-recipes.json'), 'utf8')) as LonumedhuEnvelope;
		return Array.isArray(envelope.recipes) ? envelope.recipes : [];
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
}

async function readExistingIngredientIds(): Promise<{ ids: Map<string, number>; nextId: number }> {
	const ids = new Map<string, number>();
	for (const filename of ['meals.json', 'drinks.json']) {
		try {
			const dataset = JSON.parse(await readFile(resolve(outputDir, filename), 'utf8')) as RecipeDataset;
			for (const ingredient of dataset.ingredients) ids.set(`${ingredient.recipe_id}:${ingredient.position}`, ingredient.id);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	return { ids, nextId: Math.max(0, ...ids.values()) + 1 };
}

function isLonumedhuDrink(recipe: LonumedhuRecipe): boolean {
	return recipe.categories.some((category) => /\b(drinks?|beverages?)\b/i.test(category));
}

function appendLonumedhu(
	base: { dataset: RecipeDataset; nextRecipeId: number; nextIngredientId: number },
	rows: LonumedhuRecipe[],
	category: RecipeCategory
): void {
	for (const row of rows) {
		const id = base.nextRecipeId++;
	base.dataset.recipes.push({
			id,
			title: row.title,
			category,
			subcategory: row.categories[0] ?? null,
			country: null,
			instructions: filterLonumedhuInstructions(row.instructions).join('\n\n'),
			tags: row.categories.join(','),
			thumbnail: row.image,
			tutorial_video: null,
			haram: false,
			glass_type: null
		});
		for (const [index, ingredient] of row.ingredients.entries()) {
			const normalized = typeof ingredient === 'string'
				? { name: ingredient, measure: null }
				: ingredient;
			if (!normalized.name.trim()) continue;
			base.dataset.ingredients.push({
				id: base.nextIngredientId++,
				recipe_id: id,
				position: index + 1,
				name: normalized.name,
				measure: normalized.measure
			});
		}
	}
}

const [mealRows, drinkRows, lonumedhuRows] = await Promise.all([
	readSource(resolve(rawDir, 'themealdb-meals.json'), 'meals'),
	readSource(resolve(rawDir, 'thecocktaildb-drinks.json'), 'drinks'),
	readLonumedhu()
]);
const existingIngredients = await readExistingIngredientIds();

const meals = makeDataset(mealRows, 'meal', 20, 1, 1);
const lonumedhuDrinks = lonumedhuRows.filter(isLonumedhuDrink);
const lonumedhuMeals = lonumedhuRows.filter((recipe) => !isLonumedhuDrink(recipe));
appendLonumedhu(meals, lonumedhuMeals, 'meal');
const drinks = makeDataset(drinkRows, 'drink', 15, meals.nextRecipeId, meals.nextIngredientId);
appendLonumedhu(drinks, lonumedhuDrinks, 'drink');
let nextIngredientId = existingIngredients.nextId;
for (const ingredient of [...meals.dataset.ingredients, ...drinks.dataset.ingredients]) {
	ingredient.id = existingIngredients.ids.get(`${ingredient.recipe_id}:${ingredient.position}`) ?? nextIngredientId++;
}
const backgroundImages = [...meals.dataset.recipes, ...drinks.dataset.recipes]
	.filter((recipe) => recipe.haram === false && recipe.thumbnail)
	.map(({ id, category, thumbnail }) => ({ id, category, thumbnail }));

await mkdir(outputDir, { recursive: true });
await Promise.all([
	writeFile(resolve(outputDir, 'meals.json'), `${JSON.stringify(meals.dataset, null, 2)}\n`, 'utf8'),
	writeFile(resolve(outputDir, 'drinks.json'), `${JSON.stringify(drinks.dataset, null, 2)}\n`, 'utf8'),
	writeFile(resolve(outputDir, 'home-background.json'), `${JSON.stringify(backgroundImages)}\n`, 'utf8')
]);

console.log(
	`Built ${meals.dataset.recipes.length} meal recipes and ${drinks.dataset.recipes.length} drink recipes (including ${lonumedhuMeals.length + lonumedhuDrinks.length} Lonumedhu recipes) with ${meals.dataset.ingredients.length + drinks.dataset.ingredients.length} ingredient rows.`
);
