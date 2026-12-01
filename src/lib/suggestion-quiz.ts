import questionBank from '../../static/data/quiz-question-bank.json';
import { getIngredientsForRecipe, getRecipeHref, queryRecipes, type Ingredient, type Recipe, type RecipeCatalog } from './recipe';

export type QuizQuestion = (typeof questionBank.categories)[keyof typeof questionBank.categories]['questions'][number];
export type QuizAnswer = { questionId: string; questionText?: string; answer?: string | number | string[] | null };
export type SwipeAnswer = { recipeId: number; direction: 'yay' | 'nay' };
export type RankedRecipe = Recipe & {
	fitPercent: number;
	availableCount: number;
	totalCount: number;
	missingIngredients: Ingredient[];
	reasons: string[];
	href: string;
};

const categories = questionBank.categories as Record<string, { questions: QuizQuestion[] }>;
const questions = Object.entries(categories).flatMap(([category, group]) => group.questions.map((question) => ({ ...question, category })));
const byId = new Map(questions.map((question) => [question.id, question]));
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const normalize = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const matches = (a: string, b: string) => !!a && !!b && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `));
const asksAboutIngredientAvailability = (question: QuizQuestion) => 'tags' in question && Array.isArray(question.tags) && question.tags.includes('ingredient_availability');

/** Pick fresh questions; always start with intent and ask for ingredients once per round. */
export function getSuggestionQuestions(answered: readonly QuizAnswer[] = [], count = 5, preferredCategories: readonly string[] = []): typeof questions {
	const answeredQuestions = answered.map((item) => byId.get(item.questionId)).filter((q): q is (typeof questions)[number] => !!q);
	const answeredCategories = new Set(answeredQuestions.map((q) => q.category));
	const seenGroups = new Set(answeredQuestions.map((q) => q.randomGroup).filter((group): group is string => !!group));
	const answeredPantry = answeredQuestions.some((q) => q.category === 'pantry' || asksAboutIngredientAvailability(q));
	const seen = new Set(answered.map((item) => item.questionId));
	const seenWording = new Set(answered.map((item) => normalize(item.questionText ?? '')).filter(Boolean));
	const usedGroups = new Set<string>(seenGroups);
	const result: typeof questions = [];
	const add = (pool: typeof questions) => {
		const candidates = pool.filter((q) => !seen.has(q.id) && !result.some((chosen) => chosen.category === q.category) && !(q.randomGroup && usedGroups.has(q.randomGroup)));
		if (!candidates.length) return;
		const chosen = candidates[Math.floor(Math.random() * candidates.length)];
		const variations = 'variations' in chosen && Array.isArray(chosen.variations) ? chosen.variations : [chosen.question];
		const freshVariations = variations.filter((text) => !seenWording.has(normalize(text)) && !result.some((previous) => normalize(previous.question) === normalize(text)));
		const wording = freshVariations.length ? freshVariations : variations;
		result.push({ ...chosen, question: wording[Math.floor(Math.random() * wording.length)] });
		if (chosen.randomGroup) usedGroups.add(chosen.randomGroup);
	};
	if (!answeredCategories.has('intent')) add(questions.filter((q) => q.category === 'intent' && q.id.startsWith('intent_')));
	if (!answeredPantry) add(questions.filter((q) => q.category === 'pantry' && q.type === 'suggestor'));
	if (answered.length === 0 && count >= 3) add(questions.filter((q) => ['time', 'hunger', 'occasion', 'effort'].includes(q.category)));
	for (const category of preferredCategories) {
		if (result.length >= count || answeredCategories.has(category)) continue;
		add(questions.filter((q) => q.category === category && q.type !== 'suggestor' && !asksAboutIngredientAvailability(q)));
	}
	while (result.length < count) {
		const before = result.length;
		add(questions.filter((q) => q.category !== 'intent' && q.category !== 'craving' && q.type !== 'suggestor' && !(asksAboutIngredientAvailability(q) && (answeredPantry || result.some(asksAboutIngredientAvailability)))));
		if (before === result.length) break;
	}
	const round = result.slice(0, count);
	if (answered.length === 0 && preferredCategories.length === 0) {
		for (let index = round.length - 1; index > 0; index--) {
			const swap = Math.floor(Math.random() * (index + 1));
			[round[index], round[swap]] = [round[swap], round[index]];
		}
		const openingCategories = new Set(['intent', 'time', 'hunger', 'occasion', 'effort']);
		if (!openingCategories.has(round[0]?.category)) {
			const alternatives = round.map((question, index) => openingCategories.has(question.category) ? index : -1).filter((index) => index > 0);
			const opening = alternatives[Math.floor(Math.random() * alternatives.length)];
			if (opening !== undefined) [round[0], round[opening]] = [round[opening], round[0]];
		}
	}
	return round;
}

/** Prioritize the next question categories from the answer just given. */
export function getAdaptiveQuestionCategories(answered: readonly QuizAnswer[], latest: QuizAnswer): string[] {
	const question = byId.get(latest.questionId);
	if (!question) return ['craving', 'meal_style', 'drink_style', 'shopping', 'diet', 'occasion'];
	const selected = question.type === 'mcq' && typeof latest.answer === 'string'
		? question.answers?.find((option) => option.label === latest.answer)
		: undefined;
	const tags = (selected?.tags ?? {}) as Record<string, unknown>;
	const intent = answered.map((item) => {
		const priorQuestion = byId.get(item.questionId);
		const option = priorQuestion?.type === 'mcq' && typeof item.answer === 'string'
			? priorQuestion.answers?.find((candidate) => candidate.label === item.answer)
			: undefined;
		return option?.tags as Record<string, unknown> | undefined;
	}).find((value) => value && ('meal' in value || 'drink' in value));
	const wantsMeal = Number(intent?.meal ?? 50) >= Number(intent?.drink ?? 50);
	const wantsDrink = Number(intent?.drink ?? 50) >= Number(intent?.meal ?? 50);
	const styles = [...(wantsMeal ? ['meal_style'] : []), ...(wantsDrink ? ['drink_style'] : [])];
	const tagKeys = Object.keys(tags);
	if (question.category === 'intent') return [...(wantsMeal ? ['meal_style', 'hunger'] : []), ...(wantsDrink ? ['drink_style'] : []), 'pantry', 'craving', 'occasion'];
	if (question.category === 'pantry') return ['shopping', ...styles, 'craving', 'diet', 'time'];
	if (question.category === 'craving') {
		const drinkCue = tagKeys.some((key) => ['sweet', 'fruity', 'citrus', 'cold', 'creamy'].includes(key));
		const mealCue = tagKeys.some((key) => ['savory', 'crispy', 'warm', 'spicy', 'comfort', 'filling'].includes(key));
		return [...(drinkCue && !mealCue ? ['drink_style', 'novelty'] : mealCue && !drinkCue ? ['meal_style', 'hunger'] : styles), 'pantry', 'shopping', 'occasion'];
	}
	if (question.category === 'hunger') return ['meal_style', 'pantry', 'shopping', 'craving', 'occasion'];
	if (question.category === 'time' || question.category === 'effort') return ['shopping', ...styles, 'pantry', 'craving', 'diet'];
	if (question.category === 'meal_style') return ['craving', 'shopping', 'diet', 'occasion', 'novelty'];
	if (question.category === 'drink_style') return ['craving', 'novelty', 'occasion', 'shopping', 'diet'];
	if (question.category === 'shopping') return ['pantry', ...styles, 'diet', 'craving', 'time'];
	if (question.category === 'diet') return [...styles, 'pantry', 'shopping', 'craving', 'occasion'];
	if (question.category === 'occasion') return [...styles, 'craving', 'novelty', 'shopping', 'time'];
	if (question.category === 'novelty') return [...styles, 'craving', 'occasion', 'pantry', 'diet'];
	return [...styles, 'craving', 'pantry', 'shopping', 'occasion', 'novelty'];
}

/** Swipes decide which unanswered areas of the current mood to clarify. */
export function getSwipeFollowUpQuestions(catalog: RecipeCatalog, answered: readonly QuizAnswer[], swipes: readonly SwipeAnswer[], count = 3): typeof questions {
	const byRecipe = new Map(catalog.recipes.map((recipe) => [recipe.id, recipe]));
	const likes = swipes.filter((swipe) => swipe.direction === 'yay').map((swipe) => byRecipe.get(swipe.recipeId)).filter((recipe): recipe is Recipe => !!recipe);
	const mealLikes = likes.filter((recipe) => recipe.category === 'meal').length;
	const drinkLikes = likes.length - mealLikes;
	const preferred = mealLikes > drinkLikes ? ['meal_style', 'hunger', 'drink_style'] : drinkLikes > mealLikes ? ['drink_style', 'meal_style', 'hunger'] : likes.length ? ['meal_style', 'drink_style', 'occasion'] : ['novelty', 'occasion', 'time'];
	return getSuggestionQuestions(answered, count, [...preferred, 'time', 'effort', 'shopping', 'diet']);
}

/** The suggestor list is derived from the supplied catalog, never stored in the question bank. */
export function getIngredientSuggestions(catalog: RecipeCatalog, search = '', limit = 30): string[] {
	const ids = new Set(queryRecipes(catalog).map((r) => r.id));
	const term = normalize(search);
	const counts = new Map<string, { name: string; count: number }>();
	for (const ingredient of catalog.ingredients) {
		if (!ids.has(ingredient.recipe_id)) continue;
		const name = ingredient.name.trim();
		if (!name) continue;
		const key = normalize(name);
		const entry = counts.get(key);
		counts.set(key, { name: entry && !/^[A-Z]/.test(name) ? entry.name : name, count: (entry?.count ?? 0) + 1 });
	}
	return [...counts.entries()].filter(([key]) => key.includes(term))
		.sort((a, b) => Number(b[0] === term) - Number(a[0] === term) || b[1].count - a[1].count || a[1].name.localeCompare(b[1].name))
		.slice(0, limit).map(([, entry]) => entry.name);
}

/** A fresh mix of familiar ingredients for an empty picker. */
export function getDefaultIngredientSuggestions(catalog: RecipeCatalog, limit = 8): string[] {
	const popular = getIngredientSuggestions(catalog, '', 80);
	for (let index = popular.length - 1; index > 0; index--) {
		const swap = Math.floor(Math.random() * (index + 1));
		[popular[index], popular[swap]] = [popular[swap], popular[index]];
	}
	return popular.slice(0, limit);
}

/** Returns recipes in descending fit order. Supply the catalog loaded by the page server. */
export function rankSuggestionRecipes(catalog: RecipeCatalog, answers: readonly QuizAnswer[], swipes: readonly SwipeAnswer[] = [], limit = 20): RankedRecipe[] {
	const signals = answers.flatMap(({ questionId, answer }) => {
		const question = byId.get(questionId);
		if (!question || answer == null) return [];
		const selected = question.type === 'mcq' && typeof answer === 'string'
			? question.answers?.find((option) => option.label === answer) : undefined;
		return [{ category: question.category, answer, tags: (selected?.tags ?? {}) as Record<string, unknown>, weight: question.weight ?? 1 }];
	});
	const intent = signals.find((s) => s.category === 'intent' && ('meal' in s.tags || 'drink' in s.tags));
	const feedback = swipes.map((swipe) => ({ ...swipe, recipe: catalog.recipes.find((recipe) => recipe.id === swipe.recipeId) })).filter((item) => !!item.recipe);
	const ingredientsByRecipe = new Map<number, Ingredient[]>();
	for (const ingredient of catalog.ingredients) {
		const list = ingredientsByRecipe.get(ingredient.recipe_id) ?? [];
		list.push(ingredient);
		ingredientsByRecipe.set(ingredient.recipe_id, list);
	}
	const feedbackIngredients = new Map(feedback.map((item) => [item.recipeId, new Set((ingredientsByRecipe.get(item.recipeId) ?? []).map((ingredient) => normalize(ingredient.name)))]));
	const selectedIngredients = (category: string) => signals.filter((s) => s.category === category && Array.isArray(s.answer)).flatMap((s) => s.answer as string[]).map(normalize);
	const pantry = selectedIngredients('pantry');
	const cravings = selectedIngredients('craving');
	const maxMissing = signals.map((s) => s.tags.maxMissing).find((n): n is number => typeof n === 'number');
	const slider = (category: string) => signals.find((s) => s.category === category && typeof s.answer === 'number')?.answer as number | undefined;
	const hunger = slider('hunger');
	const time = slider('time');
	const effort = slider('effort');
	return queryRecipes(catalog).flatMap((recipe) => {
		const ingredients = [...new Map(getIngredientsForRecipe(catalog, recipe.id).map((i) => [normalize(i.name), i])).values()];
		const matched = ingredients.filter((i) => pantry.some((p) => matches(p, normalize(i.name))));
		const missing = ingredients.filter((i) => !matched.includes(i));
		const text = normalize([recipe.title, recipe.subcategory, recipe.country, recipe.tags, ...ingredients.map((i) => i.name)].filter(Boolean).join(' '));
		let earned = 0, possible = 0;
		const score = (points: number, weight: number) => { earned += clamp(points) * weight; possible += 100 * weight; };
		const reasons: string[] = [];
		if (intent) score(Number(recipe.category === 'meal' ? intent.tags.meal ?? 50 : intent.tags.drink ?? 50), 1.5);
		if (pantry.length) { score(ingredients.length ? matched.length / ingredients.length * 100 : 0, 3); reasons.push(`${matched.length} of ${ingredients.length} ingredients available`); }
		if (pantry.length && maxMissing !== undefined) score(missing.length <= maxMissing ? 100 : 100 - (missing.length - maxMissing) * 20, 1);
		if (cravings.length) { const hits = cravings.filter((c) => matches(c, text)).length; score(hits / cravings.length * 100, 4); if (hits) reasons.push('Matches your ingredient craving'); }
		for (const signal of signals) {
			if (signal.category === 'intent' || Array.isArray(signal.answer)) continue;
			for (const [key, value] of Object.entries(signal.tags)) {
				if (key === 'ingredient' && typeof value === 'string') score(matches(normalize(value), text) ? 100 : 0, signal.weight * 2);
				else if (['format', 'protein', 'fruit', 'teaCoffee', 'temperature'].includes(key) && typeof value === 'string') score(text.includes(normalize(value)) ? 100 : 35, signal.weight);
				else if (['crispy','creamy','fruity','citrus','garlic','tomato','herby','spicy','sweet','savory','warm','cold','comfort','tangy','bold','mild','fresh','celebration','practical','novelty','refreshing','carbonated','fancy','simple','juicy','smoky','saucy','snackable','shareable','casual','dateNight','selfTreat'].includes(key) && typeof value === 'number') score(text.includes(normalize(key) ) ? value : 100 - value, signal.weight * .5);
			}
		}
		// The datasets do not provide prep time or effort. Step count is a modest proxy, not a claimed duration.
		const steps = recipe.steps?.length ?? 0;
		if (time !== undefined) score(clamp(100 - Math.max(0, steps - time) * 12), 1);
		if (effort !== undefined) score(clamp(100 - Math.max(0, steps - effort) * 12), 1);
		if (hunger !== undefined && recipe.category === 'meal') score(clamp(100 - Math.abs(hunger - Math.min(10, 2 + ingredients.length / 2)) * 10), .5);
		if (feedback.length) {
			const ingredientNames = new Set(ingredients.map((ingredient) => normalize(ingredient.name)));
			let preference = 0;
			let totalWeight = 0;
			for (const item of feedback) {
				const liked = item.recipe!;
				const otherIngredients = feedbackIngredients.get(item.recipeId) ?? new Set<string>();
				const overlap = [...ingredientNames].filter((name) => otherIngredients.has(name)).length;
				const ingredientSimilarity = overlap / Math.max(1, new Set([...ingredientNames, ...otherIngredients]).size);
				const similarity = (recipe.category === liked.category ? .25 : 0) + (recipe.subcategory && recipe.subcategory === liked.subcategory ? .25 : 0) + ingredientSimilarity * .5;
				preference += (item.direction === 'yay' ? 1 : -1) * (recipe.id === item.recipeId ? 1 : similarity);
				totalWeight += 1;
			}
			score(50 + preference / totalWeight * 50, 3);
			if (preference > .2 && !feedback.some((item) => item.recipeId === recipe.id)) reasons.unshift('Similar to recipes you liked');
		}
		const baseFit = possible ? earned / possible * 100 : 50;
		const exactSwipe = feedback.find((item) => item.recipeId === recipe.id);
		return [{ ...recipe, fitPercent: Math.round(clamp(baseFit + (exactSwipe?.direction === 'yay' ? 15 : exactSwipe?.direction === 'nay' ? -15 : 0))), availableCount: matched.length, totalCount: ingredients.length, missingIngredients: missing, reasons, href: getRecipeHref(recipe) }];
	}).sort((a, b) => b.fitPercent - a.fitPercent || b.availableCount - a.availableCount || a.title.localeCompare(b.title)).slice(0, Math.max(0, limit));
}
