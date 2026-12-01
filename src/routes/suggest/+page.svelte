<script lang="ts">
	import { ArrowLeft, Search } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { Button } from '#lib/components/ui/button';
	import * as Input from '#lib/components/ui/input';
	import RecipeCard from '#lib/components/RecipeCard.svelte';
	import Mascot from '#lib/components/Mascot.svelte';
	import { getAdaptiveQuestionCategories, getDefaultIngredientSuggestions, getIngredientSuggestions, getSuggestionQuestions, getSwipeFollowUpQuestions, rankSuggestionRecipes, type QuizAnswer, type RankedRecipe, type SwipeAnswer } from '#lib/suggestion-quiz';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let answers = $state<QuizAnswer[]>([]);
	let questions = $state(untrack(() => data.questions));
	let initialOpening = $state(untrack(() => data.questions[0]?.category));
	let step = $state(0);
	let phase = $state<'quiz' | 'cards' | 'results'>('quiz');
	let quizRound = $state<'initial' | 'followup'>('initial');
	let answeredThisRound = $state(0);
	let preparing = $state(false);
	let ingredientQuery = $state('');
	let defaultIngredients = $derived(data.defaultIngredients);
	let selectedIngredients = $state<string[]>([]);
	let sliderValue = $state(5);
	let cardIndex = $state(0);
	let swipes = $state<SwipeAnswer[]>([]);
	let initialDeck = $state<RankedRecipe[]>([]);
	let resultFilter = $state<'all' | 'meal' | 'drink'>('all');
	let visibleCount = $state(24);
	let pointerStart = $state<{ x: number; y: number } | null>(null);
	let drag = $state({ x: 0, y: 0, rotation: 0, active: false, leaving: false });
	let swipeTimer: ReturnType<typeof setTimeout> | undefined;
	let ranked = $state<RankedRecipe[]>([]);
	let results = $derived(ranked.filter((recipe) => resultFilter === 'all' || recipe.category === resultFilter).sort((a, b) => Number(swipes.some((swipe) => swipe.recipeId === b.id && swipe.direction === 'yay')) - Number(swipes.some((swipe) => swipe.recipeId === a.id && swipe.direction === 'yay')) || b.fitPercent - a.fitPercent));
	let card = $derived(initialDeck[cardIndex]);
	let question = $derived(questions[step]);
	let suggestions = $derived((ingredientQuery.trim() ? getIngredientSuggestions(data.catalog, ingredientQuery, 8) : defaultIngredients).filter((name) => !selectedIngredients.includes(name)));

	function addIngredient(ingredient: string) {
		if (selectedIngredients.includes(ingredient)) return;
		selectedIngredients = [...selectedIngredients, ingredient];
		ingredientQuery = '';
	}

	function buildSwipeDeck(recipes: RankedRecipe[]): RankedRecipe[] {
		const pickVaried = (items: RankedRecipe[], count: number) => {
			const pool = [...items.slice(0, 20)];
			for (let index = pool.length - 1; index > 0; index -= 1) {
				const other = Math.floor(Math.random() * (index + 1));
				[pool[index], pool[other]] = [pool[other], pool[index]];
			}
			return pool.slice(0, count);
		};
		const meals = pickVaried(recipes.filter((recipe) => recipe.category === 'meal'), 4);
		const drinks = pickVaried(recipes.filter((recipe) => recipe.category === 'drink'), 4);
		const deck: RankedRecipe[] = [];
		for (let index = 0; index < Math.max(meals.length, drinks.length); index += 1) {
			if (meals[index]) deck.push(meals[index]);
			if (drinks[index]) deck.push(drinks[index]);
		}
		return deck;
	}

	async function advance(answer: string | number | string[] | null) {
		if (!question || preparing) return;
		preparing = true;
		// Yield a frame so the preparation state paints before doing catalog ranking.
		await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		const currentAnswer: QuizAnswer = { questionId: question.id, questionText: question.question, answer };
		const nextAnswers = [...answers, currentAnswer];
		answers = nextAnswers;
		answeredThisRound += 1;
		selectedIngredients = [];
		ingredientQuery = '';
		sliderValue = 5;
		const roundLength = quizRound === 'initial' ? 5 : 3;
		const remaining = roundLength - answeredThisRound;
		const nextQuestions = remaining > 0
			? getSuggestionQuestions(nextAnswers, remaining, getAdaptiveQuestionCategories(nextAnswers, currentAnswer))
			: [];
		if (nextQuestions.length) {
			questions = [...questions.slice(0, step + 1), ...nextQuestions];
			step += 1;
			ranked = rankSuggestionRecipes(data.catalog, nextAnswers, swipes, 2500);
		} else if (quizRound === 'initial') {
			const rankedForDeck = rankSuggestionRecipes(data.catalog, nextAnswers, [], 2500);
			ranked = rankedForDeck;
			initialDeck = buildSwipeDeck(rankedForDeck);
			cardIndex = 0;
			phase = initialDeck.length ? 'cards' : 'results';
		} else { ranked = rankSuggestionRecipes(data.catalog, nextAnswers, swipes, 2500); phase = 'results'; visibleCount = 24; }
		preparing = false;
	}
	function swipe(direction: 'yay' | 'nay') {
		if (!card || drag.leaving) return;
		const recipeId = card.id;
		const sign = direction === 'yay' ? 1 : -1;
		drag = { x: sign * 900, y: 100, rotation: sign * 24, active: false, leaving: true };
		swipeTimer = window.setTimeout(() => {
			swipes = [...swipes, { recipeId, direction }];
			cardIndex += 1;
			drag = { x: 0, y: 0, rotation: 0, active: false, leaving: false };
			if (cardIndex >= initialDeck.length) moreQuestions();
		}, 260);
	}
	function moreQuestions() {
		const next = getSwipeFollowUpQuestions(data.catalog, answers, swipes, 3);
		if (!next.length) { phase = 'results'; return; }
		questions = next;
		step = 0;
		quizRound = 'followup';
		answeredThisRound = 0;
		phase = 'quiz';
	}
	function restart() {
		preparing = false;
		if (swipeTimer) window.clearTimeout(swipeTimer);
		const previousOpening = initialOpening;
		answers = []; swipes = []; initialDeck = []; resultFilter = 'all'; visibleCount = 24; selectedIngredients = []; ingredientQuery = ''; sliderValue = 5; pointerStart = null; drag = { x: 0, y: 0, rotation: 0, active: false, leaving: false };
		const nextQuestions = getSuggestionQuestions([], 5);
		ranked = [];
		if (nextQuestions[0]?.category === previousOpening) {
			const alternative = nextQuestions.findIndex((item) => item.category !== previousOpening && ['intent', 'time', 'hunger', 'occasion', 'effort'].includes(item.category));
			if (alternative > 0) [nextQuestions[0], nextQuestions[alternative]] = [nextQuestions[alternative], nextQuestions[0]];
		}
		questions = nextQuestions;
		initialOpening = nextQuestions[0]?.category;
		defaultIngredients = getDefaultIngredientSuggestions(data.catalog);
		step = 0; cardIndex = 0; quizRound = 'initial'; answeredThisRound = 0; phase = 'quiz';
	}
	function onPointerMove(event: PointerEvent) {
		if (!pointerStart || drag.leaving) return;
		const x = event.clientX - pointerStart.x;
		const y = event.clientY - pointerStart.y;
		drag = { x, y, rotation: x * 0.055, active: true, leaving: false };
	}
	function onPointerUp() {
		if (!pointerStart) return;
		const distance = drag.x;
		pointerStart = null;
		if (Math.abs(distance) > 110) swipe(distance > 0 ? 'yay' : 'nay');
		else drag = { x: 0, y: 0, rotation: 0, active: false, leaving: false };
	}
</script>

<svelte:head>
	<title>Pick something to make · Mealwise</title>
	<meta name="description" content="Answer a few questions, swipe on ideas, and choose a meal or drink that fits your mood." />
</svelte:head>

<main class={['suggest-page', { swiping: phase === 'cards' }]}>
	<header class="topbar"><Button href="/" variant="ghost" class="back-link"><ArrowLeft size={18} strokeWidth={2} aria-hidden="true" /><span>Back</span></Button></header>
	<div class={['shell', { wide: phase === 'results' }]}>
		{#if phase === 'quiz' && preparing}
			<section class="preparing-card" role="status" aria-live="polite" aria-busy="true">
				<Mascot animation="loading" size={120} decorative />
				<div><h2>Finding your next question…</h2><p>Putting your answers to work.</p></div>
			</section>
		{:else if phase === 'quiz' && question}
			<section class="quiz-card" aria-label="Recipe quiz">
				{#if quizRound === 'followup'}<span class="eyebrow">A LITTLE MORE ABOUT YOUR MOOD</span>{/if}
				<div class="card-top"><span>Question {step + 1} of {questions.length}</span><span>{Math.round(step / questions.length * 100)}% there</span></div>
				<div class="progress"><span style:width={`${step / questions.length * 100}%`}></span></div>
				{#if answers.length && ranked[0]}
					<div class="live-match" aria-live="polite">
						<span>Current best match</span>
						<strong>{ranked[0].title}</strong>
						<small>{ranked[0].category === 'meal' ? 'Meal' : 'Drink'} · {ranked[0].fitPercent}% fit</small>
					</div>
				{/if}
				<h2>{question.question}</h2>
				{#if question.type === 'mcq' && question.answers}
					<div class="choices">{#each question.answers as option (option.label)}<Button variant="outline" class="choice" onclick={() => advance(option.label)}>{option.label}</Button>{/each}</div>
				{:else if question.type === 'slider'}
					<div class="slider-wrap"><strong>{sliderValue}<small>/ 10</small></strong><input aria-label={question.question} type="range" min="1" max="10" bind:value={sliderValue} /><div class="ends"><span>{question.slider?.lowLabel}</span><span>{question.slider?.highLabel}</span></div><Button class="quiz-action" onclick={() => advance(Number(sliderValue))}>Keep going →</Button></div>
				{:else if question.type === 'suggestor'}
					<div class="suggestor">
						<div class="ingredient-search" role="search">
							<label class="sr-only" for="ingredient-search">Search recipe ingredients</label>
							<Search class="ingredient-search-icon" size={21} strokeWidth={2} aria-hidden="true" />
							<Input.Root id="ingredient-search" type="search" bind:value={ingredientQuery} onkeydown={(event) => { if (event.key === 'Enter' && suggestions[0]) { event.preventDefault(); addIngredient(suggestions[0]); } }} placeholder="Try tomato, rice, chicken…" class="ingredient-search-input rounded-full border-border bg-card shadow-sm" autocomplete="off" />
						</div>
						<p class="picker-hint">Search or choose an ingredient. Add as many as you like.</p>
						{#if selectedIngredients.length}<div class="selected" aria-label="Selected ingredients">{#each selectedIngredients as ingredient (ingredient)}<button aria-label={`Remove ${ingredient}`} onclick={() => selectedIngredients = selectedIngredients.filter((item) => item !== ingredient)}>{ingredient} ×</button>{/each}</div>{/if}
						<div class="suggestions" aria-label={ingredientQuery.trim() ? 'Matching ingredients' : 'Popular ingredients'}>
							{#if suggestions.length}{#each suggestions as ingredient (ingredient)}<button onclick={() => addIngredient(ingredient)}>{ingredient}<span aria-hidden="true">＋</span></button>{/each}
							{:else}<p>No matching ingredients. Try a shorter search.</p>{/if}
						</div>
						{#if selectedIngredients.length}<Button class="use-ingredients" onclick={() => advance(selectedIngredients)}>Use these ingredients →</Button>{:else}<Button variant="outline" class="skip-choice" onclick={() => advance(null)}>Skip this one →</Button>{/if}
					</div>
				{/if}
				{#if question.type !== 'suggestor'}<button class="skip" onclick={() => advance(null)}>Skip question</button>{/if}
			</section>
		{:else if phase === 'cards' && card}
			<section class="deck" aria-label="Recipe suggestions">
				<div class="deck-heading"><span>SWIPE ROUND</span><span>{cardIndex + 1} of {initialDeck.length} · {swipes.filter((swipe) => swipe.direction === 'yay').length} saved</span></div>
				<div class="recipe-card" onpointerdown={(e) => { pointerStart = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }} onpointermove={onPointerMove} onpointerup={onPointerUp} onpointercancel={onPointerUp} style={`--drag-x:${drag.x}px;--drag-y:${drag.y}px;--drag-rotate:${drag.rotation}deg;--drag-transition:${drag.active ? 'none' : 'transform 260ms cubic-bezier(.2,.8,.2,1)'};--card-opacity:${drag.leaving ? 0 : 1};--swipe-label:${drag.x < -12 ? 'NOPE' : 'YAY'};--swipe-color:${drag.x < -12 ? 'var(--brand-coral)' : 'var(--brand-herb)'};--swipe-progress:${Math.min(1, Math.abs(drag.x) / 130)};`} role="group" aria-label={`Suggested recipe: ${card.title}`}>
					{#if card.thumbnail}<img class="food-image" src={card.thumbnail} alt="" />{/if}
					<h2 class="swipe-title">{card.title}</h2>
				</div>
				<div class="swipe-actions"><Button variant="outline" onclick={() => swipe('nay')}>← Nay</Button><Button onclick={() => swipe('yay')}>Yay →</Button></div>
				{#if swipes.length}<button class="start-over" onclick={moreQuestions}>Done swiping · refine my matches →</button>{/if}
			</section>
		{:else if phase === 'results'}
			<section class="results" aria-label="Your recipe matches">
				<div class="results-heading"><h1>Your matches</h1></div>
				<div class="results-toolbar">
					<div class="result-filters" aria-label="Filter recipes">
						<Button variant={resultFilter === 'all' ? 'default' : 'outline'} onclick={() => { resultFilter = 'all'; visibleCount = 24; }}>All · {ranked.length}</Button>
						<Button variant={resultFilter === 'meal' ? 'default' : 'outline'} onclick={() => { resultFilter = 'meal'; visibleCount = 24; }}>Meals</Button>
						<Button variant={resultFilter === 'drink' ? 'default' : 'outline'} onclick={() => { resultFilter = 'drink'; visibleCount = 24; }}>Drinks</Button>
					</div>
				</div>
				<div class="results-grid">
					{#each results.slice(0, visibleCount) as recipe (recipe.id)}
						<RecipeCard {recipe} />
					{/each}
				</div>
				{#if visibleCount < results.length}<Button class="load-more" variant="outline" onclick={() => visibleCount += 24}>Show more recipes</Button>{/if}
			</section>
		{/if}
		{#if phase !== 'quiz'}<button class="start-over" onclick={restart}>Start over</button>{/if}
	</div>
</main>

<style>
	.suggest-page{min-height:100svh;background:var(--background);color:var(--foreground);font-family:var(--font-sans);padding:0 24px 80px}.topbar{max-width:1100px;margin:auto;height:88px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border)}.topbar :global(.back-link){gap:.5rem;padding-inline:.8rem;color:var(--foreground)}.shell{width:min(100%,680px);margin:24px auto 0}.deck-heading,.card-top{font-size:.78rem;letter-spacing:.13em;font-weight:800;color:var(--muted-foreground)}h2{font-family:var(--font-subheading);font-size:clamp(1.7rem,4vw,2.4rem);line-height:1.15;margin:28px 0}.quiz-card,.recipe-card{background:var(--card);border:1px solid var(--border);border-radius:28px;box-shadow:0 20px 55px rgba(37,41,35,.08)}.quiz-card{padding:34px}.card-top,.deck-heading{display:flex;justify-content:space-between;gap:12px}.progress{height:7px;border-radius:99px;background:var(--secondary);margin-top:18px;overflow:hidden}.progress span{display:block;height:100%;background:var(--primary);border-radius:inherit;transition:width .25s}.choices{display:grid;grid-template-columns:1fr 1fr;gap:12px}.choices :global(.choice){height:auto;min-height:72px;white-space:normal;text-align:left;justify-content:space-between;padding:14px 18px;font-size:1rem;border-radius:16px}.choices :global(.choice:hover){background:var(--secondary)}.choices :global(.choice span){color:var(--primary);margin-left:8px}.skip,.start-over{border:0;background:none;color:var(--muted-foreground);text-decoration:underline;cursor:pointer;display:block;margin:26px auto 0;font:inherit}.slider-wrap{display:grid;gap:22px}.slider-wrap strong{font-family:var(--font-heading);font-size:4rem;color:var(--primary);text-align:center}.slider-wrap small{font:1rem var(--font-sans);color:var(--muted-foreground)}input[type=range]{width:100%;accent-color:var(--primary)}.ends{display:flex;justify-content:space-between;color:var(--muted-foreground)}.suggestor{display:grid;gap:14px}.ingredient-search{position:relative;width:100%;min-height:3.5rem;isolation:isolate}.ingredient-search :global(input){position:relative;z-index:2;display:block;width:100%;min-height:3.5rem;cursor:text;pointer-events:auto}.ingredient-search :global(.ingredient-search-icon){position:absolute;top:50%;left:1.05rem;z-index:1;width:1.3rem;height:1.3rem;color:var(--muted-foreground);transform:translateY(-50%);pointer-events:none}.suggestor :global(.ingredient-search-input){height:3.5rem;padding:0 1rem 0 3.25rem;border:1px solid var(--border);background:var(--card);font-size:1.08rem;font-family:var(--font-sans);box-shadow:0 1px 3px color-mix(in srgb,var(--foreground) 8%,transparent)}.suggestor :global(.ingredient-search-input:focus-visible){border-color:var(--ring);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring) 20%,transparent)}.suggestor :global(.skip-choice){min-height:3.5rem;width:100%;border:1px solid var(--border);border-radius:16px;background:var(--secondary);color:var(--foreground);font-size:1rem;font-weight:700}.suggestor :global(.skip-choice:hover){background:color-mix(in srgb,var(--secondary) 75%,var(--primary) 25%)}.selected{display:flex;flex-wrap:wrap;gap:8px}.selected button{border:0;border-radius:99px;background:var(--secondary);padding:8px 12px;color:var(--foreground);cursor:pointer}.suggestions{border:1px solid var(--border);border-radius:16px;overflow:hidden;max-height:300px;overflow-y:auto}.suggestions button{width:100%;background:var(--card);color:var(--foreground);border:0;border-bottom:1px solid var(--border);padding:12px 16px;text-align:left;display:flex;justify-content:space-between;cursor:pointer}.suggestions button:hover{background:var(--secondary)}.deck-heading{margin:0 4px 16px}.recipe-card{overflow:hidden;touch-action:none;user-select:none;cursor:grab;transform:translate3d(var(--drag-x,0),var(--drag-y,0),0) rotate(var(--drag-rotate,0));transition:var(--drag-transition,transform 260ms cubic-bezier(.2,.8,.2,1));opacity:var(--card-opacity,1);will-change:transform,opacity}.recipe-card:active{cursor:grabbing}.recipe-card::after{content:var(--swipe-label,'YAY');position:absolute;top:24px;left:24px;padding:8px 14px;border:3px solid var(--swipe-color,var(--brand-herb));border-radius:10px;color:var(--swipe-color,var(--brand-herb));font-weight:900;font-size:1.7rem;letter-spacing:.1em;opacity:var(--swipe-progress,0);transform:rotate(-12deg);pointer-events:none}.recipe-card .food-image{pointer-events:none}.food-image{width:100%;height:320px;object-fit:cover;background:var(--secondary)}.swipe-actions{display:flex;gap:12px;margin-top:20px}.swipe-actions :global(button){flex:1;min-height:58px;font-size:1.1rem;border-radius:16px}@media(max-width:600px){.suggest-page{padding:0 16px 48px}.topbar{height:70px}.shell{margin-top:16px}.quiz-card{padding:24px}.choices{grid-template-columns:1fr}.food-image{height:250px}}@media(prefers-reduced-motion:reduce){.progress span{transition:none}}
	.picker-hint{margin:0;color:var(--muted-foreground);font-size:.92rem}
	.suggestions p{margin:0;padding:14px 16px;color:var(--muted-foreground)}
	.ingredient-search :global(.ingredient-search-icon){z-index:3}
	.selected button:focus-visible,.suggestions button:focus-visible{outline:3px solid var(--ring);outline-offset:-3px}
	.suggestor :global(.use-ingredients),.slider-wrap :global(.quiz-action){min-height:64px;padding:16px 24px;border-radius:16px;font-size:1.18rem;font-weight:800}
	.shell.wide{width:min(100%,1100px)}
	.eyebrow{display:block;color:var(--primary);font-size:.78rem;font-weight:800;letter-spacing:.13em}
	.live-match{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:3px 12px;margin-top:18px;padding:12px 16px;border:1px solid var(--border);border-radius:14px;background:var(--secondary)}
	.live-match span{color:var(--muted-foreground);font-size:.8rem}
	.live-match strong{grid-column:1;color:var(--foreground);font-size:1rem}
	.live-match small{grid-column:2;grid-row:1 / span 2;color:var(--muted-foreground);text-align:right}
	.results-heading{margin:16px 0 24px}
	.results-heading h1{font-family:var(--font-heading);font-size:clamp(2.25rem,5vw,4rem);line-height:1.08;margin:0}
	.results-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px;color:var(--muted-foreground)}
	.result-filters{display:flex;gap:8px;flex-wrap:wrap}
	.result-filters :global(button){border-radius:999px}
	.results-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
	.results :global(.load-more){display:flex;margin:30px auto 0;min-height:48px;border-radius:12px}
	@media(max-width:900px){.results-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
	@media(max-width:650px){.results-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}}
	@media(max-width:390px){.results-grid{grid-template-columns:1fr}}
	.suggest-page.swiping{height:100svh;min-height:0;overflow:hidden;padding:0 24px 12px;display:flex;flex-direction:column}
	.swiping .topbar{width:min(100%,1100px);height:88px;flex:none;margin:0 auto}
	.swiping .shell{width:min(100%,820px);height:auto;min-height:0;flex:1;margin:0 auto;display:flex;flex-direction:column}
	.deck{height:100%;min-height:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;gap:10px;padding:8px 0 0}
	.deck-heading{margin:0 4px}
	.deck .recipe-card{position:relative;min-height:0;touch-action:none;border-radius:22px;isolation:isolate}
	.deck .food-image{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--secondary);z-index:-1}
	.deck .recipe-card:has(.food-image){background:transparent}
	.swipe-title{position:absolute;inset:auto 0 0;margin:0;padding:clamp(20px,5vh,48px) clamp(20px,4vw,38px) clamp(22px,4vh,40px);color:white;font-family:var(--font-heading);font-size:clamp(2rem,5vw,3.5rem);line-height:1.05;text-shadow:0 2px 18px rgba(0,0,0,.45);background:linear-gradient(transparent,rgba(0,0,0,.66));border-radius:0 0 22px 22px;pointer-events:none}
	.deck .recipe-card:not(:has(.food-image)){background:var(--secondary)}
	.deck .recipe-card:not(:has(.food-image)) .swipe-title{color:var(--foreground);text-shadow:none;background:none}
	.swipe-actions{margin:0;gap:12px}
	.swipe-actions :global(button){min-height:52px}
	.deck .start-over{margin:0 auto}
	@media(max-width:600px){.suggest-page.swiping{padding:0 12px max(8px,env(safe-area-inset-bottom))}.swiping .topbar{width:100%;height:70px}.deck{gap:8px}.deck .recipe-card{border-radius:16px}.swipe-title{border-radius:0 0 16px 16px}}
</style>


