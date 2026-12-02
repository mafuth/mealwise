<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { mascotSpriteSheets } from '#lib/mascot-assets';
	import './layout.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => {
		// Warm the cache for every mascot state so later animation changes don't
		// start a new image request mid-animation. Failures stay non-blocking.
		for (const src of mascotSpriteSheets) {
			const image = new Image();
			image.src = src;
		}

		if ('serviceWorker' in navigator) {
			void navigator.serviceWorker.register('/sw.js').catch((error) => {
				console.error('Could not register the Mealwise service worker.', error);
			});
		}
	});

	onNavigate((navigation) => {
		if (
			typeof document === 'undefined' ||
			!document.startViewTransition ||
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return;
		}

		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});
</script>

<svelte:head>
	<link rel="icon" type="image/png" sizes="512x512" href="/favicon.png" />
	<link rel="icon" type="image/png" sizes="512x512" href="/favicon-light.png" media="(prefers-color-scheme: light)" />
	<link rel="icon" type="image/png" sizes="512x512" href="/favicon-dark.png" media="(prefers-color-scheme: dark)" />
</svelte:head>

{@render children()}
