<script lang="ts">
	import RecipeBentoBackground from '#lib/components/RecipeBentoBackground.svelte';
	import BottomCookingDrawer from '#lib/components/BottomCookingDrawer.svelte';
</script>

<svelte:head>
	<title>Mealwise</title>
	<meta name="description" content="Discover meals and drinks with Mealwise." />
</svelte:head>

<main>
	<RecipeBentoBackground />
	<BottomCookingDrawer />
</main>

<style>
	main {
		position: relative;
		min-height: 100svh;
		overflow: hidden;
		background: var(--background);
	}
</style>
