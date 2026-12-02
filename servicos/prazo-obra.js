// Painel do dono — ⏱ PRAZO E PRORROGAÇÕES de um orçamento/obra: data de início, duração, término previsto e histórico de prorrogações
// (dias, motivo e data do registro), com o término atual sempre calculado. O histórico pode ir nas observações do PDF.
// Fica guardado no banco (tabela app_config, chave prazo_<id do orçamento>). Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var DIAS_MES = 30;

  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function hoje() { return A.isoLocal(new Date()); }
  function somaDias(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + Math.round(n)); return A.isoLocal(d); }
  function br(iso) { return iso ? A.dataSimples(iso) : "—"; }
  function mesesTxt(d) { var m = Math.round(d / DIAS_MES * 10) / 10; return String(m).replace(".", ",") + (m === 1 ? " mês" : " meses"); }
  // lê "3 meses (90 dias corridos)", "120 dias corridos" ou "4 meses" do campo Prazo de execução do orçamento
  function diasDoTexto(t) {
    t = String(t || "");
    var d = t.match(/(\d+)\s*dias/i); if (d) return Number(d[1]);
    var m = t.match(/(\d+(?:[.,]\d+)?)\s*m[eê]s/i); if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * DIAS_MES);
    return 0;
  }
  function totalProrrog(r) { return (r.itens || []).reduce(function (s, x) { return s + (Number(x.dias) || 0); }, 0); }
  function termino(r) { return r.inicio && Number(r.dias) > 0 ? somaDias(r.inicio, Number(r.dias) + totalProrrog(r) - 1) : ""; }
  function terminoPrevisto(r) { return r.inicio && Number(r.dias) > 0 ? somaDias(r.inicio, Number(r.dias) - 1) : ""; }
  // texto para as observações (auditável: datas e motivos)
  function textoRegistro(r) {
    if (!r.inicio || !(Number(r.dias) > 0)) return "";
    var t = "Prazo da obra: início em " + br(r.inicio) + ", duração de " + r.dias + " dias corridos (" + mesesTxt(r.dias) + "), término previsto em " + br(terminoPrevisto(r)) + ".";
    if ((r.itens || []).length) {
      t += " Prorrogações: " + r.itens.map(function (x) { return x.dias + " dia(s) em " + br(x.data) + " (" + x.motivo + ")"; }).join("; ") + ". Novo término: " + br(termino(r)) + ".";
    }
    return t;
  }

  // monta o cartão dentro de `el`. obter() devolve { id } do orçamento (salvando se ainda não foi salvo); prazoCampo = input "Prazo de execução"; obsCampo = textarea de observações
  function ligar(el, ctx, op) {
    var P = ctx, estado = { inicio: "", dias: 0, itens: [] }, chave = null;
    el.innerHTML = '<details class="cartao" id="pz-cx" style="margin:6px 0"><summary><b>⏱ Prazo e prorrogações</b> <span class="peq mudo">· registro com datas e motivos</span></summary><div id="pz-corpo" style="margin-top:6px"><span class="peq mudo">Carregando...</span></div></details>';
    function desenhar() {
      var c = $("#pz-corpo", el), tp = terminoPrevisto(estado), tf = termino(estado), pr = totalProrrog(estado);
      c.innerHTML = '<div class="linha" style="gap:8px;flex-wrap:wrap"><label style="width:150px">Data de início<input type="date" id="pz-ini" value="' + esc(estado.inicio || "") + '"></label>' +
        '<label style="width:130px">Duração (dias)<input id="pz-dias" inputmode="decimal" value="' + esc(estado.dias || "") + '"></label>' +
        '<div style="flex:1;min-width:190px" class="peq">' + (tp ? "Término previsto: <b>" + esc(br(tp)) + "</b>" + (estado.dias ? " (" + esc(mesesTxt(estado.dias)) + ")" : "") + (pr ? '<br>Prorrogado: <b>' + pr + ' dia(s)</b> → término atual: <b>' + esc(br(tf)) + "</b>" : '<br><span class="mudo">Sem prorrogações.</span>') : '<span class="mudo">Informe a data de início e a duração.</span>') + "</div></div>" +
        '<div class="peq" style="margin:8px 0 2px"><b>Prorrogações registradas</b></div>' +
        ((estado.itens || []).length ? estado.itens.map(function (x, i) {
          return '<div class="linha peq" style="gap:6px;margin:3px 0;align-items:center"><span style="flex:1">+' + esc(x.dias) + " dia(s) · " + esc(br(x.data)) + " · " + esc(x.motivo) + ' <span class="mudo">(registrado em ' + esc(x.em ? new Date(x.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "") + ')</span></span><button class="peq perigo" data-pz-del="' + i + '" title="Remove este registro">✕</button></div>';
        }).join("") : '<div class="peq mudo">Nenhuma ainda.</div>') +
        '<div class="linha" style="gap:6px;flex-wrap:wrap;margin-top:6px;align-items:flex-end"><label style="width:90px">Dias a mais<input id="pz-pd" inputmode="decimal"></label><label style="width:150px">Data<input type="date" id="pz-pdt" value="' + hoje() + '"></label>' +
        '<label style="flex:1;min-width:170px">Motivo<input id="pz-pm" maxlength="120" placeholder="Ex.: chuva, falta de acesso, pedido do cliente"></label><button class="peq prim" id="pz-add">➕ Registrar prorrogação</button></div>' +
        '<div class="acoes"><button class="peq" id="pz-pdf" title="Escreve o prazo e as prorrogações nas Observações do orçamento (aparece no PDF)">📝 Colocar no PDF (observações)</button></div>' +
        '<p class="peq mudo" style="margin:4px 0 0">Cada prorrogação fica com o motivo e a data e hora em que você registrou. O término atual conta o dia de início: início + duração + prorrogações, em dias corridos.</p>';
      $("#pz-ini", el).onchange = function () { estado.inicio = this.value; guardar(); };
      $("#pz-dias", el).onchange = function () { estado.dias = A.lerNumero(this.value) || 0; guardar(); };
      $("#pz-add", el).onclick = function () {
        var d = A.lerNumero($("#pz-pd", el).value) || 0, m = $("#pz-pm", el).value.replace(/\s+/g, " ").trim(), dt = $("#pz-pdt", el).value;
        if (!(estado.inicio && estado.dias > 0)) { A.avisar("Informe antes a data de início e a duração.", "erro"); return; }
        if (!(d > 0)) { A.avisar("Informe quantos dias a mais.", "erro"); return; }
        if (!m) { A.avisar("Escreva o motivo da prorrogação.", "erro"); return; }
        estado.itens = (estado.itens || []).concat([{ dias: Math.round(d), motivo: m, data: dt || hoje(), em: new Date().toISOString() }]); guardar(true);
      };
      $$("[data-pz-del]", el).forEach(function (b) { b.onclick = function () { if (!A.confirmar("Remover este registro de prorrogação?")) return; estado.itens.splice(Number(b.dataset.pzDel), 1); guardar(true); }; });
      $("#pz-pdf", el).onclick = function () {
        var t = textoRegistro(estado); if (!t) { A.avisar("Informe a data de início e a duração.", "erro"); return; }
        if (op.aoColocar) op.aoColocar(t);
      };
    }
    function guardar(redesenhar) {
      op.obter().then(function (id) {
        chave = "prazo_" + id;
        return run(P.sb.from("app_config").select("*").eq("chave", chave)).then(function (r) {
          var d = { valor: estado, atualizado_em: new Date().toISOString() }, ex = (r.data || [])[0];
          return ex ? run(P.sb.from("app_config").update(d).eq("chave", chave)) : run(P.sb.from("app_config").insert(Object.assign({ chave: chave }, d)));
        });
      }).then(function () { desenhar(); A.avisar("⏱ Prazo salvo.", "ok"); })
        .catch(function (e) { A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); });
    }
    // carrega o que já existe (só se o orçamento já foi salvo); senão começa com a duração escrita no prazo
    function iniciar() {
      var id = op.idAtual();
      var base = { inicio: "", dias: diasDoTexto(op.prazoAtual()), itens: [] };
      if (!id) { estado = base; desenhar(); return; }
      Promise.resolve(P.sb.from("app_config").select("*").eq("chave", "prazo_" + id)).then(function (r) {
        var ex = r && !r.error && (r.data || [])[0]; estado = ex && ex.valor && typeof ex.valor === "object" ? Object.assign(base, ex.valor) : base; if (!Array.isArray(estado.itens)) estado.itens = []; desenhar();
      }).catch(function () { estado = base; desenhar(); });
    }
    iniciar();
  }

  window.AGE_PRAZO = { ligar: ligar, textoRegistro: textoRegistro, termino: termino, diasDoTexto: diasDoTexto };
})();
