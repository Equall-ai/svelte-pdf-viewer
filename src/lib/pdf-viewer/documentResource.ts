// Own one lazy PDF.js parse shared by full viewers and independent snippet cards.
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PdfSource } from '$lib/pdf-viewer/context.js';
import { getPdfJs, getPdfWorker, getPdfWasmUrl } from '$lib/pdf-viewer/pdfjs-singleton.js';

export interface PdfDocumentResource {
	readonly source: PdfSource;
	/** Concurrent consumers share a single promise and parsed document. */
	load(): Promise<PDFDocumentProxy>;
	/** Retry a failed load; leave an in-progress or successful load intact. */
	retry(): Promise<PDFDocumentProxy>;
	/** Only the owner disposes the resource; borrowing renderers cancel their own work. */
	destroy(): Promise<void>;
}

export function createPdfDocumentResource(source: PdfSource): PdfDocumentResource {
	let task: PDFDocumentLoadingTask | null = null;
	let pending: Promise<PDFDocumentProxy> | null = null;
	let failed = false;
	let disposed = false;
	let disposal: Promise<void> | undefined;
	function assertLive() {
		if (disposed) throw new Error('PDF document resource has been destroyed.');
	}
	async function parse() {
		assertLive();
		const pdfjs = await getPdfJs();
		assertLive();
		if (!pdfjs) throw new Error('PDF loading requires a browser.');
		// Never transfer the caller's bytes: the same source remains usable for downloads/remounts.
		const data =
			typeof source === 'string'
				? undefined
				: source instanceof Blob
					? new Uint8Array(await source.arrayBuffer())
					: new Uint8Array(source instanceof ArrayBuffer ? source.slice(0) : source.slice());
		assertLive();
		task = pdfjs.getDocument({
			...(typeof source === 'string' ? { url: source } : { data }),
			worker: getPdfWorker() ?? undefined,
			wasmUrl: getPdfWasmUrl()
		});
		const document = await task.promise;
		assertLive();
		return document;
	}
	const load = () => {
		if (disposed) return Promise.reject(new Error('PDF document resource has been destroyed.'));
		return (pending ??= parse().catch((error) => {
			failed = true;
			throw error;
		}));
	};
	return {
		source,
		load,
		retry() {
			if (!failed || disposed) return load();
			failed = false;
			const previous = task;
			task = null;
			pending = (async () => {
				await previous?.destroy();
				return parse();
			})().catch((error) => {
				failed = true;
				throw error;
			});
			return pending;
		},
		destroy() {
			disposed = true;
			return (disposal ??= task?.destroy() ?? Promise.resolve());
		}
	};
}
