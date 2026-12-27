/* lecturas · cuadrícula con búsqueda, filtros, orden y carga por tandas.
   Los datos vienen de datos/lecturas.json (los genera el programa).
   Formato de cada lectura:
     n número, o orden de lectura, s slug, t título, au autor principal, pe [[slug, nombre]...] personas,
     ed [slug, nombre] editorial, g [[slug, nombre]...] géneros, y año, tp "l"/"c",
     vt "t"/"n"/"" tipo de valoración, vl etiqueta, vf clave de filtro, vv valor,
     pg páginas, im 1 si hay portada, se serie, b texto de búsqueda normalizado. */
(function () {
  "use strict";

  var raiz = document.getElementById("app-lecturas");
  if (!raiz) return;

  var BASE = document.documentElement.dataset.base || "/";
  var VERSION = raiz.dataset.version || "";
  var FIJO = JSON.parse(raiz.dataset.fijo || "{}");   // filtro fijo de la página (autor, editorial, género)
  var TANDA = 48;

  var ESCALA = ["No es para mí", "Pasable", "Entretenido", "Bien", "Muy bien",
                "Recomendable", "Muy recomendable", "Imprescindible"];
  var ORDENES = {
    recientes: function (a, b) { return b.o - a.o; },
    antiguas: function (a, b) { return a.o - b.o; },
    valoracion: function (a, b) { return (b.vv || -1) - (a.vv || -1) || b.o - a.o; },
    paginas: function (a, b) { return (b.pg || -1) - (a.pg || -1) || b.o - a.o; },
    titulo: function (a, b) { return a.t.localeCompare(b.t, "es", { sensitivity: "base" }) || b.o - a.o; }
  };

  var el = {
    buscar: raiz.querySelector("[data-f=q]"),
    tipos: raiz.querySelectorAll(".tipos button"),
    anio: raiz.querySelector("[data-f=anio]"),
    val: raiz.querySelector("[data-f=val]"),
    genero: raiz.querySelector("[data-f=genero]"),
    autor: raiz.querySelector("[data-f=autor]"),
    editorial: raiz.querySelector("[data-f=editorial]"),
    orden: raiz.querySelector("[data-f=orden]"),
    cuenta: raiz.querySelector(".cuenta-resultados"),
    limpiar: raiz.querySelector(".limpiar"),
    rejilla: raiz.querySelector(".cuadricula"),
    centinela: raiz.querySelector(".centinela")
  };

  var todas = [];
  var visibles = [];
  var mostradas = 0;
  var estado = leerURL();

  function normalizar(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function leerURL() {
    var p = new URLSearchParams(location.search);
    return {
      q: p.get("q") || "",
      tipo: p.get("tipo") || "",
      anio: p.get("anio") || "",
      val: p.get("val") || "",
      genero: p.get("genero") || "",
      autor: p.get("autor") || "",
      editorial: p.get("editorial") || "",
      orden: ORDENES[p.get("orden")] ? p.get("orden") : "recientes"
    };
  }

  function escribirURL() {
    var p = new URLSearchParams();
    Object.keys(estado).forEach(function (k) {
      if (estado[k] && !(k === "orden" && estado[k] === "recientes")) p.set(k, estado[k]);
    });
    var qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }

  function opciones(select, pares, todasTexto) {
    if (!select) return;
    var html = '<option value="">' + esc(todasTexto) + "</option>";
    pares.forEach(function (p) {
      if (p.grupo) {
        html += '<optgroup label="' + esc(p.grupo) + '">';
        p.items.forEach(function (i) { html += '<option value="' + esc(i[0]) + '">' + esc(i[1]) + "</option>"; });
        html += "</optgroup>";
      } else {
        html += '<option value="' + esc(p[0]) + '">' + esc(p[1]) + "</option>";
      }
    });
    select.innerHTML = html;
  }

  function contar(lista, clave) {
    var m = {};
    lista.forEach(function (l) {
      clave(l).forEach(function (par) {
        if (!par) return;
        if (!m[par[0]]) m[par[0]] = { nombre: par[1], n: 0 };
        m[par[0]].n++;
      });
    });
    return Object.keys(m).map(function (k) { return [k, m[k].nombre, m[k].n]; })
      .sort(function (a, b) { return a[1].localeCompare(b[1], "es", { sensitivity: "base" }); });
  }

  function prepararFiltros(base) {
    var anios = {};
    base.forEach(function (l) { anios[l.y] = (anios[l.y] || 0) + 1; });
    opciones(el.anio, Object.keys(anios).sort().reverse().map(function (a) { return [a, a + " (" + anios[a] + ")"]; }), "Todos los años");

    var textos = {}, numeros = {};
    base.forEach(function (l) {
      if (l.vt === "t") textos[l.vf] = (textos[l.vf] || 0) + 1;
      else if (l.vt === "n") numeros[l.vf] = (numeros[l.vf] || 0) + 1;
    });
    var grupos = [];
    var t = ESCALA.slice().reverse().filter(function (e) { return textos[e]; })
      .map(function (e) { return ["t:" + e, e + " (" + textos[e] + ")"]; });
    if (t.length) grupos.push({ grupo: "Por texto", items: t });
    var n = Object.keys(numeros).sort(function (a, b) { return parseFloat(b.replace(",", ".")) - parseFloat(a.replace(",", ".")); })
      .map(function (e) { return ["n:" + e, e + " / 5 (" + numeros[e] + ")"]; });
    if (n.length) grupos.push({ grupo: "Por número", items: n });
    opciones(el.val, grupos, "Cualquier valoración");

    var conCuenta = function (arr) { return arr.map(function (x) { return [x[0], x[1] + " (" + x[2] + ")"]; }); };
    if (!FIJO.genero) opciones(el.genero, conCuenta(contar(base, function (l) { return l.g; })), "Todos los géneros");
    if (!FIJO.autor) opciones(el.autor, conCuenta(contar(base, function (l) { return l.pe; })), "Todos los autores");
    if (!FIJO.editorial) opciones(el.editorial, conCuenta(contar(base, function (l) { return [l.ed]; })), "Todas las editoriales");
  }

  function tiene(lista, slug) {
    if (!lista) return false;
    for (var i = 0; i < lista.length; i++) if (lista[i] && lista[i][0] === slug) return true;
    return false;
  }

  function cumpleFijo(l) {
    if (FIJO.autor && !tiene(l.pe, FIJO.autor)) return false;
    if (FIJO.editorial && !(l.ed && l.ed[0] === FIJO.editorial)) return false;
    if (FIJO.genero && !tiene(l.g, FIJO.genero)) return false;
    return true;
  }

  function filtrar() {
    var palabras = normalizar(estado.q).split(" ").filter(Boolean);
    var val = estado.val ? estado.val.split(":") : null;
    visibles = todas.filter(function (l) {
      if (!cumpleFijo(l)) return false;
      if (estado.tipo && l.tp !== estado.tipo) return false;
      if (estado.anio && String(l.y) !== estado.anio) return false;
      if (val && !(l.vt === val[0] && l.vf === val.slice(1).join(":"))) return false;
      if (estado.genero && !tiene(l.g, estado.genero)) return false;
      if (estado.autor && !tiene(l.pe, estado.autor)) return false;
      if (estado.editorial && !(l.ed && l.ed[0] === estado.editorial)) return false;
      for (var i = 0; i < palabras.length; i++) if (l.b.indexOf(palabras[i]) === -1) return false;
      return true;
    }).sort(ORDENES[estado.orden]);
  }

  function tarjeta(l) {
    var portada = l.im
      ? '<img src="' + BASE + "img/mini/" + l.s + '.webp?v=' + l.im + '" alt="" loading="lazy" decoding="async">'
      : '<div class="sin-portada"><span class="sp-titulo">' + esc(l.t) + '</span><span class="sp-autor">' + esc(l.au) + "</span></div>";
    var val = l.vl ? '<p class="val">' + esc(l.vl) + "</p>" : "";
    var datos = "<h3>" + esc(l.t) + '</h3><p class="autor">' + esc(l.au) + "</p>" + val;
    return '<a class="tarjeta" href="' + BASE + l.s + '/">' +
      '<div class="portada">' + portada + '<span class="numero">#' + l.n + "</span>" +
      '<div class="capa" aria-hidden="true">' + datos + "</div></div>" +
      '<div class="pie">' + datos + "</div></a>";
  }

  function pintarTanda() {
    if (mostradas >= visibles.length) return;
    var fin = Math.min(mostradas + TANDA, visibles.length);
    var html = "";
    for (var i = mostradas; i < fin; i++) html += tarjeta(visibles[i]);
    el.rejilla.insertAdjacentHTML("beforeend", html);
    mostradas = fin;
  }

  function hayFiltros() {
    return !!(estado.q || estado.tipo || estado.anio || estado.val || estado.genero || estado.autor || estado.editorial);
  }

  function actualizar() {
    filtrar();
    el.rejilla.innerHTML = "";
    mostradas = 0;
    if (!visibles.length) {
      el.rejilla.innerHTML = '<p class="vacio">No hay lecturas que cumplan estos filtros.</p>';
    }
    pintarTanda();
    el.cuenta.textContent = visibles.length.toLocaleString("es-ES") + (visibles.length === 1 ? " lectura" : " lecturas");
    el.limpiar.hidden = !hayFiltros();
    reflejarEstado();
    escribirURL();
  }

  function reflejarEstado() {
    if (el.buscar && el.buscar.value !== estado.q) el.buscar.value = estado.q;
    el.tipos.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.tipo === estado.tipo)); });
    [["anio", el.anio], ["val", el.val], ["genero", el.genero], ["autor", el.autor], ["editorial", el.editorial], ["orden", el.orden]]
      .forEach(function (par) {
        var s = par[1];
        if (!s) return;
        s.value = estado[par[0]];
        if (s.value !== estado[par[0]]) { estado[par[0]] = par[0] === "orden" ? "recientes" : ""; s.value = estado[par[0]]; }
        s.classList.toggle("activo", par[0] !== "orden" && !!estado[par[0]]);
      });
  }

  function enlazar() {
    var espera;
    if (el.buscar) el.buscar.addEventListener("input", function () {
      clearTimeout(espera);
      espera = setTimeout(function () { estado.q = el.buscar.value; actualizar(); }, 120);
    });
    el.tipos.forEach(function (b) {
      b.addEventListener("click", function () { estado.tipo = b.dataset.tipo; actualizar(); });
    });
    ["anio", "val", "genero", "autor", "editorial", "orden"].forEach(function (k) {
      if (el[k]) el[k].addEventListener("change", function () { estado[k] = el[k].value; actualizar(); });
    });
    el.limpiar.addEventListener("click", function () {
      estado = { q: "", tipo: "", anio: "", val: "", genero: "", autor: "", editorial: "", orden: estado.orden };
      actualizar();
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entradas) {
        if (entradas[0].isIntersecting) pintarTanda();
      }, { rootMargin: "900px 0px" }).observe(el.centinela);
    } else {
      window.addEventListener("scroll", function () {
        if (window.innerHeight + window.scrollY > document.body.offsetHeight - 1200) pintarTanda();
      });
    }
  }

  fetch(BASE + "datos/lecturas.json?v=" + VERSION)
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (datos) {
      todas = datos;
      prepararFiltros(todas.filter(cumpleFijo));
      enlazar();
      actualizar();
    })
    .catch(function () {
      el.rejilla.innerHTML = '<p class="vacio">No se han podido cargar las lecturas.</p>';
    });
})();
