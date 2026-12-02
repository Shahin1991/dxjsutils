import { askToPersist, persistenceStatus } from '../utils/storage';

const nav = (storage) => ({ storage });

describe('keeping saved data from being cleared', () => {
  test('asking reports whether the browser agreed', async () => {
    expect(await askToPersist(nav({ persist: async () => true }))).toBe('granted');
    expect(await askToPersist(nav({ persist: async () => false }))).toBe('not-granted');
  });

  test('a browser that cannot answer, or that fails, is reported as unsupported and never throws', async () => {
    expect(await askToPersist(nav(undefined))).toBe('unsupported');
    expect(await askToPersist(nav({}))).toBe('unsupported');
    expect(await askToPersist(nav({ persist: async () => { throw new Error('blocked'); } }))).toBe('unsupported');
  });

  test('checking the status never asks', async () => {
    const persist = jest.fn();
    expect(await persistenceStatus(nav({ persisted: async () => true, persist }))).toBe('granted');
    expect(await persistenceStatus(nav({ persisted: async () => false, persist }))).toBe('not-granted');
    expect(await persistenceStatus(nav({}))).toBe('unsupported');
    expect(persist).not.toHaveBeenCalled();
  });
});
