import type * as Native from './receipts';

/** Fotos de comprovante ficam em arquivos do celular, que a versão web não tem. */
export const saveReceiptLocally: typeof Native.saveReceiptLocally = async () => '';
export const deleteLocalReceipt: typeof Native.deleteLocalReceipt = () => {};
