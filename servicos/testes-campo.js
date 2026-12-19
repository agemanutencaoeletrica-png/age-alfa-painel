// 🧪 Testes de campo no app do funcionário (só aparece para quem abriu o link com teste=1).
// Lista simples: cada item tem ✅ Funcionou / ❌ Deu problema (com anotação e fotos/prints). O que funcionou sobe para "✔ Testes confirmados";
// o que deu problema vai para "❌ Precisa de reparo". Marcas ficam neste aparelho (localStorage); fotos no IndexedDB. Nada vai ao servidor:
// "📤 Compartilhar" manda o texto + as fotos pelo menu do celular (WhatsApp etc.) para o responsável colar/enviar ao assistente.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var LS = "age_testes_campo", FLAG = "age_modo_teste", DB = "age_testes_fotos";
  var ITENS = [
    ["c-atualizar", "Atualizar o app", "Toque em ↻ e confira se aparece \"Atualizado\"."],
    ["c-saida-carro", "Saída do veículo (foto do painel, KM, combustível)", "Registre a saída do carro."],
    ["c-passos", "Passo a passo do dia", "O cartão 🧭 mostra o próximo passo certo?"],
    ["c-abast", "Abastecimento", "No KM, marque \"Abasteci\", leia o comprovante ou digite dois dos três valores e envie."],
    ["c-destino", "Para onde agora? e rota", "Escolha o destino e abra o Maps ou o Waze."],
    ["c-chegada", "Chegada com foto", "Registre a chegada. Tente bater de novo na mesma loja: não deve deixar."],
    ["c-foto", "Foto do serviço", "Tire a foto do serviço."],
    ["c-orc", "Relatório de orçamento (sem concluir)", "Envie o relatório marcando só orçamento."],
    ["c-voltar", "Relatório \"preciso voltar\"", "Envie um relatório com data para voltar."],
    ["c-saida-loja", "Saída da loja (foto, KM, combustível)", "Registre a saída da loja; aparecem as próximas lojas?"],
    ["c-fim", "Voltar para a empresa e Fim do veículo", "Use 🏢 Voltar para a empresa e registre o Fim."],
    ["c-pend", "Pendências para fechar", "A faixa de pendências aparece e some no momento certo?"],
    ["c-registros", "Registros de hoje com o nome do local", "O nome da loja aparece nos registros do dia?"],
    ["c-busca", "Busca no topo", "Procure por loja, chamado ou nome."],
    ["c-agenda", "Minha agenda: Ir agora / Iniciar atendimento", "Se tiver compromisso hoje, teste os botões."],
    ["c-livre", "Outra coisa que estranhei", "Anote e anexe um print do que estranhou (pode repetir criando outro depois)."]
  ];
  var estado = {}, SB = null, TOKEN = null;
  function config(sb, token) { SB = sb; TOKEN = token; }
  var LSENV = "age_testes_envio";
  function hojeIso() { return A.isoLocal(new Date()).slice(0, 10); }

  function ler() { try { estado = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch (e) { estado = {}; } }
  function gravar() { try { localStorage.setItem(LS, JSON.stringify(estado)); } catch (e) { /* sem armazenamento */ } }
  function ativo() { try { return localStorage.getItem(FLAG) === "1"; } catch (e) { return false; } }
  // teste=1 no link liga; teste=0 desliga
  (function () { var m = /[?&#]teste=([01])/.exec(location.search + "&" + location.hash.slice(1)); if (m) { try { localStorage.setItem(FLAG, m[1]); } catch (e) { /* sem armazenamento */ } } })();

  // ---- erros do app durante os testes: tudo que o app mostrar em vermelho (e erros de programa) fica registrado com a hora ----
  var ERR = "age_erros_campo";
  function lerErros() { try { return JSON.parse(localStorage.getItem(ERR) || "[]") || []; } catch (e) { return []; } }
  function anotarErro(txt) {
    if (!ativo() || !txt) return;
    var l = lerErros(); l.unshift({ em: new Date().toISOString(), t: String(txt).slice(0, 300) }); l = l.slice(0, 40);
    try { localStorage.setItem(ERR, JSON.stringify(l)); } catch (e) { /* sem armazenamento */ }
  }
  if (ativo()) {
    var avisarOrig = A.avisar;
    A.avisar = function (msg, tipo) { if (tipo === "erro") anotarErro(msg); return avisarOrig.apply(this, arguments); };
    window.addEventListener("error", function (e) { anotarErro("Erro do app: " + (e.message || "")); });
    window.addEventListener("unhandledrejection", function (e) { anotarErro("Falha: " + ((e.reason && e.reason.message) || e.reason || "")); });
  }

  // ---- fotos (IndexedDB) ----
  function abrirBanco() {
    return new Promise(function (ok, falha) {
      if (!window.indexedDB) { falha(new Error("sem banco")); return; }
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("fotos", { keyPath: "id" }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { falha(r.error); };
    });
  }
  function tx(modo, fn) { return abrirBanco().then(function (db) { return new Promise(function (ok, falha) { var t = db.transaction("fotos", modo), s = t.objectStore("fotos"), r = fn(s); t.oncomplete = function () { ok(r && r.result); }; t.onerror = function () { falha(t.error); }; }); }); }
  function todasFotos() { return tx("readonly", function (s) { return s.getAll(); }).then(function (l) { return l || []; }).catch(function () { return []; }); }
  function reduzir(f) {
    return new Promise(function (ok, falha) {
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var m = 1400, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); c.toBlob(function (b) { b ? ok(b) : falha(new Error("foto")); }, "image/jpeg", 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir a foto.")); }; img.src = url;
    });
  }

  function titulo(id) { var x = ITENS.filter(function (i) { return i[0] === id.split("#")[0]; })[0]; return x ? x[1] : id; }
  function marca(id) { return estado[id] || null; }

  function relatorio(fotos) {
    var hoje = A.dataSimples(A.isoLocal(new Date())), cont = function (id) { return fotos.filter(function (f) { return f.teste === id; }).length; };
    var ok = [], ruim = [], falta = [];
    ITENS.forEach(function (i) {
      var m = marca(i[0]);
      if (!m) falta.push(i[1]); else if (m.s === "ok") ok.push(i[1] + (m.nota ? " — " + m.nota : "")); else ruim.push(i[1] + " — " + (m.nota || "sem anotação") + (cont(i[0]) ? " (" + cont(i[0]) + " foto" + (cont(i[0]) > 1 ? "s" : "") + ")" : ""));
    });
    var erros = lerErros();
    return "TESTES DE CAMPO — " + hoje + "\n\n❌ PRECISA DE REPARO (" + ruim.length + ")\n" + (ruim.length ? ruim.map(function (t) { return "• " + t; }).join("\n") : "nenhum") +
      "\n\n✅ CONFIRMADOS (" + ok.length + ")\n" + (ok.length ? ok.map(function (t) { return "• " + t; }).join("\n") : "nenhum") +
      "\n\n⏳ AINDA NÃO TESTADOS (" + falta.length + ")\n" + (falta.length ? falta.map(function (t) { return "• " + t; }).join("\n") : "nenhum") +
      "\n\n⚠️ ERROS QUE O APP MOSTROU (" + erros.length + ")\n" + (erros.length ? erros.slice(0, 15).map(function (x) { return "• " + A.dataHora(x.em) + " — " + x.t; }).join("\n") : "nenhum");
  }

  // envia o relatório do dia ao painel do dono (RPC func_testes_salvar; fotos para fotos/<token>/testes/<dia>/)
  function enviarPainel(fotos, b) {
    if (!SB || !TOKEN) { A.avisar("Sem conexão com o servidor.", "erro"); return Promise.resolve(); }
    var dia = hojeIso(), caminhos = [];
    A.ocupado(b, true, "Enviando...");
    var sobe = fotos.reduce(function (p, f) {
      return p.then(function () {
        var cam = TOKEN + "/testes/" + dia + "/" + f.id + ".jpg"; caminhos.push(cam); f.caminho = cam;
        return SB.storage.from("fotos").upload(cam, f.blob, { contentType: "image/jpeg", upsert: true }).then(function (r) { if (r.error && !/exist|duplicate/i.test(r.error.message || "")) throw r.error; });
      });
    }, Promise.resolve());
    return sobe.then(function () {
      var itens = ITENS.map(function (i) { var m = marca(i[0]); return { id: i[0], titulo: i[1], s: m ? m.s : "", nota: m ? m.nota : "", em: m ? m.em : null, fotos: fotos.filter(function (f) { return f.teste === i[0]; }).map(function (f) { return f.caminho; }) }; });
      return SB.rpc("func_testes_salvar", { p_token: TOKEN, p_dia: dia, p_dados: { itens: itens, erros: lerErros().slice(0, 40) }, p_fotos: caminhos });
    }).then(function (r) {
      A.ocupado(b, false);
      if (r.error) throw r.error;
      try { localStorage.setItem(LSENV, new Date().toISOString()); } catch (e) { /* sem armazenamento */ }
      A.avisar("✅ Relatório enviado ao painel do dono.", "ok");
    }).catch(function (e) {
      A.ocupado(b, false);
      var m = String((e && e.message) || e || "");
      A.avisar(/func_testes_salvar|schema cache|could not find|does not exist/i.test(m) ? "Falta rodar o testes-campo.sql no Supabase. Use Compartilhar ou Copiar texto por enquanto." : "Não enviou: " + A.msgErro(e), "erro");
    });
  }

  function abrir() {
    ler();
    todasFotos().then(function (fotos) {
      var j = A.janela('<div id="tc-corpo"></div>', { titulo: "🧪 Testes de campo" });
      function desenhar() {
        var pend = ITENS.filter(function (i) { return !marca(i[0]); }), ok = ITENS.filter(function (i) { return marca(i[0]) && marca(i[0]).s === "ok"; }), ruim = ITENS.filter(function (i) { return marca(i[0]) && marca(i[0]).s === "ruim"; });
        var nf = function (id) { return fotos.filter(function (f) { return f.teste === id; }).length; };
        var linhaPend = function (i) {
          return '<div class="cartao" style="margin:6px 0"><b>' + esc(i[1]) + '</b><div class="peq mudo">' + esc(i[2]) + "</div>" +
            '<div class="acoes" style="margin-top:6px"><button class="bom" data-tc-ok="' + i[0] + '">✅ Funcionou</button><button class="perigo" data-tc-ruim="' + i[0] + '">❌ Deu problema</button></div></div>';
        };
        var linhaRes = function (i) {
          var m = marca(i[0]);
          return '<div class="cartao" style="margin:6px 0"><div class="linha"><b>' + (m.s === "ok" ? "✅ " : "❌ ") + esc(i[1]) + '</b></div>' + (m.nota ? '<div class="peq">' + esc(m.nota) + "</div>" : "") +
            '<div class="peq mudo">' + esc(A.dataHora ? A.dataHora(m.em) : m.em) + (nf(i[0]) ? " · 📷 " + nf(i[0]) : "") + '</div><div class="acoes" style="margin-top:6px"><button class="peq" data-tc-ed="' + i[0] + '">✏️ Editar / fotos</button><button class="peq" data-tc-un="' + i[0] + '">↩️ Voltar para "a testar"</button></div></div>';
        };
        $("#tc-corpo", j.el).innerHTML = '<p class="peq mudo" style="margin-top:0">Vá testando durante o dia. O que <b>funcionou</b> vai para a lista de confirmados; o que <b>deu problema</b> vai para reparo (anote e anexe a foto ou print). Fica guardado neste celular.</p>' +
          '<div class="linha" style="gap:8px;flex-wrap:wrap"><span class="selo atencao">A testar: ' + pend.length + '</span><span class="selo bom">Confirmados: ' + ok.length + '</span><span class="selo perigo">Reparo: ' + ruim.length + "</span></div>" +
          '<div class="acoes"><button class="prim" id="tc-painel">💾 Enviar ao painel do dono</button></div><div class="acoes"><button id="tc-env">📤 Compartilhar relatório e fotos</button><button id="tc-cop">📋 Copiar texto</button></div>' + (localStorage.getItem(LSENV) ? '<div class="peq mudo">Último envio ao painel: ' + esc(A.dataHora(localStorage.getItem(LSENV))) + "</div>" : "") +
          (lerErros().length ? '<div class="aviso erro" style="margin:8px 0"><b>⚠️ O app mostrou ' + lerErros().length + " erro(s) durante os testes:</b>" + lerErros().slice(0, 5).map(function (x) { return '<div class="peq">' + esc(A.dataHora(x.em)) + " — " + esc(x.t) + "</div>"; }).join("") + '<button class="peq" id="tc-lerr">Limpar lista de erros</button></div>' : "") +
          (ruim.length ? "<h3>❌ Precisa de reparo (" + ruim.length + ")</h3>" + ruim.map(linhaRes).join("") : "") +
          "<h3>⏳ A testar (" + pend.length + ")</h3>" + (pend.length ? pend.map(linhaPend).join("") : '<div class="cartao vazio">Tudo testado! 🎉</div>') +
          "<h3>✔ Testes confirmados (" + ok.length + ")</h3>" + (ok.length ? ok.map(linhaRes).join("") : '<div class="cartao vazio">Nada confirmado ainda.</div>') +
          '<div class="acoes"><button class="peq" id="tc-limpar">🗑 Limpar tudo (marcas e fotos)</button><button class="peq" id="tc-off">Esconder os testes neste celular</button></div>';
        var el = j.el, por = function (id) { return ITENS.filter(function (i) { return i[0] === id; })[0]; };
        $$("[data-tc-ok]", el).forEach(function (b) { b.onclick = function () { estado[b.dataset.tcOk] = { s: "ok", nota: "", em: new Date().toISOString() }; gravar(); desenhar(); }; });
        $$("[data-tc-un]", el).forEach(function (b) { b.onclick = function () { delete estado[b.dataset.tcUn]; gravar(); desenhar(); }; });
        $$("[data-tc-ruim]", el).forEach(function (b) { b.onclick = function () { detalhe(por(b.dataset.tcRuim), true); }; });
        $$("[data-tc-ed]", el).forEach(function (b) { b.onclick = function () { detalhe(por(b.dataset.tcEd), false); }; });
        if ($("#tc-lerr", el)) $("#tc-lerr", el).onclick = function () { try { localStorage.removeItem(ERR); } catch (e) { /* sem armazenamento */ } desenhar(); };
        $("#tc-cop", el).onclick = function () { var t = relatorio(fotos); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Texto copiado.", "ok"); }, function () { A.avisar("Não consegui copiar. Use Compartilhar.", "erro"); }); };
        $("#tc-painel", el).onclick = function () { enviarPainel(fotos, this); };
        $("#tc-env", el).onclick = function () {
          var arqs = [], pp = fotos.slice(0, 12);
          pp.forEach(function (f, n) { try { arqs.push(new File([f.blob], "teste-" + f.teste + "-" + (n + 1) + ".jpg", { type: "image/jpeg" })); } catch (e) { /* sem File */ } });
          A.compartilhar({ titulo: "Testes de campo", texto: relatorio(fotos) + (fotos.length > 12 ? "\n\n(Só as 12 primeiras fotos seguem; envie o resto pelo detalhe do item.)" : ""), arquivos: arqs });
        };
        $("#tc-limpar", el).onclick = function () { if (!A.confirmar("Apagar todas as marcas e fotos de teste deste celular?")) return; estado = {}; gravar(); fotos = []; tx("readwrite", function (s) { return s.clear(); }).catch(function () { /* sem banco */ }).then(desenhar); };
        $("#tc-off", el).onclick = function () { try { localStorage.setItem(FLAG, "0"); } catch (e) { /* sem armazenamento */ } j.fechar(); A.avisar("Testes escondidos. Para voltar, abra o link com &teste=1.", "ok"); };
      }
      function detalhe(i, novo) {
        var m = marca(i[0]) || {}, j2 = A.janela('<p class="peq mudo" style="margin-top:0">' + esc(i[2]) + "</p>" +
          '<label for="tc-nota">O que aconteceu</label><textarea id="tc-nota" rows="3" maxlength="600" placeholder="Escreva o que deu errado ou o que estranhou">' + esc(m.nota || "") + "</textarea>" +
          '<div class="acoes"><label class="botao" style="cursor:pointer">📷 Anexar foto ou print<input type="file" id="tc-arq" accept="image/*" multiple class="oculto"></label></div><div id="tc-fotos" class="linha" style="gap:6px;flex-wrap:wrap"></div>' +
          '<div class="acoes"><button class="prim" id="tc-salvar">💾 ' + (novo ? "Marcar como problema" : "Salvar") + '</button><button id="tc-x">Cancelar</button></div>', { titulo: "❌ " + i[1] });
        var e2 = j2.el;
        function fts() {
          var l = fotos.filter(function (f) { return f.teste === i[0]; });
          $("#tc-fotos", e2).innerHTML = l.map(function (f) { return '<span style="position:relative"><img alt="foto" style="height:64px;border-radius:6px" src="' + URL.createObjectURL(f.blob) + '"><button class="peq" data-tc-rf="' + f.id + '" style="position:absolute;top:0;right:0">✖</button></span>'; }).join("");
          $$("[data-tc-rf]", e2).forEach(function (b) { b.onclick = function () { fotos = fotos.filter(function (f) { return f.id !== b.dataset.tcRf; }); tx("readwrite", function (s) { return s.delete(b.dataset.tcRf); }).catch(function () { /* sem banco */ }).then(fts); }; });
        }
        fts();
        $("#tc-arq", e2).onchange = function () {
          var fs = Array.prototype.slice.call(this.files || []); this.value = "";
          fs.reduce(function (p, f) {
            return p.then(function () { return reduzir(f); }).then(function (b) { var r = { id: A.uuid(), teste: i[0], blob: b, em: new Date().toISOString() }; fotos.push(r); return tx("readwrite", function (s) { return s.put(r); }); });
          }, Promise.resolve()).then(fts).catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
        };
        $("#tc-x", e2).onclick = function () { j2.fechar(); };
        $("#tc-salvar", e2).onclick = function () { estado[i[0]] = { s: novo || m.s === "ruim" ? "ruim" : "ok", nota: $("#tc-nota", e2).value.trim(), em: (m && m.em) || new Date().toISOString() }; gravar(); j2.fechar(); desenhar(); };
      }
      desenhar();
    });
  }

  // botão para a tela principal (só no modo teste)
  function botao() {
    if (!ativo()) return "";
    ler();
    var ok = ITENS.filter(function (i) { return marca(i[0]) && marca(i[0]).s === "ok"; }).length, ruim = ITENS.filter(function (i) { return marca(i[0]) && marca(i[0]).s === "ruim"; }).length;
    return '<div class="cartao" style="margin:8px 0"><button class="prim grande" id="b-testes-campo">🧪 Testes de campo · ✅ ' + ok + " · ❌ " + ruim + " · ⏳ " + (ITENS.length - ok - ruim) + (lerErros().length ? " · ⚠️ " + lerErros().length + " erro(s)" : "") + "</button></div>";
  }
  function ligar() { var b = $("#b-testes-campo"); if (b) b.onclick = abrir; }

  window.AGE_TESTCAMPO = { ativo: ativo, config: config, botao: botao, ligar: ligar, abrir: abrir, itens: ITENS };
})();
