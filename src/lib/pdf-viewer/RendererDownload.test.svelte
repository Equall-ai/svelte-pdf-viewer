<!-- Exercise download bytes from a renderer Blob override beneath a binary-source provider. -->
<script lang="ts">
	import PdfViewer from '$lib/PdfViewer.svelte';
	import PdfRenderer from '$lib/PdfRenderer.svelte';
	const source = new Uint8Array([1, 2, 3]);
	const override = new Blob([new Uint8Array([4, 5, 6])], { type: 'application/pdf' });
</script>

<PdfViewer src={source}><PdfRenderer src={override} /></PdfViewer>
