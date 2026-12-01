// Verify snippet cancellation and retries without borrowing document ownership.
import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Harness from '$lib/pdf-viewer/PdfSnippet.test.svelte';
import PdfSnippet from '$lib/PdfSnippet.svelte';
import type { PdfDocumentResource } from '$lib/pdf-viewer/documentResource.js';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
const instances: ReturnType<typeof mount>[] = [];
afterEach(async () => {
	for (const instance of instances.splice(0)) await unmount(instance);
	document.body.innerHTML = '';
	vi.restoreAllMocks();
});
function setup() {
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(private cb: ResizeObserverCallback) {}
			observe(target: Element) {
				this.cb(
					[{ target, contentRect: { width: 300, height: 100 } } as ResizeObserverEntry],
					this as unknown as ResizeObserver
				);
			}
			unobserve() {}
			disconnect() {}
		}
	);
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
		{} as CanvasRenderingContext2D
	);
	vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,test');
	const cancel = vi.fn(),
		draw = vi.fn(() => ({ promise: Promise.resolve(), cancel }));
	const getPage = vi.fn().mockResolvedValue({
		rotate: 90,
		getViewport: ({ scale, rotation }: { scale: number; rotation: number }) => ({
			width: 600 * scale,
			height: 800 * scale,
			rotation
		}),
		render: draw
	});
	const pdf = { getPage } as unknown as PDFDocumentProxy;
	const resource: PdfDocumentResource = {
		source: 'test.pdf',
		load: vi.fn(async () => pdf),
		retry: vi.fn(async () => pdf),
		destroy: vi.fn(async () => {})
	};
	const props = {
		resource,
		region: { page: 2, x_min: 10, x_max: 80, y_min: 20, y_max: 30 },
		onRender: vi.fn()
	};
	const target = document.createElement('div');
	document.body.append(target);
	return { props, target, getPage, draw, cancel };
}
it('renders a top-origin crop at its measured width and intrinsic rotation', async () => {
	const { props, target, draw } = setup();
	instances.push(mount(PdfSnippet, { target, props }));
	flushSync();
	await vi.waitFor(() => expect(draw).toHaveBeenCalledOnce());
	const call = (
		draw.mock.calls as unknown as [
			{ viewport: { rotation: number }; transform: number[]; canvas: HTMLCanvasElement }
		][]
	)[0][0];
	expect(call.viewport.rotation).toBe(90);
	expect(call.transform[5]).toBe(-68);
	expect(call.canvas.width).toBe(300);
	await vi.waitFor(() => expect(target.querySelector('img')).toBeTruthy());
	expect(target.querySelector<HTMLElement>('[data-pdf-snippet-highlight]')!.style.top).toBe(
		'18.75%'
	);
});
it('ignores a page arriving after unmount without destroying the shared resource', async () => {
	const { props, target, getPage, draw } = setup();
	let resolve!: (page: unknown) => void;
	getPage.mockReturnValue(new Promise((r) => (resolve = r)));
	const instance = mount(PdfSnippet, { target, props });
	flushSync();
	await vi.waitFor(() => expect(getPage).toHaveBeenCalled());
	await unmount(instance);
	resolve({ render: draw });
	await Promise.resolve();
	expect(draw).not.toHaveBeenCalled();
	expect(props.resource.destroy).not.toHaveBeenCalled();
});
it('retries a failed page while retaining the shared resource', async () => {
	const { props, target, getPage, draw } = setup();
	getPage.mockRejectedValueOnce(new Error('Unavailable'));
	instances.push(mount(PdfSnippet, { target, props }));
	flushSync();
	await vi.waitFor(() =>
		expect(target.querySelector('[role=alert]')?.textContent).toContain('Unavailable')
	);
	target.querySelector<HTMLButtonElement>('button')!.click();
	flushSync();
	await vi.waitFor(() => expect(draw).toHaveBeenCalledOnce());
	expect(props.resource.retry).toHaveBeenCalledOnce();
});

it('clears old content when its resource disappears', async () => {
	const { props, target } = setup();
	const instance = mount(Harness, { target, props });
	instances.push(instance);
	flushSync();
	await vi.waitFor(() => expect(target.querySelector('img')).toBeTruthy());
	instance.update(null, props.region);
	flushSync();
	expect(target.querySelector('img')).toBeNull();
});
it('recovers a previous crop after an intervening request is cancelled', async () => {
	const { props, target, getPage } = setup();
	const instance = mount(Harness, { target, props });
	instances.push(instance);
	flushSync();
	await vi.waitFor(() => expect(target.querySelector('img')).toBeTruthy());
	getPage.mockReturnValueOnce(new Promise(() => {}));
	instance.update(props.resource, { ...props.region, y_min: 40, y_max: 50 });
	flushSync();
	await vi.waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
	instance.update(props.resource, props.region);
	flushSync();
	await vi.waitFor(() => expect(target.querySelector('img')).toBeTruthy());
});
