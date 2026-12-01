<script lang="ts">
	import { Minus, Plus, Trash2 } from '@lucide/svelte';
	import * as Button from '#lib/components/ui/button';

	interface Props {
		value: number;
		label: string;
		onChange: (value: number) => void;
	}

	let { value, label, onChange }: Props = $props();
	const maxQuantity = 99;
</script>

<div class="quantity-control" role="group" aria-label={`${label} quantity`}>
	<Button.Root
		type="button"
		variant="outline"
		size="icon-sm"
		aria-label={value <= 1 ? `Remove ${label} from cart` : `Decrease ${label} quantity`}
		title={value <= 1 ? 'Remove from cart' : 'Decrease quantity'}
		onclick={() => onChange(value <= 1 ? 0 : value - 1)}
	>
		{#if value <= 1}
			<Trash2 size={14} aria-hidden="true" />
		{:else}
			<Minus size={14} aria-hidden="true" />
		{/if}
	</Button.Root>
	<output class="quantity-value" aria-live="polite" aria-atomic="true">{value}</output>
	<Button.Root
		type="button"
		variant="outline"
		size="icon-sm"
		aria-label={`Increase ${label} quantity`}
		disabled={value >= maxQuantity}
		onclick={() => onChange(Math.min(maxQuantity, value + 1))}
	>
		<Plus size={14} aria-hidden="true" />
	</Button.Root>
</div>

<style>
	.quantity-control {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.2rem;
		padding: 0.18rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--background);
	}

	.quantity-control :global([data-slot='button']) {
		width: 2.1rem;
		min-width: 2.1rem;
		height: 2.1rem;
		min-height: 2.1rem;
		padding: 0;
	}

	.quantity-value {
		min-width: 1.8rem;
		color: var(--foreground);
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
</style>
