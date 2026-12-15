/**
 * Faz o Pão Duro aparecer em "Compartilhar" para comprovantes: imagem, PDF e
 * texto. O conteúdo é lido pelo módulo local `modules/receipt-import`.
 */
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const MIME_TYPES = ['image/*', 'application/pdf', 'text/plain'];

module.exports = function withReceiptShare(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    const filters = activity['intent-filter'] ?? [];
    const exists = filters.some((f) => (f.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.SEND'));
    if (!exists) {
      filters.push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: MIME_TYPES.map((m) => ({ $: { 'android:mimeType': m } })),
      });
    }
    activity['intent-filter'] = filters;
    return cfg;
  });
};
