import type * as Native from './printReport';

/**
 * Abre a impressão do navegador, que salva em PDF. O relatório vai num quadro à parte para
 * imprimir só ele, e não a tela do app.
 */
export const printAndShareReport: typeof Native.printAndShareReport = (html) =>
  new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.title = 'Relatório';
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    frame.onload = () => {
      const page = frame.contentWindow;
      if (!page) {
        frame.remove();
        reject(new Error('O navegador não abriu a impressão.'));
        return;
      }
      page.onafterprint = () => frame.remove();
      page.focus();
      page.print();
      resolve();
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
