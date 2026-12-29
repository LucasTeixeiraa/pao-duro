/** No celular só existe uma janela do app: o banco é sempre desta. */
export const takeTabLock = (): Promise<void> => Promise.resolve();
export const takeOverTab = (): void => {};
export const useOpenElsewhere = (): boolean => false;
