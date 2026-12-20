// Painel do dono — 🚚 COLETAS DE MATERIAL: o dono envia a um motorista o pedido para recolher o material no centro de distribuição
// (local, nº dos chamados e lista de material). O motorista confere item por item no app dele (peguei / parte / faltou, com dia, hora e fotos)
// e o painel mostra o resultado. Tabela coletas_material (servicos/coleta-motorista.sql).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var lista = null, semTabela = false;
  var ST = { aguardando: ["⏳ aguardando o motorista", "atencao"], em_andamento: ["🚚 em andamento", "atencao"], concluida: ["✔ concluída", "bom"], cancelada: ["✖ cancelada", "mudo"] };
  var IT = { pendente: "⏳", ok: "✅", parcial: "🟡", faltou: "❌" };
  var UN = "metros?|unidades?|caixas?|pacotes?|rolos?|pe[cç]as?|kg|litros?|barras?|pares?|jogos?|latas?|conjuntos?|m|un|cx|pc|l";

  function carregar(P, depois) {
    Promise.resolve(P.sb.from("coletas_material").select("*").order("criado_em", { ascending: false }).limit(200)).then(function (r) {
      if (r.error) { semTabela = true; lista = []; } else { semTabela = false; lista = r.data || []; }
    }).catch(function () { semTabela = true; lista = []; }).then(depois);
  }
  function br(iso) { return iso ? A.data(iso) + " " + A.hora(iso) : ""; }
  function so(d) { return String(d || "").replace(/\D/g, ""); }
  function abreviar(u) { u = String(u || "").toLowerCase(); return /^metro/.test(u) ? "m" : /^unidade|^un$/.test(u) ? "un" : u.replace(/s$/, ""); }

  // texto da lista (uma linha por item ou separado por ";") → itens
  function lerItens(texto) {
    var partes = String(texto || "").split(/\n|;/).map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean), out = [];
    partes.forEach(function (p, n) {
      var m = p.match(new RegExp("^(\\d+(?:[.,]\\d+)?)\\s*(" + UN + ")?\\s+(.+)$", "i")), q = "", un = "un", d = p;
      if (m) { q = m[1].replace(",", "."); un = m[2] ? abreviar(m[2]) : "un"; d = m[3]; }
      out.push({ id: "i" + (n + 1), descricao: d, qtd: q, un: un, status: "pendente", qtd_pegou: "", obs: "", em: null });
    });
    return out;
  }
  function textoItem(i) { return (i.qtd ? String(i.qtd).replace(".", ",") + " " : "") + (i.un && i.un !== "un" ? i.un + " " : "") + i.descricao; }
  function listaChamados(texto) {
    return String(texto || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean).map(function (l) {
      var m = l.match(/\d{3,}/); return { numero: m ? m[0] : "", loja: l.replace(/\d{3,}/, "").replace(/^[\s·\-—:]+|[\s·\-—:]+$/g, ""), texto: l };
    });
  }
  function servicosDoChamado(P, numero) {
    if (!numero) return [];
    var obras = (P.S.obras || []).filter(function (o) { return String(o.chamado || "") === numero; }).map(function (o) { return o.id; });
    return (P.S.serv || []).filter(function (s) { return obras.indexOf(s.obra_id) >= 0 && s.status !== "cancelado"; });
  }
  function nomeLoja(P, numero) {
    var s = servicosDoChamado(P, numero)[0], o = s ? P.porId(P.S.obras, s.obra_id) : null; return o ? o.cliente : "";
  }

  // ---------- nova coleta ----------
  function nova(P, pre, depois) {
    pre = pre || {};
    var motoristas = (P.S.func || []).filter(function (f) { return f.ativo; }).sort(function (a, b) { return (b.motorista ? 1 : 0) - (a.motorista ? 1 : 0) || String(a.nome).localeCompare(b.nome); });
    var abertos = (P.S.serv || []).filter(function (s) { return s.status !== "concluido" && s.status !== "cancelado"; }).map(function (s) {
      var o = P.porId(P.S.obras, s.obra_id) || {}; return o.chamado ? { n: String(o.chamado), loja: o.cliente || "" } : null;
    }).filter(Boolean);
    var vistos = {}; abertos = abertos.filter(function (x) { if (vistos[x.n]) return false; vistos[x.n] = 1; return true; });
    var j = A.janela(
      '<p class="mudo peq" style="margin-top:0">Monte o pedido de coleta: o motorista recebe no app dele, confere cada material no centro de distribuição e tira as fotos.</p>' +
      '<label for="cm-mot">Motorista *</label><select id="cm-mot"><option value="">Escolha</option>' + motoristas.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + (f.motorista ? " 🚗" : "") + "</option>"; }).join("") + "</select>" +
      '<div class="duas"><div><label for="cm-local">Local da coleta *</label><input id="cm-local" placeholder="ex.: Centro de distribuição do BH" value="' + esc(pre.local || "") + '"></div>' +
      '<div><label for="cm-end">Endereço</label><input id="cm-end" placeholder="rua, nº, cidade (para a rota no mapa)" value="' + esc(pre.local_end || "") + '"></div></div>' +
      '<div class="duas"><div><label for="cm-req">Nº da requisição / pedido</label><input id="cm-req" inputmode="numeric" value="' + esc(pre.requisicao || "") + '"></div>' +
      '<div><label for="cm-os">Nº da O.S.</label><input id="cm-os" inputmode="numeric" value="' + esc(pre.os || "") + '"></div></div>' +
      '<label for="cm-cham">Chamados (um por linha, com o nº e a loja) *</label><textarea id="cm-cham" rows="3" placeholder="ex.: 62059 — Jaraguá">' + esc(pre.chamados || "") + "</textarea>" +
      (abertos.length ? '<select id="cm-add"><option value="">➕ Incluir chamado de um serviço aberto…</option>' + abertos.map(function (x) { return '<option value="' + esc(x.n + " — " + x.loja) + '">' + esc(x.n + " — " + x.loja) + "</option>"; }).join("") + "</select>" : "") +
      '<label for="cm-itens">Lista de material * <span class="peq mudo">(um por linha ou separados por ;)</span></label><textarea id="cm-itens" rows="6" placeholder="60 m Cabo flexível 10 mm preto&#10;6 Emenda de perfilado">' + esc(pre.itens || "") + "</textarea>" +
      '<details style="margin:4px 0"><summary class="peq"><b>📋 Colar a requisição do portal</b> (preenche a lista)</summary><textarea id="cm-reqtxt" rows="3" placeholder="Cole o texto da requisição de material do portal"></textarea><div id="cm-reqmsg" class="peq"></div></details>' +
      '<label for="cm-obs">Recado para o motorista</label><input id="cm-obs" maxlength="300" placeholder="ex.: falar com fulano na portaria" value="' + esc(pre.obs || "") + '">' +
      '<div class="acoes"><button class="prim" id="cm-ok">🚚 Criar e enviar ao motorista</button><button id="cm-x">Cancelar</button></div>', { titulo: "🚚 Nova coleta de material" });
    var el = j.el;
    $("#cm-x", el).onclick = function () { j.fechar(); };
    if ($("#cm-add", el)) $("#cm-add", el).onchange = function () {
      if (!this.value) return; var t = $("#cm-cham", el); t.value = (t.value.trim() ? t.value.trim() + "\n" : "") + this.value; this.value = "";
    };
    $("#cm-reqtxt", el).oninput = function () {
      var r = P.lerRequisicaoPortal ? P.lerRequisicaoPortal(this.value) : null, m = $("#cm-reqmsg", el);
      if (!r || !r.itens.length) { m.textContent = ""; return; }
      $("#cm-itens", el).value = r.itens.map(function (i) { return textoItem({ qtd: i.qtd, un: i.un, descricao: i.descricao }); }).join("\n");
      if (r.req && !$("#cm-req", el).value) $("#cm-req", el).value = r.req;
      if (r.os && !$("#cm-os", el).value) $("#cm-os", el).value = r.os;
      m.innerHTML = '<span style="color:#166534">✔ ' + r.itens.length + " itens lidos. Confira a lista acima.</span>";
    };
    // local usado da última vez
    if (!pre.local) P.cfgLerChave("coleta_local").then(function (c) { if (!c.erro && c.valor) { if (!$("#cm-local", el).value) $("#cm-local", el).value = c.valor.local || ""; if (!$("#cm-end", el).value) $("#cm-end", el).value = c.valor.end || ""; el._cl = c; } });
    $("#cm-ok", el).onclick = function () {
      var b = this, fid = $("#cm-mot", el).value, local = $("#cm-local", el).value.trim(), itens = lerItens($("#cm-itens", el).value), ch = listaChamados($("#cm-cham", el).value);
      if (!fid) { A.avisar("Escolha o motorista.", "erro"); return; }
      if (!local) { A.avisar("Informe o local da coleta.", "erro"); return; }
      if (!ch.length) { A.avisar("Informe pelo menos um chamado.", "erro"); return; }
      if (!itens.length) { A.avisar("Informe a lista de material.", "erro"); return; }
      ch.forEach(function (c) { c.servico_ids = servicosDoChamado(P, c.numero).map(function (s) { return s.id; }); if (!c.loja) c.loja = nomeLoja(P, c.numero); });
      var semServ = ch.filter(function (c) { return c.numero && !c.servico_ids.length; });
      if (semServ.length && !A.confirmar("O chamado " + semServ.map(function (c) { return c.numero; }).join(", ") + " não está no app (não vai ser anotado no serviço depois). Continuar?")) return;
      A.ocupado(b, true, "Salvando...");
      var f = P.porId(P.S.func, fid), ender = $("#cm-end", el).value.trim();
      P.q(P.sb.from("coletas_material").insert({ funcionario_id: fid, local: local, local_end: ender || null, chamados: ch, requisicao: $("#cm-req", el).value.trim() || null, os: $("#cm-os", el).value.trim() || null,
        obs_dono: $("#cm-obs", el).value.trim() || null, itens: itens }).select().single()).then(function (n) {
        lista = [n].concat(lista || []);
        var cl = el._cl || { existe: false }; P.cfgGravarChave("coleta_local", !!cl.existe, { local: local, end: ender }).catch(function () { /* só lembrar o local */ });
        j.fechar(); A.avisar("🚚 Coleta criada.", "ok"); avisoMotorista(P, n, f); if (depois) depois();
      }).catch(function (e) { A.ocupado(b, false); if (/coletas_material|schema cache|does not exist/i.test(String(e && e.message))) A.avisar("Rode o arquivo servicos/coleta-motorista.sql no Supabase (projeto age-servicos).", "erro"); else P.falhou(e); });
    };
  }

  // ---------- mensagem ao motorista ----------
  function msgMotorista(P, c, f) {
    var t = "🚚 *Coleta de material*\n📍 " + c.local + (c.local_end ? "\n" + c.local_end : "") + (c.requisicao ? "\nRequisição nº " + c.requisicao : "") + (c.os ? " · O.S. " + c.os : "") + "\n\n*Chamados:*\n" +
      (c.chamados || []).map(function (x) { return "• " + (x.numero || "") + (x.loja ? " — " + x.loja : ""); }).join("\n") + "\n\n*Material (" + (c.itens || []).length + " itens):*\n" + (c.itens || []).map(function (i) { return "• " + textoItem(i); }).join("\n") +
      (c.obs_dono ? "\n\n" + c.obs_dono : "") + "\n\nNo centro de distribuição, marque cada item no seu app (peguei / faltou) e tire as fotos do material:\n" + P.linkFunc(f);
    return t;
  }
  function avisoMotorista(P, c, f) {
    f = f || P.porId(P.S.func, c.funcionario_id); if (!f) return;
    var t = msgMotorista(P, c, f);
    var j = A.janela('<p class="peq">A coleta já aparece no app de <b>' + esc(f.nome) + "</b> (abra o link dele). Mande o aviso:</p>" +
      '<textarea id="cm-msg" rows="10" readonly>' + esc(t) + '</textarea><div class="acoes">' +
      (f.telefone ? '<a class="botao zap" target="_blank" rel="noopener" href="' + esc(A.linkZap(f.telefone, t)) + '">📲 Enviar no WhatsApp</a>' : '<span class="mudo peq">Cadastre o telefone na Equipe para abrir o WhatsApp.</span>') +
      '<button id="cm-cp">📋 Copiar</button><button id="cm-sh">📤 Compartilhar</button><button id="cm-fx">Fechar</button></div>', { titulo: "📲 Avisar o motorista" });
    $("#cm-cp", j.el).onclick = function () { A.copiar ? A.copiar(t) : navigator.clipboard.writeText(t); A.avisar("Copiado.", "ok"); };
    $("#cm-sh", j.el).onclick = function () { if (navigator.share) navigator.share({ text: t }).catch(function () { /* cancelou */ }); else { A.copiar ? A.copiar(t) : navigator.clipboard.writeText(t); A.avisar("Copiado.", "ok"); } };
    $("#cm-fx", j.el).onclick = function () { j.fechar(); };
  }

  // ---------- relatório ----------
  function relatorio(P, c) {
    var f = P.porId(P.S.func, c.funcionario_id), faltou = (c.itens || []).filter(function (i) { return i.status === "faltou" || i.status === "parcial"; });
    var t = "🚚 COLETA DE MATERIAL — " + ST[c.status][0] + "\nMotorista: " + (f ? f.nome : "") + "\nLocal: " + c.local + (c.requisicao ? "\nRequisição nº " + c.requisicao : "") + (c.os ? " · O.S. " + c.os : "") +
      "\nChamados: " + (c.chamados || []).map(function (x) { return x.numero + (x.loja ? " (" + x.loja + ")" : ""); }).join(", ") +
      (c.concluido_em ? "\nConcluída em " + br(c.concluido_em) : c.iniciado_em ? "\nIniciada em " + br(c.iniciado_em) : "") + "\n\n";
    t += (c.itens || []).map(function (i) {
      return IT[i.status] + " " + textoItem(i) + (i.status === "ok" ? " — pegou" : i.status === "parcial" ? " — pegou só " + i.qtd_pegou : i.status === "faltou" ? " — FALTOU" : " — pendente") + (i.em ? " (" + br(i.em) + ")" : "") + (i.obs ? " · " + i.obs : "");
    }).join("\n");
    if (faltou.length) t += "\n\n⚠️ FALTOU / PARCIAL:\n" + faltou.map(function (i) { return "• " + textoItem(i) + (i.status === "parcial" ? " (pegou " + i.qtd_pegou + ")" : ""); }).join("\n");
    if (c.obs_motorista) t += "\n\nObs. do motorista: " + c.obs_motorista;
    t += "\nFotos: " + (c.fotos || []).length;
    return t;
  }

  // ---------- anotar nos serviços ----------
  function lancarNosServicos(P, c, b) {
    var hoje = A.isoLocal(new Date()), dd = hoje.slice(8, 10) + "/" + hoje.slice(5, 7) + "/" + hoje.slice(0, 4);
    var faltou = (c.itens || []).filter(function (i) { return i.status === "faltou" || i.status === "parcial"; });
    var ped = so(c.requisicao) || "s-n";
    var linhas = ["✔ Material coletado em " + dd + " — pedido " + ped + " (coleta no " + c.local + ")"];
    if (faltou.length) linhas.push("📦 " + dd + ": COLETA PARCIAL — faltou: " + faltou.map(function (i) { return textoItem(i); }).join("; "));
    var ids = []; (c.chamados || []).forEach(function (x) { (x.servico_ids || []).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
    var servs = ids.map(function (id) { return P.porId(P.S.serv, id); }).filter(Boolean);
    if (!servs.length) { A.avisar("Nenhum serviço do app está ligado aos chamados desta coleta.", "erro"); return; }
    if (!A.confirmar("Anotar no(s) " + servs.length + " serviço(s) que o material foi coletado" + (faltou.length ? " (com o que faltou)" : "") + "?")) return;
    A.ocupado(b, true, "Salvando...");
    servs.reduce(function (p, s) {
      return p.then(function () {
        var d = (s.descricao || "").trim(); if (d.indexOf("✔ Material coletado em " + dd + " — pedido " + ped) >= 0) return null;
        return P.q(P.sb.from("servicos").update({ descricao: (d ? d + "\n" : "") + linhas.join("\n") }).eq("id", s.id).select().single()).then(function (n) { P.trocar(P.S.serv, n); });
      });
    }, Promise.resolve()).then(function () {
      return P.q(P.sb.from("coletas_material").update({ lancado_em: new Date().toISOString() }).eq("id", c.id).select().single());
    }).then(function (n) { Object.assign(c, n); A.avisar("✔ Anotado nos serviços.", "ok"); P.rota(); }).catch(function (e) { A.ocupado(b, false); P.falhou(e); });
  }

  // ---------- cartão ----------
  function cartao(P, c) {
    var f = P.porId(P.S.func, c.funcionario_id), st = ST[c.status] || ST.aguardando, its = c.itens || [];
    var n = { ok: 0, parcial: 0, faltou: 0, pendente: 0 }; its.forEach(function (i) { n[i.status] = (n[i.status] || 0) + 1; });
    return '<div class="cartao" style="border-left:4px solid ' + (c.status === "concluida" ? (n.faltou || n.parcial ? "#d97706" : "#15803d") : "#2563eb") + '"><div class="linha"><b>🚚 ' + esc(c.local) + '</b> <span class="selo ' + st[1] + '">' + st[0] + '</span><span class="dir peq mudo">criada ' + esc(br(c.criado_em)) + "</span></div>" +
      '<div class="peq">👷 ' + esc(f ? f.nome : "") + (c.requisicao ? " · requisição " + esc(c.requisicao) : "") + (c.os ? " · O.S. " + esc(c.os) : "") + " · chamados: " + esc((c.chamados || []).map(function (x) { return x.numero + (x.loja ? " (" + x.loja + ")" : ""); }).join(", ")) + "</div>" +
      '<div class="peq">' + (c.iniciado_em ? "Iniciada " + esc(br(c.iniciado_em)) + " · " : "") + (c.concluido_em ? "Concluída " + esc(br(c.concluido_em)) + " · " : "") + "✅ " + n.ok + " · 🟡 " + n.parcial + " · ❌ " + n.faltou + " · ⏳ " + n.pendente + "</div>" +
      '<table class="tab" style="margin:6px 0"><tbody>' + its.map(function (i) {
        return "<tr><td>" + IT[i.status] + "</td><td>" + esc(textoItem(i)) + (i.status === "parcial" ? ' <span class="peq">(pegou ' + esc(i.qtd_pegou) + ")</span>" : "") + (i.obs ? ' <span class="peq mudo">· ' + esc(i.obs) + "</span>" : "") + '</td><td class="peq mudo">' + esc(i.em ? br(i.em) : "") + "</td></tr>";
      }).join("") + "</tbody></table>" +
      (c.obs_motorista ? '<div class="peq">💬 ' + esc(c.obs_motorista) + "</div>" : "") +
      ((c.fotos || []).length ? '<div class="fotos">' + c.fotos.map(function (x, k) { return P.htmlFoto(x, "Foto " + (k + 1)); }).join("") + "</div>" : '<div class="peq mudo">Sem fotos ainda.</div>') +
      '<div class="acoes"><button class="peq" data-cm-rel="' + c.id + '">📋 Relatório</button>' +
      (c.status === "aguardando" || c.status === "em_andamento" ? '<button class="peq" data-cm-zap="' + c.id + '">📲 Avisar motorista</button><button class="peq perigo" data-cm-canc="' + c.id + '">✖ Cancelar</button>' : "") +
      (c.status === "concluida" ? (c.lancado_em ? '<span class="selo bom">✔ anotado nos serviços ' + esc(A.data(c.lancado_em)) + "</span>" : '<button class="peq bom" data-cm-lanc="' + c.id + '">📝 Anotar nos serviços</button>') : "") +
      '<button class="peq perigo" data-cm-del="' + c.id + '">🗑 Apagar</button></div></div>';
  }

  function ver(el, P) {
    var desenhar = function () {
      if (semTabela) { el.innerHTML = '<div class="aviso">🚚 Para usar as coletas de material, rode o arquivo <b>servicos/coleta-motorista.sql</b> no Supabase (projeto age-servicos → SQL Editor).</div>'; return; }
      var ab = lista.filter(function (c) { return c.status === "aguardando" || c.status === "em_andamento"; }), outras = lista.filter(function (c) { return ab.indexOf(c) < 0; });
      el.innerHTML = '<div class="linha"><h2 style="margin:0">🚚 Coletas de material</h2><button class="prim dir" id="cm-nova">➕ Nova coleta</button></div>' +
        '<p class="mudo peq">Envie ao motorista o local, os chamados e a lista; ele confere cada item no app (peguei / faltou, com dia, hora e fotos) e aqui você vê o resultado.</p>' +
        '<h3>Em aberto (' + ab.length + ")</h3>" + (ab.length ? ab.map(function (c) { return cartao(P, c); }).join("") : '<div class="cartao vazio">Nenhuma coleta em aberto.</div>') +
        "<h3>Anteriores</h3>" + (outras.length ? outras.map(function (c) { return cartao(P, c); }).join("") : '<div class="cartao vazio">Nada por aqui.</div>');
      P.hidratarFotos(el);
      $("#cm-nova", el).onclick = function () { nova(P, null, desenhar); };
      var acha = function (id) { return lista.filter(function (x) { return x.id === id; })[0]; };
      $$("[data-cm-rel]", el).forEach(function (b) {
        b.onclick = function () {
          var c = acha(b.dataset.cmRel), t = relatorio(P, c), j = A.janela('<textarea rows="14" readonly>' + esc(t) + '</textarea><div class="acoes"><button class="prim" id="cr-cp">📋 Copiar</button><button id="cr-sh">📤 Compartilhar</button></div>', { titulo: "📋 Relatório da coleta" });
          $("#cr-cp", j.el).onclick = function () { A.copiar ? A.copiar(t) : navigator.clipboard.writeText(t); A.avisar("Copiado.", "ok"); };
          $("#cr-sh", j.el).onclick = function () { if (navigator.share) navigator.share({ text: t }).catch(function () { /* cancelou */ }); else { A.copiar ? A.copiar(t) : navigator.clipboard.writeText(t); A.avisar("Copiado.", "ok"); } };
        };
      });
      $$("[data-cm-zap]", el).forEach(function (b) { b.onclick = function () { avisoMotorista(P, acha(b.dataset.cmZap)); }; });
      $$("[data-cm-lanc]", el).forEach(function (b) { b.onclick = function () { lancarNosServicos(P, acha(b.dataset.cmLanc), b); setTimeout(function () { desenhar(); }, 1200); }; });
      $$("[data-cm-canc]", el).forEach(function (b) {
        b.onclick = function () {
          if (!A.confirmar("Cancelar esta coleta? Ela some do app do motorista.")) return;
          P.q(P.sb.from("coletas_material").update({ status: "cancelada" }).eq("id", b.dataset.cmCanc).select().single()).then(function (n) { Object.assign(acha(n.id), n); desenhar(); }).catch(P.falhou);
        };
      });
      $$("[data-cm-del]", el).forEach(function (b) {
        b.onclick = function () {
          if (!A.confirmar("Apagar esta coleta (e o registro dela)? As fotos ficam guardadas no armazenamento.")) return;
          P.q(P.sb.from("coletas_material").delete().eq("id", b.dataset.cmDel)).then(function () { lista = lista.filter(function (x) { return x.id !== b.dataset.cmDel; }); desenhar(); }).catch(P.falhou);
        };
      });
    };
    el.innerHTML = '<div class="cartao vazio">Carregando...</div>';
    carregar(P, desenhar);
  }

  // tela Hoje: coletas em aberto e concluídas ainda não anotadas
  function aviso(el, P) {
    if (!el) return;
    carregar(P, function () {
      if (semTabela) { el.innerHTML = ""; return; }
      var ab = lista.filter(function (c) { return c.status === "aguardando" || c.status === "em_andamento"; }), pend = lista.filter(function (c) { return c.status === "concluida" && !c.lancado_em; });
      if (!ab.length && !pend.length) { el.innerHTML = ""; return; }
      el.innerHTML = '<div class="aviso" style="margin-bottom:12px;cursor:pointer" id="cm-av" role="button" tabindex="0">🚚 <b>Coletas de material:</b> ' + ab.length + " em aberto" + (pend.length ? ", <b>" + pend.length + " concluída(s) para conferir</b>" : "") + ' <span class="peq">— toque para abrir</span></div>';
      $("#cm-av", el).onclick = function () { location.hash = "#coletas"; };
    });
  }
  window.AGE_COLETAM = { ver: ver, nova: nova, aviso: aviso };
})();
