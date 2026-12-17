/* lecturas · botón de tema y buscador de los índices. */
(function () {
  "use strict";
  var html = document.documentElement;

  var boton = document.querySelector(".boton-tema");
  function pintarBoton() {
    if (!boton) return;
    var oscuro = html.dataset.tema !== "claro";
    boton.textContent = oscuro ? "☀︎" : "☾";
    boton.setAttribute("aria-label", oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro");
    boton.title = boton.getAttribute("aria-label");
  }
  if (boton) {
    pintarBoton();
    boton.addEventListener("click", function () {
      html.dataset.tema = html.dataset.tema === "claro" ? "oscuro" : "claro";
      try { localStorage.setItem("tema", html.dataset.tema); } catch (e) { /* sin almacenamiento */ }
      pintarBoton();
    });
  }

  // Filtro de texto en las páginas índice (autores, editoriales, géneros)
  var filtro = document.querySelector("[data-filtro-indice]");
  if (filtro) {
    var norm = function (s) { return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
    var items = Array.prototype.slice.call(document.querySelectorAll(".lista-indice li"));
    var grupos = Array.prototype.slice.call(document.querySelectorAll(".grupo-letra"));
    filtro.addEventListener("input", function () {
      var q = norm(filtro.value.trim());
      items.forEach(function (li) { li.hidden = q && norm(li.textContent).indexOf(q) === -1; });
      grupos.forEach(function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
    });
  }
})();
