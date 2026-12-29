/**
 * Com o app encerrado pelo Android em segundo plano, a tarefa volta com o endereço antigo e logo
 * recebe o novo. O React Native só lê o primeiro (`currentActivity.intent`): tocar numa conta do
 * widget ou num atalho abria a tela da vez anterior. Guardar o intent mais novo resolve.
 */
const { withMainActivity } = require('expo/config-plugins');

const IMPORT = 'import android.content.Intent';
const METHOD = `
  override fun onNewIntent(intent: Intent) {
    // Antes do super: quem ler o endereço inicial depois disso pega o que a pessoa tocou agora
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;

function addLatestIntent(source) {
  if (source.includes('override fun onNewIntent')) return source;
  const withImport = source.includes(IMPORT) ? source : source.replace(/^(package .+\n)/, `$1\n${IMPORT}`);
  const result = withImport.replace(/(class MainActivity : ReactActivity\(\) \{\n)/, `$1${METHOD.slice(1)}\n`);
  if (result === withImport) throw new Error('withLatestIntent: a MainActivity mudou de formato; revise o plugin.');
  return result;
}

module.exports = function withLatestIntent(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') throw new Error('withLatestIntent: esperava a MainActivity em Kotlin.');
    cfg.modResults.contents = addLatestIntent(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.addLatestIntent = addLatestIntent;
