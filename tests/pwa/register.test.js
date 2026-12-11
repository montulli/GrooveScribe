import { registerServiceWorker } from '../../js/pwa.js';

describe('registerServiceWorker', () => {
  it('does nothing where service workers are unsupported', async () => {
    await expect(registerServiceWorker({})).resolves.toBeNull();
    await expect(registerServiceWorker(undefined)).resolves.toBeNull();
  });

  it('registers the root service-worker.js, scoped to the app root', async () => {
    const register = vi.fn().mockResolvedValue('registration');
    const result = await registerServiceWorker({ serviceWorker: { register } });

    expect(result).toBe('registration');
    const [url, options] = register.mock.calls[0];
    const workerUrl = new URL(url);
    expect(workerUrl.pathname).toMatch(/\/service-worker\.js$/);
    // Scope = the directory holding the worker (the app root), not js/.
    expect(options.scope).toBe(workerUrl.pathname.replace(/service-worker\.js$/, ''));
  });

  it('swallows registration failures so the app keeps working', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const register = vi.fn().mockRejectedValue(new Error('denied'));
    await expect(registerServiceWorker({ serviceWorker: { register } })).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
