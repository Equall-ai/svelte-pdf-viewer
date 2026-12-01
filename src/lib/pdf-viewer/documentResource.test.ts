// Verify shared parsing, transfer ownership, retries, and disposal.
import { beforeEach, expect, it, vi } from 'vitest';
import { createPdfDocumentResource } from '$lib/pdf-viewer/documentResource.js';
const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock('$lib/pdf-viewer/pdfjs-singleton.js', () => ({
	getPdfJs: async () => ({ getDocument }),
	getPdfWorker: () => null,
	getPdfWasmUrl: () => '/wasm/'
}));
beforeEach(() => getDocument.mockReset());
it('shares a parse and never transfers the caller buffer', async () => {
	const source = new Uint8Array([1, 2, 3]);
	const pdf = { numPages: 1 };
	const destroy = vi.fn(async () => {});
	getDocument.mockReturnValue({ promise: Promise.resolve(pdf), destroy });
	const resource = createPdfDocumentResource(source);
	const [a, b] = await Promise.all([resource.load(), resource.load()]);
	expect(a).toBe(b);
	expect(getDocument).toHaveBeenCalledOnce();
	const data = getDocument.mock.calls[0][0].data;
	expect(data).toEqual(source);
	expect(data.buffer).not.toBe(source.buffer);
	expect(getDocument.mock.calls[0][0].wasmUrl).toBe('/wasm/');
	await resource.destroy();
	await resource.destroy();
	expect(destroy).toHaveBeenCalledOnce();
	await expect(resource.load()).rejects.toThrow('destroyed');
});
it('retries a failed parse once for concurrent consumers', async () => {
	const destroy = vi.fn(async () => {});
	getDocument.mockReturnValueOnce({ promise: Promise.reject(new Error('broken PDF')), destroy });
	const resource = createPdfDocumentResource('test.pdf');
	await expect(resource.load()).rejects.toThrow('broken PDF');
	getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 1 }), destroy });
	await Promise.all([resource.retry(), resource.retry()]);
	expect(getDocument).toHaveBeenCalledTimes(2);
	expect(destroy).toHaveBeenCalledOnce();
	await resource.destroy();
});
it('does not start parsing if disposed during Blob conversion', async () => {
	let resolve!: (value: ArrayBuffer) => void;
	const blob = new Blob(['pdf']);
	vi.spyOn(blob, 'arrayBuffer').mockImplementation(() => new Promise((r) => (resolve = r)));
	const resource = createPdfDocumentResource(blob);
	const pending = resource.load();
	await vi.waitFor(() => expect(resolve).toBeDefined());
	await resource.destroy();
	resolve(new ArrayBuffer(3));
	await expect(pending).rejects.toThrow('destroyed');
	expect(getDocument).not.toHaveBeenCalled();
});
