// Painel do dono — 📦 MATERIAL LIBERADO PARA COLETA (aviso do BH).
// O BH manda (1) a folha "PEDIDO Nº …" com "Coleta AGE" ou (2) a linha da planilha "REQUISITANTE | LOJA | CHAMADO | Nº PEDIDO / SAS | PRESTADOR".
// O app lê, acha o chamado e grava no serviço uma linha na descrição (sem SQL novo):
//   📦 MATERIAL LIBERADO PARA COLETA — pedido 11144 (aviso de 21/10/2026)
// e, quando o funcionário coleta, o dono marca:
//   ✔ Material coletado em 22/10/2026 — pedido 11144
// O funcionário vê a linha no app dele (a descrição do serviço já chega nele); o dono vê na tela Hoje, na lista e na janela do serviço.
// Histórico (para não repetir o mesmo aviso): app_config, chave "coleta_material".
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;
  var CH = "coleta_material", LOCAL = "age_coleta_material", itens = null, existe = false;
  var RE_ABERTA = /^📦 MATERIAL LIBERADO PARA COLETA — pedido (\S+)/, RE_FEITA = /^✔ Material coletado em (\d{2}\/\d{2}\/\d{4}) — pedido (\S+)/;

  function sa(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); }
  function dataBr(d) { var x = d || new Date(); return ("0" + x.getDate()).slice(-2) + "/" + ("0" + (x.getMonth() + 1)).slice(-2) + "/" + x.getFullYear(); }
  function num(t) { return String(t || "").replace(/\D/g, "").replace(/^0+/, ""); }

  // ---------- leitura ----------
  function ehAgeTxt(t) {
    var id = A.CFG.IDENTIDADE || {}, s = sa(t), nomes = (id.nomes || []).map(sa).filter(Boolean);
    return /\bAGE\b/.test(s) || nomes.some(function (n) { return n.length > 3 && s.indexOf(n) >= 0; });
  }
  function ler(txt) {
    var t = String(txt || "").replace(/\r/g, ""), out = [], vistos = {};
    var add = function (r) { var k = num(r.chamado) + "|" + num(r.pedido); if (!num(r.chamado) || vistos[k]) return; vistos[k] = 1; out.push(r); };
    // (2) linhas da planilha: requisitante  loja  chamado  nº pedido/SAS  prestador
    t.split("\n").forEach(function (l) {
      var m = l.replace(/[\t|]+/g, " ").match(/([A-Za-zÀ-ú][A-Za-zÀ-ú.]*(?:\s+[A-Za-zÀ-ú.]+)?)\s+0*(\d{1,4})\s+(\d{4,6})\s+(\d{6,8})\s+([A-Za-zÀ-ú][^\n]*?)\s*$/);
      if (!m || !ehAgeTxt(m[5])) return;
      add({ origem: "planilha", requisitante: m[1].trim(), loja: m[2], chamado: m[3], pedido: m[4], prestador: m[5].trim(), itens: [], marca: true });
    });
    // (3) planilha de separação do BH: PRESTADORES | DATA SEPARAÇÃO | Nº CHAMADO | LOJA | NF | DATA RECOLHIMENTO | NOME de quem retira
    //     (a NF é o número que identifica a separação; "data de recolhimento" + nome preenchidos = já foi retirado)
    t.split("\n").forEach(function (l) {
      var m = l.replace(/[\t|]+/g, " ").match(/^\s*([A-Za-zÀ-ú][A-Za-zÀ-ú.& ]{1,40}?)\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s+(\d{4,6})\s+0*(\d{1,4})\s+(\d{3,9})\b(.*)$/);
      if (!m || !ehAgeTxt(m[1])) return;
      var resto = (m[6] || "").trim(), rd = resto.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s*(.*)$/);
      var ano = function (d) { var p = d.split("/"); return p[0].padStart(2, "0") + "/" + p[1].padStart(2, "0") + "/" + (p[2].length === 2 ? "20" + p[2] : p[2]); };
      add({ origem: "separacao", requisitante: "", loja: m[4], chamado: m[3], pedido: m[5], nf: m[5], prestador: m[1].trim(), itens: [], marca: true, emissao: ano(m[2]),
        recolhido: rd ? { data: ano(rd[1]), nome: (rd[2] || "").trim() } : null });
    });
    // OCR em "texto solto" (uma palavra por linha): junta tudo e procura "<prestador> <data> <chamado> <loja> <NF>" em sequência
    if (!out.length && /\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{4,6}\s+\d{1,4}\s+\d{3,9}/.test(t.replace(/\s*\n\s*/g, " "))) {
      var j = t.replace(/\s*\n\s*/g, " "), re = /([A-Za-zÀ-ú.&]+(?: [A-Za-zÀ-ú.&]+)?) (\d{1,2}\/\d{1,2}\/\d{2,4}) (\d{4,6}) 0*(\d{1,4}) (\d{3,9})(?!\d)(?: (\d{1,2}\/\d{1,2}\/\d{2,4})(?: ([^\d]{3,80}))?)?/g, mm;
      while ((mm = re.exec(j))) {
        var pr = mm[1], ult = pr.split(" ").pop();
        if (!ehAgeTxt(pr)) { if (ehAgeTxt(ult)) pr = ult; else continue; }
        var an = function (d) { var q = d.split("/"); return q[0].padStart(2, "0") + "/" + q[1].padStart(2, "0") + "/" + (q[2].length === 2 ? "20" + q[2] : q[2]); };
        add({ origem: "separacao", requisitante: "", loja: mm[4], chamado: mm[3], pedido: mm[5], nf: mm[5], prestador: pr.trim(), itens: [], marca: true, emissao: an(mm[2]),
          recolhido: mm[6] ? { data: an(mm[6]), nome: (mm[7] || "").trim() } : null });
      }
    }
    // (1) folha do pedido
    var ped = t.match(/PEDIDO\s*N[º°o.]*\s*[:\-]?\s*(\d{4,9})/i);
    if (ped && /Dados\s*Chamado|N[º°o.]*\s*Chamado/i.test(t) && /Material/i.test(t) && /Qtde|Qtd/i.test(t)) {
      var ch = t.match(/\b(\d{4,6})\s+L?\s*0*(\d{2,4})\s*[-–—]\s*\S/) || null, chn = ch ? ch[1] : "", loja = ch ? ch[2] : "";
      if (!chn) { var m2 = t.match(/N[º°o.]*\s*Chamado[\s\S]{0,120}?\b(\d{4,6})\b/i); chn = m2 ? m2[1] : ""; }
      var its = [];
      t.split("\n").forEach(function (l) {
        var m = l.replace(/\t+/g, "  ").match(/^\s*(\d{4,7})\s*-\s*(.+?)\s{1,}(\d+[.,]\d)\b/);
        if (m) its.push({ cod: m[1], desc: m[2].trim(), qtd: m[3].replace(",", ".").replace(/\.0$/, "") });
      });
      var cd = t.match(/Coordenador\s*\n?\s*([A-ZÀ-Ú][A-Za-zÀ-ú ]{4,40})/), gerado = t.match(/Gerado em\s+(\d{2}\/\d{2}\/\d{4})/);
      add({ origem: "pedido", requisitante: "", loja: loja, chamado: chn, pedido: ped[1], prestador: "", itens: its, coordenador: cd ? cd[1].trim() : "", marca: /COLETA\s*A\s*G\s*E/i.test(t), emissao: gerado ? gerado[1] : "" });
    }
    return out;
  }
  function reconhece(t) { return ler(t).length > 0; }

  // ---------- o que está na descrição do serviço ----------
  function pendentes(desc) {
    var ls = String(desc || "").split("\n"), feitos = {}, abertos = [];
    ls.forEach(function (l) { var m = l.match(RE_FEITA); if (m) feitos[m[2]] = 1; });
    ls.forEach(function (l) { var m = l.match(RE_ABERTA); if (m && !feitos[m[1]]) abertos.push({ pedido: m[1], linha: l }); });
    return abertos;
  }
  function selo(s) {
    return s && s.status !== "concluido" && s.status !== "cancelado" && pendentes(s.descricao).length ? '<span class="selo critico" title="O BH liberou o material para coleta">📦 material p/ coletar</span>' : "";
  }

  // ---------- histórico ----------
  function carregar(P, depois) {
    if (itens !== null) { depois(); return; }
    Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var c = !r.error && r.data && r.data[0]; existe = !!c;
      itens = c && c.valor && Array.isArray(c.valor.itens) ? c.valor.itens : null;
      if (!itens) { try { itens = JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch (e) { itens = []; } }
    }).catch(function () { try { itens = JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch (e) { itens = []; } }).then(depois);
  }
  function gravarHist(P) {
    itens = itens.slice(-1500);
    try { localStorage.setItem(LOCAL, JSON.stringify(itens)); } catch (e) { /* sem armazenamento */ }
    var d = { valor: { itens: itens }, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }

  // ---------- achar o serviço do chamado ----------
  function acharServico(P, r) {
    var obras = (P.S.obras || []).filter(function (o) { return num(o.chamado) === num(r.chamado); });
    if (!obras.length) return null;
    var ids = obras.map(function (o) { return o.id; });
    var sv = (P.S.serv || []).filter(function (s) { return ids.indexOf(s.obra_id) >= 0 && (s.status === "aberto" || s.status === "em_andamento" || s.status === "aguardando"); });
    if (!sv.length) return { obra: obras[0], serv: null };
    sv.sort(function (a, b) { return (b.funcionario_id ? 1 : 0) - (a.funcionario_id ? 1 : 0); });
    return { obra: P.porId(P.S.obras, sv[0].obra_id), serv: sv[0] };
  }
  function lojaConfere(o, loja) { return !loja || !o || new RegExp("(^|\\D)0*" + num(loja) + "(\\D|$)").test(String(o.cliente || "") + " " + String(o.referencia || "")); }

  // ---------- tela de conferência ----------
  function abrir(P, textos) {
    var rs = [];
    (textos || []).forEach(function (t) { ler(t).forEach(function (r) { if (!rs.some(function (x) { return num(x.chamado) === num(r.chamado) && num(x.pedido) === num(r.pedido); })) rs.push(r); }); });
    if (!rs.length) { A.avisar("Não encontrei aviso de coleta nesse arquivo. Precisa ter o nº do chamado e o nº do pedido.", "erro"); return; }
    carregar(P, function () { tela(P, rs); });
  }
  function tela(P, rs) {
    var linhas = rs.map(function (r, n) {
      var ac = acharServico(P, r), dup = itens.some(function (i) { return num(i.chamado) === num(r.chamado) && num(i.pedido) === num(r.pedido); }) ||
        !!(ac && ac.serv && pendentes(ac.serv.descricao).concat(String(ac.serv.descricao || "").split("\n").map(function (l) { var m = l.match(RE_FEITA); return m ? { pedido: m[2] } : null; }).filter(Boolean)).some(function (p) { return num(p.pedido) === num(r.pedido); }));
      var outro = r.prestador && !ehAgeTxt(r.prestador), ok = !!(ac && ac.serv) && !dup && !outro;
      var avisos = [];
      if (!ac) avisos.push("chamado não está no app (lance o chamado em Serviços BH e envie o arquivo de novo)");
      else if (!ac.serv) avisos.push("chamado sem serviço aberto");
      if (dup) avisos.push("este aviso já foi registrado");
      if (outro) avisos.push("prestador “" + r.prestador + "” não é a AGE");
      if (ac && ac.serv && !lojaConfere(ac.obra, r.loja)) avisos.push("loja " + r.loja + " do aviso não bate com “" + ac.obra.cliente + "” — confira");
      if (r.recolhido) avisos.push("a planilha já tem recolhimento em " + r.recolhido.data + (r.recolhido.nome ? " por " + r.recolhido.nome : "") + ": será registrado como já coletado");
      if (r.origem === "pedido" && !r.marca) avisos.push("não li a marca “Coleta AGE” (é manuscrita; confira na folha)");
      var fn = ac && ac.serv && ac.serv.funcionario_id ? "👷 " + esc(P.nomeFunc(ac.serv.funcionario_id)) : (ac && ac.serv ? '<span class="selo atencao">sem funcionário: escolha na janela do serviço</span>' : "");
      return '<div class="cartao" style="margin:6px 0"><label class="linha" style="gap:8px;align-items:flex-start"><input type="checkbox" data-cl="' + n + '"' + (ok ? " checked" : "") + (ac && ac.serv && !dup ? "" : " disabled") + '>' +
        "<span><b>Chamado " + esc(r.chamado) + "</b> · loja " + esc(r.loja || "?") + " · " + (r.origem === "separacao" ? "NF " : "pedido ") + esc(r.pedido) + (r.requisitante ? " · " + esc(r.requisitante) : "") +
        (ac ? "<br>" + esc(ac.obra.cliente) + " " + fn : "") + "</span></label>" +
        (avisos.length ? '<div class="aviso" style="margin:6px 0 0">⚠️ ' + avisos.map(esc).join("<br>⚠️ ") + "</div>" : "") +
        (r.itens && r.itens.length ? '<details style="margin-top:6px"><summary class="peq">' + r.itens.length + " material(is) do pedido</summary><div class=\"peq\">" + r.itens.map(function (i) { return esc(i.qtd + "x " + i.desc); }).join("<br>") + "</div></details>" : "") + "</div>";
    }).join("");
    var j = A.janela('<p class="peq mudo" style="margin-top:0">O BH avisou que o material já pode ser coletado. Marque os chamados e confirme: o aviso entra na <b>tela Hoje</b>, na <b>janela do serviço</b> e no <b>app do funcionário</b> do chamado. Confira antes de salvar.</p>' + linhas +
      '<div class="acoes"><button class="prim" id="cl-ok">📦 Avisar que o material está para coleta</button><button id="cl-x">Cancelar</button></div>', { titulo: "📦 Material liberado para coleta", larga: true });
    $("#cl-x", j.el).onclick = function () { j.fechar(); };
    $("#cl-ok", j.el).onclick = function () {
      var b = this, sel = rs.filter(function (r, n) { var c = $('[data-cl="' + n + '"]', j.el); return c && c.checked; });
      if (!sel.length) { A.avisar("Marque ao menos um chamado.", "erro"); return; }
      A.ocupado(b, true, "Salvando...");
      var hojeBr = dataBr(), cont = 0;
      sel.reduce(function (pr, r) {
        return pr.then(function () {
          var ac = acharServico(P, r); if (!ac || !ac.serv) return null;
          var linha = "📦 MATERIAL LIBERADO PARA COLETA — pedido " + r.pedido + " (" + (r.origem === "separacao" ? "NF, separado em " : "aviso de ") + (r.emissao || hojeBr) + ")";
          var d = String(ac.serv.descricao || "").replace(/\s+$/, "");
          return P.q(P.sb.from("servicos").update({ descricao: (d ? d + "\n" + linha : linha) + (r.recolhido ? "\n✔ Material coletado em " + r.recolhido.data + " — pedido " + r.pedido + (r.recolhido.nome ? " (retirado por " + r.recolhido.nome + ")" : "") : "") }).eq("id", ac.serv.id).select().single()).then(function (n) {
            P.trocar(P.S.serv, n); cont++;
            itens.push({ id: "co" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), chamado: r.chamado, loja: r.loja, pedido: r.pedido, requisitante: r.requisitante || "", em: hojeBr, serv: ac.serv.id, func: ac.serv.funcionario_id || null, itens: (r.itens || []).slice(0, 40) });
          });
        });
      }, Promise.resolve()).then(function () { return gravarHist(P).catch(function () { A.avisar("Aviso gravado nos serviços; o histórico ficou só neste aparelho.", "erro"); }); })
        .then(function () { A.avisar("📦 " + cont + " aviso(s) de coleta registrado(s).", "ok"); j.fechar(); P.rota(); })
        .catch(function (e) { A.ocupado(b, false); P.falhou(e); });
    };
  }

  // ---------- marcar como coletado ----------
  function marcarColetado(P, s, pedido) {
    var linha = "✔ Material coletado em " + dataBr() + " — pedido " + pedido, d = String(s.descricao || "").replace(/\s+$/, "");
    return P.q(P.sb.from("servicos").update({ descricao: d + "\n" + linha }).eq("id", s.id).select().single()).then(function (n) { P.trocar(P.S.serv, n); return n; });
  }
  function htmlServico(P, s) {
    var pe = s && s.status !== "concluido" && s.status !== "cancelado" ? pendentes(s.descricao) : [];
    return pe.map(function (p) {
      return '<div class="aviso" style="margin:6px 0;border-left-color:var(--critico,#c62828)">📦 <b>Material liberado para coleta</b> (pedido ' + esc(p.pedido) + ")" +
        (s.funcionario_id ? " — " + esc(P.nomeFunc(s.funcionario_id)) + " deve coletar" : " — <b>sem funcionário</b>: escolha quem vai coletar") +
        ' <button class="peq" data-col-ok="' + esc(p.pedido) + '">✔ Já coletado</button></div>';
    }).join("");
  }
  function ligar(el, P, s, depois) {
    Array.prototype.forEach.call(el.querySelectorAll("[data-col-ok]"), function (b) {
      b.onclick = function () {
        A.ocupado(b, true, "Salvando...");
        marcarColetado(P, s, b.dataset.colOk).then(function () { A.avisar("✔ Material marcado como coletado.", "ok"); depois(); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    });
  }

  // ---------- faixa na tela Hoje ----------
  function aviso(el, P) {
    if (!el) return;
    var lista = [];
    (P.S.serv || []).forEach(function (s) {
      if (s.status === "concluido" || s.status === "cancelado") return;
      pendentes(s.descricao).forEach(function (p) { lista.push({ s: s, p: p, o: P.porId(P.S.obras, s.obra_id) }); });
    });
    if (!lista.length) { el.innerHTML = ""; return; }
    el.innerHTML = '<div class="cartao" style="margin-bottom:12px;border-left:4px solid var(--critico,#c62828)"><h3 style="margin:0 0 6px">📦 Material liberado para coleta (' + lista.length + ")</h3>" +
      lista.map(function (x, n) {
        return '<div class="peq" style="margin:5px 0"><span data-col-abrir="' + x.s.id + '" role="button" tabindex="0" style="cursor:pointer"><b>' + esc(x.o ? x.o.cliente : "") + "</b> · chamado " + esc(x.o ? x.o.chamado || "" : "") + " · pedido " + esc(x.p.pedido) + " · " +
          (x.s.funcionario_id ? "👷 " + esc(P.nomeFunc(x.s.funcionario_id)) : '<span class="selo critico">sem funcionário</span>') + '</span> <button class="peq" data-col-ok2="' + n + '">✔ Já coletado</button></div>';
      }).join("") + "</div>";
    Array.prototype.forEach.call(el.querySelectorAll("[data-col-abrir]"), function (b) { b.onclick = function () { P.abrirServico(b.dataset.colAbrir); }; });
    Array.prototype.forEach.call(el.querySelectorAll("[data-col-ok2]"), function (b) {
      b.onclick = function () {
        var x = lista[Number(b.dataset.colOk2)]; A.ocupado(b, true, "Salvando...");
        marcarColetado(P, x.s, x.p.pedido).then(function () { A.avisar("✔ Material marcado como coletado.", "ok"); aviso(el, P); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
      };
    });
  }

  window.AGE_COLETA = { ler: ler, reconhece: reconhece, abrir: abrir, pendentes: pendentes, selo: selo, htmlServico: htmlServico, ligar: ligar, aviso: aviso };
})();
