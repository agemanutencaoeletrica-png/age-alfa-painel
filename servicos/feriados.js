// Painel do dono — 📅 FERIADOS E HORÁRIOS DAS LOJAS (Serviços BH): você importa a planilha que o cliente manda ("HORÁRIO FUNCIONAMENTO FERIADO ...")
// e o app avisa você e a equipe: feriado hoje/amanhã, horário de fechamento e se a loja está aberta ou fechada.
// Tabela feriados_horarios (feriados.sql). A equipe lê pela função func_feriados. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$, B = window.AGE_FERB;
  var P = null, linhas = [], carregado = false, semTabela = false, carregando = null;
  var XLSX_URL = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";

  function dataBr(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function digitos(t) { return String(t || "").replace(/\D/g, ""); }
  function semana(iso) { var d = new Date(iso + "T12:00:00"); return isNaN(d) ? "" : d.toLocaleDateString("pt-BR", { weekday: "long" }); }

  // ---------- leitura da planilha ----------
  // matriz (linhas x colunas): título com a data e o nome do feriado; cabeçalho LOJA | LOCAL | CIDADE | HORÁRIO FECHAMENTO
  function hora(v) {
    if (v === null || v === undefined || v === "") return null;
    if (v instanceof Date) return ("0" + v.getHours()).slice(-2) + ":" + ("0" + v.getMinutes()).slice(-2) + ":00";
    if (typeof v === "number") { if (!(v > 0 && v < 1)) return null; var m = Math.round(v * 1440); return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2) + ":00"; }
    var t = String(v).trim().match(/^(\d{1,2})\s*(?::|h)\s*(\d{2})?/i);
    return t ? ("0" + Number(t[1])).slice(-2) + ":" + (t[2] || "00") + ":00" : null;
  }
  function lerMatriz(rows) {
    var out = { data: "", nome: "", itens: [], ignoradas: [] };
    var titulo = String((rows[0] && rows[0][0]) || "");
    var md = titulo.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (md) out.data = md[3] + "-" + md[2] + "-" + md[1];
    var mn = titulo.replace(/\d{2}\/\d{2}\/\d{4}/, "").split(/[–—-]/).map(function (x) { return x.trim(); }).filter(Boolean);
    out.nome = mn.length ? mn[mn.length - 1] : "";
    if (/^hor[aá]rio/i.test(out.nome) && mn.length === 1) out.nome = "";
    var ini = 0;
    for (var i = 0; i < Math.min(rows.length, 15); i++) if (/^loja$/i.test(String((rows[i] && rows[i][0]) || "").trim())) { ini = i + 1; break; }
    for (var k = ini; k < rows.length; k++) {
      var r = rows[k] || [], local = String(r[1] == null ? "" : r[1]).trim(), cidade = String(r[2] == null ? "" : r[2]).trim(), h = r[3];
      if (!local && (r[0] == null || r[0] === "") && (h == null || h === "")) continue;   // linha vazia
      var cod = r[0] != null && /^\s*\d{1,6}\s*$/.test(String(r[0])) ? Number(String(r[0]).trim()) : null;
      var fechada = typeof h === "string" && /^\s*fechad[oa]\s*$/i.test(h), fecha = fechada ? null : hora(h);
      if (!fechada && !fecha) { out.ignoradas.push(local || String(r[0] || "?")); continue; }
      out.itens.push({ codigo: cod, local: local, cidade: cidade, fecha: fecha, fechada: fechada });
    }
    return out;
  }
  function carregarXlsx() {
    if (window.XLSX) return Promise.resolve();
    return new Promise(function (ok, falha) {
      var sc = document.createElement("script"); sc.src = XLSX_URL;
      sc.onload = function () { window.XLSX ? ok() : falha(new Error("xlsx")); };
      sc.onerror = function () { sc.remove(); falha(new Error("Sem internet para abrir a planilha.")); };
      document.head.appendChild(sc);
    });
  }
  function lerArquivo(f) {
    return carregarXlsx().then(function () { return f.arrayBuffer(); }).then(function (buf) {
      var wb = window.XLSX.read(buf, { type: "array" }), ws = wb.Sheets[wb.SheetNames[0]];
      return lerMatriz(window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }));
    });
  }

  // ---------- dados ----------
  function carregar(ctx) {
    if (ctx) P = ctx;
    if (carregando) return carregando;
    var hoje = B.iso(new Date());
    carregando = Promise.resolve(P.sb.from("feriados_horarios").select("*").gte("data", hoje).order("data").limit(5000)).then(function (r) {
      if (r.error) throw r.error; linhas = r.data || []; semTabela = false;
    }).catch(function (e) {
      var m = String((e && (e.message || e.code)) || e); linhas = []; semTabela = /does not exist|schema cache|PGRST205|42P01/i.test(m);
    }).then(function () { carregado = true; carregando = null; return linhas; });
    return carregando;
  }
  function daLoja(l) {
    if (!l || (l.tipo || "loja") !== "loja") return [];
    var n = digitos(l.codigo); if (!n || n.length > 6) return [];
    n = Number(n);
    return linhas.filter(function (r) { return r.codigo === n; });
  }
  function seloLoja(l) { return carregado ? B.selo(daLoja(l)) : ""; }

  // faixa de aviso: feriado hoje / amanhã, com o resumo dos horários
  function resumo(ls) {
    var por = {}, fech = 0;
    ls.forEach(function (r) { if (r.fechada || !r.fecha) fech++; else { var k = B.rotulo(B.min(r.fecha)); por[k] = (por[k] || 0) + 1; } });
    var p = Object.keys(por).sort(function (a, b) { return por[b] - por[a]; }).map(function (k) { return por[k] + " fecham às " + k; });
    if (fech) p.push(fech + " fechada" + (fech > 1 ? "s" : ""));
    return p.join(" · ");
  }
  function avisoHtml() {
    if (!carregado) return "";
    var hoje = new Date(), d1 = new Date(hoje.getTime() + 86400000), h = B.iso(hoje), a = B.iso(d1), out = "";
    [[h, "Hoje", "atencao"], [a, "Amanhã", ""]].forEach(function (x) {
      var ls = linhas.filter(function (r) { return r.data === x[0]; });
      if (!ls.length) return;
      out += '<div class="aviso ' + x[2] + '" style="margin:6px 0">🎉 <b>' + x[1] + " (" + B.dm(x[0]) + ") é feriado" + (ls[0].feriado ? ": " + esc(ls[0].feriado) : "") + "</b><br>" + esc(resumo(ls)) +
        ' <button class="peq" data-fer-ver>Ver lojas</button></div>';
    });
    return out;
  }
  function preencher(el, ctx, depois) {
    if (!el) return;
    if (ctx) P = ctx;
    var pinta = function () { el.innerHTML = avisoHtml(); $$("[data-fer-ver]", el).forEach(function (x) { x.onclick = function () { ver(P); }; }); };
    if (carregado) pinta(); else carregar().then(function () { pinta(); if (depois) depois(); });
  }

  // ---------- tela ----------
  function ver(ctx, arquivo) {
    if (ctx) P = ctx;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Importe a planilha de horários de feriado que o cliente envia (colunas <b>LOJA, LOCAL, CIDADE, HORÁRIO FECHAMENTO</b>). A data e o nome do feriado vêm do título da planilha. ' +
      'Depois disso o app avisa você e a equipe: se é feriado, que horas a loja fecha e se está <b>aberta ou fechada</b> agora.</p>' +
      '<div class="acoes" style="margin:0 0 8px"><button class="prim" id="fr-imp">📥 Importar planilha (.xlsx)</button><input type="file" id="fr-arq" accept=".xlsx,.xls" class="oculto"></div>' +
      '<div id="fr-msg" class="peq"></div><div id="fr-lista"></div>', { titulo: "📅 Feriados e horários das lojas", larga: true });
    var el = j.el, aberto = null;
    function desenhar() {
      Promise.resolve(P.sb.from("feriados_horarios").select("*").order("data", { ascending: false }).limit(5000)).then(function (r) {
        if (r.error) throw r.error;
        var ds = {}, ordem = [];
        (r.data || []).forEach(function (x) { if (!ds[x.data]) { ds[x.data] = []; ordem.push(x.data); } ds[x.data].push(x); });
        if (!ordem.length) { $("#fr-lista", el).innerHTML = '<div class="cartao vazio">Nenhum feriado importado ainda.</div>'; return; }
        $("#fr-lista", el).innerHTML = ordem.map(function (d) {
          var ls = ds[d], lojas = ls.filter(function (x) { return x.codigo != null; });
          return '<div class="cartao"><div class="linha"><b>' + dataBr(d) + "</b> <span class=\"peq mudo\">" + esc(semana(d)) + "</span> · " + esc(ls[0].feriado || "feriado") +
            '<span class="dir"><button class="peq" data-fr-ver="' + d + '">Ver lojas</button> <button class="peq perigo" data-fr-del="' + d + '">🗑 Excluir</button></span></div>' +
            '<div class="peq mudo">' + lojas.length + " lojas" + (ls.length > lojas.length ? " + " + (ls.length - lojas.length) + " outros locais" : "") + " — " + esc(resumo(ls)) + "</div>" +
            (aberto === d ? '<input id="fr-busca" placeholder="Buscar loja, cidade ou número" style="margin-top:6px"><div class="tabela-caixa"><table><thead><tr><th>Loja</th><th>Local</th><th>Cidade</th><th>Horário</th></tr></thead><tbody id="fr-tab"></tbody></table></div>' : "") + "</div>";
        }).join("");
        $$("[data-fr-ver]", el).forEach(function (b) { b.onclick = function () { aberto = aberto === b.dataset.frVer ? null : b.dataset.frVer; desenhar(); }; });
        $$("[data-fr-del]", el).forEach(function (b) {
          b.onclick = function () {
            if (!A.confirmar("Excluir os horários do feriado de " + dataBr(b.dataset.frDel) + "?")) return;
            Promise.resolve(P.sb.from("feriados_horarios").delete().eq("data", b.dataset.frDel)).then(function (x) { if (x.error) throw x.error; carregado = false; return carregar(); }).then(function () { A.avisar("Excluído", "ok"); desenhar(); }).catch(function (e) { P.falhou(e); });
          };
        });
        if (aberto) {
          var tab = function () {
            var q = String(($("#fr-busca", el) || {}).value || "").toLowerCase();
            $("#fr-tab", el).innerHTML = ds[aberto].filter(function (x) { return !q || (String(x.codigo) + " " + x.local + " " + x.cidade).toLowerCase().indexOf(q) >= 0; }).map(function (x) {
              return "<tr><td>" + esc(x.codigo == null ? "—" : x.codigo) + "</td><td>" + esc(x.local || "") + "</td><td>" + esc(x.cidade || "") + "</td><td>" + (x.fechada || !x.fecha ? '<span class="selo critico">fechada</span>' : "fecha às " + B.rotulo(B.min(x.fecha))) + "</td></tr>";
            }).join("");
          };
          $("#fr-busca", el).oninput = tab; tab();
        }
      }).catch(function (e) {
        var m = String((e && (e.message || e.code)) || e);
        $("#fr-lista", el).innerHTML = /does not exist|schema cache|PGRST205|42P01/i.test(m) ? '<div class="aviso">Para usar esta área, rode no Supabase o arquivo <b>feriados.sql</b> (SQL Editor → colar → Run) e atualize o app.</div>' : '<div class="aviso erro">' + esc(A.msgErro ? A.msgErro(e) : m) + "</div>";
      });
    }
    $("#fr-imp", el).onclick = function () { $("#fr-arq", el).value = ""; $("#fr-arq", el).click(); };
    var lerPlanilha = $("#fr-arq", el).onchange = function (ev, arq) {
      var f = arq || (this.files && this.files[0]); if (!f) return;
      $("#fr-msg", el).textContent = "📖 Lendo a planilha...";
      lerArquivo(f).then(function (r) {
        if (!r.itens.length) { $("#fr-msg", el).innerHTML = '<span class="selo critico">não achei lojas nesta planilha</span>'; return; }
        confirmar(r);
      }).catch(function (e) { $("#fr-msg", el).innerHTML = '<span class="selo critico">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"; });
    };
    function confirmar(r) {
      var n = r.itens.filter(function (x) { return x.codigo != null; }).length;
      $("#fr-msg", el).innerHTML = '<div class="cartao"><b>Conferir antes de salvar</b>' +
        '<div class="duas"><div><label for="fr-d">Data do feriado *</label><input id="fr-d" type="date" value="' + esc(r.data) + '"></div><div><label for="fr-n">Nome do feriado</label><input id="fr-n" maxlength="120" value="' + esc(r.nome) + '"></div></div>' +
        '<div class="peq">' + n + " lojas + " + (r.itens.length - n) + " outros locais — " + esc(resumo(r.itens)) + (r.ignoradas.length ? '<br><span class="mudo">Não entenderam o horário: ' + esc(r.ignoradas.slice(0, 8).join(", ")) + (r.ignoradas.length > 8 ? "…" : "") + "</span>" : "") + "</div>" +
        '<div class="acoes"><button class="prim" id="fr-salvar">💾 Salvar (substitui esta data)</button><button id="fr-cancel">Cancelar</button></div></div>';
      $("#fr-cancel", el).onclick = function () { $("#fr-msg", el).innerHTML = ""; };
      $("#fr-salvar", el).onclick = function () {
        var d = $("#fr-d", el).value; if (!d) { A.avisar("Informe a data do feriado.", "erro"); return; }
        var nome = $("#fr-n", el).value.trim() || null, b = this; A.ocupado(b, true, "Salvando...");
        var regs = r.itens.map(function (x) { return { data: d, feriado: nome, codigo: x.codigo, local: x.local || null, cidade: x.cidade || null, fecha: x.fecha, fechada: x.fechada }; });
        var grava = function (i) {
          if (i >= regs.length) return Promise.resolve();
          return Promise.resolve(P.sb.from("feriados_horarios").insert(regs.slice(i, i + 400))).then(function (x) { if (x.error) throw x.error; return grava(i + 400); });
        };
        Promise.resolve(P.sb.from("feriados_horarios").delete().eq("data", d)).then(function (x) { if (x.error) throw x.error; return grava(0); })
          .then(function () { carregado = false; return carregar(); })
          .then(function () { A.avisar("📅 " + regs.length + " horários salvos para " + dataBr(d), "ok"); $("#fr-msg", el).innerHTML = ""; desenhar(); if (window.AGE_REDESENHAR_ABAS) window.AGE_REDESENHAR_ABAS(); })
          .catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    }
    desenhar();
    if (arquivo) lerPlanilha.call($("#fr-arq", el), null, arquivo);
  }
  function ehPlanilhaFeriado(f) { return lerArquivo(f).then(function (r) { return !!(r && r.itens && r.itens.length); }); }

  window.AGE_FER = { ver: ver, ehPlanilha: ehPlanilhaFeriado, carregar: carregar, selo: seloLoja, aviso: avisoHtml, preencher: preencher, daLoja: daLoja, lerMatriz: lerMatriz, hora: hora };
})();
