<script lang="ts">
	import type { PageProps } from './$types';
	import RecipeListing from '#lib/components/RecipeListing/RecipeListing.svelte';

	let { data }: PageProps = $props();
</script>

<RecipeListing data={data} />
