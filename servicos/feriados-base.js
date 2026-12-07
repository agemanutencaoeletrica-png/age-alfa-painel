// 📅 Feriados e horários das lojas — regras comuns (painel do dono e página da equipe): a loja está aberta, já fechou ou fica fechada?
// Cada linha: { data: "2026-12-08", feriado, codigo, local, cidade, fecha: "14:00:00", fechada: bool }.
(function () {
  "use strict";
  function min(t) { var m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  function rotulo(m) { var h = Math.floor(m / 60), x = m % 60; return h + "h" + (x ? ("0" + x).slice(-2) : ""); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dm(isoData) { var m = String(isoData || "").match(/^\d{4}-(\d{2})-(\d{2})/); return m ? m[2] + "/" + m[1] : ""; }
  // linhas = as linhas desta loja (de qualquer data); agora = Date
  function situacao(linhas, agora) {
    agora = agora || new Date();
    var hoje = iso(agora), ls = (linhas || []).slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; });
    var h = ls.filter(function (r) { return r.data === hoje; })[0];
    if (h) {
      var nome = h.feriado ? " (" + h.feriado + ")" : "";
      if (h.fechada || min(h.fecha) === null) return { cor: "critico", aberta: false, txt: "⛔ FECHADA hoje — feriado" + nome };
      var f = min(h.fecha), agoraMin = agora.getHours() * 60 + agora.getMinutes();
      if (agoraMin < f) return { cor: f - agoraMin <= 60 ? "atencao" : "bom", aberta: true, txt: "🟢 Aberta agora, fecha às " + rotulo(f) + " — feriado" + nome };
      return { cor: "critico", aberta: false, txt: "🔴 Já fechou às " + rotulo(f) + " — feriado" + nome };
    }
    var prox = ls.filter(function (r) { return r.data > hoje; })[0];
    if (prox) {
      var f2 = min(prox.fecha);
      return { cor: "atencao", aberta: null, txt: "📅 " + dm(prox.data) + (prox.feriado ? " (" + prox.feriado + ")" : "") + ": " + (prox.fechada || f2 === null ? "loja FECHADA" : "fecha às " + rotulo(f2)) };
    }
    return null;
  }
  function selo(linhas, agora) { var s = situacao(linhas, agora); return s ? '<span class="selo ' + s.cor + '">' + s.txt + "</span>" : ""; }
  window.AGE_FERB = { min: min, rotulo: rotulo, iso: iso, dm: dm, situacao: situacao, selo: selo };
})();
