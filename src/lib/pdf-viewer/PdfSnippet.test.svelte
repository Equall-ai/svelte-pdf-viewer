<!-- Expose snippet inputs for asynchronous cancellation and cache regression tests. -->
<script lang="ts">
	import PdfSnippet from '$lib/PdfSnippet.svelte';
	import type { PdfDocumentResource } from '$lib/pdf-viewer/documentResource.js';
	import type { PdfSnippetRegion } from '$lib/pdf-viewer/snippetGeometry.js';
	let { resource, region }: { resource: PdfDocumentResource | null; region: PdfSnippetRegion } =
		$props();
	let override = $state<{ resource: PdfDocumentResource | null; region: PdfSnippetRegion } | null>(
		null
	);
	export function update(nextResource: PdfDocumentResource | null, nextRegion: PdfSnippetRegion) {
		override = { resource: nextResource, region: nextRegion };
	}
</script>

<PdfSnippet
	resource={override ? override.resource : resource}
	region={override?.region ?? region}
/>
