import { APP_LOCK_GRACE_MS, shouldLockOnResume } from '../appLock';

describe('shouldLockOnResume', () => {
  it('não trava quando o bloqueio está desligado', () => {
    expect(shouldLockOnResume(false, 0, 10 * 60_000)).toBe(false);
  });

  it('não trava numa troca rápida de app (dentro da carência)', () => {
    expect(shouldLockOnResume(true, 1_000, 1_000 + APP_LOCK_GRACE_MS - 1)).toBe(false);
  });

  it('trava depois da carência', () => {
    expect(shouldLockOnResume(true, 1_000, 1_000 + APP_LOCK_GRACE_MS)).toBe(true);
  });

  it('não trava se o app nunca foi para segundo plano', () => {
    expect(shouldLockOnResume(true, null, 99_999_999)).toBe(false);
  });
});
