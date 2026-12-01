<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		void goto('/shopping-list', { replace: true });
	});
</script>

<svelte:head>
	<title>Shopping list | Mealwise</title>
</svelte:head>

<main aria-label="Opening cart"></main>
