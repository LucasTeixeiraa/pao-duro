// O convite para instalar chega antes do app carregar: guarda até a tela de Ajustes precisar dele.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.paoDuroInstallPrompt = event;
  window.dispatchEvent(new Event('paoduro:install'));
});
