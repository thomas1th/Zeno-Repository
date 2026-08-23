declare module 'serwist';
declare module '@serwist/next';
declare global {
	interface Window {
		__deferredInstallPrompt?: Event & {
			readonly platforms: string[];
			readonly userChoice: Promise<{
				outcome: 'accepted' | 'dismissed';
				platform: string;
			}>;
			prompt(): Promise<void>;
		};
	}
	interface ExtendableEvent extends Event {
		waitUntil(fn: Promise<unknown>): void;
	}
	interface ExtendableMessageEvent extends Event {
		data: unknown;
	}
	// Service worker globals
	interface ServiceWorkerGlobalScope extends WorkerGlobalScope {
		__SW_MANIFEST: readonly string[];
		clients: ReadableStreamDefaultController<unknown> | undefined;
		skipWaiting(): void;
	}
}
