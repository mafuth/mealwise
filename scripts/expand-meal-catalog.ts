import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	filterMeals,
	getMealById,
	getMealCategories,
	getMealDbList,
	type Meal,
	type MealDbCollection
} from '../src/lib/mealdb.ts';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(projectRoot, 'raw/themealdb-meals.json');
const collection = JSON.parse(await readFile(outputPath, 'utf8')) as MealDbCollection;

const [categoryList, areaList, ingredientList, categoryDetails] = await Promise.all([
	getMealDbList('c'),
	getMealDbList('a'),
	getMealDbList('i'),
	getMealCategories()
]);
const categories = [...new Set([
	...categoryList.map((row) => row.strCategory),
	...categoryDetails.map((row) => row.strCategory)
].filter((value): value is string => Boolean(value)))];
const areas = [...new Set(areaList.map((row) => row.strArea).filter((value): value is string => Boolean(value)))];
const ingredients = [...new Set(ingredientList.map((row) => row.strIngredient).filter((value): value is string => Boolean(value)))];

const allWork = [
	...categories.map((value) => ({ kind: 'c' as const, value })),
	...areas.map((value) => ({ kind: 'a' as const, value })),
	...ingredients.map((value) => ({ kind: 'i' as const, value }))
];
const previousErrors = collection.coverage.filterErrors ?? [];
const work = previousErrors.length
	? previousErrors.map((item) => ({ kind: item.kind as 'c' | 'a' | 'i', value: item.value }))
	: allWork;
const discovered = new Map<string, { idMeal: string; strMeal: string; strMealThumb: string }>();
const errors: Array<{ kind: string; value: string; error: string }> = [];
let cursor = 0;
let completed = 0;
const concurrency = previousErrors.length ? 1 : 2;

async function worker(): Promise<void> {
	while (true) {
		const index = cursor++;
		if (index >= work.length) return;
		const item = work[index];
		try {
			for (const meal of await filterMeals(item.kind, item.value)) discovered.set(meal.idMeal, meal);
		} catch (error) {
			errors.push({ kind: item.kind, value: item.value, error: error instanceof Error ? error.message : String(error) });
		}
		completed += 1;
		if (completed % 25 === 0 || completed === work.length) {
			process.stdout.write(`\rSearched filters ${completed}/${work.length} · ${discovered.size} unique meals   `);
		}
		if (concurrency === 1 && index < work.length - 1) await new Promise((resolve) => setTimeout(resolve, 500));
	}
}

await Promise.all(Array.from({ length: Math.min(concurrency, work.length) }, worker));
process.stdout.write('\n');

const existingIds = new Set(collection.meals.map((meal) => meal.idMeal));
const missingIds = [...discovered.keys()].filter((id) => !existingIds.has(id));
const additionalMeals: Meal[] = [];
const lookupErrors: Array<{ idMeal: string; error: string }> = [];
for (let index = 0; index < missingIds.length; index += 1) {
	const idMeal = missingIds[index];
	try {
		const meal = await getMealById(idMeal);
		if (meal) additionalMeals.push(meal);
		else lookupErrors.push({ idMeal, error: 'No meal returned for this ID' });
	} catch (error) {
		lookupErrors.push({ idMeal, error: error instanceof Error ? error.message : String(error) });
	}
	if ((index + 1) % 25 === 0 || index + 1 === missingIds.length) {
		process.stdout.write(`\rHydrating additional recipes ${index + 1}/${missingIds.length}   `);
	}
}
if (missingIds.length) process.stdout.write('\n');

collection.meals.push(...additionalMeals);
collection.meals.sort((a, b) => a.strMeal.localeCompare(b.strMeal) || a.idMeal.localeCompare(b.idMeal));
collection.collectedAt = new Date().toISOString();
collection.coverage = {
	...collection.coverage,
	discovered: collection.meals.length + lookupErrors.length,
	fetched: collection.meals.length,
	failedLookups: [...collection.coverage.failedLookups, ...lookupErrors],
	categorySearches: categories.length,
	areaSearches: areas.length,
	ingredientSearches: ingredients.length,
	categoryNames: categories,
	areaNames: areas,
	ingredientNames: ingredients,
	filterMealsDiscovered: Math.max(collection.coverage.filterMealsDiscovered ?? 0, discovered.size),
	additionalRecipesFound: (collection.coverage.additionalRecipesFound ?? 0) + additionalMeals.length,
	filterErrors: errors,
	method: 'Searched every English first letter, enumerated the category, area, and ingredient lists (plus category details), queried each free V1 category, area, and single-ingredient filter, and hydrated discovered IDs.',
	limitation: 'This file contains unique meals discoverable through the free V1 first-letter searches and category, area, and single-ingredient filters. TheMealDB documents full database listing as a premium feature, so free API results cannot be verified as a complete database export.'
};

await writeFile(outputPath, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');
console.log(`Saved ${collection.meals.length} recipes (${additionalMeals.length} new); ${errors.length} filter errors; ${lookupErrors.length} new lookup errors.`);
if (errors.length) console.warn('Filter errors are recorded in the JSON coverage.filterErrors field.');
