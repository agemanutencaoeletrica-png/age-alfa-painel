// 🚦 Luzes de alerta do painel do carro (marcadas pelo motorista na tela de KM). Lista única usada pelo app do funcionário e pelo painel do dono.
// Grave = não continuar dirigindo sem avisar o responsável. Os códigos (k) são gravados em km_registros.luzes (servicos/luzes-painel.sql).
(function () {
  "use strict";
  var LISTA = [
    { k: "oleo", ic: "🛢️", n: "Pressão do óleo", g: 1 },
    { k: "temperatura", ic: "🌡️", n: "Temperatura do motor", g: 1 },
    { k: "freio", ic: "🛑", n: "Freio", g: 1 },
    { k: "bateria", ic: "🔋", n: "Bateria / alternador", g: 1 },
    { k: "direcao", ic: "🕹️", n: "Direção", g: 1 },
    { k: "pneu", ic: "🛞", n: "Pneu vazio / pressão baixa", g: 0 },
    { k: "motor", ic: "🔧", n: "Injeção / motor", g: 0 },
    { k: "abs", ic: "🅰️", n: "ABS", g: 0 },
    { k: "airbag", ic: "💥", n: "Airbag", g: 0 },
    { k: "outra", ic: "❓", n: "Outra luz", g: 0 }
  ];
  function item(k) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].k === k) return LISTA[i]; return null; }
  function lista(a) { return Array.isArray(a) ? a.filter(function (k) { return item(k); }) : []; }
  function txt(a) { return lista(a).map(function (k) { var x = item(k); return x.ic + " " + x.n; }).join(", "); }
  function temGrave(a) { return lista(a).some(function (k) { return item(k).g; }); }
  window.AGE_LUZES = { LISTA: LISTA, item: item, lista: lista, txt: txt, temGrave: temGrave };
})();
