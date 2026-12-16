/**
 * Atalhos do ícone do app no Android (segurar o ícone): abrem o Lançar já no tipo
 * pedido, com o teclado do valor aberto, ou já ouvindo o ditado. São atalhos estáticos do Android
 * (res/xml/shortcuts.xml) que abrem um deep link do Expo Router; não há módulo nativo.
 */
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withStringsXml,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SHORTCUTS = [
  { id: 'nova_despesa', label: 'Nova despesa', classification: 'despesa_variavel' },
  { id: 'nova_receita', label: 'Nova receita', classification: 'receita' },
  { id: 'transferir', label: 'Transferir', classification: 'transferencia_interna' },
  // Ditado: o Lançar começa a ouvir (sem abrir o teclado do valor)
  { id: 'lancar_voz', label: 'Lançar por voz', query: 'voice=1' },
];

const stringName = (id) => `shortcut_${id}`;

function shortcutsXml(packageName, scheme) {
  const items = SHORTCUTS.map(
    (s) => `  <shortcut
    android:shortcutId="${s.id}"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/${stringName(s.id)}"
    android:shortcutLongLabel="@string/${stringName(s.id)}">
    <intent
      android:action="android.intent.action.VIEW"
      android:targetPackage="${packageName}"
      android:targetClass="${packageName}.MainActivity"
      android:data="${scheme}:///?${s.query ?? `initialClassification=${s.classification}&amp;focus=1`}" />
  </shortcut>`
  ).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${items}
</shortcuts>
`;
}

module.exports = function withAndroidShortcuts(config) {
  const packageName = config.android?.package;
  const scheme = Array.isArray(config.scheme) ? config.scheme[0] : config.scheme;
  if (!packageName || !scheme) {
    throw new Error('withAndroidShortcuts: defina expo.android.package e expo.scheme no app.json');
  }

  config = withStringsXml(config, (cfg) => {
    for (const s of SHORTCUTS) {
      cfg.modResults = AndroidConfig.Strings.setStringItem(
        [AndroidConfig.Resources.buildResourceItem({ name: stringName(s.id), value: s.label })],
        cfg.modResults
      );
    }
    return cfg;
  });

  config = withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity['meta-data'] = (activity['meta-data'] ?? []).filter(
      (m) => m.$['android:name'] !== 'android.app.shortcuts'
    );
    activity['meta-data'].push({
      $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' },
    });
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'shortcuts.xml'), shortcutsXml(packageName, scheme));
      return cfg;
    },
  ]);

  return config;
};
