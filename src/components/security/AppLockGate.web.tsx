import type * as Native from './AppLockGate';

/** O navegador não dá acesso à digital nem ao PIN do aparelho: na web não há bloqueio. */
export const AppLockGate: typeof Native.AppLockGate = () => null;
export const authenticateDevice: typeof Native.authenticateDevice = async () => false;
export const hasDeviceLock: typeof Native.hasDeviceLock = async () => false;
export const toggleAppLock: typeof Native.toggleAppLock = async () => {};
