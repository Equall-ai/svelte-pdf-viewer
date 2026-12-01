<!-- Render a measured PDF passage and highlight from one top-origin coordinate transform. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
	import type { PdfDocumentResource } from '$lib/pdf-viewer/documentResource.js';
	import { snippetGeometry, type PdfSnippetRegion } from '$lib/pdf-viewer/snippetGeometry.js';
	let {
		resource,
		region,
		contextPadding = 24,
		active = true,
		label = 'PDF passage',
		onclick,
		onRender
	}: {
		resource: PdfDocumentResource | null;
		/** Top-origin percentages in the page's intrinsic visual orientation; page is one-based. */
		region: PdfSnippetRegion;
		contextPadding?: number;
		active?: boolean;
		label?: string;
		onclick?: () => void;
		/** Called after the image decodes, or the loading/error layout changes. */
		onRender?: () => void;
	} = $props();
	let width = $state(0),
		dpr = $state(1),
		attempt = $state(0);
	let raster = $state(''),
		error = $state(''),
		loading = $state(true);
	let geometry = $state<ReturnType<typeof snippetGeometry>>();
	let renderedKey = '';
	let renderedResource: PdfDocumentResource | null = null;
	const key = $derived(
		JSON.stringify([
			region.page,
			region.x_min,
			region.x_max,
			region.y_min,
			region.y_max,
			width,
			dpr,
			contextPadding
		])
	);
	onMount(() => {
		const update = () => {
			dpr = window.devicePixelRatio || 1;
		};
		update();
		window.addEventListener('resize', update);
		return () => window.removeEventListener('resize', update);
	});
	$effect(() => {
		const current = resource,
			currentKey = key,
			box = { ...region },
			measuredWidth = width,
			ratio = dpr,
			padding = contextPadding;
		const retry = attempt;
		if (!current) {
			raster = '';
			error = '';
			loading = true;
			renderedKey = '';
			renderedResource = null;
			return;
		}
		if (!active || measuredWidth <= 0) return;
		if (renderedResource === current && renderedKey === currentKey) return;
		let cancelled = false,
			task: RenderTask | undefined;
		renderedKey = '';
		renderedResource = null;
		raster = '';
		error = '';
		loading = true;
		untrack(() => onRender?.());
		void (async () => {
			const pdf = await (retry ? current.retry() : current.load());
			if (cancelled) return;
			const page = await pdf.getPage(box.page);
			if (cancelled) return;
			const base = page.getViewport({ scale: 1, rotation: page.rotate });
			const next = snippetGeometry(base, box, measuredWidth, padding, ratio);
			const canvas = document.createElement('canvas');
			canvas.width = next.pixelWidth;
			canvas.height = next.pixelHeight;
			const context = canvas.getContext('2d');
			if (!context) throw new Error('PDF rendering is unavailable.');
			task = page.render({
				canvas,
				canvasContext: context,
				viewport: page.getViewport({ scale: next.renderScale, rotation: page.rotate }),
				transform: next.transform
			});
			await task.promise;
			if (cancelled) return;
			geometry = next;
			raster = canvas.toDataURL('image/png');
			loading = false;
			renderedResource = current;
			renderedKey = currentKey;
		})().catch((failure) => {
			if (cancelled) return;
			error = failure instanceof Error ? failure.message : 'Could not render this passage.';
			loading = false;
			untrack(() => onRender?.());
		});
		return () => {
			cancelled = true;
			task?.cancel();
		};
	});
	function retry() {
		renderedKey = '';
		attempt++;
	}
</script>

<div class="pdf-snippet" bind:clientWidth={width} aria-busy={loading}>
	{#if error}
		<div class="pdf-snippet-error">
			<p role="alert">{error}</p>
			<button type="button" onclick={retry}>Retry passage</button>
		</div>
	{:else if raster && geometry}
		{#snippet content(highlight: ReturnType<typeof snippetGeometry>['highlight'])}
			<img src={raster} alt={onclick ? '' : label} onload={() => onRender?.()} />
			<span
				data-pdf-snippet-highlight
				style:left={`${highlight.left}%`}
				style:top={`${highlight.top}%`}
				style:width={`${highlight.width}%`}
				style:height={`${highlight.height}%`}
			></span>
		{/snippet}
		{#if onclick}<button class="pdf-snippet-image" type="button" aria-label={label} {onclick}
				>{@render content(geometry.highlight)}</button
			>
		{:else}<div class="pdf-snippet-image">{@render content(geometry.highlight)}</div>{/if}
	{:else}<div role="status" class="pdf-snippet-loading">Loading passage…</div>{/if}
</div>

<style>
	.pdf-snippet {
		width: 100%;
		min-width: 0;
	}
	.pdf-snippet-image {
		display: block;
		position: relative;
		width: 100%;
		padding: 0;
		border: 0;
		background: white;
		overflow: hidden;
	}
	button.pdf-snippet-image {
		cursor: pointer;
	}
	img {
		display: block;
		width: 100%;
		height: auto;
	}
	[data-pdf-snippet-highlight] {
		position: absolute;
		box-sizing: border-box;
		pointer-events: none;
		border: 1px solid var(--pdf-snippet-highlight-border, currentColor);
		background: var(--pdf-snippet-highlight-fill, transparent);
	}
	.pdf-snippet-loading {
		display: flex;
		min-height: 100px;
		align-items: center;
		justify-content: center;
	}
	.pdf-snippet-error {
		padding: 12px;
	}
</style>
