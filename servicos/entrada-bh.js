// Painel do dono — 📥 ENTRADA DE ARQUIVOS (Serviços BH): você joga qualquer arquivo ou texto do BH aqui e o app
// reconhece o que é e manda para o lugar certo:
//   • PDF/texto de chamados ou ordens de serviço → 📋 Chamados do BH (caixa)
//   • planilha de horários de feriado (.xlsx)      → 📅 Feriados e horários das lojas
//   • Word/CSV com a lista de lojas               → ⬆ Atualizar lojas
//   • tabela de pagamentos / pedidos de nota       → 📬 Avisos do BH
// Cada destino abre a sua tela de conferência (nada é gravado sem você ver). Prints são lidos por OCR.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;
  var P = null;

  function ext(f) { var m = String(f.name || "").toLowerCase().match(/\.([a-z0-9]+)$/); return m ? m[1] : ""; }
  function ehImg(f) { return /^image\//.test(f.type) || /^(jpe?g|png|webp|heic)$/.test(ext(f)); }
  function ehPdf(f) { return /pdf/.test(f.type) || ext(f) === "pdf"; }

  // texto solto: avisos de pagamento/nota ou chamados
  function porTexto(t) {
    var H = window.AGE_BH_HOOKS || {};
    if (window.AGE_COLETA && window.AGE_COLETA.reconhece(t)) return "coleta";
    if (window.AGE_BOLETOS && window.AGE_BOLETOS.reconhece(t)) return "boletos";
    if (window.AGE_BH && window.AGE_BH.reconhece(t)) return "avisos";
    if (H.reconheceChamados && H.reconheceChamados(t)) return "chamados";
    return "";
  }
  // além do que o BH manda: acordos de dívida, guias de imposto, contas/faturas/boletos, documentos da firma e comprovantes de Pix
  function porTextoGeral(t) {
    // nota fiscal de serviço que a AGE emitiu (NFS-e com o CNPJ dela) → 🧾 Faturamento
    if (window.AGE_FAT && window.AGE_FAT.reconheceNota && window.AGE_FAT.reconheceNota(t)) return "nota";
    // orçamento/proposta que a AGE emitiu → guardado por CNPJ do cliente (e conferido com as notas)
    if (window.AGE_ORCARQ && window.AGE_ORCARQ.reconhece(t)) return "orcamento";
    // comprovante de dinheiro que a AGE recebeu ("Recebido de …") → 💰 Recebi um depósito, que acha a nota e dá baixa
    if (window.AGE_FAT && window.AGE_FAT.reconheceRecebimento && window.AGE_FAT.reconheceRecebimento(t)) return "recebimento";
    var d = porTexto(t), I = window.AGE_IMP;
    // boleto que a AGE emitiu (o CNPJ dela aparece) é 🏦 Boletos; boleto de outra empresa (conta a pagar) é 🏠 Contas de casa
    if (d === "boletos") { var cn = String((A.CFG.EMPRESA || {}).documento || "").replace(/\D/g, ""); if (cn && t.replace(/\D/g, "").indexOf(cn) < 0 && window.AGE_CASA && window.AGE_CASA.reconhece && window.AGE_CASA.reconhece(t)) return "contas"; }
    // fatura de operadora cita "PROTOCOLO" etc.: só é aviso do BH se tiver as palavras próprias dos relatórios do BH
    if (d === "avisos" && !/pedidos?\s+de\s+nota|n[úu]m\.?\s*doc|dep[óo]sitos?\s*\/?\s*pix|entregues?\s+ao\s+setor|prestadores?\s+n[aã]o\s+lan/i.test(t) && window.AGE_CASA && window.AGE_CASA.reconhece && window.AGE_CASA.reconhece(t)) return "contas";
    if (d) return d;
    if (I && I.ehAcordo && I.ehAcordo(t)) return "acordo";
    if (I && I.tipoDoc && I.tipoDoc(t) === "guia") return "impostos";
    if (window.AGE_CASA && window.AGE_CASA.reconhece && window.AGE_CASA.reconhece(t)) return "contas";
    var r = window.AGE_LERDOC && window.AGE_LERDOC.identificar(t), comp = /comprovante/i.test(t);
    if (r && !(r.tipo === "Dados bancários" && comp)) return "firma";
    if (comp && /\bpix\b|transfer[eê]ncia/i.test(t)) return window.AGE_CASA && window.AGE_CASA.ehPagamentoDeConta && window.AGE_CASA.ehPagamentoDeConta(t) ? "baixa" : "pagamento";
    return "";
  }
  function textoDe(f) {
    if (ehPdf(f) && window.AGE_PAG && window.AGE_PAG.carregarPdfjs) {   // todas as páginas (até 30), uma linha por linha do PDF
      return window.AGE_PAG.carregarPdfjs().then(function () { return f.arrayBuffer(); })
        .then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; })
        .then(function (doc) {
          var tx = "", n = Math.min(doc.numPages, 30), pr = Promise.resolve();
          for (var i = 1; i <= n; i++) (function (i) {
            pr = pr.then(function () { return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
              var ls = [], y = null;
              tc.items.forEach(function (it) { if (!String(it.str).trim()) return; var yy = it.transform[5]; if (y === null || Math.abs(yy - y) > 3) ls.push([]); ls[ls.length - 1].push(it.str); y = yy; });
              tx += ls.map(function (l) { return l.join("\t"); }).join("\n") + "\n";
            }); });
          })(i);
          return pr.then(function () { return tx.trim() ? tx : (window.AGE_PAG.lerArquivo ? window.AGE_PAG.lerArquivo(f, { psm: "6" }).then(function (r) { return r.texto || ""; }) : ""); });
        });
    }
    if (ehImg(f)) {
      if (!window.AGE_PAG || !window.AGE_PAG.lerArquivo) return Promise.reject(new Error("Leitor de arquivos indisponível. Atualize o app."));
      var L = function (op) { return window.AGE_PAG.lerArquivo(f, op).then(function (r) { return r.texto || ""; }); };
      // print de planilha/tabela (colunas): se a leitura comum não for reconhecida, tenta os modos "colunas" e "texto solto" (cinza) e fica com o que for reconhecido
      return L({ psm: "6" }).then(function (t) {
        if (porTextoGeral(t) || porTexto(t)) return t;
        return L({ psm: "4", cinza: true }).then(function (t2) {
          if (porTextoGeral(t2) || porTexto(t2)) return t2;
          return L({ psm: "11", cinza: true }).then(function (t3) { return porTextoGeral(t3) || porTexto(t3) ? t3 : t; }, function () { return t; });
        }, function () { return t; });
      });
    }
    return f.text();
  }
  window.AGE_BH_TEXTO = textoDe;
  // devolve { f, dest, texto, nome }
  function classificar(f0) {
    // arquivo sem extensão (ex.: "167 - EMPRESA S.A" baixado do WhatsApp): reconhece PDF/foto pelo conteúdo
    var pt = window.AGE_PAG && window.AGE_PAG.tipoReal ? window.AGE_PAG.tipoReal(f0) : Promise.resolve(f0);
    return pt.then(function (f) { return classificar2(f); });
  }
  function classificar2(f) {
    var e = ext(f), r = { f: f, nome: f.name || "arquivo", dest: "", texto: "" };
    if (e === "xlsx" || e === "xls") {
      var feriados = function () { if (!window.AGE_FER) return Promise.resolve(r); return window.AGE_FER.ehPlanilha(f).then(function (ok) { r.dest = ok ? "feriados" : ""; return r; }, function () { return r; }); };
      // .xlsx: primeiro vê se é o aviso de coleta de material (planilha de separação do BH); senão segue como planilha de feriados
      if (e === "xlsx" && window.AGE_PAG && window.AGE_PAG.lerArquivo && window.AGE_COLETA) {
        return window.AGE_PAG.lerArquivo(f).then(function (x) {
          if (window.AGE_COLETA.reconhece(x.texto || "")) { r.texto = x.texto; r.dest = "coleta"; return r; }
          return feriados();
        }, feriados);
      }
      return feriados();
    }
    if (e === "docx" && window.AGE_PAG && window.AGE_PAG.lerArquivo) {
      // Word: lê o texto; nota fiscal, comprovante, conta etc. seguem o caminho certo. O que não for reconhecido continua sendo o documento das lojas (como antes)
      return window.AGE_PAG.lerArquivo(f).then(function (x) {
        r.texto = x.texto || ""; var d = porTextoGeral(r.texto);
        r.dest = d && d !== "firma" ? d : "lojas"; return r;
      }, function () { r.dest = "lojas"; return r; });
    }
    if (e === "doc" || e === "docx") { r.dest = "lojas"; return Promise.resolve(r); }
    if (ehPdf(f) && window.AGE_OSPDF) {
      return window.AGE_OSPDF.ler(f).then(function (itens) { return itens; }, function () { return []; }).then(function (itens) {
        if (itens.length) { r.dest = "chamados"; r.pdf = true; return r; }
        return textoDe(f).then(function (t) { r.texto = t; r.dest = porTextoGeral(t); return r; });
      });
    }
    return textoDe(f).then(function (t) {
      r.texto = t; r.dest = porTextoGeral(t);
      if (!r.dest && e === "csv") r.dest = "lojas";
      return r;
    });
  }

  function arq(r) { return r.f || new File([r.texto || ""], "texto colado.txt", { type: "text/plain" }); }
  var ROT = { coleta: ["📦", "Material liberado para coleta", "aviso no chamado, na tela Hoje e no app do funcionário"], chamados: ["📋", "Chamados do BH", "Serviços BH → caixa de chamados"], avisos: ["📬", "Avisos do BH", "pagamentos e pedidos de nota"], boletos: ["🏦", "Boletos", "guardar e avisar do vencimento"],
    acordo: ["🤝", "Acordo de dívida", "Contas de casa (da firma: Impostos e dívidas)"], impostos: ["🧾", "Guia de imposto", "Impostos e dívidas"], contas: ["🏠", "Conta / fatura / boleto", "Contas de casa"],
    nota: ["🧾", "Nota fiscal de serviço (emitida pela AGE)", "Faturamento: lançar a nota e o recebimento"],
    orcamento: ["📐", "Orçamento emitido pela AGE", "guardado por CNPJ do cliente, conferido com as notas"],
    recebimento: ["💰", "Comprovante de dinheiro recebido (Pix/TED)", "Faturamento: dar baixa na nota do cliente"],
        firma: ["🏢", "Documento da firma ou do titular", "Dados da empresa (CNPJ, banco, CNH, certidão)"], pagamento: ["💰", "Comprovante de Pix", "Pagamentos"], baixa: ["✅", "Comprovante de pagamento de conta (casa)", "Contas de casa: dar baixa na conta"],
    feriados: ["📅", "Feriados e horários", "aviso para você e a equipe"], lojas: ["🏪", "Lojas", "dados atualizados das lojas"], "": ["❓", "Não reconheci", ""] };

  function abrir(ctx) {
    P = ctx;
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Jogue aqui <b>qualquer arquivo ou texto</b> que o BH mandar (PDF, planilha, Word, print, e-mail colado). O app reconhece e manda para o lugar certo: <b>chamados, feriados, lojas, pagamentos, pedidos de nota, contas e faturas (luz, telefone, boletos), acordos de dívida, guias de imposto e documentos da firma (CNPJ, banco, CNH, certidões) e notas fiscais de serviço que a AGE emitiu</b>. Você confere em cada tela antes de salvar.</p>' +
      '<div id="en-zona" style="border:2px dashed var(--borda,#999);border-radius:10px;padding:18px;text-align:center;margin-bottom:8px">📥 Arraste os arquivos para cá ou <button class="prim" id="en-esc">escolher arquivos</button>' +
      '<input id="en-arq" type="file" multiple accept=".pdf,.xlsx,.xls,.doc,.docx,.csv,.txt,.jpg,.jpeg,.png,.webp,.heic" style="display:none"></div>' +
      '<label for="en-txt">…ou cole o texto aqui</label><textarea id="en-txt" rows="3" placeholder="Cole aqui (Ctrl+V)"></textarea>' +
      '<div class="acoes"><button id="en-ler">🔍 Reconhecer texto colado</button></div><div id="en-res"></div>', { titulo: "📥 Entrada de arquivos", larga: true });
    var el = j.el, zona = $("#en-zona", el), fila = [];
    $("#en-esc", el).onclick = function () { $("#en-arq", el).value = ""; $("#en-arq", el).click(); };
    $("#en-arq", el).onchange = function () { processar(Array.prototype.slice.call(this.files || [])); };
    zona.ondragover = function (e) { e.preventDefault(); zona.style.background = "rgba(0,120,255,.08)"; };
    zona.ondragleave = function () { zona.style.background = ""; };
    zona.ondrop = function (e) { e.preventDefault(); zona.style.background = ""; processar(Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || [])); };
    $("#en-ler", el).onclick = function () {
      var t = $("#en-txt", el).value; if (!t.trim()) { A.avisar("Cole um texto primeiro.", "erro"); return; }
      var d = porTextoGeral(t);
      processar([], [{ f: null, nome: "texto colado", dest: d, texto: t }]);
    };
    function processar(fs, prontos) {
      fs = fs.slice(0, 30);
      var res = $("#en-res", el), out = (prontos || []).slice();
      if (!fs.length && !out.length) return;
      fs.reduce(function (pr, f, n) {
        return pr.then(function () {
          res.innerHTML = '<p class="peq">📖 Lendo ' + (n + 1) + " de " + fs.length + ": " + esc(f.name || "") + "... (print/PDF sem texto demora na 1ª vez)</p>";
          return classificar(f).then(function (r) { out.push(r); }, function (e) { out.push({ f: f, nome: f.name, dest: "", erro: A.msgErro ? A.msgErro(e) : e.message }); });
        });
      }, Promise.resolve()).then(function () { resumo(out); });
    }
    function resumo(out) {
      var grupos = {}, ordem = [];
      out.forEach(function (r) { var k = r.dest || ""; if (!grupos[k]) { grupos[k] = []; ordem.push(k); } grupos[k].push(r); });
      var h = '<h4 style="margin:10px 0 4px">O que encontrei</h4>';
      ordem.forEach(function (k) {
        var g = grupos[k], x = ROT[k] || ROT[""];
        h += '<div class="cartao" style="margin:6px 0"><div class="linha" style="justify-content:space-between;gap:8px"><b>' + x[0] + " " + x[1] + " (" + g.length + ")</b>" +
          (k ? '<button class="prim peq" data-en-go="' + esc(k) + '">Abrir e conferir ▸</button>' : "") + "</div>" +
          '<div class="peq mudo">' + g.map(function (r) { return esc(r.nome) + (r.erro ? " — " + esc(r.erro) : ""); }).join(" · ") + "</div>" +
          (k === "" ? '<div class="peq">Não reconheci o conteúdo. Se for lista de lojas use Word/CSV; se for planilha de feriado, a coluna “HORÁRIO FECHAMENTO” precisa existir; print precisa estar legível.</div>' : "") + "</div>";
      });
      $("#en-res", el).innerHTML = h;
      var vai = function (k) {
        var g = grupos[k] || [];
        j.fechar();
        if (k === "chamados") window.AGE_BH_HOOKS.chamados({ pdfs: g.filter(function (r) { return r.pdf; }).map(function (r) { return r.f; }), textos: g.filter(function (r) { return !r.pdf; }).map(function (r) { return r.texto; }) });
        else if (k === "boletos") window.AGE_BOLETOS.importar(P, g.map(function (r) { return r.f; }).filter(Boolean), function () { if (window.AGE_FAT && window.AGE_FAT.abrirBoletos) window.AGE_FAT.abrirBoletos(); if (location.hash !== "#faturamento") location.hash = "#faturamento"; });
        else if (k === "coleta") window.AGE_COLETA.abrir(P, g.map(function (r) { return r.texto; }));
        else if (k === "avisos") window.AGE_BH.abrir(P, g.map(function (r) { return r.texto; }).join("\n"));
        else if (k === "feriados") { window.AGE_FER.ver(P, g[0].f); if (g.length > 1) A.avisar("Há mais " + (g.length - 1) + " planilha(s) de feriado: importe uma de cada vez.", "erro"); }
        else if (k === "acordo") {
          // acordo de dívida: da casa (padrão) vai para Contas de casa; se aparecer o CNPJ da firma, é da firma → Impostos e dívidas
          var daFirma = g.some(function (r) { return window.AGE_CASA && window.AGE_CASA._ehDaFirma && window.AGE_CASA._ehDaFirma(r.texto || ""); });
          if (!daFirma && window.AGE_CASA && window.AGE_CASA.acordos) window.AGE_CASA.acordos(P, g.map(arq)); else window.AGE_IMP.abrirAcordos(P, g.map(arq));
        }
        else if (k === "impostos") window.AGE_IMP.abrirGuias(P, g.map(arq));
        else if (k === "contas") window.AGE_CASA.lerArquivos(P, g.map(arq));
        else if (k === "orcamento") window.AGE_ORCARQ.lerArquivos(P, g.map(arq));
        else if (k === "nota") window.AGE_FAT.lerArquivos(P, g.map(arq), function () { if (location.hash !== "#faturamento") location.hash = "#faturamento"; });
        else if (k === "recebimento") { var irNota = function () { if (location.hash !== "#faturamento") location.hash = "#faturamento"; window.AGE_FAT.baixaPelasEntradas(P, g.map(arq), function () {}); }; if (g.length === 1 && window.AGE_ADIANT) window.AGE_ADIANT.escolher(P, arq(g[0]), irNota); else irNota(); }
        else if (k === "firma") window.AGE_LERDOC.janelaDados(g.map(arq), P);
        else if (k === "baixa") { if (location.hash !== "#casa") location.hash = "#casa"; window.AGE_CASA.baixas(P, g.map(arq)); }
        else if (k === "pagamento") { location.hash = "#pagamentos"; window.AGE_PAG.receber({ arquivos: g.map(arq) }, P); }
        else if (k === "lojas") { window.AGE_BH_HOOKS.lojas(g[0].f); if (g.length > 1) A.avisar("Há mais " + (g.length - 1) + " arquivo(s) de lojas: importe um de cada vez.", "erro"); }
      };
      Array.prototype.forEach.call(el.querySelectorAll("[data-en-go]"), function (b) { b.onclick = function () { vai(b.dataset.enGo); }; });
      var reais = ordem.filter(Boolean);
      if (reais.length === 1 && !grupos[""]) vai(reais[0]);   // um destino só: abre direto
    }
  }

  window.AGE_ENTRADA = { abrir: abrir, porTexto: porTextoGeral };
})();
