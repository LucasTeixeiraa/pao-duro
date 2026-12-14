import { PRESS_DEBOUNCE_MS, runWithPressLock } from '../pressLock';

describe('runWithPressLock', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('ação síncrona: ignora toques repetidos até a janela de debounce passar', () => {
    const lock = { current: false };
    const fn = jest.fn();
    runWithPressLock(lock, fn);
    runWithPressLock(lock, fn);
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(PRESS_DEBOUNCE_MS - 1);
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('ação assíncrona: trava até a promise terminar, mesmo além do debounce', async () => {
    const lock = { current: false };
    let resolve!: () => void;
    const fn = jest.fn(() => new Promise<void>((r) => (resolve = r)));
    runWithPressLock(lock, fn);
    jest.advanceTimersByTime(PRESS_DEBOUNCE_MS * 4);
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    resolve();
    await Promise.resolve();
    await Promise.resolve();
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('libera a trava quando a ação assíncrona falha', async () => {
    const lock = { current: false };
    const fn = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined);
    await expect(runWithPressLock(lock, fn)).rejects.toThrow('x');
    expect(lock.current).toBe(false);
    runWithPressLock(lock, fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('libera a trava na hora quando a ação síncrona lança erro', () => {
    const lock = { current: false };
    const fn = jest.fn(() => {
      throw new Error('boom');
    });
    expect(() => runWithPressLock(lock, fn)).toThrow('boom');
    expect(lock.current).toBe(false);
  });
});
