/* ==========================================================================
   AeroSchema · arranque de la aplicación
   ========================================================================== */
(function () {
  'use strict';

  const A = window.Aero;
  if (!A) return;

  A.init();
  if (A.dictionary) A.dictionary.init();
  if (A.diagram) A.diagram.init();

  A.route({ initial: true });
})();
