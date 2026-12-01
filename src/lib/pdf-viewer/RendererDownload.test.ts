// Preserve download data when a renderer overrides a binary source with a Blob.
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Harness from '$lib/pdf-viewer/RendererDownload.test.svelte';
const { setData } = vi.hoisted(() => ({ setData: vi.fn() }));
vi.mock('$lib/pdf-viewer/context.js', async (importOriginal) => {
	const original = await importOriginal<typeof import('$lib/pdf-viewer/context.js')>();
	return {
		...original,
		setPdfViewerContext: (context: import('$lib/pdf-viewer/context.js').PdfViewerContext) => {
			const saved = context._setSrcDataForDownload;
			context._setSrcDataForDownload = (data) => {
				setData(data);
				saved(data);
			};
			original.setPdfViewerContext(context);
		}
	};
});
vi.mock('$lib/pdf-viewer/pdfjs-singleton.js', () => ({
	getPdfJs: async () => ({
		getDocument: () => ({ promise: new Promise(() => {}), destroy: async () => {} })
	}),
	getPdfWorker: () => null,
	getPdfWasmUrl: () => undefined
}));
it('retains Blob override bytes for download', async () => {
	const target = document.createElement('div');
	document.body.append(target);
	const instance = mount(Harness, { target });
	flushSync();
	try {
		await vi.waitFor(() => expect(setData).toHaveBeenCalled());
		expect(new Uint8Array(setData.mock.calls.at(-1)![0])).toEqual(new Uint8Array([4, 5, 6]));
	} finally {
		await unmount(instance);
		target.remove();
	}
});
