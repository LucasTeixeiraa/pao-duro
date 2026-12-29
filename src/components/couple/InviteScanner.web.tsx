import type * as Native from './InviteScanner';

/**
 * Na web o convite é colado: o leitor de QR Code do navegador baixaria um componente de outro
 * site, e a versão web não fala com nenhum.
 */
export const InviteScanner: typeof Native.InviteScanner = () => null;
