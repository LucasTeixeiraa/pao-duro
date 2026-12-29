/** Navegador de iPhone ou iPad (o iPad se apresenta como Mac, mas tem toque). Só faz sentido na web. */
export const isAppleTouch = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
