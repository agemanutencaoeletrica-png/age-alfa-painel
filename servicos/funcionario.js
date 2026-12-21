// Página do funcionário: aberta pelo link pessoal (…/funcionario.html#t=TOKEN).
// Não mostra preços nem orçamentos: o servidor só devolve os serviços dele.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var app = $("#app");
  // ✍ corretor de português (corretor.js): acentos, erros comuns, espaços e pontuação, ao sair do campo
  window.AGE_CORR.automatico("#fr-desc, #fp-obs, #ns-desc", A.avisar);
  window.AGE_CORR.global(A.avisar);
  var sb = null, TOKEN = null, D = null;
  // 📅 feriados e horários das lojas (planilha do cliente): aviso na entrada e situação (aberta/fechada) em cada loja
  var FER = [], ultimaChave = "";
  function carregarFeriados() {
    return Promise.resolve(sb.rpc("func_feriados", { p_token: TOKEN })).then(function (r) { if (r && !r.error && Array.isArray(r.data)) FER = r.data; }, function () { /* sem sinal ou SQL ainda não rodado: segue sem o aviso */ });
  }
  function chaveFer() { return JSON.stringify(FER) + "|" + Math.floor(Date.now() / 300000); }   // muda a cada 5 min: a situação "aberta agora" se atualiza
  function seloFerLoja(id) {
    var t = id && window.AGE_FERB ? window.AGE_FERB.selo(FER.filter(function (r) { return r.loja_id === id; })) : "";
    return t ? '<div style="margin:6px 0">' + t + "</div>" : "";
  }
  function avisoFeriado() {
    if (!FER.length || !window.AGE_FERB) return "";
    var B = window.AGE_FERB, hoje = new Date(), h = B.iso(hoje), a = B.iso(new Date(hoje.getTime() + 86400000)), out = "";
    [[h, "Hoje", "atencao"], [a, "Amanhã", ""]].forEach(function (x) {
      var r = FER.filter(function (y) { return y.data === x[0]; })[0];
      if (r) out += '<div class="aviso ' + x[2] + '" style="margin-top:8px">🎉 <b>' + x[1] + " (" + B.dm(x[0]) + ") é feriado" + (r.feriado ? ": " + esc(r.feriado) : "") + '</b><br><span class="peq">O horário das lojas muda. Veja se a loja está aberta ou fechada em cada serviço antes de ir.</span></div>';
    });
    return out;
  }

  var TIPOS_SERVICO = {
    eletrica: ["Instalação de tomadas e interruptores", "Troca de disjuntor", "Montagem de quadro de distribuição", "Instalação de iluminação",
      "Instalação de chuveiro", "Padrão de entrada", "Passagem de fiação", "Manutenção corretiva", "Instalação de ventilador de teto",
      "Aterramento", "Visita técnica / orçamento"],
    pintura: ["Pintura interna", "Pintura externa", "Massa corrida", "Textura / grafiato", "Pintura de portões e grades", "Verniz em madeira",
      "Impermeabilização", "Tratamento de infiltração / mofo", "Pintura de piso", "Visita técnica / orçamento"]
  };
  var MATERIAIS = {
    eletrica: ["Fio 1,5 mm", "Fio 2,5 mm", "Fio 4 mm", "Fio 6 mm", "Fio 10 mm", "Cabo PP", "Disjuntor", "Disjuntor DR", "DPS", "Tomada 10 A",
      "Tomada 20 A", "Interruptor simples", "Interruptor paralelo", "Caixa 4x2", "Eletroduto", "Conduíte", "Quadro de distribuição",
      "Luminária", "Lâmpada LED", "Plafon", "Fita isolante", "Conector", "Haste de aterramento"],
    pintura: ["Tinta acrílica", "Tinta látex PVA", "Esmalte sintético", "Massa corrida", "Massa acrílica", "Selador acrílico",
      "Fundo preparador", "Textura", "Verniz", "Impermeabilizante", "Lixa", "Rolo", "Pincel", "Fita crepe", "Lona plástica",
      "Thinner", "Aguarrás", "Bandeja"]
  };
  var UNIDADES = ["un", "m", "m²", "rolo", "L", "galão", "lata", "balde", "kg", "cx", "pç", "par"];

  // Materiais que a equipe digita e não estão na lista: ficam guardados neste aparelho na hora
  // e voltam do banco para todos (materiais_usados), aparecendo como sugestão nas próximas vezes
  function chaveMats(c) { return "age_mats_" + c; }
  function matsLocais(c) {
    try { var l = JSON.parse(localStorage.getItem(chaveMats(c)) || "[]"); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
  }
  function guardarMat(c, item, un) {
    item = (item || "").trim();
    if (item.length < 2 || item.length > 120) return;
    var l = matsLocais(c).filter(function (m) { return m && m.item && m.item.toLowerCase() !== item.toLowerCase(); });
    l.unshift({ item: item, un: un || "" });
    try { localStorage.setItem(chaveMats(c), JSON.stringify(l.slice(0, 300))); } catch (e) { /* sem armazenamento */ }
  }
  function materiaisDe(c) {
    var vistos = {}, lista = [];
    function por(item, un) {
      var k = (item || "").trim().toLowerCase();
      if (!k || vistos[k]) return;
      vistos[k] = 1;
      lista.push({ item: item.trim(), un: un || "" });
    }
    MATERIAIS[c].forEach(function (t) { por(t, ""); });
    matsLocais(c).forEach(function (m) { if (m) por(m.item, m.un); });
    (D.materiais_usados || []).forEach(function (m) { if (m && m.categoria === c) por(m.item, m.un); });
    return lista;
  }
  var TIPO_PUBLICO = { predio: "Prédio público", iluminacao: "Iluminação pública", obra: "Obra / reforma" };

  // O token fica em dois lugares (localStorage e cookie): se o aparelho limpar um deles, o outro segura.
  function lerCookieToken() { try { var m = /(?:^|; )age_token=([A-Za-z0-9_-]+)/.exec(document.cookie); return m ? m[1] : null; } catch (e) { return null; } }
  function gravarToken(t) {
    try { localStorage.setItem("age_token", t); } catch (e) { /* sem armazenamento */ }
    try { document.cookie = "age_token=" + t + "; max-age=31536000; path=/; SameSite=Lax"; } catch (e) { /* sem cookie */ }
  }
  function lerToken() {
    var m = /(?:^|[#&?])t=([A-Za-z0-9_-]+)/.exec(location.hash.slice(1) + "&" + location.search.slice(1));
    var t = m ? m[1] : null;
    if (t) { gravarToken(t); return t; }
    try { t = localStorage.getItem("age_token"); } catch (e) { t = null; }
    if (!t) t = lerCookieToken();
    if (t) gravarToken(t);
    return t;
  }
  function esquecerToken() {
    try { localStorage.removeItem("age_token"); } catch (e) { /* sem armazenamento */ }
    try { document.cookie = "age_token=; max-age=0; path=/"; } catch (e) { /* sem cookie */ }
  }

  function telaMensagem(titulo, texto) {
    app.innerHTML = '<div class="entrada"><div class="marca-g">AGE</div><div class="cartao"><h2>' + esc(titulo) + "</h2><p>" + texto + "</p></div></div>";
  }

  function iniciar() {
    if (!A.configurado()) { A.telaSemConfig(app); return; }
    TOKEN = lerToken();
    if (!TOKEN) {
      telaMensagem("Abra pelo seu link", 'Esta página só funciona pelo link pessoal que o responsável enviou para você no WhatsApp.<br><br>Se o app abriu assim sozinho, cole aqui o seu link pessoal:<br><input id="fl-link" placeholder="Cole o link aqui" style="width:100%;margin:8px 0"><button class="prim" id="fl-ir">Entrar</button>');
      var ir = document.getElementById("fl-ir");
      if (ir) ir.onclick = function () {
        var mm = /[#&?]t=([A-Za-z0-9_-]+)/.exec(document.getElementById("fl-link").value || "");
        if (!mm) { A.avisar("Não achei o código no link. Cole o link inteiro que veio no WhatsApp.", "erro"); return; }
        gravarToken(mm[1]); location.reload();
      };
      return;
    }
    try {
      sb = A.cliente({ auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    } catch (e) { telaMensagem("Sem conexão", esc(A.msgErro(e))); return; }
    if (window.AGE_TESTCAMPO) window.AGE_TESTCAMPO.config(sb, TOKEN);
    carregar().then(function () {
      if (/[?&]recebido=1/.test(location.search)) { history.replaceState(null, "", location.pathname + location.hash); abrirRecebido(); }
    });
    // atualiza sozinho a cada 2 minutos e ao voltar para o app (sem atrapalhar uma janela aberta ou quem está digitando)
    function quieto() {
      var a = document.activeElement;
      return document.visibilityState === "visible" && D && !document.querySelector(".fundo-modal") && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    }
    function atualizar() {
      if (!quieto()) return;
      carregarFeriados().then(function () { return buscarDados(); }).then(function (r) {
        if (r.error || !quieto()) return;
        var igual = false; try { igual = JSON.stringify(r.data) === JSON.stringify(D) && chaveFer() === ultimaChave; } catch (e) { /* redesenha */ }
        if (igual) return;   // nada mudou: a tela fica como está (não pisca nem sobe)
        var y = window.pageYOffset || 0; D = r.data; ultimaChave = chaveFer(); desenhar(); window.AGE_ROLAGEM(y);
      }, function () { /* sem sinal: tenta depois */ });
    }
    setInterval(atualizar, 120000);
    document.addEventListener("visibilitychange", atualizar);
  }

  // func_dados + agenda do funcionário (func_agenda; sem o SQL agenda-funcionario.sql ou sem sinal, a agenda fica vazia e o resto funciona)
  function buscarDados() {
    return buscarDadosBase().then(function (r) {
      if (!r || r.error || !r.data) return r;
      // coletas de material enviadas pelo dono (servicos/coleta-motorista.sql; sem o SQL, segue sem a coleta)
      return Promise.resolve(sb.rpc("func_coletas", { p_token: TOKEN })).then(function (c) { r.data.coletas = c && !c.error && Array.isArray(c.data) ? c.data : []; return r; }, function () { r.data.coletas = []; return r; });
    });
  }
  function buscarDadosBase() {
    return sb.rpc("func_dados", { p_token: TOKEN }).then(function (r) {
      if (r.error || !r.data) return r;
      return Promise.resolve(sb.rpc("func_agenda", { p_token: TOKEN })).then(function (a) {
        r.data.agenda = a && !a.error && Array.isArray(a.data) ? a.data : [];
      }, function () { r.data.agenda = []; }).then(function () {
        // nº de identificação dos serviços fora do BH (servicos/numero-servico.sql; sem o SQL, segue sem o número)
        return Promise.resolve(sb.rpc("func_numeros", { p_token: TOKEN })).then(function (n) {
          r.data.numeros = n && !n.error && n.data && typeof n.data === "object" && !Array.isArray(n.data) ? n.data : {}; return r;
        }, function () { r.data.numeros = {}; return r; }).then(function () {
          // nº do funcionário (servicos/numero-funcionario.sql; sem o SQL, segue sem o número)
          return Promise.resolve(sb.rpc("func_numero", { p_token: TOKEN })).then(function (n) { r.data.numero_func = n && !n.error && n.data ? n.data : null; return r; }, function () { r.data.numero_func = null; return r; }).then(function () {
            // celular do cadastro (servicos/telefone-funcionario.sql; sem o SQL, segue sem o celular)
            return Promise.resolve(sb.rpc("func_telefone", { p_token: TOKEN })).then(function (t) { r.data.telefone_func = t && !t.error && typeof t.data === "string" ? t.data : ""; return r; }, function () { r.data.telefone_func = ""; return r; }).then(function () {
              // período de experiência (servicos/funcionario-experiencia.sql; sem o SQL ou sem experiência, não aparece o aviso)
              return Promise.resolve(sb.rpc("func_teste", { p_token: TOKEN })).then(function (t) { r.data.experiencia = t && !t.error && t.data && t.data.dias ? t.data : null; return r; }, function () { r.data.experiencia = null; return r; });
            }).then(function () {
              // liberação para trabalhar (servicos/funcionario-liberacao.sql; sem o SQL ou sem resposta, vale como liberado)
              return Promise.resolve(sb.rpc("func_liberado", { p_token: TOKEN })).then(function (t) { r.data.liberado = t && !t.error && typeof t.data === "boolean" ? t.data : null; return r; }, function () { r.data.liberado = null; return r; });
            }).then(function () {
              // equipe no serviço (servicos/equipe-servico.sql; sem o SQL, segue sem equipe)
              return Promise.resolve(sb.rpc("func_equipe", { p_token: TOKEN })).then(function (e) { juntarEquipe(r.data, e && !e.error ? e.data : null); return r; }, function () { juntarEquipe(r.data, null); return r; });
            });
          });
        });
      });
    });
  }
  // 👷 serviços em que ele está na equipe entram na lista (ajudante: só chegada e saída; profissional: app completo) e mostram com quem vai
  function juntarEquipe(d, e) {
    d.equipe_meus = e && e.meus && typeof e.meus === "object" ? e.meus : {};
    var ja = {}; d.servicos.forEach(function (x) { ja[x.id] = 1; });
    ((e && e.comigo) || []).forEach(function (x) {
      if (ja[x.id]) return;
      x.na_equipe = true; x.ajudante = x.papel === "ajudante"; d.servicos.push(x);
    });
    // ajudante no fim da lista: os fluxos que pegam "o primeiro serviço" caem num serviço dele
    d.servicos.sort(function (a, b) { return (a.ajudante ? 1 : 0) - (b.ajudante ? 1 : 0); });
  }
  function htmlEquipeServico(s) {
    var l = s.ajudante || s.na_equipe ? (s.colegas || []) : ((D.equipe_meus || {})[s.id] || []);
    if (!l.length && !s.na_equipe) return "";
    var nomes = l.map(function (c) { return esc(c.nome) + " (" + (c.papel === "ajudante" ? "ajudante" : "profissional") + ")"; });
    var topo = s.ajudante ? "👷 <b>Você é o ajudante</b> neste serviço, com <b>" + esc(s.titular || "o profissional") + "</b>. Registre só a <b>chegada</b> e a <b>saída</b>; fotos e relatório são do profissional."
      : s.na_equipe ? "👷 Serviço em <b>equipe</b>, com <b>" + esc(s.titular || "") + "</b>. Você tira as suas fotos e envia o seu relatório."
      : "👷 <b>Equipe indo à mesma loja:</b> " + nomes.join(", ") + ".";
    return '<div class="aviso" style="margin:8px 0 0;border-left-color:var(--prim,#2563eb)">' + topo + ((s.ajudante || s.na_equipe) && nomes.length ? "<br>Também vão: " + nomes.join(", ") + "." : "") + "</div>";
  }
  // relatórios que o funcionário enviou hoje (servicos/relatorios-hoje.sql; sem o SQL vale só o controle do próprio aparelho)
  function buscarRelHoje(r) {
    if (!r || r.error || !r.data) return Promise.resolve(r);
    return Promise.resolve(sb.rpc("func_relatorios_hoje", { p_token: TOKEN })).then(function (x) {
      r.data.rel_hoje = x && !x.error && Array.isArray(x.data) ? x.data : null; return r;
    }, function () { r.data.rel_hoje = null; return r; });
  }
  function carregar() {
    return buscarDados().then(buscarRelHoje).then(function (r) {
      if (r.error) throw r.error;
      D = r.data;
      return carregarFeriados().then(function () { ultimaChave = chaveFer(); desenhar(); });
    }).catch(function (e) {
      var m = A.msgErro(e);
      if (/Link inválido/.test(m)) {
        esquecerToken();
        telaMensagem("Link desativado", esc(m));
      } else if (!D) {
        telaMensagem("Não consegui abrir", esc(m) + '<br><br><button class="prim" onclick="location.reload()">Tentar de novo</button>');
      } else {
        A.avisar(m, "erro");
      }
    });
  }

  function servicoPorId(id) {
    for (var i = 0; i < D.servicos.length; i++) if (D.servicos[i].id === id) return D.servicos[i];
    return null;
  }
  function nomeServico(s) {
    return (A.CATEG[s.categoria] || {}).icone + " " + (s.prefeitura ? "🏛️ " + (s.protocolo ? s.protocolo + " · " : "") : "") + s.cliente + (s.endereco ? " — " + s.endereco : "");
  }

  function resumoHoje() {
    var p = D.pontos_hoje || [];
    var ch = p.filter(function (x) { return x.tipo === "chegada"; });
    var ult = p[p.length - 1];
    if (!ch.length) return { texto: "Você ainda não registrou a chegada hoje.", cor: "atencao" };
    if (ult.tipo === "saida") return { texto: "Saída registrada às " + A.hora(ult.criado_em) + ". Bom descanso!", cor: "ok" };
    return { texto: "Trabalhando desde " + A.hora(ch[0].criado_em) + ".", cor: "ok" };
  }

  // ---------- 📅 compromissos marcados pelo dono para este funcionário (visita, reunião...), com rota direto no navegador ----------
  function linksRota(onde) {
    var t = String(onde || "").replace(/^\s*(na|no|em)\s+/i, "").trim(), q = encodeURIComponent(t), ua = navigator.userAgent || "";
    var ios = /iPhone|iPad|iPod/i.test(ua), android = /Android/i.test(ua);
    var outro = ios ? "https://maps.apple.com/?daddr=" + q + "&dirflg=d" : android ? "geo:0,0?q=" + q : "";   // iPhone: Apple Mapas; Android: o celular pergunta qual app de mapas usar
    return { maps: "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + q, waze: "https://waze.com/ul?q=" + q + "&navigate=yes", outro: outro, ios: ios };
  }
  // compromissos já iniciados neste aparelho (o servidor também marca como feito, se o SQL agenda-iniciar.sql foi rodado)
  function iniciados() { try { return JSON.parse(localStorage.getItem("age_ag_iniciados") || "[]"); } catch (e) { return []; } }
  function guardarIniciado(id) { try { var l = iniciados(); if (l.indexOf(id) < 0) l.push(id); localStorage.setItem("age_ag_iniciados", JSON.stringify(l.slice(-200))); } catch (e) { /* sem armazenamento */ } }
  function iniciarAgenda(e) {
    var area = D.funcionario.area === "pintura" ? "pintura" : "eletrica";
    var j = A.janela('<p class="peq mudo" style="margin-top:0">Vira um serviço seu: chegada com foto, fotos do serviço, relatório e saída, igual aos chamados do BH. O responsável já vê.</p>' +
      '<label for="ia-cli">Cliente *</label><input id="ia-cli" maxlength="200" placeholder="Nome do cliente">' +
      '<label for="ia-cat">Tipo de serviço</label><select id="ia-cat"><option value="eletrica">⚡ Elétrica</option><option value="pintura">🖌️ Pintura</option></select>' +
      '<label for="ia-end">Endereço</label><input id="ia-end" maxlength="300">' +
      '<label for="ia-desc">O que vai ser feito *</label><textarea id="ia-desc" rows="3" maxlength="2000"></textarea>' +
      '<div id="ia-erro"></div><div class="acoes"><button class="bom grande" id="ia-ok">📍 Iniciar e registrar a chegada</button></div>', { titulo: "Iniciar atendimento", fixa: true });
    var el = j.el;
    $("#ia-cat", el).value = area; $("#ia-end", el).value = String(e.onde || "").replace(/^\s*(na|no|em)\s+/i, "").trim();
    $("#ia-desc", el).value = [e.titulo, e.obs].filter(Boolean).join("\n");
    $("#ia-ok", el).onclick = function () {
      var b = this, cli = $("#ia-cli", el).value.trim(), desc = $("#ia-desc", el).value.trim();
      var erro = function (m) { $("#ia-erro", el).innerHTML = '<div class="aviso erro">' + esc(m) + "</div>"; };
      if (!cli) { erro("Escreva o nome do cliente."); return; }
      if (!desc) { erro("Escreva o que vai ser feito."); return; }
      A.ocupado(b, true, "Criando...");
      sb.rpc("criar_servico_func", { p_token: TOKEN, p_categoria: $("#ia-cat", el).value, p_descricao: desc, p_cliente: cli, p_endereco: $("#ia-end", el).value.trim() || null, p_loja_codigo: null }).then(function (r) {
        if (r.error) throw r.error;
        guardarIniciado(e.id);
        var novo = r.data && r.data.id;
        return Promise.resolve(sb.rpc("func_agenda_feito", { p_token: TOKEN, p_evento: e.id })).catch(function () { /* SQL opcional */ }).then(function () { return carregar(); }).then(function () {
          j.fechar();
          if (novo) fluxoPonto("chegada", novo);
        });
      }).catch(function (er) { A.ocupado(b, false); erro(A.msgErro(er)); });
    };
  }
  function htmlAgenda() {
    var ja = iniciados(), L = (D.agenda || []).filter(function (e) { return ja.indexOf(e.id) < 0; });
    if (!L.length) return "";
    var hojeIso = A.isoLocal(new Date()), amanha = A.isoLocal(new Date(Date.now() + 864e5));
    var h = '<div class="cab-secao" style="margin-top:18px"><h2>📅 Minha agenda</h2><span class="mudo peq">' + L.length + "</span></div>";
    L.forEach(function (e) {
      var quando = e.data === hojeIso ? "Hoje" : e.data === amanha ? "Amanhã" : A.dataSimples(e.data);
      var hr = e.hora_ini ? String(e.hora_ini).slice(0, 5) + (e.hora_fim ? " – " + String(e.hora_fim).slice(0, 5) : "") : "dia todo";
      var lk = e.onde ? linksRota(e.onde) : null;
      h += '<div class="cartao" data-busca="' + esc(norm([e.titulo, e.onde, e.obs, "agenda compromisso"].filter(Boolean).join(" \n "))) + '"><div class="linha" style="justify-content:space-between"><b>' + esc(e.titulo) + '</b><span class="mudo peq">' + esc(quando) + " · " + esc(hr) + "</span></div>" +
        (e.onde ? '<div class="peq" style="margin-top:4px">📍 ' + esc(e.onde) + "</div>" : "") +
        (e.obs ? '<div class="peq mudo" style="white-space:pre-wrap;margin-top:4px">' + esc(e.obs) + "</div>" : "") +
        (e.data === hojeIso ? '<div class="acoes" style="margin-top:8px"><button class="bom grande" data-ag-iniciar="' + esc(e.id) + '">📍 Iniciar atendimento (chegada, fotos, relatório)</button></div>' : "") +
        (e.onde ? '<div class="acoes" style="margin-top:8px">' + btnMapa("🗺️ Ver rota no mapa", e.onde, e.titulo, "prim") + "</div>" : "") + "</div>";
    });
    return h;
  }

  // ---------- busca: nº da loja, nº do chamado, nº do serviço, cliente, endereço ----------
  var BUSCA = "";
  function norm(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function numeroDe(s) { return D && D.numeros && D.numeros[s.id] !== undefined && D.numeros[s.id] !== null ? Number(D.numeros[s.id]) : null; }
  function selaNumero(s) { var n = numeroDe(s); return n === null ? "" : '<span class="selo" title="Número de identificação do serviço">Nº ' + ("0000" + n).slice(-4) + "</span>"; }
  function textoBusca(s) {
    var n = numeroDe(s);
    return norm([s.cliente, s.referencia, s.descricao, s.protocolo, s.endereco, s.prefeitura, s.secretaria, s.observacoes, n === null ? "" : "n " + ("0000" + n).slice(-4)].filter(Boolean).join(" \n "));
  }
  function bate(texto, q) {
    var runs = {}; (texto.match(/\d+/g) || []).forEach(function (d) { runs[String(Number(d))] = 1; });
    return norm(q).split(/\s+/).filter(Boolean).every(function (t) {
      if (/^\d+$/.test(t)) return !!runs[String(Number(t))] || (t.length >= 3 && texto.indexOf(t) >= 0);   // 320 acha 0320; 39958 acha "Chamado nº 39958"
      return texto.indexOf(t) >= 0;
    });
  }
  function aplicarBusca() {
    var q = BUSCA.trim(), achou = 0, total = 0;
    $$("[data-busca]").forEach(function (el) {
      total++; var ok = !q || bate(el.getAttribute("data-busca"), q);
      el.style.display = ok ? "" : "none"; if (ok) achou++;
    });
    var r = $("#busca-res"); if (r) r.textContent = q ? (achou ? achou + " de " + total + " resultado(s)" : "Nenhum serviço encontrado para “" + q + "”.") : "";
  }
  function htmlBusca() {
    if (!D.servicos.length && !(D.agenda || []).length) return "";
    return '<div class="cartao" style="position:sticky;top:0;z-index:5;margin-top:10px;box-shadow:0 2px 8px rgba(0,0,0,.15)"><label style="margin:0">🔎 Buscar serviço, loja ou compromisso<input id="busca" type="search" inputmode="search" autocomplete="off" placeholder="loja, nº do chamado, cliente, endereço…" value="' + esc(BUSCA) + '"></label>' +
      '<div id="busca-res" class="peq mudo" style="margin-top:4px"></div></div>';
  }

  // resumo no topo: quantos serviços abertos há para ele (executar x orçamento/visita)
  function htmlResumoAbertos() {
    var t = D.servicos.length; if (!t) return "";
    var orc = D.servicos.filter(function (x) { return !x.prefeitura && etapaDe(x) === "orcamento"; }).length, exe = t - orc;
    var lojas = {}; D.servicos.forEach(function (x) { lojas[chaveLoja(x)] = 1; });
    return '<div class="aviso estado" style="margin-top:10px"><b>📋 ' + t + " serviço" + (t > 1 ? "s" : "") + " em aberto</b> · 🔧 <b>" + exe + "</b> para executar" +
      (orc ? " · 📐 <b>" + orc + "</b> para orçar (visita)" : "") + " · 🏪 " + Object.keys(lojas).length + (Object.keys(lojas).length > 1 ? " locais" : " local") + "</div>";
  }
  function fmtTel(t) {
    var d = A.soDigitos(t || "");
    if (d.indexOf("55") === 0 && d.length > 11) d = d.slice(2);
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return t;
  }
  // 📦 aviso do BH: material liberado para coleta (linha gravada pelo dono na descrição; sem SQL novo)
  function coletaPend(s) {
    var ls = String(s.descricao || "").split("\n"), feitos = {}, ab = [];
    ls.forEach(function (l) { var m = l.match(/^✔ Material coletado em \d{2}\/\d{2}\/\d{4} — pedido (\S+)/); if (m) feitos[m[1]] = 1; });
    ls.forEach(function (l) { var m = l.match(/^📦 MATERIAL LIBERADO PARA COLETA — pedido (\S+)/); if (m && !feitos[m[1]]) ab.push(m[1]); });
    return ab;
  }
  function htmlColeta(s) {
    var p = coletaPend(s);
    return p.length ? '<div class="aviso" style="margin:8px 0 0;border-left-color:var(--critico,#c62828)">📦 <b>MATERIAL LIBERADO PARA COLETA</b> (pedido ' + esc(p.join(", ")) + '). Pode ir buscar no BH: <b>Coleta AGE</b>.</div>' : "";
  }
  function htmlFaixaColeta() {
    var l = (D.servicos || []).filter(function (s) { return coletaPend(s).length; });
    if (!l.length) return "";
    return '<div class="aviso estado" style="margin-top:10px;border-left-color:var(--critico,#c62828)">📦 <b>Material liberado para coleta (' + l.length + ')</b>' + l.map(function (s) {
      return '<div class="peq" style="margin-top:3px">' + esc(s.cliente || "") + " · pedido " + esc(coletaPend(s).join(", ")) + "</div>"; }).join("") + "</div>";
  }
  // 🧪 Faixa do período de experiência (o dono escolhe os dias na Equipe; começa na 1ª chegada ou na data que ele digitou)
  function htmlExperiencia() {
    var e = D.experiencia; if (!e || !e.dias) return "";
    var x = A.experiencia(e.dias, e.inicio), t;
    if (x.k === "aguarda") t = "🧪 <b>Você está em período de experiência de " + x.dias + " dias.</b> A contagem começa no seu primeiro dia de serviço.";
    else if (x.k === "andamento") t = "🧪 <b>Período de experiência: dia " + x.dia + " de " + x.dias + "</b> (termina em " + esc(A.dataSimples(x.fim)) + ").";
    else if (x.k === "terminou") t = "🧪 Seu período de experiência de " + x.dias + " dias terminou em " + esc(A.dataSimples(x.fim)) + ". O responsável vai conversar com você.";
    else return "";
    return '<div class="aviso estado" style="margin-top:10px">' + t + ' <button class="leve peq" data-guia="1">📖 Ver como funciona o app</button></div>';
  }
  function desenhar() {
    var f = D.funcionario, hoje = new Date();
    var res = resumoHoje();
    var h = '<div class="topo"><div class="marca">AGE</div><div><div class="nome">Olá, ' + esc(f.nome.split(" ")[0]) + '</div>' +
      (D.numero_func || (D.telefone_func && A.soDigitos(D.telefone_func)) ? '<div class="sub ident">' + (D.numero_func ? "<b>Nº " + esc(String(D.numero_func).padStart(2, "0")) + "</b>" : "") + (D.numero_func && D.telefone_func && A.soDigitos(D.telefone_func) ? " · " : "") + (D.telefone_func && A.soDigitos(D.telefone_func) ? '<a href="tel:' + esc(A.soDigitos(D.telefone_func)) + '" style="color:inherit;text-decoration:none">📞 ' + esc(fmtTel(D.telefone_func)) + "</a>" : "") + "</div>" : "") +
      '<div class="sub">' + esc(A.AREA[f.area] || "") + " · " + hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" }) + "</div></div>" +
      '<div class="dir"><button class="leve peq oculto" id="b-instalar">📲 Instalar</button><button class="leve peq" id="b-atualizar" aria-label="Atualizar">↻</button></div></div><main>';
    if (D.liberado === false) h += '<div class="aviso erro estado">⛔ <b>Você ainda não está liberado para trabalhar.</b> Fale com o responsável: ele precisa conferir seus documentos (exames e cursos) e liberar o seu acesso.</div>';
    h += '<div class="aviso ' + res.cor + ' estado">' + esc(res.texto) + "</div>" + htmlExperiencia() + htmlResumoAbertos() + htmlFaixaColeta() + htmlBusca() + avisoFeriado();
    h += htmlColetas();
    h += htmlPassos();
    h += htmlPendencias();
    h += htmlDestino();
    if ((D.veiculos || []).length && !(D.km_hoje || []).some(function (k) { return k.tipo === "inicio"; })) h += '<div class="aviso">🚗 Vai dirigir? Antes de sair, registre a <b>Saída do veículo</b> (KM e combustível) no botão Veículo.</div>';
    if (D.cnh_vencida) h += '<div class="aviso erro">🚗 Sua CNH está vencida: o veículo da empresa fica bloqueado até a renovação. Avise o responsável.</div>';
    h += '<div class="botoes-ponto">' +
      '<button class="bom" data-ponto="chegada"><span class="ic">📍</span>Chegada</button>' +
      '<button class="prim" data-ponto="servico"><span class="ic">📷</span>Foto do serviço</button>' +
      '<button class="perigo" data-ponto="saida"><span class="ic">🏁</span>Saída</button>' +
      '<button data-relatorio=""><span class="ic">📝</span>Relatório e materiais</button>' +
      '<button id="b-dias"><span class="ic">📅</span>Meus dias trabalhados</button>' +
      '<button id="b-guia"><span class="ic">📖</span>Como funciona o app</button>' +
      ((D.veiculos || []).length && !carroEmUso() ? '<button class="veic" id="b-km"><span class="ic">🚗</span>' + esc(textoKmHoje()) + "</button>" : "") +
      ((D.veiculos || []).length ? '<button class="perigo" id="b-ajuda"><span class="ic">🆘</span>Preciso de ajuda (carro com problema)</button><button class="perigo" id="b-ocor"><span class="ic">🛠</span>Problema ou batida no veículo</button>' : "") + "</div>";

    h += htmlAgenda();

    (D.rotas || []).filter(function (r) { return (r.paradas || []).length; }).forEach(function (r) {
      var G = window.AGE_GEO, paradas = r.paradas || [], links = G.linksGoogle(null, paradas, false);
      h += '<div class="cab-secao" ><h2>🧭 ' + esc(r.nome) + "</h2>" + (r.data ? '<span class="mudo peq">' + A.dataSimples(r.data) + "</span>" : "") + "</div>" +
        '<div class="cartao"><div class="acoes" style="margin-top:0">' + btnMapa("🗺 Rota completa no mapa", paradas.slice(0, 9), r.nome, "prim") + "</div>" +
        paradas.map(function (p, i) {
          return '<div class="rota-parada" data-busca="' + esc(norm([p.codigo, p.nome, p.endereco, p.numero, p.bairro, p.cidade, "rota"].filter(Boolean).join(" \n "))) + '"><div class="n">' + (i + 1) + "</div><div><b>" + esc((p.codigo ? (p.tipo === "loja" ? "Loja " : "") + p.codigo + " – " : "") + p.nome) + "</b>" +
            '<div class="peq mudo">' + esc([[p.endereco, p.numero].filter(Boolean).join(", "), p.bairro, p.cidade].filter(Boolean).join(" - ")) + "</div>" + seloFerLoja(p.loja_id) +
            '<div class="linha" style="margin-top:6px">' + btnMapa("🗺️ Ver rota no mapa", p, p.nome, "prim peq") + '</div></div></div>';
        }).join("") + "</div>";
    });

    // OS da prefeitura numa área separada dos serviços particulares
    var dePref = D.servicos.filter(function (s) { return s.prefeitura; }), particulares = D.servicos.filter(function (s) { return !s.prefeitura; });
    if (dePref.length) {
      h += '<div class="cab-secao" style="margin-top:18px"><h2>🏛️ Serviços da prefeitura</h2><span class="mudo peq">' + dePref.length + "</span></div>";
      dePref.forEach(function (s) { h += cartaoServico(s); });
    }
    h += '<div class="cab-secao" style="margin-top:18px"><h2>' + (dePref.length ? "Outros serviços" : "Meus serviços") + '</h2><span class="mudo peq">' + particulares.length + "</span>" +
      '<button class="peq dir" id="b-novo-serv">➕ Serviço não cadastrado</button></div>';
    if (!particulares.length) h += '<div class="cartao vazio">Nenhum serviço' + (dePref.length ? " particular" : "") + ' aberto para você agora.<br>Vai fazer um serviço que não está aqui? Toque em <b>➕ Serviço não cadastrado</b>.</div>';
    agrupar(particulares).forEach(function (gr) { h += cartaoLoja(gr); });

    h += registrosHoje();
    if (window.AGE_TESTCAMPO) h = window.AGE_TESTCAMPO.botao() + h;
    app.innerHTML = h;

    A.ligarInstalar($("#b-instalar"));
    if (window.AGE_TESTCAMPO) window.AGE_TESTCAMPO.ligar();
    if ($("#busca")) { $("#busca").oninput = function () { BUSCA = this.value; aplicarBusca(); }; aplicarBusca(); }
    $("#b-atualizar").onclick = function () { carregar().then(function () { A.avisar("Atualizado"); }); };
    $("#b-novo-serv").onclick = function () { novoServico(null); };
    $$("[data-ag-iniciar]").forEach(function (bt) {
      bt.onclick = function () { var e = (D.agenda || []).filter(function (x) { return x.id === bt.dataset.agIniciar; })[0]; if (e) iniciarAgenda(e); };
    });
    if ($("#b-km")) $("#b-km").onclick = function () { fluxoKm(); };
    $$("[data-passo]").forEach(function (b) {
      b.onclick = function () {
        var a = b.dataset.passo, sid = b.dataset.passoS || null;
        if (a === "ini") fluxoKm({ tipo: "inicio" }); else if (a === "dest") proximosDestinos(null);
        else if (a === "kmcheg") fluxoKm({ tipo: "chegada", servicoId: sid }); else if (a === "cheg") fluxoPonto("chegada", sid); else if (a === "foto") fluxoPonto("servico", sid);
        else if (a === "rel") fluxoRelatorio(sid); else if (a === "saida") fluxoPonto("saida", sid); else if (a === "fim") fluxoKm({ tipo: "fim" });
      };
    });
    $$("[data-pend]").forEach(function (b) {
      b.onclick = function () {
        var x = pendenciasFechamento()[+b.dataset.pend]; if (!x) return;
        if (x.a === "saida") fluxoPonto("saida", x.id); else if (x.a === "rel") fluxoRelatorio(x.id); else if (x.a === "concl") fluxoRelatorio(x.id, null, true); else if (x.a === "fim") fluxoKm({ tipo: "fim" }); else if (x.a === "kmcheg") fluxoKm({ tipo: "chegada", servicoId: x.id });
      };
    });
    $$("[data-dest-cheguei]").forEach(function (b) { b.onclick = function () { fluxoPonto("chegada", b.dataset.destCheguei); }; });
    $$("[data-dest-fim]").forEach(function (b) { b.onclick = function () { fluxoKm({ tipo: "fim" }); }; });
    $$("[data-dest-limpar]").forEach(function (b) { b.onclick = function () { guardarDestino(null); desenhar(); }; });
    $$("[data-dest-onde]").forEach(function (b) { b.onclick = function () { proximosDestinos(servicoPorId(b.dataset.destOnde)); }; });
    $$("[data-coleta]").forEach(function (b) { b.onclick = function () { fluxoColeta(b.dataset.coleta); }; });
    if ($("#b-ocor")) $("#b-ocor").onclick = function () { fluxoOcorrencia(); };
    if ($("#b-dias")) $("#b-dias").onclick = function () { fluxoMeusDias(); };
    $$("#b-guia, [data-guia]").forEach(function (b) { b.onclick = function () { if (window.AGE_GUIA) window.AGE_GUIA.abrir(D); }; });
    if ($("#b-ajuda")) $("#b-ajuda").onclick = function () { fluxoAjuda(); };
    $$("[data-ponto]").forEach(function (b) { b.onclick = function () { fluxoPonto(b.dataset.ponto, b.dataset.serv || null); }; });
    $$("[data-relatorio]").forEach(function (b) { b.onclick = function () { fluxoRelatorio(b.dataset.relatorio || null); }; });
    $$("[data-comp]").forEach(function (b) {
      b.onclick = function () {
        var s = servicoPorId(b.dataset.comp); if (!s) return;
        A.compartilhar({ titulo: s.cliente, texto: "*AGE Elétrica e Pintura*\n" + s.cliente + "\n" + (s.endereco ? "📍 " + s.endereco + "\n" + A.linkEndereco(s.endereco) + "\n" : "") +
          (s.descricao ? "\n" + s.descricao : "") });
      };
    });
  }

  // etapa: 📐 orçamento (visita para orçar) ou 🔧 serviço (executar). Sem a etapa do painel, vale o que a descrição pede.
  function etapaDe(s) { return s.etapa || (!s.prefeitura && /fazer\s+or[cç]amento|\bor[cç]ar\b|levantamento/i.test(s.descricao || "") ? "orcamento" : "servico"); }
  // chamados da mesma loja: uma chegada só vale para todos
  function chaveLoja(s) { return s.loja_id || (s.prefeitura ? "s:" + s.id : "c:" + (s.cliente || "") + "|" + (s.endereco || "")); }
  function mesmaLoja(s) { return D.servicos.filter(function (x) { return chaveLoja(x) === chaveLoja(s); }); }
  // chegada/saída de hoje na loja (um registro vale para todos os chamados dela), em ordem
  function eventosLoja(s) {
    var ids = mesmaLoja(s).map(function (x) { return x.id; });
    return (D.pontos_hoje || []).filter(function (p) {
      return (p.tipo === "chegada" || p.tipo === "saida") && (ids.indexOf(p.servico_id) >= 0 || (s.loja_id && p.loja_id === s.loja_id));
    });
  }
  // ainda dentro da loja: a última marcação foi uma chegada (sem saída depois)
  function chegadaNaLoja(s) { var ev = eventosLoja(s), u = ev[ev.length - 1]; return u && u.tipo === "chegada" ? u : null; }
  function saidaDaLoja(s) { var ev = eventosLoja(s), u = ev[ev.length - 1]; return u && u.tipo === "saida" ? u : null; }
  function cartaoServico(s) {
    var h = "", cheg = chegadaNaLoja(s), sai = saidaDaLoja(s);
    h += '<div class="cartao" data-busca="' + esc(textoBusca(s)) + '"><div class="linha">' + A.seloCategoria(s.categoria) + A.seloStatus(s.status) + selaNumero(s) +
      (s.data_prevista ? '<span class="dir mudo peq">📅 ' + A.dataSimples(s.data_prevista) + "</span>" : "") + "</div>" +
      (s.prefeitura ? '<div class="aviso" style="margin:8px 0 0">🏛️ <b>' + esc(s.prefeitura) + "</b>" + (s.protocolo ? " · OS/Protocolo <b>" + esc(s.protocolo) + "</b>" : "") +
        (s.tipo_publico ? "<br>" + esc(TIPO_PUBLICO[s.tipo_publico] || "") : "") + (s.secretaria ? " · " + esc(s.secretaria) : "") +
        (s.fiscal ? "<br>Fiscal: " + esc(s.fiscal) : "") +
        '<br><span class="peq">Tire fotos de <b>ANTES</b> e de <b>DEPOIS</b> e colha a assinatura do fiscal ao concluir.</span></div>' : "") +
      (s.prefeitura ? "" : etapaDe(s) === "orcamento" ? '<div class="aviso" style="margin:8px 0 0">📐 <b>ORÇAMENTO</b>: visita para orçar. Tire fotos do local e anote medidas e materiais. <b>Não execute</b> o serviço ainda.</div>' :
        '<div class="aviso" style="margin:8px 0 0;border-left-color:var(--bom)">🔧 <b>EXECUTAR O SERVIÇO</b>. Para concluir, tire as <b>fotos do serviço realizado</b>.</div>') +
      '<h3 style="margin-top:8px">' + esc(s.cliente) + "</h3>" + seloFerLoja(s.loja_id) +
      (s.referencia ? '<div class="peq">🔖 ' + esc(s.referencia) + "</div>" : "") +
      (s.endereco ? '<div class="peq">📍 ' + esc(s.endereco) + " " + btnMapa("🗺️ Mapa", s.endereco, s.cliente, "peq") + "</div>" : "") +
      (s.telefone ? '<div class="peq"><a href="tel:' + esc(A.soDigitos(s.telefone)) + '">📞 ' + esc(s.telefone) + "</a></div>" : "") +
      htmlEquipeServico(s) + htmlColeta(s) +
      (s.descricao ? '<p style="white-space:pre-wrap;margin:8px 0 0">' + esc(s.descricao) + "</p>" : "") +
      (s.observacoes && !/^Criado por .* pelo app$/.test(s.observacoes) ? '<p class="mudo peq" style="white-space:pre-wrap;margin:6px 0 0">Obs.: ' + esc(s.observacoes) + "</p>" : "") +
      '<div class="acoes">' + (cheg ? '<span class="selo bom" title="A chegada vale para todos os chamados desta loja">✔ Chegada ' + A.hora(cheg.criado_em) + "</span>" +
        '<button class="peq" data-ponto="saida" data-serv="' + s.id + '">🏁 Saída da loja</button>' :
        (sai ? '<span class="selo">🏁 Saiu ' + A.hora(sai.criado_em) + '</span><button class="peq" data-dest-onde="' + s.id + '">➡️ Para onde agora?</button>' : "") +
        '<button class="peq" data-ponto="chegada" data-serv="' + s.id + '">📍 ' + (sai ? "Cheguei de novo" : "Cheguei aqui") + (mesmaLoja(s).length > 1 ? " (" + mesmaLoja(s).length + " chamados)" : "") + "</button>") +
      (s.ajudante ? "" : '<button class="peq" data-ponto="servico" data-serv="' + s.id + '">📷 Foto</button>' +
      '<button class="peq" data-relatorio="' + s.id + '">📝 Relatório</button><button class="peq" data-comp="' + s.id + '">📤 Compartilhar</button>') + "</div></div>";
    return h;
  }

  // vários chamados da MESMA loja/cliente: um cartão só, com todos os chamados dentro (chegada e saída valem para todos)
  function cartaoLoja(gr) {
    if (gr.length === 1) return cartaoServico(gr[0]);
    var s0 = gr[0], cheg = chegadaNaLoja(s0), sai = saidaDaLoja(s0);
    var cats = {}; gr.forEach(function (x) { cats[x.categoria] = 1; });
    var h = '<div class="cartao" data-busca="' + esc(norm(gr.map(textoBusca).join(" \n "))) + '"><div class="linha">' + Object.keys(cats).map(function (c) { return A.seloCategoria(c); }).join("") +
      '<span class="selo">' + gr.length + " chamados</span></div><h3 style=\"margin-top:8px\">" + esc(s0.cliente) + "</h3>" + seloFerLoja(s0.loja_id) +
      (s0.endereco ? '<div class="peq">📍 ' + esc(s0.endereco) + " " + btnMapa("🗺️ Mapa", s0.endereco, s0.cliente, "peq") + "</div>" : "") +
      (s0.telefone ? '<div class="peq"><a href="tel:' + esc(A.soDigitos(s0.telefone)) + '">📞 ' + esc(s0.telefone) + "</a></div>" : "") +
      '<div class="acoes">' + (cheg ? '<span class="selo bom">✔ Chegada ' + A.hora(cheg.criado_em) + '</span><button class="peq" data-ponto="saida" data-serv="' + s0.id + '">🏁 Saída da loja</button>' :
        (sai ? '<span class="selo">🏁 Saiu ' + A.hora(sai.criado_em) + '</span><button class="peq" data-dest-onde="' + s0.id + '">➡️ Para onde agora?</button>' : "") +
        '<button class="peq" data-ponto="chegada" data-serv="' + s0.id + '">📍 ' + (sai ? "Cheguei de novo" : "Cheguei aqui") + " (vale para os " + gr.length + " chamados)</button>") + "</div>";
    var cont = {}; gr.forEach(function (x) { var n = numChamado(x); if (n) cont[n] = (cont[n] || 0) + 1; });
    var dups = Object.keys(cont).filter(function (n) { return cont[n] > 1; });
    if (dups.length) h += '<div class="aviso erro" style="margin-top:8px">⚠️ O chamado nº <b>' + dups.map(esc).join(", ") + "</b> aparece mais de uma vez nesta loja. Avise o responsável para apagar o repetido.</div>";
    gr.forEach(function (x, i) {
      var orc = !x.prefeitura && etapaDe(x) === "orcamento";
      h += '<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--borda,#e5e7eb)"><div class="linha"><b>Chamado ' + (i + 1) + " de " + gr.length + (numChamado(x) ? " · nº " + esc(numChamado(x)) : "") + "</b>" + A.seloStatus(x.status) + selaNumero(x) +
        (x.data_prevista ? '<span class="dir mudo peq">📅 ' + A.dataSimples(x.data_prevista) + "</span>" : "") + "</div>" +
        '<div class="peq" style="margin-top:4px">' + (orc ? "📐 <b>ORÇAMENTO</b>: só visita para orçar. Não execute." : "🔧 <b>EXECUTAR</b>. Para concluir, fotos do serviço realizado.") + "</div>" +
        (x.referencia ? '<div class="peq">🔖 ' + esc(x.referencia) + "</div>" : "") + htmlColeta(x) +
        htmlEquipeServico(x) +
        (x.descricao ? '<p style="white-space:pre-wrap;margin:6px 0 0">' + esc(x.descricao) + "</p>" : "") +
        (x.ajudante ? "" : '<div class="acoes"><button class="peq" data-ponto="servico" data-serv="' + x.id + '">📷 Foto</button><button class="peq" data-relatorio="' + x.id + '">📝 Relatório</button><button class="peq" data-comp="' + x.id + '">📤 Compartilhar</button></div>') + "</div>";
    });
    return h + "</div>";
  }
  function agrupar(lista) {
    var ordem = [], mapa = {};
    lista.forEach(function (x) { var k = chaveLoja(x); if (!mapa[k]) { mapa[k] = []; ordem.push(k); } mapa[k].push(x); });
    return ordem.map(function (k) { return mapa[k]; });
  }
  // nome do local guardado neste aparelho: o serviço concluído sai da lista, mas o registro do dia continua mostrando onde foi
  function nomesLocais() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem("age_nomes_servico") || "{}") || {}; } catch (e) { c = {}; }
    var mudou = false;
    (D.servicos || []).forEach(function (x) { if (x.cliente && c[x.id] !== x.cliente) { c[x.id] = x.cliente; mudou = true; } });
    if (mudou) {
      var ks = Object.keys(c); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete c[k]; });
      try { localStorage.setItem("age_nomes_servico", JSON.stringify(c)); } catch (e) { /* sem armazenamento */ }
    }
    return c;
  }
  function registrosHoje() {
    var nomes = nomesLocais();
    var h = '<div class="cab-secao" style="margin-top:18px"><h2>Registros de hoje</h2></div><div class="cartao">';
    if (!D.pontos_hoje.length) h += '<div class="vazio">Nada registrado hoje.</div>';
    D.pontos_hoje.slice().reverse().forEach(function (p) {
      var s = p.servico_id ? servicoPorId(p.servico_id) : null;
      h += '<div class="linha" style="padding:6px 0;border-bottom:1px solid var(--borda)"><b>' + A.hora(p.criado_em) + "</b> " +
        esc(A.TIPO_PONTO[p.tipo]) + (s || nomes[p.servico_id] ? ' <span class="mudo peq">· ' + esc(s ? s.cliente : nomes[p.servico_id]) + "</span>" : "") +
        (p.tem_gps ? "" : ' <span class="selo critico dir">sem GPS</span>') + "</div>";
    });
    h += '</div><p class="mudo mini" style="text-align:center">A hora do registro é a do servidor da AGE. As fotos vão direto para o responsável.</p></main>';
    return h;
  }

  function opcoesServico(selecionado, comVazio, comAjudante) {
    var h = comVazio ? '<option value="">Sem serviço específico</option>' : "";
    D.servicos.forEach(function (s) {
      if (s.ajudante && !comAjudante) return;   // ajudante não tira foto do serviço nem envia relatório
      h += '<option value="' + s.id + '"' + (s.id === selecionado ? " selected" : "") + ">" + esc(nomeServico(s)) + "</option>";
    });
    return h;
  }

  // ---------- Registro de ponto (chegada / foto do serviço / saída) ----------
  // 🔒 ordem do dia: o app NÃO deixa pular passo (carro → chegada → foto → relatório → saída → … → Fim do veículo).
  // Devolve o motivo do bloqueio (texto) ou "" se pode seguir. Os passos do carro valem só para quem dirige; os do ponto (chegada, foto, relatório, saída) valem para todos.
  // 🧪 Modo de teste (link com &teste=1): as travas da ordem do dia ficam liberadas, para repetir o fluxo sem relatório/saída. Funcionário comum não é afetado.
  function emTeste() { try { return !!(window.AGE_TESTCAMPO && window.AGE_TESTCAMPO.ativo && window.AGE_TESTCAMPO.ativo()); } catch (e) { return false; } }
  function bloqueioPasso(tipo, sv) {
    if (emTeste()) return "";
    var dirige = (D.veiculos || []).length > 0, km = D.km_hoje || [];
    var temIni = km.some(function (k) { return k.tipo === "inicio"; });
    var dentro = D.servicos.filter(function (x) { return chegadaNaLoja(x); })[0] || null;
    // carro: só para quem dirige (funcionário que não dirige não tem esse passo)
    if (tipo === "chegada" && dirige && !temIni) return "🔑 Primeiro registre a <b>Saída do veículo</b> (foto do painel, KM, combustível e luzes). Só depois a chegada.";
    // ponto: vale para todos
    if (tipo === "chegada" && dentro && sv && chaveLoja(dentro) !== chaveLoja(sv)) return "🏁 Você ainda está em <b>" + esc(dentro.cliente) + "</b>. Registre a <b>Saída</b> dessa loja antes de chegar em outra.";
    if (tipo === "servico" || tipo === "saida") {
      var nome = tipo === "servico" ? "a foto do serviço" : "a saída";
      if (sv && !chegadaNaLoja(sv)) return "📍 Primeiro registre a <b>chegada</b> em <b>" + esc(sv.cliente) + "</b>. Sem a chegada não dá para registrar " + nome + ".";
      if (!sv && !(D.pontos_hoje || []).some(function (p) { return p.tipo === "chegada"; })) return "📍 Primeiro registre a <b>chegada</b>. Sem a chegada não dá para registrar " + nome + ".";
    }
    if (tipo === "saida" && sv) {
      var rel = lerRel().ids;
      if (mesmaLoja(sv).some(function (x) { return !x.ajudante; }) && !mesmaLoja(sv).some(function (x) { return rel[x.id]; })) return "📝 Antes da saída, envie o <b>relatório</b> do serviço em <b>" + esc(sv.cliente) + "</b> (concluído, só orçamento ou que precisa voltar).";
    }
    return "";
  }
  function avisoBloqueio(msg) {
    var j = A.janela('<div class="aviso erro">' + msg + '</div><div class="acoes"><button class="prim grande" id="bq-ok">Entendi</button></div>', { titulo: "🔒 Siga a ordem do dia" });
    $("#bq-ok", j.el).onclick = function () { j.fechar(); };
  }
  // 🔒 Dentro de uma loja (chegada sem saída) o app não abre navegação (Maps, Waze, Apple Mapas, rota completa) para OUTRO lugar
  // até registrar relatório e saída. Vale para links e para "Vou para cá". O link do endereço da própria loja continua livre.
  function lojaAberta() { return D && D.servicos ? D.servicos.filter(function (x) { return chegadaNaLoja(x); })[0] || null : null; }
  function semAcentoMin(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  // ---------- 🗺️ mapa DENTRO do app (sem abrir Maps/Waze): janela com a rota da posição atual até o destino ----------
  function alvoDe(p) {
    if (!p || typeof p === "string") return p || "";
    var G = window.AGE_GEO, ok = typeof p.lat === "number" && typeof p.lng === "number";
    if (ok && (p.geo_precisao === "endereco" || p.geo_precisao === "gps" || p.geo_precisao === "manual" || !p.endereco)) return p.lat.toFixed(6) + "," + p.lng.toFixed(6);
    return G ? G.enderecoTexto(p) : (p.endereco || p.nome || "");
  }
  function btnMapa(rotulo, destinos, nome, cls) {
    var l = (Array.isArray(destinos) ? destinos : [destinos]).map(function (x) { return x && typeof x === "object" && x.lat != null && x.endereco === undefined && x.nome === undefined ? x.lat.toFixed(6) + "," + x.lng.toFixed(6) : alvoDe(x); }).filter(Boolean);
    if (!l.length) return "";
    return '<button class="' + (cls || "prim peq") + '" data-mapa="' + esc(JSON.stringify(l)) + '" data-mapa-nome="' + esc(nome || "") + '">' + rotulo + "</button>";
  }
  function urlMapa(pos, dest) {
    return "https://maps.google.com/maps?output=embed&hl=pt-BR&z=14" + (pos ? "&saddr=" + encodeURIComponent(pos.lat.toFixed(6) + "," + pos.lng.toFixed(6)) : "") + "&daddr=" + encodeURIComponent(dest.join(" to:"));
  }
  function abrirMapa(dest, nome) {
    var msg = bloqueioNavegacao(dest[dest.length - 1]);
    if (msg) { avisoBloqueio(msg); return; }
    var j = A.janela('<div id="mp-st" class="peq mudo" style="margin:0 0 6px">📡 Procurando sua localização para traçar a rota…</div>' +
      '<div id="mp-box" style="height:62vh;min-height:320px;border-radius:10px;overflow:hidden;background:#e5e7eb"></div>' +
      '<div class="peq mudo" style="margin-top:6px">📍 ' + dest.map(esc).join(" → ") + '</div>' +
      '<div class="peq mudo">O mapa mostra a rota e o tempo; não fala as curvas. Precisa de internet.</div>' +
      '<div class="acoes"><button class="grande" id="mp-fechar">Fechar o mapa</button></div>', { titulo: "🗺️ " + (nome || "Rota") });
    var box = $("#mp-box", j.el), st = $("#mp-st", j.el);
    posAgora().then(function (pos) {
      st.textContent = pos ? "✅ Rota da sua posição atual até o destino." : "⚠️ Sem a sua localização: mostrando só o destino. Ative o GPS e abra de novo.";
      box.innerHTML = '<iframe title="Mapa" style="border:0;width:100%;height:100%" referrerpolicy="no-referrer" allow="geolocation" src="' + esc(urlMapa(pos, dest)) + '"></iframe>';
    });
    $("#mp-fechar", j.el).onclick = function () { j.fechar(); };
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-mapa]") : null; if (!b) return;
    e.preventDefault(); var l; try { l = JSON.parse(b.getAttribute("data-mapa")); } catch (x) { return; }
    abrirMapa(l, b.getAttribute("data-mapa-nome"));
  });
  function bloqueioNavegacao(href) {
    if (emTeste()) return "";
    var dentro = lojaAberta(); if (!dentro) return "";
    if (href && dentro.endereco) {
      var h; try { h = semAcentoMin(decodeURIComponent(href)); } catch (e) { h = semAcentoMin(href); }
      var e0 = semAcentoMin(dentro.endereco); if (e0 && h.indexOf(e0) >= 0) return "";
    }
    return "🏁 Você está em <b>" + esc(dentro.cliente) + "</b>. Antes de seguir para outra loja ou lugar, envie o <b>relatório</b> (concluído, só orçamento ou que precisa voltar) e registre a <b>Saída</b>.";
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (!/^(https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|waze\.com|ul\.waze\.com|maps\.apple\.com)|geo:)/i.test(href)) return;
    var msg = bloqueioNavegacao(href);
    if (msg) { e.preventDefault(); e.stopPropagation(); avisoBloqueio(msg); }
  }, true);
  // ⛔ não liberado pelo responsável: não registra ponto nem KM (o modo de teste &teste=1 libera, como nas outras travas)
  function naoLiberado() {
    if (D && D.liberado === false && !emTeste()) { A.janela('<p>⛔ <b>Você ainda não está liberado para trabalhar.</b></p><p>O responsável precisa conferir seus documentos (exames médicos, cursos e certificados) e liberar o seu acesso. Fale com ele pelo WhatsApp.</p>', { titulo: "Aguardando liberação" }); return true; }
    return false;
  }
  function fluxoPonto(tipo, servicoId) {
    if (naoLiberado()) return;
    if (tipo === "servico" && servicoId && (servicoPorId(servicoId) || {}).ajudante) { avisoBloqueio("👷 Você é o <b>ajudante</b> neste serviço: registra só a <b>chegada</b> e a <b>saída</b>. A foto do serviço é do profissional."); return; }
    var nomeTipo = { chegada: "chegada", servico: "foto do serviço", saida: "saída" }[tipo];
    if (!servicoId && D.pontos_hoje.length) {
      // sugere o último serviço em que ele registrou algo hoje
      for (var i = D.pontos_hoje.length - 1; i >= 0; i--) {
        if (D.pontos_hoje[i].servico_id && servicoPorId(D.pontos_hoje[i].servico_id)) { servicoId = D.pontos_hoje[i].servico_id; break; }
      }
    }
    if (!servicoId && tipo === "chegada") { var dd = lerDestino(); if (dd && dd.tipo === "servico" && servicoPorId(dd.id)) servicoId = dd.id; }
    if (!servicoId && D.servicos.length === 1 && !(tipo === "servico" && D.servicos[0].ajudante)) servicoId = D.servicos[0].id;
    if (tipo === "servico" && !D.servicos.some(function (x) { return !x.ajudante; })) { avisoBloqueio("👷 Você é <b>ajudante</b>: registra só a <b>chegada</b> e a <b>saída</b>. Fotos do serviço e relatório são do profissional."); return; }
    var svIni = servicoId ? servicoPorId(servicoId) : null, jaNaLoja = tipo === "chegada" && svIni ? chegadaNaLoja(svIni) : null;
    if (jaNaLoja) { A.avisar("Você já está nesta loja desde as " + A.hora(jaNaLoja.criado_em) + ". Registre a Saída quando terminar aqui.", "erro"); return; }
    var bq0 = bloqueioPasso(tipo, svIni); if (bq0) { avisoBloqueio(bq0); return; }
    // 🚗 motorista: a chegada e a saída da loja são registradas pelo KM com a foto do painel (+ GPS); o app grava também o ponto, com a mesma foto
    if ((tipo === "chegada" || tipo === "saida") && (D.veiculos || []).length) { fluxoKm({ tipo: tipo === "chegada" ? "chegada" : "loja", servicoId: servicoId || null, ponto: tipo }); return; }
    var aberto = Date.now(), melhor = null, vigia = null, fotos = [], multi = tipo === "servico";

    var j = A.janela(
      (tipo === "saida" && !D.pontos_hoje.some(function (p) { return p.tipo === "chegada"; }) ?
        '<div class="aviso">Você não registrou a chegada hoje. Se esqueceu, avise o responsável.</div>' : "") +
      "<label for=\"fp-serv\">Serviço</label><select id=\"fp-serv\">" + opcoesServico(servicoId, true, tipo !== "servico") + "</select>" +
      '<button class="texto peq" id="fp-novo">➕ Não está na lista? Cadastrar o serviço</button>' +
      '<div id="fp-gps" class="aviso">📡 Procurando sua localização...</div>' +
      '<button class="texto peq" id="fp-gps-de-novo">↻ Tentar localização de novo</button>' +
      '<label for="fp-obs">Observação (opcional)</label><textarea id="fp-obs" rows="2" maxlength="1000" placeholder="Ex.: cliente pediu para voltar amanhã"></textarea>' +
      '<input type="file" accept="image/*" capture="environment" id="fp-arq" class="oculto">' +
      (multi ? '<input type="file" accept="image/*" multiple id="fp-gal" class="oculto">' : "") +
      '<div id="fp-prev" class="previa"></div><div id="fp-erro"></div>' +
      '<div class="acoes"><button class="prim grande" id="fp-foto">📷 Tirar foto agora</button>' +
      (multi ? '<button class="grande" id="fp-galbt" type="button">🖼️ Escolher da galeria (fotos de até 15 min)</button>' : "") +
      '<button class="bom grande oculto" id="fp-enviar">✔ Enviar ' + esc(nomeTipo) + "</button></div>",
      { titulo: "Registrar " + nomeTipo, fixa: true, aoFechar: pararGps });
    var el = j.el;

    function mostrarGps(estado, erro) {
      var c = $("#fp-gps", el);
      if (!c) return;
      if (estado === "ok") {
        c.className = "aviso ok";
        c.textContent = "📍 Localização encontrada (precisão de " + Math.round(melhor.coords.accuracy) + " m)";
      } else if (estado === "erro") {
        c.className = "aviso erro";
        c.textContent = erro && erro.code === 1 ?
          "⚠ A localização está bloqueada. Libere a localização para este site nas configurações do navegador e toque em “Tentar de novo”." :
          "⚠ Não achei o GPS. Ligue a localização do celular, vá para uma área aberta e toque em “Tentar de novo”.";
      } else if (estado === "sem") {
        c.className = "aviso erro";
        c.textContent = "⚠ Este celular não informa a localização.";
      } else {
        c.className = "aviso";
        c.textContent = "📡 Procurando sua localização...";
      }
    }
    function iniciarGps() {
      pararGps();
      if (!navigator.geolocation) { mostrarGps("sem"); return; }
      mostrarGps(melhor ? "ok" : "procurando");
      vigia = navigator.geolocation.watchPosition(function (p) {
        if (p.timestamp && p.timestamp < aberto - 5000) return;
        if (!melhor || p.coords.accuracy <= melhor.coords.accuracy) melhor = p;
        mostrarGps("ok");
      }, function (e) { if (!melhor) mostrarGps("erro", e); }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
    }
    function pararGps() { if (vigia !== null && navigator.geolocation) navigator.geolocation.clearWatch(vigia); vigia = null; }
    iniciarGps();
    $("#fp-gps-de-novo", el).onclick = iniciarGps;
    $("#fp-novo", el).onclick = function () {
      novoServico(function (id) {
        var sel = $("#fp-serv", el);
        if (sel) { sel.innerHTML = opcoesServico(id, true, tipo !== "servico"); sel.value = id; }
      });
    };

    var arq = $("#fp-arq", el);
    function desenharFotos() {
      var h = fotos.map(function (x, i) { return '<div style="position:relative;margin-bottom:8px"><img alt="Foto ' + (i + 1) + '" src="' + x.url + '">' + (multi ? '<button class="texto peq" data-fp-del="' + i + '" style="position:absolute;top:6px;right:6px;background:#fff;border-radius:8px">✖ Tirar esta</button>' : "") + "</div>"; }).join("");
      $("#fp-prev", el).innerHTML = (multi && fotos.length ? '<div class="aviso ok">📷 ' + fotos.length + " foto" + (fotos.length > 1 ? "s" : "") + " pronta" + (fotos.length > 1 ? "s" : "") + ". Toque em “Tirar mais uma foto” para incluir outras (até 10).</div>" : "") + h;
      Array.prototype.forEach.call(el.querySelectorAll("[data-fp-del]"), function (bt) {
        bt.onclick = function () {
          var x = fotos.splice(+bt.getAttribute("data-fp-del"), 1)[0]; if (x) URL.revokeObjectURL(x.url);
          desenharFotos();
          if (!fotos.length) { $("#fp-enviar", el).classList.add("oculto"); $("#fp-foto", el).innerHTML = "📷 Tirar foto agora"; }
        };
      });
    }
    $("#fp-foto", el).onclick = function () {
      if (multi && fotos.length >= 10) { A.avisar("Máximo de 10 fotos por envio. Envie estas e registre outras depois.", "erro"); return; }
      arq.value = ""; arq.click();
    };
    function adicionar(lista) {
      $("#fp-erro", el).innerHTML = "";
      var arqs = Array.prototype.slice.call(lista || []);
      if (!arqs.length) return;
      var bFoto = $("#fp-foto", el), velhas = 0, vagas = 10 - fotos.length;
      arqs = arqs.filter(function (f) { if (f.lastModified > 0 && Date.now() - f.lastModified > 15 * 60 * 1000) { velhas++; return false; } return true; });
      if (multi && arqs.length > vagas) { arqs = arqs.slice(0, Math.max(vagas, 0)); A.avisar("Máximo de 10 fotos por envio.", "erro"); }
      if (velhas) $("#fp-erro", el).innerHTML = '<div class="aviso erro">' + velhas + (velhas > 1 ? " fotos são antigas e não entraram" : " foto é antiga e não entrou") + ". Só vale foto tirada nos últimos 15 minutos (use “Tirar foto agora”).</div>";
      if (!arqs.length) return;
      if (!multi) arqs = arqs.slice(0, 1);
      A.ocupado(bFoto, true, "Preparando foto...");
      var seq = Promise.resolve();
      arqs.forEach(function (f) {
        seq = seq.then(function () {
          var quando = new Date(), pos = melhor, s = servicoPorId($("#fp-serv", el).value);
          var linhas = [
            "AGE ELÉTRICA E PINTURA · " + A.TIPO_PONTO[tipo].toUpperCase(),
            D.funcionario.nome + " · " + quando.toLocaleString("pt-BR"),
            pos ? "GPS " + pos.coords.latitude.toFixed(6) + ", " + pos.coords.longitude.toFixed(6) + " (±" + Math.round(pos.coords.accuracy) + " m)" : "SEM GPS",
            s ? (s.protocolo ? "OS " + s.protocolo + " · " : "") + s.cliente : ""
          ];
          return A.prepararFoto(f, linhas).then(function (blob) {
            var nova = { blob: blob, url: URL.createObjectURL(blob), pos: pos, quando: quando, caminho: null, enviada: false, registrada: false };
            if (multi) fotos.push(nova);
            else { fotos.forEach(function (x) { URL.revokeObjectURL(x.url); }); fotos = [nova]; }
          });
        });
      });
      seq.then(function () {
        desenharFotos();
        A.ocupado(bFoto, false);
        bFoto.innerHTML = multi ? "📷 Tirar mais uma foto agora" : "📷 Tirar outra";
        bFoto.className = "grande";
        $("#fp-enviar", el).classList.remove("oculto");
      }).catch(function (e) {
        A.ocupado(bFoto, false);
        $("#fp-erro", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>";
      });
    }
    arq.onchange = function () { adicionar(arq.files); };
    var gal = $("#fp-gal", el);
    if (gal) {
      $("#fp-galbt", el).onclick = function () {
        if (fotos.length >= 10) { A.avisar("Máximo de 10 fotos por envio. Envie estas e registre outras depois.", "erro"); return; }
        gal.value = ""; gal.click();
      };
      gal.onchange = function () { adicionar(gal.files); };
    }

    $("#fp-enviar", el).onclick = function () {
      if (!fotos.length) return;
      var svc = servicoPorId($("#fp-serv", el).value), jaDentro = tipo === "chegada" && svc ? chegadaNaLoja(svc) : null;
      var bq1 = bloqueioPasso(tipo, svc); if (bq1) { $("#fp-erro", el).innerHTML = '<div class="aviso erro">' + bq1 + "</div>"; return; }
      if (jaDentro) { $("#fp-erro", el).innerHTML = '<div class="aviso erro">Você já registrou a chegada nesta loja às ' + A.hora(jaDentro.criado_em) + ". Não precisa de outra foto de chegada: registre a <b>Saída</b> quando terminar aqui.</div>"; return; }
      if (fotos.some(function (x) { return !x.pos; }) && !A.confirmar("Sem localização GPS. Enviar mesmo assim? O responsável verá o aviso “sem GPS”.")) return;
      var b = this;
      A.ocupado(b, true, "Enviando...");
      var seq = Promise.resolve(), ultimo = { data: { criado_em: new Date().toISOString() } };
      fotos.forEach(function (foto, i) {
        seq = seq.then(function () {
          if (foto.registrada) return;
          if (!foto.caminho) foto.caminho = TOKEN + "/" + A.isoLocal(foto.quando) + "/" + A.uuid() + ".jpg";
          return enviarFoto(foto).then(function () {
            return sb.rpc("registrar_ponto", {
              p_token: TOKEN, p_tipo: tipo, p_foto: foto.caminho,
              p_servico_id: $("#fp-serv", el).value || null,
              p_lat: foto.pos ? foto.pos.coords.latitude : null,
              p_lng: foto.pos ? foto.pos.coords.longitude : null,
              p_precisao: foto.pos ? foto.pos.coords.accuracy : null,
              p_capturado_em: foto.quando.toISOString(),
              p_observacao: i === 0 ? ($("#fp-obs", el).value || null) : null
            });
          }).then(function (r) { if (r.error) throw r.error; foto.registrada = true; ultimo = r; return r; });
        });
      });
      seq.then(function () { return ultimo; })
      .then(function (r) {
        j.fechar();
        var sv = servicoPorId($("#fp-serv", el).value), n = tipo === "chegada" && sv ? mesmaLoja(sv).length : 0;
        A.avisar(A.TIPO_PONTO[tipo] + (fotos.length > 1 ? " · " + fotos.length + " fotos" : "") + " registrada às " + A.hora(r.data.criado_em) + (n > 1 ? " · vale para os " + n + " chamados desta loja" : ""), "ok");
        carregar().then(function () {
          if (tipo === "saida") depoisDaSaida(sv);
        });
      }).catch(function (e) {
        A.ocupado(b, false);
        b.innerHTML = "↻ Tentar enviar de novo" + (fotos.some(function (x) { return x.registrada; }) ? " (as já enviadas não repetem)" : "");
        $("#fp-erro", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>";
      });
    };
  }

  // ---------- Veículo: placa e KM do painel (início e fim do uso) ----------
  function veiculoPorId(id) { return (D.veiculos || []).filter(function (v) { return v.id === id; })[0] || null; }
  function ultimoKmHoje(vid) {
    var l = (D.km_hoje || []).filter(function (k) { return !vid || k.veiculo_id === vid; });
    return l[l.length - 1] || null;
  }
  // 📍 KM + foto do painel na chegada à loja (servicos/km-chegada.sql): pendente se há chegada hoje, o motorista dirige e ainda não registrou o KM da chegada depois dela
  function kmChegadaPendente() {
    if (!(D.veiculos || []).length) return null;
    var dentro = D.servicos.filter(function (x) { return chegadaNaLoja(x); })[0]; if (!dentro) return null;
    var ch = chegadaNaLoja(dentro), t = new Date(ch.criado_em).getTime() - 120000;
    var tem = (D.km_hoje || []).some(function (k) { return k.tipo === "chegada" && new Date(k.criado_em).getTime() >= t; });
    return tem ? null : dentro;
  }
  // carro em uso (saída, chegada ou saída da loja já registrada, sem Fim): o KM é pedido pela Chegada, pela Saída e pelo Fim; o botão avulso some para não duplicar
  function carroEmUso() { var u = ultimoKmHoje(null); return !!u && (u.tipo === "inicio" || u.tipo === "loja" || u.tipo === "chegada"); }
  function textoKmHoje() {
    var u = ultimoKmHoje(null), v = u ? veiculoPorId(u.veiculo_id) : null, p = v ? v.placa : "";
    if (!u) return "Veículo: registrar KM";
    if (u.tipo === "inicio" || u.tipo === "loja" || u.tipo === "chegada") return p + " em uso · registrar KM";
    var l = (D.km_hoje || []).filter(function (k) { return k.veiculo_id === u.veiculo_id; }), ini = null;
    for (var i = l.length - 2; i >= 0; i--) if (l[i].tipo === "inicio") { ini = l[i]; break; }
    return p + " devolvido" + (ini ? " · " + A.numero(u.km - ini.km, 0) + " km hoje" : "");
  }
  // depois da saída de uma loja: motorista registra KM + combustível; depois mostra para onde ir
  function depoisDaSaida(sv) {
    var prox = function () { proximosDestinos(sv); };
    if ((D.veiculos || []).length) fluxoKm({ tipo: "loja", servicoId: sv ? sv.id : null, depois: prox }); else prox();
  }
  // ---------- ➡️ destino escolhido (só guia no celular; quem registra de verdade é Chegada / Saída / KM) ----------
  function baseEndereco() { var b = (A.CFG && A.CFG.BASE) || {}; return b.endereco || ""; }
  function lerDestino() {
    try { var d = JSON.parse(localStorage.getItem("age_destino") || "null"); return d && d.dia === A.isoLocal(new Date()) ? d : null; } catch (e) { return null; }
  }
  function guardarDestino(d) { if (d) { var bqn = bloqueioNavegacao(""); if (bqn) { avisoBloqueio(bqn); return; } } try { if (d) localStorage.setItem("age_destino", JSON.stringify(Object.assign({ dia: A.isoLocal(new Date()) }, d))); else localStorage.removeItem("age_destino"); } catch (e) { /* sem armazenamento */ } }
  function linksDe(end, nome) { return btnMapa("🗺️ Ver rota no mapa", end, nome || "Rota", "prim peq"); }
  function numChamado(s) { var m = String(s.descricao || "").match(/chamado\s*n[º°o]?\s*(\d+)/i); return m ? m[1] : ""; }
  // ---------- 📋 pendências de fechamento (relatório, conclusão, saída esquecida, Fim do veículo) — avisos dentro do app ----------
  function lerRel() {
    var loc = lerRelLocal(), srv = D && D.rel_hoje;
    if (!srv) return loc;
    var ids = {};
    srv.forEach(function (x) { var o = ids[x.servico_id] || {}; ids[x.servico_id] = { em: new Date(x.criado_em).getTime(), concl: !!(o.concl || x.concluido), orc: !!(o.orc || x.orcamento), volta: !!(o.volta || x.volta) }; });
    Object.keys(loc.ids).forEach(function (k) { if (!ids[k]) ids[k] = loc.ids[k]; });
    return { dia: loc.dia, ids: ids };
  }
  function lerRelLocal() { try { var d = JSON.parse(localStorage.getItem("age_rel_hoje") || "null"); return d && d.dia === A.isoLocal(new Date()) ? d : { dia: A.isoLocal(new Date()), ids: {} }; } catch (e) { return { dia: A.isoLocal(new Date()), ids: {} }; } }
  function guardarRel(sid, o) { try { var d = lerRelLocal(); d.ids[sid] = Object.assign({ em: Date.now() }, o); localStorage.setItem("age_rel_hoje", JSON.stringify(d)); } catch (e) { /* sem armazenamento */ } }
  function pendenciasFechamento() {
    var l = [], rel = lerRel().ids, vistos = {};
    D.servicos.forEach(function (s) {
      var k = chaveLoja(s); if (vistos[k]) return; vistos[k] = 1;
      var cheg = chegadaNaLoja(s), sai = saidaDaLoja(s), r = rel[s.id], soAj = !mesmaLoja(s).some(function (x) { return !x.ajudante; });
      if (cheg && Date.now() - new Date(cheg.criado_em).getTime() > 4 * 3600e3) l.push({ t: "🏁 Esqueceu a saída de <b>" + esc(s.cliente) + "</b>? A chegada foi às " + A.hora(cheg.criado_em) + ".", b: "Registrar saída", a: "saida", id: s.id });
      if (soAj) return;   // ajudante não envia relatório
      if ((sai || r) && !r) l.push({ t: "📝 Falta o <b>relatório</b> de <b>" + esc(s.cliente) + "</b> (você já saiu de lá).", b: "Enviar relatório", a: "rel", id: s.id });
      else if (r && !r.concl && !r.orc && !r.volta) l.push({ t: "⚠️ <b>" + esc(s.cliente) + "</b>: relatório enviado, mas o serviço <b>continua em andamento</b>. Conclua, ou informe que precisa voltar.", b: "✅ Concluir", a: "concl", id: s.id });
    });
    var pc = kmChegadaPendente(); if (pc) l.push({ t: "📍 Falta o <b>KM e a foto do painel</b> da chegada em <b>" + esc(pc.cliente) + "</b>.", b: "Registrar KM da chegada", a: "kmcheg", id: pc.id });
    var u = ultimoKmHoje(null), temIni = (D.km_hoje || []).some(function (k) { return k.tipo === "inicio"; }), temFim = (D.km_hoje || []).some(function (k) { return k.tipo === "fim"; });
    var dentro = D.servicos.some(function (s) { return chegadaNaLoja(s); }), teveSaida = (D.pontos_hoje || []).some(function (p) { return p.tipo === "saida"; });
    if ((D.veiculos || []).length && temIni && !temFim && teveSaida && !dentro && !(u && u.tipo === "fim")) l.push({ t: "🅿️ O carro está em uso: ao terminar, registre o <b>Fim do veículo</b> (KM e combustível).", b: "Registrar Fim", a: "fim" });
    return l;
  }
  // ---------- 🧭 passo a passo do dia: sempre mostra o PRÓXIMO passo, na ordem (carro → rota → chegada → foto → relatório → saída → … → volta à empresa) ----------
  var PASSOS = ["🔑 Saída do veículo (foto do painel: KM e combustível)", "➡️ Escolher o destino e a rota", "📍 Chegada no local (KM e foto do painel)", "📷 Foto do serviço", "📝 Relatório", "🏁 Saída do local (foto, KM e combustível)", "🅿️ Voltar à empresa e fechar o veículo"];
  function passoAtual() {
    var dirige = (D.veiculos || []).length > 0, km = D.km_hoje || [];
    var temIni = km.some(function (k) { return k.tipo === "inicio"; }), temFim = km.some(function (k) { return k.tipo === "fim"; });
    var dest = lerDestino(), rel = lerRel().ids;
    var dentro = D.servicos.filter(function (x) { return chegadaNaLoja(x); })[0] || null;
    if (dirige && temFim) return { n: 8, fim: true };
    if (dirige && !temIni) return { n: 0 };
    if (dentro) {
      var ids = mesmaLoja(dentro).map(function (x) { return x.id; });
      var temFoto = (D.pontos_hoje || []).some(function (p) { return p.tipo === "servico" && ids.indexOf(p.servico_id) >= 0 && new Date(p.criado_em) >= new Date(chegadaNaLoja(dentro).criado_em); });
      var soAj = !mesmaLoja(dentro).some(function (x) { return !x.ajudante; });
      var temRel = soAj || ids.some(function (i) { return rel[i]; });
      if (dirige && kmChegadaPendente()) return { n: 2, s: dentro, kmcheg: true };
      if (!temFoto && !soAj) return { n: 3, s: dentro };
      if (!temRel) return { n: 4, s: dentro };
      return { n: 5, s: dentro };
    }
    if (dest && dest.tipo === "base") return dirige ? { n: 6 } : { n: 8, fim: true };
    if (dest && dest.tipo === "servico" && servicoPorId(dest.id)) return { n: 2, s: servicoPorId(dest.id) };
    return { n: 1 };
  }
  // ---------- 🚚 coleta de material enviada pelo dono (servicos/coleta-motorista.sql) ----------
  var COL_IT = { pendente: "⏳", ok: "✅", parcial: "🟡", faltou: "❌" };
  function colTexto(i) { return (i.qtd ? String(i.qtd).replace(".", ",") + " " : "") + (i.un && i.un !== "un" ? i.un + " " : "") + i.descricao; }
  function htmlColetas() {
    var cs = D.coletas || []; if (!cs.length) return "";
    return cs.map(function (c) {
      var its = c.itens || [], feitos = its.filter(function (i) { return i.status !== "pendente"; }).length, enc = c.status === "concluida";
      return '<div class="cartao" style="border-left:4px solid ' + (enc ? "#15803d" : "#d97706") + '"><b>🚚 ' + (enc ? "Coleta concluída" : "COLETA DE MATERIAL") + ' — ' + esc(c.local) + '</b>' +
        '<div class="peq">' + esc((c.chamados || []).map(function (x) { return x.numero + (x.loja ? " (" + x.loja + ")" : ""); }).join(" · ")) + (c.requisicao ? " · requisição " + esc(c.requisicao) : "") + '</div>' +
        '<div class="peq">' + (enc ? "✔ Concluída às " + esc(A.hora(c.concluido_em)) + " · " : "") + feitos + " de " + its.length + " itens conferidos" + ((c.fotos || []).length ? " · 📷 " + c.fotos.length : "") + '</div>' +
        (c.obs_dono && !enc ? '<div class="peq mudo">💬 ' + esc(c.obs_dono) + "</div>" : "") +
        '<div class="acoes">' + (!enc && (c.local_end || c.local) ? btnMapa("🗺️ Ver rota no mapa", c.local_end || c.local, c.local, "prim peq") : "") + '<button class="' + (enc ? "peq" : "bom grande") + '" data-coleta="' + esc(c.id) + '">' + (enc ? "👁 Ver" : "📋 Abrir a coleta e conferir o material") + "</button></div></div>";
    }).join("");
  }
  function fluxoColeta(id) {
    var c = (D.coletas || []).filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var enc = c.status === "concluida", its = JSON.parse(JSON.stringify(c.itens || [])), novas = [], obs = c.obs_motorista || "";
    var j = A.janela('<div id="co-box"></div>', { titulo: "🚚 Coleta de material", fixa: true });
    var el = j.el;
    function erro(m) { var e = $("#co-erro", el); if (e) e.innerHTML = m ? '<div class="aviso erro">' + esc(m) + "</div>" : ""; }
    function desenhar() {
      var feitos = its.filter(function (i) { return i.status !== "pendente"; }).length;
      $("#co-box", el).innerHTML =
        '<div class="peq"><b>📍 ' + esc(c.local) + "</b>" + (c.local_end ? "<br>" + esc(c.local_end) : "") + "</div>" +
        '<div class="peq">Chamados: ' + esc((c.chamados || []).map(function (x) { return x.numero + (x.loja ? " (" + x.loja + ")" : ""); }).join(" · ")) + (c.requisicao ? " · requisição " + esc(c.requisicao) : "") + (c.os ? " · O.S. " + esc(c.os) : "") + "</div>" +
        (c.obs_dono ? '<div class="aviso peq">💬 ' + esc(c.obs_dono) + "</div>" : "") +
        '<p class="peq mudo">' + (enc ? "Coleta já concluída." : "Confira cada material no centro de distribuição. Marque <b>Peguei</b>, <b>Parte</b> ou <b>Faltou</b>, e tire as fotos do material.") + " (" + feitos + " de " + its.length + ")</p>" +
        its.map(function (i, n) {
          var dis = enc ? " disabled" : "";
          return '<div class="cartao" style="padding:8px"><div><b>' + COL_IT[i.status] + " " + esc(colTexto(i)) + "</b>" + (i.em ? ' <span class="peq mudo">' + esc(A.hora(i.em)) + "</span>" : "") + "</div>" +
            '<div class="acoes" style="margin:4px 0"><button class="peq ' + (i.status === "ok" ? "bom" : "") + '" data-co-st="ok:' + n + '"' + dis + '>✅ Peguei</button><button class="peq ' + (i.status === "parcial" ? "bom" : "") + '" data-co-st="parcial:' + n + '"' + dis + '>🟡 Parte</button><button class="peq ' + (i.status === "faltou" ? "perigo" : "") + '" data-co-st="faltou:' + n + '"' + dis + ">❌ Faltou</button></div>" +
            (i.status === "parcial" ? '<label class="peq">Quanto pegou? <input data-co-q="' + n + '" inputmode="decimal" style="width:90px" value="' + esc(i.qtd_pegou || "") + '"' + dis + "></label>" : "") +
            '<input data-co-o="' + n + '" maxlength="300" placeholder="Observação (opcional)" value="' + esc(i.obs || "") + '"' + dis + "></div>";
        }).join("") +
        '<div class="peq"><b>📷 Fotos do material</b> (' + ((c.fotos || []).length + novas.length) + ")</div>" +
        '<div id="co-prev" class="previa">' + novas.map(function (f, n) { return '<div style="position:relative;display:inline-block"><img alt="Foto ' + (n + 1) + '" src="' + f.url + '"><button type="button" class="peq perigo" data-co-fx="' + n + '" style="position:absolute;top:2px;right:2px">✕</button></div>'; }).join("") + "</div>" +
        (enc ? "" : '<input type="file" accept="image/*" capture="environment" id="co-arq" class="oculto"><button class="prim grande" id="co-foto">📷 Tirar foto do material' + (novas.length ? " (mais uma)" : "") + "</button>" +
          '<label for="co-obs" class="peq">Recado para o responsável</label><input id="co-obs" maxlength="1000" value="' + esc(obs) + '">') +
        '<div id="co-erro"></div>' + (enc ? '<div class="acoes"><button id="co-x">Fechar</button></div>' : '<div class="acoes"><button class="grande" id="co-salvar">💾 Salvar e continuar depois</button><button class="bom grande" id="co-fim">✔ Concluir a coleta</button></div>');
      ligar();
    }
    function ligar() {
      $$("[data-co-st]", el).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.coSt.split(":"), i = its[+p[1]]; lerCampos(); erro("");
          i.status = p[0]; if (p[0] === "faltou") i.qtd_pegou = "0"; else if (p[0] === "ok") i.qtd_pegou = String(i.qtd || ""); else i.qtd_pegou = "";
          i.em = new Date().toISOString(); desenhar();
        };
      });
      $$("[data-co-fx]", el).forEach(function (b) { b.onclick = function () { var f = novas.splice(+b.dataset.coFx, 1)[0]; if (f && f.url) URL.revokeObjectURL(f.url); lerCampos(); desenhar(); }; });
      if ($("#co-x", el)) $("#co-x", el).onclick = function () { j.fechar(); };
      if ($("#co-foto", el)) {
        var arq = $("#co-arq", el);
        $("#co-foto", el).onclick = function () { if ((c.fotos || []).length + novas.length >= 30) { erro("No máximo 30 fotos."); return; } arq.value = ""; arq.click(); };
        arq.onchange = function () {
          var f = arq.files && arq.files[0]; if (!f) return; lerCampos(); erro("");
          var quando = new Date(), b = $("#co-foto", el), linhas = ["AGE · COLETA DE MATERIAL · " + c.local, (D.funcionario ? D.funcionario.nome : ""), quando.toLocaleString("pt-BR"), (c.requisicao ? "Requisição " + c.requisicao : "")];
          A.ocupado(b, true, "Preparando foto...");
          A.prepararFoto(f, linhas).then(function (blob) {
            novas.push({ blob: blob, url: URL.createObjectURL(blob), caminho: TOKEN + "/" + A.isoLocal(quando) + "/coleta-" + A.uuid() + ".jpg", enviada: false }); desenhar();
          }).catch(function (e) { A.ocupado(b, false); erro(A.msgErro(e)); });
        };
      }
      if ($("#co-salvar", el)) $("#co-salvar", el).onclick = function () { enviar(false, this); };
      if ($("#co-fim", el)) $("#co-fim", el).onclick = function () { enviar(true, this); };
    }
    function lerCampos() {
      $$("[data-co-q]", el).forEach(function (x) { its[+x.dataset.coQ].qtd_pegou = x.value.trim().replace(",", "."); });
      $$("[data-co-o]", el).forEach(function (x) { its[+x.dataset.coO].obs = x.value.trim(); });
      if ($("#co-obs", el)) obs = $("#co-obs", el).value.trim();
    }
    function enviar(concluir, b) {
      lerCampos(); erro("");
      var pend = its.filter(function (i) { return i.status === "pendente"; }), parcSem = its.filter(function (i) { return i.status === "parcial" && !(parseFloat(i.qtd_pegou) > 0); });
      var algum = its.some(function (i) { return i.status === "ok" || i.status === "parcial"; }), fotos = (c.fotos || []).length + novas.length;
      if (concluir) {
        if (pend.length) { erro("Falta marcar " + pend.length + " item(ns): peguei, parte ou faltou."); return; }
        if (parcSem.length) { erro("Informe quanto pegou nos itens marcados como parte."); return; }
        if (algum && !fotos) { erro("Tire pelo menos uma foto do material que você pegou."); return; }
        var falt = its.filter(function (i) { return i.status === "faltou" || i.status === "parcial"; }).length;
        if (!A.confirmar(falt ? "Concluir a coleta com " + falt + " item(ns) faltando ou parcial? O responsável será avisado do que faltou." : "Concluir a coleta? Todos os materiais foram pegos.")) return;
      }
      A.ocupado(b, true, "Enviando...");
      novas.reduce(function (p, f) { return p.then(function () { return enviarFoto(f); }); }, Promise.resolve()).then(function () {
        return sb.rpc("func_coleta_salvar", { p_token: TOKEN, p_id: c.id, p_itens: its.map(function (i) { return { id: i.id, status: i.status, qtd_pegou: i.qtd_pegou || "", obs: i.obs || "" }; }),
          p_fotos: novas.map(function (f) { return f.caminho; }), p_obs: obs, p_concluir: !!concluir });
      }).then(function (r) {
        if (r.error) throw r.error;
        j.fechar(); A.avisar(concluir ? "✔ Coleta concluída e enviada ao responsável (" + A.hora(r.data.em) + ")." : "💾 Salvo. Você pode continuar depois.", "ok");
        return carregar();
      }).catch(function (e) {
        A.ocupado(b, false); var m = A.msgErro(e);
        erro(/func_coleta_salvar|schema cache|could not find/i.test(m) ? "A coleta ainda não foi liberada no sistema. Avise o responsável." : m);
      });
    }
    desenhar();
  }

  function htmlPassos() {
    var p = passoAtual(), dirige = (D.veiculos || []).length > 0;
    if (p.fim) return '<div class="aviso" style="border-left-color:var(--bom)">✅ <b>Dia encerrado</b>: veículo fechado. Bom descanso!</div>';
    var lista = PASSOS.map(function (t, i) {
      if (!dirige && (i === 0 || i === 6)) return "";
      var feito = i < p.n, atual = i === p.n;
      return '<div style="padding:3px 0;' + (atual ? "font-weight:800" : feito ? "opacity:.55" : "opacity:.8") + '">' + (feito ? "✔ " : atual ? "👉 " : "○ ") + (i + 1) + ". " + esc(t) + "</div>";
    }).join("");
    var txt = [
      ["Antes de sair, tire a foto do painel do carro (KM) e informe o combustível.", "📷 Foto do painel e KM", "ini"],
      ["Escolha para onde vai. O app mostra o endereço, o chamado e a rota.", "➡️ Escolher o destino", "dest"],
      ["Siga a rota. Ao chegar, registre a chegada: KM, combustível e foto do painel (vale como chegada, com o GPS).", "📍 Cheguei: registrar chegada", "cheg"],
      ["Tire a foto do serviço (antes e/ou depois).", "📷 Foto do serviço", "foto"],
      ["Envie o relatório: concluído, só orçamento, ou que precisa voltar.", "📝 Enviar relatório", "rel"],
      ["Terminou aqui? Registre a saída: KM, combustível e foto do painel. Depois escolha o próximo destino.", "🏁 Registrar saída", "saida"],
      ["Siga para a empresa. Ao chegar, registre o Fim do veículo (foto do painel, KM e combustível).", "🅿️ Cheguei: fechar o veículo", "fim"]
    ];
    // índice do passo ativo para o texto: 0..6 (passo 2/destino com serviço escolhido = chegada)
    var k = p.n === 2 ? 2 : p.n, t = txt[k];
    if (p.kmcheg) t = ["Chegou. Tire agora a foto do painel do carro (KM da chegada) e informe o combustível.", "📷 KM da chegada", "kmcheg"];
    return '<div class="cartao" style="border-left:4px solid var(--prim,#2563eb)"><b>🧭 Passo a passo do dia</b><div class="peq" style="margin:6px 0">' + lista + "</div>" +
      '<div style="margin:6px 0">' + esc(t[0]) + (p.s ? " <b>" + esc(p.s.cliente) + "</b>" : "") + '</div><div class="acoes"><button class="prim grande" data-passo="' + t[2] + '"' + (p.s ? ' data-passo-s="' + esc(p.s.id) + '"' : "") + ">" + esc(t[1]) + "</button></div></div>";
  }
  function htmlPendencias() {
    var l = pendenciasFechamento(); if (!l.length) return "";
    return '<div class="aviso" style="border-left-color:var(--atencao,#d97706)"><b>📋 Pendências para fechar</b>' + l.map(function (x, i) {
      return '<div style="margin-top:6px">' + x.t + '<div class="acoes" style="margin-top:4px"><button class="peq prim" data-pend="' + i + '">' + esc(x.b) + "</button></div></div>";
    }).join("") + "</div>";
  }
  function htmlDestino() {
    var d = lerDestino(); if (!d) return "";
    if (d.tipo === "base") {
      var u = ultimoKmHoje(null);
      if (u && u.tipo === "fim") { guardarDestino(null); return ""; }   // já devolveu o carro
      return '<div class="cartao" style="border-left:4px solid var(--prim,#2563eb)"><b>🏢 Voltando para a empresa</b><div class="peq">📍 ' + esc(baseEndereco()) + '</div><div class="acoes">' + linksDe(baseEndereco(), "Base AGE") +
        ((D.veiculos || []).length && (emTeste() || (D.km_hoje || []).some(function (k) { return k.tipo === "inicio"; })) ? '<button class="bom peq" data-dest-fim="1">🅿️ Cheguei: registrar o Fim do veículo</button>' : "") + '<button class="peq" data-dest-limpar="1">✖ Cancelar</button></div></div>';
    }
    var s = servicoPorId(d.id); if (!s) { guardarDestino(null); return ""; }
    if (chegadaNaLoja(s)) { guardarDestino(null); return ""; }   // já chegou lá
    var ch = numChamado(s);
    return '<div class="cartao" style="border-left:4px solid var(--prim,#2563eb)"><b>➡️ Indo para: ' + esc(s.cliente) + "</b>" + (ch ? ' <span class="selo">Chamado ' + esc(ch) + "</span>" : "") +
      (s.endereco ? '<div class="peq">📍 ' + esc(s.endereco) + "</div>" : "") + (s.descricao ? '<div class="peq mudo" style="white-space:pre-wrap">' + esc(String(s.descricao).slice(0, 240)) + "</div>" : "") +
      '<div class="acoes">' + (s.endereco ? linksDe(s.endereco, s.cliente) : "") + '<button class="bom peq" data-dest-cheguei="' + esc(s.id) + '">📍 Cheguei aqui</button><button class="peq" data-dest-limpar="1">✖ Cancelar</button></div></div>';
  }
  function proximosDestinos(sv) {
    var vistos = {}, lista = [];
    D.servicos.forEach(function (x) {
      var k = chaveLoja(x); if (vistos[k]) return; vistos[k] = 1;
      if (sv && k === chaveLoja(sv)) return;
      if (eventosLoja(x).length) return;   // já esteve lá hoje
      lista.push(x);
    });
    // a ordem da rota do dia vem primeiro
    var ordemRota = {}, n = 0;
    (D.rotas || []).forEach(function (r) { (r.paradas || []).forEach(function (p) { if (p.loja_id && ordemRota[p.loja_id] == null) ordemRota[p.loja_id] = n++; }); });
    lista.sort(function (a, b) { var ra = a.loja_id != null && ordemRota[a.loja_id] != null ? ordemRota[a.loja_id] : 1e6, rb = b.loja_id != null && ordemRota[b.loja_id] != null ? ordemRota[b.loja_id] : 1e6; return ra - rb; });
    var h = '<p style="margin-top:0"><b>Para onde agora?</b> Escolha o próximo destino. O app só guia; Chegada, Saída e KM continuam sendo registrados como sempre.</p>';
    // ▶️ continuar a rota do dia: a próxima parada da rota do dono (entre as lojas com serviço aberto e sem visita hoje)
    var proxRota = lista.filter(function (x) { return x.loja_id != null && ordemRota[x.loja_id] != null; })[0];
    if (proxRota) {
      var chR = numChamado(proxRota);
      h += '<div class="cartao" style="margin:6px 0;border-left:4px solid var(--bom,#15803d)"><b>▶️ Continuar a rota do dia</b><div>Próxima parada: <b>' + esc(proxRota.cliente) + "</b>" + (chR ? ' <span class="selo">Chamado ' + esc(chR) + "</span>" : "") + "</div>" +
        (proxRota.endereco ? '<div class="peq">📍 ' + esc(proxRota.endereco) + "</div>" : "") +
        '<div class="acoes"><button class="bom peq" data-pd-vou="' + esc(proxRota.id) + '">▶️ Continuar a rota: ir para cá</button></div></div>';
    }
    h += lista.length ? lista.map(function (x) {
      var ch = numChamado(x), na = x.loja_id != null && ordemRota[x.loja_id] != null;
      return '<div class="cartao" style="margin:6px 0"><b>' + esc(x.cliente) + "</b> <span class=\"selo\" data-pd-dist=\"" + esc(x.id) + "\" hidden></span>" + (ch ? ' <span class="selo">Chamado ' + esc(ch) + "</span>" : "") + (na ? ' <span class="selo bom">na rota de hoje</span>' : "") +
        (x.endereco ? '<div class="peq">📍 ' + esc(x.endereco) + "</div>" : "") + (x.descricao ? '<div class="peq mudo" style="white-space:pre-wrap">' + esc(String(x.descricao).slice(0, 200)) + "</div>" : "") +
        '<div class="acoes"><button class="prim peq" data-pd-vou="' + esc(x.id) + '">➡️ Vou para cá</button>' + (x.endereco ? linksDe(x.endereco, x.cliente) : "") + "</div></div>";
    }).join("") : '<p>Não há outro serviço aberto sem visita hoje.</p>';
    h += '<div id="pd-rota"></div><div id="pd-perto"></div>';
    h += '<div class="cartao" style="margin:10px 0;border-left:4px solid var(--prim,#2563eb)"><b>🏢 Voltar para a empresa</b>' + (baseEndereco() ? '<div class="peq">📍 ' + esc(baseEndereco()) + "</div>" : "") +
      '<div class="acoes"><button class="prim peq" data-pd-base="1">➡️ Vou para a empresa</button>' + (baseEndereco() ? linksDe(baseEndereco(), "Base AGE") : "") + "</div>" +
      ((D.veiculos || []).length ? '<div class="peq mudo">Ao chegar, registre o <b>Fim</b> do veículo (KM e combustível).</div>' : "") + "</div>";
    var j = A.janela(h + '<div class="acoes"><button id="pd-ok">Fechar</button></div>', { titulo: "🏁 Saída registrada" });
    $("#pd-ok", j.el).onclick = function () { j.fechar(); };
    $$("[data-pd-vou]", j.el).forEach(function (b) { b.onclick = function () { guardarDestino({ tipo: "servico", id: b.dataset.pdVou }); j.fechar(); desenhar(); window.scrollTo(0, 0); }; });
    $$("[data-pd-base]", j.el).forEach(function (b) { b.onclick = function () { guardarDestino({ tipo: "base" }); j.fechar(); desenhar(); window.scrollTo(0, 0); }; });
    orcamentosPerto(j, sv);
  }
  // ---------- 📐 orçamentos por perto (opcional; servicos/orcamentos-perto.sql): pelo GPS, orçamentos SEM funcionário até 10 km; ele escolhe fazer ou não ----------
  var RAIO_ORC_KM = 10;
  function distKm(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // posição da base: config.js (BASE.lat/lng) ou o GPS da última Saída/Fim do veículo neste aparelho
  function guardarBasePos(lat, lng) { try { localStorage.setItem("age_base_pos", JSON.stringify({ lat: lat, lng: lng })); } catch (e) { /* sem armazenamento */ } }
  function basePos() {
    var b = (A.CFG && A.CFG.BASE) || {};
    if (typeof b.lat === "number" && typeof b.lng === "number") return { lat: b.lat, lng: b.lng };
    try { var d = JSON.parse(localStorage.getItem("age_base_pos") || "null"); if (d && typeof d.lat === "number") return d; } catch (e) { /* ignora */ }
    return null;
  }
  // 🗺️ melhor ordem das paradas: pos -> paradas -> base. Até 7 paradas testa todas as ordens; acima disso, sempre a mais perto. Distâncias em linha reta (estimativa)
  function custoRota(pos, ordem, base) {
    var t = 0, ant = pos;
    ordem.forEach(function (x) { t += distKm(ant, x); ant = x; });
    if (base) t += distKm(ant, base);
    return t;
  }
  function melhorOrdem(pos, paradas, base) {
    var n = paradas.length; if (n < 2) return paradas.slice();
    if (n <= 7) {
      var melhor = null, mc = Infinity;
      (function perm(rest, atual) {
        if (!rest.length) { var c = custoRota(pos, atual, base); if (c < mc) { mc = c; melhor = atual.slice(); } return; }
        rest.forEach(function (x, i) { perm(rest.slice(0, i).concat(rest.slice(i + 1)), atual.concat([x])); });
      })(paradas, []);
      return melhor;
    }
    var rest = paradas.slice(), out = [], ant = pos;
    while (rest.length) { var bi = 0; rest.forEach(function (x, i) { if (distKm(ant, x) < distKm(ant, rest[bi])) bi = i; }); ant = rest.splice(bi, 1)[0]; out.push(ant); }
    return out;
  }
  // quanto a rota aumenta (km) se passar também em "o": melhor ponto de encaixe entre pos, paradas e base
  function desvioRota(pos, ordem, base, o) {
    var pts = [pos].concat(ordem), melhor = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var prox = i + 1 < pts.length ? pts[i + 1] : base;
      var d = prox ? distKm(pts[i], o) + distKm(o, prox) - distKm(pts[i], prox) : distKm(pts[i], o);
      if (d < melhor) melhor = d;
    }
    return Math.max(0, melhor);
  }
  var DESVIO_ORC_KM = 4;   // orçamento que fica a até 4 km a mais no caminho de volta também é sugerido, mesmo fora dos 10 km
  function linkRotaCompleta(pos, ordem, base) {
    var pt = function (x) { return x.lat.toFixed(6) + "," + x.lng.toFixed(6); }, baseEnd = baseEndereco();
    var dest = baseEnd ? baseEnd : (ordem.length ? pt(ordem[ordem.length - 1]) : ""), pts = baseEnd ? ordem : ordem.slice(0, -1);
    return "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" + encodeURIComponent(pt(pos)) + "&destination=" + encodeURIComponent(dest) +
      (pts.length ? "&waypoints=" + encodeURIComponent(pts.slice(0, 9).map(pt).join("|")) : "");
  }
  function minEstrada(km) { return Math.max(1, Math.round(km * 1.3 / 30 * 60)); }   // linha reta x 1,3, ~30 km/h na cidade: só estimativa
  function posAgora() {
    return new Promise(function (ok) {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude }); }, function () { ok(null); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }
  function orcPulados() { try { var d = JSON.parse(localStorage.getItem("age_orc_pulados") || "null"); return d && d.dia === A.isoLocal(new Date()) ? d.ids : []; } catch (e) { return []; } }
  function pularOrc(id) { try { var l = orcPulados(); if (l.indexOf(id) < 0) l.push(id); localStorage.setItem("age_orc_pulados", JSON.stringify({ dia: A.isoLocal(new Date()), ids: l })); } catch (e) { /* sem armazenamento */ } }
  function rotaCompleta(j, pos, ordem, base, semPos) {
    var box = $("#pd-rota", j.el); if (!box) return;
    if (!ordem.length) { box.innerHTML = ""; return; }
    var ant = pos, acc = 0;
    var linhas = ordem.map(function (x, i) {
      var d = distKm(ant, x); acc += d; ant = x;
      return '<div style="padding:3px 0">' + (i + 1) + '. <b>' + esc(x.s.cliente) + '</b> <span class="mudo peq">+' + d.toFixed(1).replace(".", ",") + " km · ~" + minEstrada(d) + " min</span></div>";
    }).join("");
    if (base) { var dv = distKm(ant, base); acc += dv; linhas += '<div style="padding:3px 0">🏢 <b>Empresa</b> <span class="mudo peq">+' + dv.toFixed(1).replace(".", ",") + " km · ~" + minEstrada(dv) + " min</span></div>"; }
    box.innerHTML = '<div class="cartao" style="margin:10px 0;border-left:4px solid #2563eb"><b>🗺️ Rota sugerida das paradas de hoje</b>' +
      '<div class="peq mudo">Ordem que dá o menor deslocamento a partir de onde você está agora. É estimativa em linha reta (sem trânsito): você decide a ordem.</div>' + linhas +
      '<div class="peq">Total: ~' + acc.toFixed(1).replace(".", ",") + " km · ~" + minEstrada(acc) + " min</div>" +
      (ordem.length > 9 ? '<div class="peq mudo">O Maps aceita até 9 paradas no link: as primeiras 9 vão nele.</div>' : "") +
      (semPos ? '<div class="peq mudo">' + semPos + (semPos === 1 ? " serviço não tem" : " serviços não têm") + " a posição da loja cadastrada e " + (semPos === 1 ? "ficou" : "ficaram") + " fora desta rota.</div>" : "") +
      (!base ? '<div class="peq mudo">A volta para a empresa entra na conta depois da primeira Saída do veículo registrada neste celular.</div>' : "") +
      '<div class="acoes"><button class="prim peq" data-rota-1="' + esc(ordem[0].s.id) + '">➡️ Vou para a 1ª parada</button>' + btnMapa("🗺️ Ver a rota completa no mapa", ordem.map(function (x) { return x.lat.toFixed(6) + "," + x.lng.toFixed(6); }).concat(baseEndereco() ? [baseEndereco()] : []).slice(0, 9), "Rota de hoje", "peq") + '</div></div>';
    $$("[data-rota-1]", box).forEach(function (b) { b.onclick = function () { guardarDestino({ tipo: "servico", id: b.dataset.rota1 }); j.fechar(); desenhar(); window.scrollTo(0, 0); }; });
  }
  function orcamentosPerto(j, sv) {
    var box = $("#pd-perto", j.el); if (!box) return;
    box.innerHTML = '<div class="peq mudo" style="margin:8px 0">📐 Procurando orçamentos perto de você…</div>';
    Promise.all([posAgora(), Promise.resolve(sb.rpc("func_orcamentos_perto", { p_token: TOKEN })).then(function (r) { return r && !r.error && Array.isArray(r.data) ? r.data : null; }, function () { return null; })]).then(function (x) {
      var pos = x[0], lista = x[1];
      if (!lista) { box.innerHTML = ""; return; }   // SQL ainda não rodado ou sem sinal: segue sem a sugestão
      if (!pos) { box.innerHTML = '<div class="peq mudo" style="margin:8px 0">📐 Ligue o GPS do celular para ver orçamentos por perto.</div>'; return; }
      lista.forEach(function (o) {   // distância nos serviços que já são dele
        o.km = distKm(pos, { lat: o.lat, lng: o.lng });
        if (o.meu) { var e = $('[data-pd-dist="' + o.id + '"]', j.el); if (e) { e.textContent = "~" + o.km.toFixed(1).replace(".", ",") + " km"; e.hidden = false; } }
      });
      var lojaAtual = sv && sv.loja_id, puladas = orcPulados(), base = basePos();
      // 🗺️ paradas que ainda faltam hoje (serviços dele, com posição da loja, sem visita hoje), na melhor ordem
      var vistasL = {}, paradas = [], semPos = 0;
      D.servicos.forEach(function (x) {
        var k = chaveLoja(x); if (vistasL[k]) return; vistasL[k] = 1;
        if (sv && k === chaveLoja(sv)) return;
        if (eventosLoja(x).length) return;
        var o = lista.filter(function (q) { return q.meu && q.id === x.id; })[0] || lista.filter(function (q) { return q.meu && x.loja_id != null && q.loja_id === x.loja_id; })[0];
        if (o && typeof o.lat === "number") paradas.push({ lat: o.lat, lng: o.lng, s: x }); else semPos++;
      });
      var ordem = melhorOrdem(pos, paradas, base);
      rotaCompleta(j, pos, ordem, base, semPos);
      var ofertas = lista.filter(function (o) { return !o.meu && o.etapa === "orcamento" && typeof o.lat === "number" && puladas.indexOf(o.id) < 0 && !(lojaAtual && o.loja_id === lojaAtual); })
        .map(function (o) { o.desvio = desvioRota(pos, ordem, base, o); return o; })
        .filter(function (o) { return o.km <= RAIO_ORC_KM || o.desvio <= DESVIO_ORC_KM; })
        .sort(function (a, b) { return a.desvio - b.desvio || a.km - b.km; }).slice(0, 5);
      if (!ofertas.length) { box.innerHTML = '<div class="peq mudo" style="margin:8px 0">📐 Nenhum orçamento sem responsável num raio de ' + RAIO_ORC_KM + ' km.</div>'; return; }
      var hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      box.innerHTML = '<div class="cartao" style="margin:10px 0;border-left:4px solid #b45309"><b>📐 Orçamentos por perto (opcional)</b>' +
        '<div class="peq mudo">São pedidos de orçamento sem responsável, perto de onde você está agora (<b>' + hora + '</b>). <b>Você escolhe</b> fazer ou não, conforme o seu horário. Serviço de execução só vai para você se o responsável direcionar.</div>' +
        ofertas.map(function (o) {
          return '<div class="cartao" style="margin:6px 0"><b>' + esc(o.cliente) + '</b> <span class="selo">~' + o.km.toFixed(1).replace(".", ",") + " km · ~" + minEstrada(o.km) + ' min de carro (estimado)</span>' +
            (o.desvio <= DESVIO_ORC_KM ? ' <span class="selo" style="background:#dcfce7;color:#166534">🛣️ no seu caminho: +' + o.desvio.toFixed(1).replace(".", ",") + " km na rota</span>" : "") +
            (o.endereco ? '<div class="peq">📍 ' + esc(o.endereco) + "</div>" : "") + '<div class="peq mudo" style="white-space:pre-wrap">' + esc(String(o.descricao || "").slice(0, 200)) + "</div>" +
            '<div class="acoes"><button class="prim peq" data-orc-vou="' + esc(o.id) + '">✅ Vou fazer</button><button class="peq" data-orc-nao="' + esc(o.id) + '">Agora não</button>' + (o.endereco ? linksDe(o.endereco, o.cliente) : "") + "</div></div>";
        }).join("") + "</div>";
      $$("[data-orc-nao]", box).forEach(function (b) { b.onclick = function () { pularOrc(b.dataset.orcNao); var c = b.closest(".cartao"); if (c) c.remove(); }; });
      $$("[data-orc-vou]", box).forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.orcVou; b.disabled = true; b.textContent = "Reservando…";
          Promise.resolve(sb.rpc("func_assumir_orcamento", { p_token: TOKEN, p_servico_id: id })).then(function (r) {
            if (r.error) { b.disabled = false; b.textContent = "✅ Vou fazer"; A.avisar(A.msgErro(r.error), "erro"); return; }
            return carregar().then(function () { guardarDestino({ tipo: "servico", id: id }); j.fechar(); desenhar(); window.scrollTo(0, 0); A.avisar("Orçamento reservado para você. Ele já aparece nos seus serviços.", "ok"); });
          }, function (e) { b.disabled = false; b.textContent = "✅ Vou fazer"; A.avisar(A.msgErro(e), "erro"); });
        };
      });
    });
  }
  function fluxoKm(op) {
    if (naoLiberado()) return;
    op = op || {};
    var u = ultimoKmHoje(null), vid = u ? u.veiculo_id : (D.veiculos.length === 1 ? D.veiculos[0].id : "");
    var aberto = Date.now(), melhor = null, vigia = null, foto = null, fotoKmRes = null;
    var j = A.janela(
      '<label for="fk-veic">Veículo</label><select id="fk-veic"><option value="">Escolha a placa</option>' +
      D.veiculos.map(function (v) { return '<option value="' + v.id + '">' + esc(v.placa + (v.modelo ? " · " + v.modelo : "")) + "</option>"; }).join("") + "</select>" +
      (op.ponto ? '<label for="fk-serv">Loja / serviço *</label><select id="fk-serv">' + opcoesServico(op.servicoId, true, true) + '</select>' : "") +
      '<label>Momento</label><div class="duas"><label class="marca-linha" style="margin:0"><input type="radio" name="fk-tipo" value="inicio"> 🔑 Saída (pegou o carro)</label>' +
      '<label class="marca-linha" style="margin:0"><input type="radio" name="fk-tipo" value="chegada"> 📍 Cheguei na loja / serviço</label>' +
      '<label class="marca-linha" style="margin:0"><input type="radio" name="fk-tipo" value="loja"> 🏪 Saí da loja / serviço</label>' +
      '<label class="marca-linha" style="margin:0"><input type="radio" name="fk-tipo" value="fim"> 🅿️ Fim (devolveu o carro)</label></div>' +
      '<label for="fk-km">KM do painel *</label><input id="fk-km" inputmode="numeric" maxlength="9" placeholder="Ex.: 123456" style="font-size:22px;font-weight:800">' +
      '<label for="fk-comb">⛽ Nível de combustível *</label><select id="fk-comb"><option value="">Escolha pelo ponteiro</option><option value="reserva">Abaixo de 1/4 (reserva / luz acesa)</option><option value="1/4">1/4</option><option value="1/2">1/2</option><option value="3/4">3/4</option><option value="cheio">Cheio (F)</option></select>' +
      '<label id="fk-lzrot">🚦 Luzes de alerta acesas no painel (opcional)</label><div class="mudo peq" style="margin:2px 0 4px">Se alguma luz de alerta estiver acesa <b>com o motor ligado</b>, marque. Se não houver, não precisa marcar nada. Com o motor desligado e a ignição ligada, óleo, bateria e injeção acendem normalmente: nesse caso não marque.</div><div id="fk-luzes" class="cartao" style="margin:4px 0">' +
      '<label class="marca-linha" style="margin:0"><input type="checkbox" id="fk-lz0"> ✅ Nenhuma luz de alerta acesa</label>' +
      (window.AGE_LUZES ? window.AGE_LUZES.LISTA.map(function (x) { return '<label class="marca-linha" style="margin:0"><input type="checkbox" data-fk-lz="' + x.k + '"> ' + x.ic + " " + esc(x.n) + (x.g ? ' <b style="margin-left:6px">(grave)</b>' : "") + "</label>"; }).join("") : "") +
      '<div id="fk-lzaviso"></div></div>' +
      '<label class="marca-linha"><input type="checkbox" id="fk-ab"> ⛽ Abasteci o carro neste trecho</label>' +
      '<div id="fk-abbox" class="oculto"><div class="duas"><div><label for="fk-abp">Valor por litro (R$)</label><input id="fk-abp" inputmode="decimal" placeholder="Ex.: 5,89"></div>' +
      '<div><label for="fk-abl">Litros</label><input id="fk-abl" inputmode="decimal" placeholder="Ex.: 17,5"></div></div>' +
      '<label for="fk-abv">Total pago (R$)</label><input id="fk-abv" inputmode="decimal" placeholder="Ex.: 100,00"><div class="mudo peq">Preencha dois dos três (valor por litro, litros, total): o terceiro o app calcula.</div><div id="fk-abt" class="peq" style="margin:4px 0"></div>' +
      '<input type="file" accept="image/*,.pdf" id="fk-abarq" class="oculto"><div class="acoes"><button class="peq" id="fk-abler" type="button">📷 Ler o comprovante do posto (foto ou PDF)</button></div><div id="fk-abmsg" class="peq mudo"></div></div>' +
      '<div id="fk-dica" class="mudo peq"></div>' +
      '<div id="fk-gps" class="aviso">📡 Procurando sua localização...</div>' +
      '<input type="file" accept="image/*" capture="environment" id="fk-arq" class="oculto">' +
      '<div id="fk-prev" class="previa"></div><div id="fk-erro"></div>' +
      '<div class="acoes"><button class="prim grande" id="fk-foto">📷 Foto do painel (KM)</button><button class="bom grande oculto" id="fk-enviar">✔ Enviar KM</button></div>',
      { titulo: "Veículo — KM", fixa: true, aoFechar: pararGps });
    var el = j.el;
    $("#fk-veic", el).value = vid;
    if (op.ponto) $$('[name="fk-tipo"]', el).forEach(function (r) { r.disabled = true; });
    // ⛽ abastecimento: valor por litro + litros = total; "Ler o comprovante" preenche (confira antes de enviar)
    function numAb(v) { v = String(v || "").replace(/\s/g, ""); if (v.indexOf(",") >= 0) v = v.replace(/\./g, "").replace(",", "."); var n = Number(v); return isFinite(n) ? n : 0; }
    // dois dos três campos bastam: o terceiro sai da conta (total ÷ litros, total ÷ preço ou litros × preço)
    function valoresAb() {
      var p = numAb($("#fk-abp", el).value), l = numAb($("#fk-abl", el).value), v = numAb($("#fk-abv", el).value);
      if (!(p > 0) && l > 0 && v > 0) p = Math.round(v / l * 1000) / 1000;
      else if (!(l > 0) && p > 0 && v > 0) l = Math.round(v / p * 100) / 100;
      return { p: p, l: l, v: v };
    }
    function totalAb() {
      var q = valoresAb();
      $("#fk-abt", el).innerHTML = q.p > 0 && q.l > 0 ? "Confere: <b>" + q.l.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " L × R$ " + q.p.toLocaleString("pt-BR", { maximumFractionDigits: 3 }) + " = R$ " + (Math.round(q.l * q.p * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + "</b>" : "";
    }
    // 🚦 luzes: "nenhuma" e as luzes se excluem; luz grave mostra aviso para não seguir viagem sem falar com o responsável
    function luzesMarcadas() { return $$("[data-fk-lz]", el).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.fkLz; }); }
    function avisoLuzes() {
      var l = luzesMarcadas(), g = window.AGE_LUZES && window.AGE_LUZES.temGrave(l);
      $("#fk-lzaviso", el).innerHTML = g ? '<div class="aviso erro" style="margin-top:6px">🚨 <b>Luz grave acesa.</b> Não siga viagem sem falar com o responsável. O aviso vai para o painel do dono quando você enviar.</div>' : (l.length ? '<div class="aviso" style="margin-top:6px">⚠️ O responsável será avisado das luzes marcadas.</div>' : "");
    }
    // no Fim (carro desligado) as luzes são só uma observação opcional; na saída e na saída da loja continuam obrigatórias
    function rotuloLuzes() { /* luzes são opcionais nos três momentos */ }
    $$('[name="fk-tipo"]', el).forEach(function (r) { r.addEventListener("change", rotuloLuzes); });
    $$("[data-fk-lz]", el).forEach(function (c) { c.onchange = function () { if (c.checked) $("#fk-lz0", el).checked = false; avisoLuzes(); }; });
    $("#fk-lz0", el).onchange = function () { if (this.checked) { $$("[data-fk-lz]", el).forEach(function (c) { c.checked = false; }); } avisoLuzes(); };
    $("#fk-ab", el).onchange = function () { $("#fk-abbox", el).classList.toggle("oculto", !this.checked); };
    $("#fk-abp", el).oninput = totalAb; $("#fk-abl", el).oninput = totalAb; $("#fk-abv", el).oninput = totalAb;
    function carregarScript(src) {
      return new Promise(function (ok, falha) {
        if (document.querySelector('script[data-lazy="' + src + '"]')) { ok(); return; }
        var sc = document.createElement("script"); sc.src = src; sc.dataset.lazy = src; sc.onload = function () { ok(); }; sc.onerror = function () { falha(new Error("Não consegui carregar o leitor. Verifique a internet.")); }; document.head.appendChild(sc);
      });
    }
    $("#fk-abler", el).onclick = function () { $("#fk-abarq", el).click(); };
    $("#fk-abarq", el).onchange = function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      var msg = $("#fk-abmsg", el); msg.className = "peq mudo"; msg.textContent = "📖 Lendo o comprovante... (foto pode levar até 1 minuto)";
      (window.AGE_PAG ? Promise.resolve() : carregarScript("pagamentos.js")).then(function () { return window.AGE_ABAST ? null : carregarScript("leitor-abastecimento.js"); })
        .then(function () { return window.AGE_PAG.lerArquivo(f); }).then(function (r) {
          var d = window.AGE_ABAST.ler(r.texto || "");
          if (d.preco) $("#fk-abp", el).value = String(d.preco).replace(".", ",");
          if (d.litros) $("#fk-abl", el).value = String(d.litros).replace(".", ",");
          if (d.total) $("#fk-abv", el).value = String(d.total.toFixed(2)).replace(".", ",");
          totalAb();
          msg.className = "peq " + (d.confere && d.ehPosto ? "" : "erro");
          msg.textContent = !(d.preco || d.litros || d.total) ? "⚠️ Não consegui ler valores neste comprovante. Digite o valor por litro e os litros." :
            (d.confere ? "✔ Lido" + (d.tipo ? " (" + d.tipo.toLowerCase() + ")" : "") + ": " : "⚠️ Leitura incompleta ou que não fecha — confira: ") + (d.litros ? numFmt(d.litros) + " L" : "litros ?") + " × " + (d.preco ? "R$ " + numFmt(d.preco) : "preço ?") + (d.total ? " = R$ " + d.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "") + ". Confira antes de enviar." +
            (d.ehPosto ? "" : " (não parece comprovante de posto)");
        }).catch(function (e) { msg.className = "peq erro"; msg.textContent = "⚠️ " + (e && e.message ? e.message : "Não consegui ler o comprovante.") + " Digite os valores."; });
    };
    function numFmt(n) { return Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 }); }
    function tipoSugerido() {
      if (op.tipo) return op.tipo;
      var x = ultimoKmHoje($("#fk-veic", el).value);
      if (!x || x.tipo === "fim") return "inicio";
      if (kmChegadaPendente()) return "chegada";
      return "loja";
    }
    function atualizar() {
      var v = veiculoPorId($("#fk-veic", el).value), x = v ? ultimoKmHoje(v.id) : null;
      // 🅿️ o Fim (devolução) só existe se o carro saiu hoje (Saída registrada) e ainda não foi devolvido; no modo de teste fica livre
      var fimOk = emTeste() || !v || ((D.km_hoje || []).some(function (k) { return k.tipo === "inicio" && k.veiculo_id === v.id; }) && !(x && x.tipo === "fim"));
      var rFim = el.querySelector('[name="fk-tipo"][value="fim"]');
      if (rFim) { rFim.disabled = !fimOk || !!op.ponto; if (rFim.parentNode) rFim.parentNode.style.opacity = fimOk ? "" : "0.5"; }
      $$('[name="fk-tipo"]', el).forEach(function (r) { var ma = r.value === tipoSugerido() && (!r.disabled || !!op.ponto); r.checked = ma; if (r.parentNode) { r.parentNode.style.fontWeight = ma ? "700" : ""; r.parentNode.style.color = ma ? "#1d4ed8" : ""; } }); rotuloLuzes();
      $("#fk-dica", el).textContent = (!v ? "" : x && x.tipo !== "fim" ? "Último registro hoje às " + A.hora(x.criado_em) + " com " + A.numero(x.km, 0) + " km." :
        v.ultimo_km !== null && v.ultimo_km !== undefined ? "Último KM registrado deste carro: " + A.numero(v.ultimo_km, 0) + " km." : "") +
        (!fimOk ? " 🅿️ O Fim (devolução) só vale depois da Saída do carro hoje." : "");
    }
    $("#fk-veic", el).onchange = atualizar;
    atualizar();
    function pararGps() { if (vigia !== null && navigator.geolocation) navigator.geolocation.clearWatch(vigia); vigia = null; }
    if (navigator.geolocation) {
      vigia = navigator.geolocation.watchPosition(function (p) {
        if (p.timestamp && p.timestamp < aberto - 5000) return;
        if (!melhor || p.coords.accuracy <= melhor.coords.accuracy) melhor = p;
        var c = $("#fk-gps", el); if (c) { c.className = "aviso ok"; c.textContent = "📍 Localização encontrada (precisão de " + Math.round(melhor.coords.accuracy) + " m)"; }
      }, function () { var c = $("#fk-gps", el); if (c && !melhor) { c.className = "aviso erro"; c.textContent = "⚠ Sem GPS. Ligue a localização do celular."; } },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
    } else { $("#fk-gps", el).className = "aviso erro"; $("#fk-gps", el).textContent = "⚠ Este celular não informa a localização."; }

    function erro(m) { $("#fk-erro", el).innerHTML = m ? '<div class="aviso erro">' + esc(m) + "</div>" : ""; }
    function lerKm() { var t = A.soDigitos($("#fk-km", el).value); return t ? parseInt(t, 10) : null; }
    var arq = $("#fk-arq", el);
    $("#fk-foto", el).onclick = function () {
      if (!$("#fk-veic", el).value) { erro("Escolha o veículo."); return; }
      if (!$('[name="fk-tipo"]:checked', el)) { erro("Marque saída, chegada, saída da loja ou fim."); return; }
      if (lerKm() === null) { erro("Escreva o KM do painel antes da foto."); $("#fk-km", el).focus(); return; }
      if (!$("#fk-comb", el).value) { erro("Escolha o nível de combustível antes da foto."); $("#fk-comb", el).focus(); return; }
      erro(""); arq.value = ""; arq.click();
    };
    arq.onchange = function () {
      var f = arq.files && arq.files[0];
      erro("");
      if (!f) return;
      var tipo0 = ($('[name="fk-tipo"]:checked', el) || {}).value;
      if (f.lastModified > 0 && Date.now() - f.lastModified > (tipo0 === "chegada" ? 3 : 15) * 60 * 1000) { erro("Esta foto é antiga. Tire a foto do painel agora, na hora do registro."); return; }
      var v = veiculoPorId($("#fk-veic", el).value), tipo = ($('[name="fk-tipo"]:checked', el) || {}).value, km = lerKm(), quando = new Date(), pos = melhor;
      if (pos && (tipo === "inicio" || tipo === "fim") && pos.coords.accuracy <= 300) guardarBasePos(pos.coords.latitude, pos.coords.longitude);   // base = onde o carro sai e volta
      var linhas = ["AGE · VEÍCULO " + (v ? v.placa : "") + " · " + (tipo === "fim" ? "FIM" : tipo === "loja" ? "SAÍDA DA LOJA" : tipo === "chegada" ? "CHEGADA NA LOJA" : "SAÍDA"),
        "KM informado: " + (km === null ? "-" : A.numero(km, 0)) + " · ⛽ " + $("#fk-comb", el).value + " · " + D.funcionario.nome,
        quando.toLocaleString("pt-BR"),
        pos ? "GPS " + pos.coords.latitude.toFixed(6) + ", " + pos.coords.longitude.toFixed(6) + " (±" + Math.round(pos.coords.accuracy) + " m)" : "SEM GPS"];
      var b = $("#fk-foto", el);
      A.ocupado(b, true, "Preparando foto...");
      A.prepararFoto(f, linhas).then(function (blob) {
        if (foto && foto.url) URL.revokeObjectURL(foto.url);
        foto = { blob: blob, url: URL.createObjectURL(blob), pos: pos, quando: quando, caminho: null, enviada: false, km: km, tipo: tipo, veic: v ? v.id : null, comb: $("#fk-comb", el).value };
        $("#fk-prev", el).innerHTML = '<img alt="Foto do painel" src="' + foto.url + '">';
        A.ocupado(b, false); b.innerHTML = "📷 Tirar outra"; b.className = "grande";
        $("#fk-enviar", el).classList.remove("oculto");
      }).catch(function (e) { A.ocupado(b, false); erro(A.msgErro(e)); });
    };
    $("#fk-enviar", el).onclick = function () {
      var b = this, v = veiculoPorId($("#fk-veic", el).value), tipo = ($('[name="fk-tipo"]:checked', el) || {}).value, km = lerKm();
      if (!v) { erro("Escolha o veículo."); return; }
      if (!tipo) { erro("Marque saída, chegada, saída da loja ou fim."); return; }
      if (km === null) { erro("Escreva o KM do painel."); $("#fk-km", el).focus(); return; }
      if (!$("#fk-comb", el).value) { erro("Escolha o nível de combustível."); $("#fk-comb", el).focus(); return; }
      var luzes = luzesMarcadas();
      var abOn = $("#fk-ab", el).checked, abq = valoresAb(), abP = abq.p, abL = abq.l;
      if (abOn && !(abP >= 0.5 && abP <= 30 && abL >= 0.5 && abL <= 300)) { erro("Abastecimento: informe dois dos três (valor por litro de R$ 0,50 a 30,00, litros até 300, total pago), ou desmarque."); return; }
      if (tipo === "fim") {
        var dentroKm = D.servicos.filter(function (x) { return chegadaNaLoja(x); })[0];
        var ultKm = ultimoKmHoje(v.id);
        if (!emTeste() && ultKm && ultKm.tipo === "fim") { erro("🅿️ Este carro já foi devolvido às " + A.hora(ultKm.criado_em) + " (" + A.numero(ultKm.km, 0) + " km). Para usar de novo, registre antes a Saída do veículo."); return; }
        if (dentroKm && !emTeste()) { erro("🏁 Você ainda está em " + dentroKm.cliente + ". Registre a Saída dessa loja antes do Fim do veículo."); return; }
        if (!emTeste() && !(D.km_hoje || []).some(function (k) { return k.tipo === "inicio" && k.veiculo_id === v.id; })) { erro("🔑 Este carro não teve a Saída registrada hoje. Registre a Saída do veículo antes do Fim."); return; }
      }
      var servKm = op.ponto ? ($("#fk-serv", el) || {}).value || "" : (op.servicoId || "");
      if (op.ponto && !servKm) { erro("Escolha a loja / serviço."); return; }
      if (op.ponto === "chegada") { var jaCh = chegadaNaLoja(servicoPorId(servKm) || {}); if (jaCh) { erro("Você já registrou a chegada nesta loja às " + A.hora(jaCh.criado_em) + ". Registre a saída quando terminar aqui."); return; } }
      if (op.ponto) { var bqk = bloqueioPasso(op.ponto, servicoPorId(servKm)); if (bqk) { erro(bqk.replace(/<[^>]+>/g, "")); return; } }
      if (tipo === "chegada" && !op.ponto && !emTeste()) {
        if (!(D.km_hoje || []).some(function (k) { return k.tipo === "inicio" && k.veiculo_id === v.id; })) { erro("🔑 Este carro não teve a Saída registrada hoje. Registre a Saída do veículo antes."); return; }
        if (!(D.pontos_hoje || []).some(function (p) { return p.tipo === "chegada"; })) { erro("📍 Registre primeiro a chegada (foto do local) e depois o KM da chegada."); return; }
      }
      if (tipo === "loja" && !op.ponto && !emTeste() && !(D.pontos_hoje || []).some(function (p) { return p.tipo === "saida"; })) { erro("🏁 Registre primeiro a Saída da loja (foto) e depois o KM da saída."); return; }
      if (!foto) { erro("Tire a foto do painel."); return; }
      if (foto.km !== km || foto.tipo !== tipo || foto.veic !== v.id || foto.comb !== $("#fk-comb", el).value) { erro("Você mudou o KM, o combustível, o veículo ou o momento depois da foto. Tire a foto de novo."); return; }
      var x = ultimoKmHoje(v.id);
      // KM impossível (ex.: um dígito a mais): não deixa enviar, só corrigir
      var refKm = x ? x.km : (v.ultimo_km !== null && v.ultimo_km !== undefined ? v.ultimo_km : null);
      if (refKm !== null && km - refKm > 5000) { erro("⚠️ O KM digitado (" + A.numero(km, 0) + ") está " + A.numero(km - refKm, 0) + " km acima do último registrado (" + A.numero(refKm, 0) + "). Parece erro de digitação. Confira o painel do carro e digite de novo."); $("#fk-km", el).focus(); return; }
      if (tipo === "fim" && x && x.tipo !== "fim" && km - x.km > 1500 && !A.confirmar("Foram " + A.numero(km - x.km, 0) + " km hoje. Está certo?")) return;
      if (v.ultimo_km !== null && v.ultimo_km !== undefined && km < v.ultimo_km &&
          !A.confirmar("O KM (" + A.numero(km, 0) + ") é menor que o último registrado deste carro (" + A.numero(v.ultimo_km, 0) + "). Enviar mesmo assim?")) return;
      if (!foto.pos && !A.confirmar("Sem localização GPS. Enviar mesmo assim?")) return;
      A.ocupado(b, true, "Enviando...");
      if (!foto.caminho) foto.caminho = TOKEN + "/" + A.isoLocal(foto.quando) + "/km-" + A.uuid() + ".jpg";
      var semComb = false, args = {
        p_token: TOKEN, p_veiculo_id: v.id, p_tipo: tipo, p_km: km, p_foto: foto.caminho,
        p_lat: foto.pos ? foto.pos.coords.latitude : null, p_lng: foto.pos ? foto.pos.coords.longitude : null,
        p_precisao: foto.pos ? foto.pos.coords.accuracy : null, p_capturado_em: foto.quando.toISOString(),
        p_combustivel: foto.comb, p_servico_id: servKm || null
      };
      var semAbast = false, semLuzes = false;
      if (luzes.length) args.p_luzes = luzes;
      if (abOn) { args.p_abast_litros = abL; args.p_abast_preco_litro = abP; }
      var kmRes = fotoKmRes, semKmCheg = false;
      enviarFoto(foto).then(function () {
        if (kmRes) return kmRes;   // o KM já foi gravado numa tentativa anterior (só faltou o ponto)
        return sb.rpc("registrar_km", args).then(function (r) {
          // banco ainda sem o SQL luzes-painel.sql: guarda o KM sem as luzes (e avisa)
          if (r.error && luzes.length && /p_luzes|schema cache|could not find/i.test(r.error.message || "")) { semLuzes = true; delete args.p_luzes; return sb.rpc("registrar_km", args); }
          return r;
        }).then(function (r) {
          // banco ainda sem o SQL abastecimento.sql: guarda o KM e o combustível sem o abastecimento (e avisa)
          if (r.error && abOn && /p_abast|schema cache|could not find/i.test(r.error.message || "")) { semAbast = true; delete args.p_abast_litros; delete args.p_abast_preco_litro; return sb.rpc("registrar_km", args); }
          return r;
        }).then(function (r) {
          // banco ainda sem o SQL km-combustivel.sql: guarda o KM sem o combustível (e avisa)
          if (r.error && /p_combustivel|p_servico_id|schema cache|could not find/i.test(r.error.message || "") && tipo !== "loja" && tipo !== "chegada") {
            semComb = true; delete args.p_combustivel; delete args.p_servico_id; return sb.rpc("registrar_km", args);
          }
          return r;
        });
      }).then(function (r) {
        // 🚗 chegada/saída da loja do motorista: o KM com a foto do painel também vira o ponto (mesma foto, mesmo GPS)
        if (!op.ponto) return r;
        var tipoSql = r.error && tipo === "chegada" && /Escolha sa.da|tipo_check|check constraint/i.test(r.error.message || "");
        if (r.error && !tipoSql) return r;   // erro de verdade: não registra o ponto
        if (!r.error) fotoKmRes = r;
        return sb.rpc("registrar_ponto", {
          p_token: TOKEN, p_tipo: op.ponto, p_foto: foto.caminho, p_servico_id: servKm || null,
          p_lat: foto.pos ? foto.pos.coords.latitude : null, p_lng: foto.pos ? foto.pos.coords.longitude : null,
          p_precisao: foto.pos ? foto.pos.coords.accuracy : null, p_capturado_em: foto.quando.toISOString(), p_observacao: "KM do painel: " + km
        }).then(function (rp) {
          if (rp.error) throw rp.error;
          if (tipoSql) { semKmCheg = true; return { data: rp.data, error: null }; }
          return r;
        });
      }).then(function (r) {
        if (r.error) throw r.error;
        j.fechar();
        A.avisar((op.ponto === "chegada" ? "📍 Chegada registrada (KM e foto do painel)" : op.ponto === "saida" ? "🏁 Saída registrada (KM e foto do painel)" : "KM " + (tipo === "fim" ? "final" : tipo === "loja" ? "da saída da loja" : tipo === "chegada" ? "da chegada na loja" : "da saída")) + " e combustível registrados às " + A.hora(r.data.criado_em) + (semKmCheg ? " — ATENÇÃO: o KM da chegada NÃO foi guardado (falta rodar o SQL km-chegada.sql no painel); avise o responsável" : "") +
          (semLuzes ? " — ATENÇÃO: as luzes NÃO foram guardadas (falta rodar o SQL no painel); AVISE o responsável pelo telefone" : (luzes.length ? " · 🚦 luzes avisadas ao responsável" : "")) + (semComb ? " — ATENÇÃO: o combustível não foi guardado (falta rodar o SQL no painel)" : "") + (semAbast ? " — ATENÇÃO: o abastecimento NÃO foi guardado (falta rodar o SQL no painel); avise o responsável" : (abOn ? " · ⛽ abastecimento R$ " + (Math.round(abP * abL * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " registrado" : "")), (semComb || semAbast || semLuzes) ? "erro" : "ok");
        carregar().then(function () { if (op.depois) op.depois(); else if (op.ponto === "saida") proximosDestinos(servicoPorId(servKm)); else if (tipo === "inicio") proximosDestinos(null); });
      }).catch(function (e) { A.ocupado(b, false); b.innerHTML = "↻ Tentar enviar de novo"; erro(tipo === "chegada" && !op.ponto && /Escolha sa.da|tipo_check|check constraint/i.test((e && e.message) || "") ? "⚠️ O servidor ainda não aceita o KM da chegada (falta rodar o SQL km-chegada.sql no painel). A chegada já está registrada. Avise o responsável." : A.msgErro(e)); });
    };
  }

  // 🛠 Problema mecânico, batida ou outra ocorrência com o veículo: descrição + fotos do local + GPS (servicos/ocorrencias-veiculo.sql)
  // 🆘 Botão de ajuda: carro com problema → liga com um toque para quem o dono cadastrou (emergencia.sql) e manda a localização no WhatsApp.
  // O navegador não liga sozinho: precisa do toque no botão. Sem o SQL: só 190/192/193 e o telefone da empresa (config.js).
  // 📅 Meus dias trabalhados: SÓ PARA ACOMPANHAR (servicos/meus-dias.sql, RPC func_meus_dias). Sem botão de PDF, planilha, copiar ou compartilhar.
  // Limite honesto: bloqueia imprimir, selecionar/copiar e menu de contexto, mas NÃO impede print de tela do celular.
  function fluxoMeusDias() {
    var NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"], SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    var j = A.janela('<div id="md-conteudo" class="md-ver"><p class="mudo">Carregando…</p></div>', { titulo: "📅 Meus dias trabalhados" });
    if (!document.getElementById("md-css")) {
      var st = document.createElement("style"); st.id = "md-css";
      st.textContent = ".md-ver{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.md-ver table{width:100%;border-collapse:collapse;font-size:14px}.md-ver td,.md-ver th{padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:left}.md-ver .md-mes{margin:14px 0 4px;font-weight:700}@media print{#md-conteudo{display:none!important}}";
      document.head.appendChild(st);
    }
    var cont = j.el.querySelector("#md-conteudo");
    ["contextmenu", "copy", "cut", "dragstart"].forEach(function (ev) { cont.addEventListener(ev, function (e) { e.preventDefault(); }); });
    Promise.resolve(sb.rpc("func_meus_dias", { p_token: TOKEN })).then(function (x) {
      if (!x || x.error || !Array.isArray(x.data)) { cont.innerHTML = '<div class="aviso">Esta consulta ainda não está ligada. Avise o responsável.</div>'; return; }
      var dias = x.data.filter(function (d) { return d && d.dia; });
      if (!dias.length) { cont.innerHTML = '<p class="mudo">Nenhum dia registrado nos últimos 3 meses.</p>'; return; }
      var meses = {}, ordem = [];
      dias.forEach(function (d) { var k = String(d.dia).slice(0, 7); if (!meses[k]) { meses[k] = []; ordem.push(k); } meses[k].push(d); });
      ordem.sort().reverse();
      var h = '<p class="peq mudo" style="margin-top:0">Só para você acompanhar os seus dias. Se algo estiver errado, avise o responsável.</p>';
      ordem.forEach(function (k) {
        var l = meses[k].sort(function (a, b) { return a.dia < b.dia ? 1 : -1; }), p = k.split("-");
        var comChegada = l.filter(function (d) { return d.entrada; }).length;
        h += '<div class="md-mes">' + NOMES[Number(p[1]) - 1] + " de " + p[0] + " — " + comChegada + " dia" + (comChegada === 1 ? "" : "s") + " com chegada</div>" +
          "<table><thead><tr><th>Dia</th><th>Entrada</th><th>Saída</th><th>Onde</th></tr></thead><tbody>";
        l.forEach(function (d) {
          var dt = new Date(d.dia + "T12:00:00"), dd = String(dt.getDate()).padStart(2, "0") + "/" + String(dt.getMonth() + 1).padStart(2, "0");
          var onde = (d.lojas || []).join(", ") || (Number(d.relatorios) ? Number(d.relatorios) + " relatório(s)" : "—");
          h += "<tr><td>" + dd + " <span class=\"mudo\">" + SEM[dt.getDay()] + "</span></td><td>" + esc(d.entrada || "—") + "</td><td>" + (d.saida ? esc(d.saida) : (d.entrada ? '<span title="sem saída registrada">⚠️ sem saída</span>' : "—")) + "</td><td>" + esc(onde) + "</td></tr>";
        });
        h += "</tbody></table>";
      });
      cont.innerHTML = h;
    }, function () { cont.innerHTML = '<div class="aviso erro">Sem sinal. Tente de novo.</div>'; });
  }
  function fluxoAjuda() {
    var u = ultimoKmHoje(null), v = u ? veiculoPorId(u.veiculo_id) : (D.veiculos.length === 1 ? D.veiculos[0] : null), pos = null, lista = null, vigia = null;
    var emp = (A.CFG && A.CFG.EMPRESA) || {};
    function tel(t) { var d = String(t || "").replace(/\D/g, ""); return d.length <= 11 ? "55" + d : d; }
    function pararGps() { if (vigia !== null && navigator.geolocation) navigator.geolocation.clearWatch(vigia); vigia = null; }
    var TIPOS_AJ = { mecanico: "🔧 Problema mecânico", batida: "💥 Batida / colisão", ferido: "🤕 Tem pessoa ferida", outro: "⚠️ Outro problema" }, tipoAj = "";
    function texto() { return "🆘 " + D.funcionario.nome + " precisa de ajuda" + (v ? " com o carro " + v.placa : "") + "." + (tipoAj ? "\nTipo de problema: " + TIPOS_AJ[tipoAj] + "." : "") + "\n" + (pos ? "Localização: https://www.google.com/maps?q=" + pos.lat + "," + pos.lng : "(localização indisponível)"); }
    var j = A.janela('<div id="aj-corpo"><p class="mudo">Carregando contatos…</p></div>', { titulo: "🆘 Preciso de ajuda", aoFechar: pararGps });
    var el = j.el;
    function desenhar() {
      var cs = (lista && lista.length) ? lista : (emp.telefone ? [{ nome: "AGE (empresa)", telefone: emp.telefone }] : []);
      $("#aj-corpo", el).innerHTML =
        '<div class="aviso erro"><b>Em perigo, ferido ou com risco de vida?</b> Ligue agora para o socorro:</div>' +
        '<div class="duas" style="margin:6px 0"><a class="botao perigo" href="tel:192">🚑 SAMU 192</a><a class="botao perigo" href="tel:193">🚒 Bombeiros 193</a><a class="botao perigo" href="tel:190">🚓 Polícia 190</a></div>' +
        '<h3 style="margin:12px 0 4px">O que aconteceu? <span class="mudo peq">(vai na mensagem)</span></h3><div class="duas" style="margin-bottom:6px">' + Object.keys(TIPOS_AJ).map(function (k) { return '<label class="marca-linha" style="margin:0"><input type="radio" name="aj-tipo" value="' + k + '"' + (tipoAj === k ? " checked" : "") + "> " + TIPOS_AJ[k] + "</label>"; }).join("") + "</div>" +
        '<h3 style="margin:12px 0 4px">Avisar o responsável</h3>' +
        (cs.length ? cs.map(function (c) { return '<div class="cartao" style="margin:6px 0"><b>' + esc(c.nome) + '</b><div class="duas" style="margin-top:6px"><a class="botao prim" href="tel:+' + tel(c.telefone) + '">📞 Ligar</a><a class="botao bom" target="_blank" rel="noopener" href="https://wa.me/' + tel(c.telefone) + "?text=" + encodeURIComponent(texto()) + '">💬 WhatsApp com localização</a></div></div>'; }).join("") : '<div class="aviso">Nenhum contato cadastrado. Ligue para o responsável pelo seu telefone.</div>') +
        '<div class="peq mudo" style="margin:8px 0">' + (pos ? "📍 Localização encontrada (precisão de " + Math.round(pos.acc) + " m)." : "📡 Procurando sua localização… o WhatsApp leva o mapa quando ela for encontrada. Toque em “WhatsApp” de novo se mudar.") + "</div>" +
        '<button class="grande" id="aj-ocor">🛠 Registrar o problema ou a batida (fotos e descrição)</button>';
      $("#aj-ocor", el).onclick = function () { j.fechar(); fluxoOcorrencia(); };
      $$('[name="aj-tipo"]', el).forEach(function (r) { r.onchange = function () { tipoAj = r.value; desenhar(); }; });
    }
    if (navigator.geolocation) {
      vigia = navigator.geolocation.watchPosition(function (p) { pos = { lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6), acc: p.coords.accuracy || 0 }; if (lista !== null) desenhar(); }, function () { /* sem GPS: segue só com as ligações */ }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
    }
    Promise.resolve(sb.rpc("func_emergencia", { p_token: TOKEN })).then(function (r) { lista = (!r.error && Array.isArray(r.data)) ? r.data : []; }).catch(function () { lista = []; }).then(desenhar);
  }
  function fluxoOcorrencia() {
    var fotos = [], melhor = null, vigia = null, aberto = Date.now();
    var u = ultimoKmHoje(null), vid = u ? u.veiculo_id : (D.veiculos.length === 1 ? D.veiculos[0].id : "");
    var j = A.janela(
      '<p class="peq mudo" style="margin-top:0">Use para avisar o responsável de <b>problema no carro</b> ou <b>batida</b>. Se puder, tire fotos do local e do dano.</p>' +
      '<label for="fo-veic">Veículo</label><select id="fo-veic"><option value="">Escolha a placa</option>' +
      D.veiculos.map(function (v) { return '<option value="' + v.id + '">' + esc(v.placa + (v.modelo ? " · " + v.modelo : "")) + "</option>"; }).join("") + "</select>" +
      '<label>O que aconteceu?</label><div class="duas"><label class="marca-linha" style="margin:0"><input type="radio" name="fo-tipo" value="mecanico"> 🔧 Problema mecânico</label>' +
      '<label class="marca-linha" style="margin:0"><input type="radio" name="fo-tipo" value="batida"> 💥 Batida / colisão</label>' +
      '<label class="marca-linha" style="margin:0"><input type="radio" name="fo-tipo" value="outro"> ⚠️ Outro</label></div>' +
      '<label for="fo-desc">Descreva *</label><textarea id="fo-desc" rows="4" maxlength="2000" placeholder="Ex.: barulho no freio / bati na traseira de outro carro na Av. Cristiano Machado, sem feridos"></textarea>' +
      '<label for="fo-pode">Dá para continuar dirigindo?</label><select id="fo-pode"><option value="sim">Sim</option><option value="cuidado">Com cuidado</option><option value="nao">NÃO — o carro está parado</option></select>' +
      '<label for="fo-km">KM do painel (se souber)</label><input id="fo-km" inputmode="numeric" maxlength="9" placeholder="Ex.: 123456">' +
      '<div id="fo-gps" class="aviso">📡 Procurando sua localização...</div>' +
      '<input type="file" accept="image/*" capture="environment" id="fo-arq" class="oculto">' +
      '<div id="fo-prev" class="previa"></div><div id="fo-erro"></div>' +
      '<div class="acoes"><button class="prim grande" id="fo-foto">📷 Tirar foto do local / dano</button><button class="bom grande" id="fo-enviar">✔ Enviar aviso</button></div>',
      { titulo: "🛠 Problema ou batida no veículo", fixa: true, aoFechar: pararGps });
    var el = j.el;
    $("#fo-veic", el).value = vid;
    function pararGps() { if (vigia !== null && navigator.geolocation) navigator.geolocation.clearWatch(vigia); vigia = null; }
    if (navigator.geolocation) {
      vigia = navigator.geolocation.watchPosition(function (p) {
        if (!melhor || p.coords.accuracy <= melhor.coords.accuracy) melhor = p;
        var c = $("#fo-gps", el); if (c) { c.className = "aviso ok"; c.textContent = "📍 Localização encontrada (precisão de " + Math.round(melhor.coords.accuracy) + " m)"; }
      }, function () { var c = $("#fo-gps", el); if (c && !melhor) { c.className = "aviso"; c.textContent = "Sem GPS: o aviso vai sem a localização (descreva onde você está)."; } },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
    } else { $("#fo-gps", el).textContent = "Este celular não informa a localização: descreva onde você está."; }
    function erro(m) { $("#fo-erro", el).innerHTML = m ? '<div class="aviso erro">' + esc(m) + "</div>" : ""; }
    function previa() {
      $("#fo-prev", el).innerHTML = fotos.map(function (f, n) { return '<div style="position:relative;display:inline-block"><img alt="Foto ' + (n + 1) + '" src="' + f.url + '"><button type="button" class="peq perigo" data-fo-x="' + n + '" style="position:absolute;top:2px;right:2px">✕</button></div>'; }).join("");
      $$("[data-fo-x]", el).forEach(function (b) { b.onclick = function () { var f = fotos.splice(Number(b.dataset.foX), 1)[0]; if (f && f.url) URL.revokeObjectURL(f.url); previa(); }; });
      $("#fo-foto", el).innerHTML = fotos.length ? "📷 Tirar mais uma foto (" + fotos.length + ")" : "📷 Tirar foto do local / dano";
    }
    var arq = $("#fo-arq", el);
    $("#fo-foto", el).onclick = function () {
      if (fotos.length >= 8) { erro("No máximo 8 fotos."); return; }
      erro(""); arq.value = ""; arq.click();
    };
    arq.onchange = function () {
      var f = arq.files && arq.files[0]; erro(""); if (!f) return;
      var v = veiculoPorId($("#fo-veic", el).value), quando = new Date(), pos = melhor, tipo = ($('[name="fo-tipo"]:checked', el) || {}).value;
      var linhas = ["AGE · OCORRÊNCIA " + (tipo === "batida" ? "BATIDA" : tipo === "mecanico" ? "MECÂNICA" : "VEÍCULO") + (v ? " · " + v.placa : ""), D.funcionario.nome, quando.toLocaleString("pt-BR"),
        pos ? "GPS " + pos.coords.latitude.toFixed(6) + ", " + pos.coords.longitude.toFixed(6) + " (±" + Math.round(pos.coords.accuracy) + " m)" : "SEM GPS"];
      var b = $("#fo-foto", el); A.ocupado(b, true, "Preparando foto...");
      A.prepararFoto(f, linhas).then(function (blob) {
        fotos.push({ blob: blob, url: URL.createObjectURL(blob), caminho: TOKEN + "/" + A.isoLocal(quando) + "/ocorrencia-" + A.uuid() + ".jpg", enviada: false });
        A.ocupado(b, false); previa();
      }).catch(function (e) { A.ocupado(b, false); previa(); erro(A.msgErro(e)); });
    };
    $("#fo-enviar", el).onclick = function () {
      var b = this, v = veiculoPorId($("#fo-veic", el).value), tipo = ($('[name="fo-tipo"]:checked', el) || {}).value, desc = $("#fo-desc", el).value.trim();
      var kmT = A.soDigitos($("#fo-km", el).value), km = kmT ? parseInt(kmT, 10) : null;
      if (!v) { erro("Escolha o veículo."); return; }
      if (!tipo) { erro("Marque o que aconteceu: problema mecânico, batida ou outro."); return; }
      if (desc.length < 5) { erro("Descreva o que aconteceu."); $("#fo-desc", el).focus(); return; }
      if (!fotos.length && !A.confirmar("Sem fotos. Enviar o aviso mesmo assim?")) return;
      var pos = melhor;
      A.ocupado(b, true, "Enviando...");
      fotos.reduce(function (p, f) { return p.then(function () { return enviarFoto(f); }); }, Promise.resolve()).then(function () {
        return sb.rpc("registrar_ocorrencia_veiculo", { p_token: TOKEN, p_veiculo_id: v.id, p_tipo: tipo, p_descricao: desc, p_pode_dirigir: $("#fo-pode", el).value, p_km: km,
          p_fotos: fotos.map(function (f) { return f.caminho; }), p_lat: pos ? pos.coords.latitude : null, p_lng: pos ? pos.coords.longitude : null, p_precisao: pos ? pos.coords.accuracy : null });
      }).then(function (r) {
        if (r.error) throw r.error;
        pararGps(); j.fechar();
        A.avisar("✔ Aviso enviado ao responsável às " + A.hora(r.data.criado_em) + ". Se for urgente, ligue também.", "ok");
      }).catch(function (e) {
        A.ocupado(b, false); b.innerHTML = "↻ Tentar enviar de novo";
        var m = A.msgErro(e); erro(/registrar_ocorrencia_veiculo|schema cache|could not find/i.test(m) ? "Este aviso ainda não foi liberado no sistema. Avise o responsável por telefone." : m);
      });
    };
  }

  // Envia a foto para a pasta do funcionário. Se já tinha subido numa
  // tentativa anterior (erro de rede no meio), segue em frente.
  function enviarFoto(foto) {
    if (foto.enviada) return Promise.resolve();
    return sb.storage.from("fotos").upload(foto.caminho, foto.blob, { contentType: "image/jpeg", upsert: false }).then(function (r) {
      if (r.error && !/exist|duplicate/i.test(r.error.message || "") && String(r.error.statusCode) !== "409") throw r.error;
      foto.enviada = true;
    });
  }

  // ---------- Quadro de assinatura (dedo ou caneta na tela) ----------
  function quadroAssinatura(cv, aoMudar) {
    var cx = cv.getContext("2d"), tracos = [], atual = null;
    function ajustar() {
      var r = cv.getBoundingClientRect(), k = window.devicePixelRatio || 1;
      if (!r.width) return;
      cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k);
      cx.setTransform(k, 0, 0, k, 0, 0);
      redesenhar();
    }
    function redesenhar() {
      var r = cv.getBoundingClientRect();
      cx.clearRect(0, 0, r.width, r.height);
      cx.lineWidth = 2.6; cx.lineCap = "round"; cx.lineJoin = "round"; cx.strokeStyle = "#0d1b33";
      tracos.forEach(function (t) {
        cx.beginPath();
        t.forEach(function (p, i) { if (i) cx.lineTo(p[0], p[1]); else cx.moveTo(p[0], p[1]); });
        if (t.length === 1) cx.lineTo(t[0][0] + 0.1, t[0][1] + 0.1);
        cx.stroke();
      });
    }
    function ponto(ev) { var r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
    cv.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
      atual = [ponto(ev)]; tracos.push(atual); redesenhar();
    });
    cv.addEventListener("pointermove", function (ev) { if (!atual) return; ev.preventDefault(); atual.push(ponto(ev)); redesenhar(); });
    function soltar() { if (atual) { atual = null; aoMudar(tracos.length === 0); } }
    cv.addEventListener("pointerup", soltar); cv.addEventListener("pointercancel", soltar); cv.addEventListener("pointerleave", soltar);
    window.addEventListener("resize", ajustar);
    setTimeout(ajustar, 0);
    return {
      ajustar: ajustar,
      vazio: function () { return !tracos.some(function (t) { return t.length > 1; }); },
      limpar: function () { tracos = []; redesenhar(); aoMudar(true); },
      // imagem JPEG (fundo branco) com o carimbo de quem assinou e quando
      paraJpeg: function (linhas) {
        var r = cv.getBoundingClientRect(), esc2 = Math.max(1, 900 / r.width), w = Math.round(r.width * esc2), hA = Math.round(r.height * esc2);
        var fs = 22, hT = linhas.length * fs * 1.4 + 16, out = document.createElement("canvas");
        out.width = w; out.height = hA + hT;
        var c = out.getContext("2d");
        c.fillStyle = "#fff"; c.fillRect(0, 0, w, out.height);
        c.scale(esc2, esc2);
        c.lineWidth = 2.6; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#0d1b33";
        tracos.forEach(function (t) { c.beginPath(); t.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); });
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.strokeStyle = "#c9ced6"; c.lineWidth = 2; c.beginPath(); c.moveTo(20, hA - 30); c.lineTo(w - 20, hA - 30); c.stroke();
        c.fillStyle = "#f1f3f6"; c.fillRect(0, hA, w, hT);
        c.fillStyle = "#222"; c.textBaseline = "top";
        linhas.forEach(function (l, i) { c.font = (i ? "" : "bold ") + fs + "px sans-serif"; c.fillText(l, 12, hA + 8 + i * fs * 1.4, w - 24); });
        return new Promise(function (ok, falha) { out.toBlob(function (b) { b ? ok(b) : falha(new Error("Falha ao preparar a assinatura.")); }, "image/jpeg", 0.9); });
      }
    };
  }

  // ---------- Serviço que não estava cadastrado ----------
  // O funcionário cria o serviço pelo app; no painel ele aparece marcado "criado pela equipe".
  function novoServico(depois, aviso) {
    var area = D.funcionario.area === "pintura" ? "pintura" : "eletrica";
    var j = A.janela((aviso ? '<div class="aviso">' + esc(aviso) + "</div>" : "") +
      '<label for="ns-cat">Tipo de serviço</label><select id="ns-cat"><option value="eletrica">⚡ Elétrica</option><option value="pintura">🖌️ Pintura</option></select>' +
      '<label for="ns-loja">Nº da loja (se for loja da rede)</label><input id="ns-loja" inputmode="numeric" maxlength="10" placeholder="Ex.: 236">' +
      '<p class="mudo peq" style="margin:4px 0 0">Com o nº da loja, o nome e o endereço entram sozinhos.</p>' +
      '<label for="ns-cli">Cliente (se não for loja)</label><input id="ns-cli" maxlength="200" placeholder="Ex.: Casa do Sr. João">' +
      '<label for="ns-end">Endereço</label><input id="ns-end" maxlength="300" placeholder="Rua, número, bairro, cidade">' +
      '<label for="ns-desc">O que vai ser feito *</label><textarea id="ns-desc" rows="3" maxlength="2000" placeholder="Ex.: Instalação de interruptor"></textarea>' +
      '<div id="ns-erro"></div><div class="acoes"><button class="bom grande" id="ns-ok">✔ Cadastrar serviço</button></div>',
      { titulo: "Serviço não cadastrado", fixa: true });
    var el = j.el;
    $("#ns-cat", el).value = area;
    $("#ns-ok", el).onclick = function () {
      var b = this, loja = $("#ns-loja", el).value.trim(), cli = $("#ns-cli", el).value.trim(), desc = $("#ns-desc", el).value.trim();
      var erro = function (m) { $("#ns-erro", el).innerHTML = '<div class="aviso erro">' + esc(m) + "</div>"; };
      if (!loja && !cli) { erro("Escreva o nº da loja ou o nome do cliente."); return; }
      if (!desc) { erro("Escreva o que vai ser feito."); return; }
      A.ocupado(b, true, "Cadastrando...");
      sb.rpc("criar_servico_func", {
        p_token: TOKEN, p_categoria: $("#ns-cat", el).value, p_descricao: desc,
        p_cliente: cli || null, p_endereco: $("#ns-end", el).value.trim() || null, p_loja_codigo: loja || null
      }).then(function (r) {
        if (r.error) throw r.error;
        return carregar().then(function () {
          j.fechar();
          A.avisar("Serviço cadastrado. O responsável já consegue ver.", "ok");
          if (depois) depois(r.data.id);
        });
      }).catch(function (e) { A.ocupado(b, false); erro(A.msgErro(e)); });
    };
  }

  // ---------- Relatório do serviço e lista de materiais ----------
  // o que chegou pelo "Compartilhar → AGE Ponto" (fotos/texto do WhatsApp): escolhe o serviço e abre o relatório com elas
  function abrirRecebido() {
    A.lerRecebido().then(function (rc) {
      if (!rc || (!rc.texto && !rc.arquivos.length)) return;
      if (!D.servicos.length) { A.avisar("Você não tem serviço aberto para anexar o que recebeu.", "erro"); return; }
      var j = A.janela('<div class="aviso peq" style="margin-top:0">⚠ Só continue se foi <b>você</b> que acabou de compartilhar isto. Se abriu sozinho, feche.</div>' +
        '<p>📥 Recebido: ' + (rc.arquivos.length ? "<b>" + rc.arquivos.length + " foto" + (rc.arquivos.length > 1 ? "s" : "") + "</b>" : "") +
        (rc.arquivos.length && rc.texto ? " e " : "") + (rc.texto ? "<b>texto</b>" : "") + ".</p>" +
        '<label for="rc-serv">Anexar ao relatório de qual serviço?</label><select id="rc-serv">' + opcoesServico(D.servicos[0].id, false) + "</select>" +
        '<p class="mudo peq">As fotos recebidas ficam marcadas como “recebida por compartilhamento” (não valem como foto tirada no local).</p>' +
        '<div class="acoes"><button class="bom grande" id="rc-ir">📝 Abrir relatório com o que chegou</button></div>', { titulo: "Recebido" });
      $("#rc-ir", j.el).onclick = function () { var sid = $("#rc-serv", j.el).value; j.fechar(); fluxoRelatorio(sid, rc); };
    });
  }
  function fluxoRelatorio(servicoId, recebido, concluirJa) {
    if (D.servicos.length && !D.servicos.some(function (x) { return !x.ajudante; })) { avisoBloqueio("👷 Você é <b>ajudante</b>: o relatório é do profissional que está com você."); return; }
    if (servicoId && (servicoPorId(servicoId) || {}).ajudante) servicoId = null;
    if (!D.servicos.length) {
      novoServico(function (id) { fluxoRelatorio(id); }, "Para enviar o relatório, primeiro diga qual é o serviço.");
      return;
    }
    if (!servicoId) servicoId = D.servicos[0].id;
    var fotos = [];
    var j = A.janela(
      '<label for="fr-serv">Serviço</label><select id="fr-serv">' + opcoesServico(servicoId, false) + "</select>" +
      '<label for="fr-tipo">Tipo de serviço</label><input id="fr-tipo" list="fr-tipos" maxlength="200" placeholder="Escolha ou escreva"><datalist id="fr-tipos"></datalist>' +
      '<label for="fr-desc">O que foi feito / o que precisa ser feito</label>' +
      '<textarea id="fr-desc" rows="4" maxlength="5000" placeholder="Descreva o serviço, medidas (m², metros de fio, número de pontos), problemas encontrados..."></textarea>' +
      '<label id="fr-mats-r">Materiais necessários</label><div id="fr-mats"></div><datalist id="fr-dl-mat"></datalist>' +
      '<button class="peq" id="fr-mais">+ Adicionar material</button>' +
      '<div id="fr-antes-caixa" class="oculto"><label>🏛️ Fotos ANTES do serviço (até 6)</label><input type="file" accept="image/*" multiple id="fr-arq-antes" class="oculto">' +
      '<div class="fotos" id="fr-fotos-antes"></div><button class="peq" id="fr-add-antes" style="margin-top:8px">📷 Fotos de ANTES</button>' +
      '<div id="fr-antes-ok" class="mudo peq oculto" style="margin-top:4px">✔ As fotos de antes já foram enviadas num relatório anterior.</div></div>' +
      '<label id="fr-fotos-r">Fotos (até 6)</label><input type="file" accept="image/*" multiple id="fr-arq" class="oculto">' +
      '<div class="fotos" id="fr-fotos"></div><button class="peq" id="fr-add-foto" style="margin-top:8px">📷 Adicionar fotos</button>' +
      '<label class="marca-linha"><input type="checkbox" id="fr-orc"> 🧾 Foi só a visita para o orçamento (o serviço ainda não foi feito)</label>' +
      '<label class="marca-linha"><input type="checkbox" id="fr-volta"> ↩️ Não terminei: preciso voltar (o chamado continua aberto)</label>' +
      '<div id="fr-volta-caixa" class="cartao oculto" style="margin-top:8px"><label for="fr-volta-data">Voltar em</label><input type="date" id="fr-volta-data">' +
      '<label for="fr-volta-falta">O que falta fazer</label><textarea id="fr-volta-falta" rows="2" placeholder="ex.: faltou o disjuntor de 20 A / a loja não liberou o acesso ao quadro"></textarea>' +
      '<p class="mudo peq" style="margin:4px 0 0">O serviço continua na sua lista até você concluir. Não abra outro: na volta, envie um novo relatório neste mesmo serviço.</p></div>' +
      '<label class="marca-linha"><input type="checkbox" id="fr-concl"> ✅ Serviço concluído (já foi executado)</label>' +
      '<div id="fr-assin-aviso" class="aviso oculto" style="margin-top:8px">✍️ Este serviço pede a <b>assinatura do responsável</b> no local.</div>' +
      '<div id="fr-assin" class="cartao oculto" style="margin-top:10px">' +
      '<h3 id="fr-assin-tit">✍️ Assinatura do responsável no local</h3><p class="mudo peq" id="fr-assin-txt" style="margin:4px 0 8px">Peça ao gerente (ou ao cliente) para assinar com o dedo.</p>' +
      '<div class="quadro-assin"><canvas id="fr-canvas" aria-label="Quadro de assinatura"></canvas><span class="linha-assin">assine aqui</span></div>' +
      '<div class="linha" style="margin-top:6px"><button class="peq" id="fr-limpar">↺ Limpar</button><span class="mudo mini dir" id="fr-assin-status"></span></div>' +
      '<label for="fr-assin-nome">Nome de quem assinou</label><input id="fr-assin-nome" maxlength="120" placeholder="Ex.: Carlos (gerente da loja)">' +
      '<label class="marca-linha" id="fr-sem-assin-l" style="font-weight:400"><input type="checkbox" id="fr-sem-assin"> <span id="fr-sem-assin-t">Responsável não está no local (enviar sem assinatura)</span></label></div>' +
      '<div id="fr-erro"></div><div class="acoes"><button class="bom grande" id="fr-enviar">✔ Enviar relatório</button></div>',
      { titulo: "Relatório e materiais", fixa: true });
    var el = j.el;

    // OS de prefeitura: itens do contrato (sem preço) entram primeiro na lista de materiais
    function itensContrato(s) { return (s && s.contrato_id && (D.itens_contrato || {})[s.contrato_id]) || []; }
    function ehPref() { var s = servicoPorId($("#fr-serv", el).value); return !!(s && s.prefeitura); }
    function atualizarListas() {
      var s = servicoPorId($("#fr-serv", el).value), c = s ? s.categoria : "eletrica", pref = !!(s && s.prefeitura);
      $("#fr-tipos", el).innerHTML = TIPOS_SERVICO[c].map(function (t) { return '<option value="' + esc(t) + '">'; }).join("");
      $("#fr-dl-mat", el).innerHTML = itensContrato(s).map(function (t) {
        return '<option value="' + esc(t.descricao) + '">' + esc((t.codigo ? t.codigo + " · " : "") + (t.un || "")) + "</option>";
      }).join("") + materiaisDe(c).map(function (m) { return '<option value="' + esc(m.item) + '">'; }).join("");
      $("#fr-mats-r", el).textContent = pref ? "Serviços executados e materiais usados (quantidades)" : "Materiais necessários";
      $("#fr-antes-caixa", el).classList.toggle("oculto", !pref);
      $("#fr-antes-ok", el).classList.toggle("oculto", !(pref && s.tem_fotos_antes));
      $("#fr-fotos-r", el).textContent = pref ? "🏛️ Fotos DEPOIS (serviço pronto, até 6)" : $("#fr-orc", el) && $("#fr-orc", el).checked ? "📐 Fotos do ORÇAMENTO (local, medidas — até 6)" : "🔧 Fotos do SERVIÇO REALIZADO (até 6)";
      var ret = /^🔁 RETORNO/.test(String(s.descricao || "").split("\n")[0]);   // retorno (reparo): a foto de ANTES o responsável já tem; aqui vai o DEPOIS
      if (ret && !pref) $("#fr-fotos-r", el).textContent = "🔁 RETORNO — fotos do DEPOIS do reparo (obrigatórias para concluir, até 6)";
      $("#fr-add-foto", el).textContent = pref ? "📷 Fotos de DEPOIS" : ret ? "📷 Fotos de DEPOIS do reparo" : "📷 Adicionar fotos";
      $("#fr-assin-tit", el).textContent = pref ? "✍️ Assinatura do fiscal da prefeitura" : "✍️ Assinatura do responsável no local";
      $("#fr-assin-txt", el).textContent = pref ? "Peça ao fiscal da prefeitura para assinar com o dedo." : "Peça ao gerente (ou ao cliente) para assinar com o dedo.";
      $("#fr-assin-nome", el).placeholder = pref ? "Nome do fiscal" : "Ex.: Carlos (gerente da loja)";
      if (pref && s.fiscal && !$("#fr-assin-nome", el).value) $("#fr-assin-nome", el).value = s.fiscal;
      $("#fr-sem-assin-t", el).textContent = pref ? "Fiscal não está no local (enviar sem assinatura)" : "Responsável não está no local (enviar sem assinatura)";
      $("#fr-assin-aviso", el).innerHTML = pref ? "✍️ OS da prefeitura: colha a <b>assinatura do fiscal</b>." : "✍️ Este serviço pede a <b>assinatura do responsável</b> no local.";
      // unidade do item do contrato entra sozinha ao escolher o item
      $$(".mat", el).forEach(ligarUnidade);
    }
    function ligarUnidade(d) {
      var inp = $(".m-item", d);
      var sel = $(".m-un", d);
      function aprender() {
        var s = servicoPorId($("#fr-serv", el).value);
        if (s && s.prefeitura) return;
        var c = s ? s.categoria : "eletrica", v = inp.value.trim();
        if (!v) return;
        var igual = materiaisDe(c).filter(function (m) { return m.item.toLowerCase() === v.toLowerCase(); })[0];
        guardarMat(c, igual ? igual.item : v, sel.value);
        if (!igual) atualizarListas();
      }
      sel.onchange = aprender;
      inp.onchange = function () {
        var s = servicoPorId($("#fr-serv", el).value);
        var it = itensContrato(s).filter(function (t) { return t.descricao === inp.value.trim(); })[0];
        if (!it && !(s && s.prefeitura)) {
          // material já usado antes: a unidade vem junto
          var v = inp.value.trim().toLowerCase();
          it = materiaisDe(s ? s.categoria : "eletrica").filter(function (m) { return m.un && m.item.toLowerCase() === v; })[0];
          if (it) it = { un: it.un };
        }
        if (it && it.un) {
          if (!Array.prototype.some.call(sel.options, function (o) { return o.value === it.un; })) sel.insertAdjacentHTML("beforeend", "<option>" + esc(it.un) + "</option>");
          sel.value = it.un;
        }
        aprender();
      };
    }

    function novaLinha() {
      var d = document.createElement("div");
      d.className = "mat";
      d.innerHTML = '<input class="m-item" list="fr-dl-mat" placeholder="Material" maxlength="200" aria-label="Material">' +
        '<input class="m-qtd" inputmode="decimal" placeholder="Qtd" aria-label="Quantidade">' +
        '<select class="m-un" aria-label="Unidade">' + UNIDADES.map(function (u) { return "<option>" + u + "</option>"; }).join("") + "</select>" +
        '<button class="m-tirar" aria-label="Remover material">✕</button>';
      $(".m-tirar", d).onclick = function () { d.remove(); };
      $("#fr-mats", el).appendChild(d);
      ligarUnidade(d);
      return d;
    }
    novaLinha();
    atualizarListas();
    $("#fr-serv", el).onchange = atualizarListas;
    // GPS no carimbo das fotos da OS da prefeitura (comprova o local)
    var posRel = null;
    if (navigator.geolocation && D.servicos.some(function (x) { return x.prefeitura; })) navigator.geolocation.getCurrentPosition(function (p) { posRel = p; }, function () {}, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    $("#fr-mais", el).onclick = function () { $(".m-item", novaLinha()).focus(); };

    var fotosAntes = [];
    function seletorFotos(lista, idCaixa, idArq, idBotao, rotulo) {
      function desenhar() {
        $(idCaixa, el).innerHTML = lista.map(function (f, i) {
          return '<div class="foto"><img alt="" src="' + f.url + '"><button class="et" data-i="' + i + '" style="border:0;width:100%;min-height:0;padding:2px;border-radius:0">remover</button></div>';
        }).join("");
        $$("[data-i]", $(idCaixa, el)).forEach(function (b) {
          b.onclick = function () { var f = lista.splice(Number(b.dataset.i), 1)[0]; URL.revokeObjectURL(f.url); desenhar(); };
        });
        $(idBotao, el).classList.toggle("oculto", lista.length >= 6);
      }
      var arq = $(idArq, el);
      $(idBotao, el).onclick = function () { arq.value = ""; arq.click(); };
      arq.onchange = function () { adicionar(arq.files, false); };
      // recebida = veio pelo "Compartilhar" (WhatsApp...): o carimbo avisa que não foi tirada pelo app no local
      function adicionar(arquivos, recebida) {
        var novas = Array.prototype.slice.call(arquivos || [], 0, 6 - lista.length);
        var b = $(idBotao, el), txt = b.textContent, s = servicoPorId($("#fr-serv", el).value), pref = !!(s && s.prefeitura);
        A.ocupado(b, true, "Preparando...");
        var linhas = ["AGE ELÉTRICA E PINTURA · " + (pref ? "PREFEITURA · FOTO " + rotulo() : "RELATÓRIO") + (recebida ? " · FOTO RECEBIDA POR COMPARTILHAMENTO" : ""),
          D.funcionario.nome + " · " + (recebida ? "anexada em " : "") + new Date().toLocaleString("pt-BR")];
        if (pref) {
          linhas.push((s.protocolo ? "OS " + s.protocolo + " · " : "") + s.cliente);
          linhas.push(posRel ? "GPS " + posRel.coords.latitude.toFixed(6) + ", " + posRel.coords.longitude.toFixed(6) + " (±" + Math.round(posRel.coords.accuracy) + " m)" : "SEM GPS");
        }
        novas.reduce(function (p, f) {
          return p.then(function () {
            return A.prepararFoto(f, linhas, 1400).then(function (blob) {
              lista.push({ blob: blob, url: URL.createObjectURL(blob), caminho: null, enviada: false });
            });
          });
        }, Promise.resolve()).catch(function (e) { A.avisar(A.msgErro(e), "erro"); }).then(function () { A.ocupado(b, false); b.textContent = txt; desenhar(); });
      }
      return { adicionar: adicionar };
    }
    var selDepois = seletorFotos(fotos, "#fr-fotos", "#fr-arq", "#fr-add-foto", function () { return "DEPOIS"; });
    if (recebido) {
      if (recebido.texto && !$("#fr-desc", el).value) $("#fr-desc", el).value = recebido.texto.slice(0, 5000);
      if (recebido.arquivos && recebido.arquivos.length) selDepois.adicionar(recebido.arquivos, true);
    }
    seletorFotos(fotosAntes, "#fr-fotos-antes", "#fr-arq-antes", "#fr-add-antes", function () { return "ANTES"; });

    var quadro = quadroAssinatura($("#fr-canvas", el), function (vazio) {
      assin = null;  // mudou o desenho: gera a imagem de novo no envio
      $("#fr-assin-status", el).textContent = vazio ? "" : "✔ assinado";
    });
    var assin = null;
    // a assinatura só aparece nos serviços em que o dono ligou "pedir assinatura" no painel
    function pedeAssin() { var sv = servicoPorId($("#fr-serv", el).value); return !!(sv && sv.pede_assinatura); }
    function mostrarAssin(rolar) {
      var concl = $("#fr-concl", el).checked, obrig = pedeAssin(), ver = concl && obrig;
      $("#fr-assin", el).classList.toggle("oculto", !ver);
      $("#fr-assin-aviso", el).classList.toggle("oculto", !(concl && obrig));
      $("#fr-sem-assin-l", el).classList.toggle("oculto", !obrig);
      if (ver) { quadro.ajustar(); if (rolar) $("#fr-assin", el).scrollIntoView({ behavior: "smooth", block: "center" }); }
    }
    function mostrarVolta() { $("#fr-volta-caixa", el).classList.toggle("oculto", !$("#fr-volta", el).checked); }
    $("#fr-concl", el).onchange = function () { if (this.checked) { $("#fr-orc", el).checked = false; $("#fr-volta", el).checked = false; mostrarVolta(); } mostrarAssin(true); atualizarListas(); };
    $("#fr-orc", el).onchange = function () { if (this.checked) { $("#fr-concl", el).checked = false; $("#fr-volta", el).checked = false; mostrarVolta(); mostrarAssin(false); } atualizarListas(); };
    $("#fr-volta", el).onchange = function () {
      if (this.checked) { $("#fr-concl", el).checked = false; $("#fr-orc", el).checked = false; if (!$("#fr-volta-data", el).value) { var d = new Date(); d.setDate(d.getDate() + 1); $("#fr-volta-data", el).value = A.isoLocal(d); } }
      mostrarVolta(); mostrarAssin(false); atualizarListas();
    };
    // serviço que pede orçamento ("FAZER ORÇAMENTO", "orçar materiais..."): já vem marcado como visita de orçamento
    function sugerirOrc() {
      var sv = servicoPorId($("#fr-serv", el).value);
      $("#fr-orc", el).checked = !!(sv && !sv.prefeitura && etapaDe(sv) === "orcamento");
      if ($("#fr-orc", el).checked) { $("#fr-concl", el).checked = false; $("#fr-volta", el).checked = false; mostrarVolta(); }
      atualizarListas();
    }
    sugerirOrc();
    if (concluirJa) { $("#fr-orc", el).checked = false; $("#fr-concl", el).checked = true; $("#fr-concl", el).onchange(); }
    $("#fr-serv", el).addEventListener("change", function () { sugerirOrc(); mostrarAssin(false); });
    $("#fr-limpar", el).onclick = function () { quadro.limpar(); };
    $("#fr-sem-assin", el).onchange = function () { $(".quadro-assin", el).style.opacity = this.checked ? ".35" : "1"; };

    $("#fr-enviar", el).onclick = function () {
      var b = this;
      var materiais = $$(".mat", el).map(function (d) {
        return { item: $(".m-item", d).value.trim(), qtd: A.lerNumero($(".m-qtd", d).value), un: $(".m-un", d).value };
      }).filter(function (m) { return m.item; });
      var tipoServ = $("#fr-tipo", el).value.trim(), desc = $("#fr-desc", el).value.trim();
      var concl = $("#fr-concl", el).checked, orc = !concl && $("#fr-orc", el).checked, volta = !concl && !orc && $("#fr-volta", el).checked;
      // relatório com fotos do serviço e sem marcar nada: pergunta, para o chamado não ficar preso na lista
      if (!concl && !orc && !volta && fotos.length && (!servicoPorId($("#fr-serv", el).value) || !servicoPorId($("#fr-serv", el).value).prefeitura) &&
          A.confirmar("Esse serviço já foi CONCLUÍDO?\n\nOK = sim, concluído (sai da sua lista).\nCancelar = não, ainda vou continuar.")) {
        $("#fr-concl", el).checked = true; concl = true;
        if (pedeAssin()) {   // precisa da assinatura: mostra o quadro e deixa enviar de novo
          $("#fr-orc", el).checked = false; mostrarAssin(true); atualizarListas();
          $("#fr-erro", el).innerHTML = '<div class="aviso">Marcado como concluído. Falta a assinatura do responsável (ou marque “Responsável não está no local”). Depois toque em Enviar.</div>'; return;
        }
      }
      if (!tipoServ && !desc) { $("#fr-erro", el).innerHTML = '<div class="aviso erro">Escreva o tipo de serviço ou a descrição.</div>'; return; }
      // "não terminei": o relatório leva a marca ↩️ NÃO TERMINEI (o painel da AGE lê e mostra "precisa voltar"); o serviço não é concluído
      if (volta) {
        var vd = $("#fr-volta-data", el).value, vf = $("#fr-volta-falta", el).value.trim();
        if (!vd) { $("#fr-erro", el).innerHTML = '<div class="aviso erro">Escolha o dia em que vai voltar.</div>'; return; }
        if (!vf) { $("#fr-erro", el).innerHTML = '<div class="aviso erro">Escreva o que falta fazer.</div>'; return; }
        desc = "↩️ NÃO TERMINEI — voltar em " + vd.slice(8, 10) + "/" + vd.slice(5, 7) + "/" + vd.slice(0, 4) + ". Falta: " + vf.replace(/\s*\n+\s*/g, " ") + (desc ? "\n" + desc : "");
      }
      var sPref = servicoPorId($("#fr-serv", el).value), pref = !!(sPref && sPref.prefeitura);
      if (pref && concl && !fotosAntes.length && !sPref.tem_fotos_antes) {
        $("#fr-erro", el).innerHTML = '<div class="aviso erro">OS da prefeitura: falta a foto de <b>ANTES</b> do serviço.</div>'; return;
      }
      if (pref && concl && !fotos.length) {
        $("#fr-erro", el).innerHTML = '<div class="aviso erro">OS da prefeitura: falta a foto de <b>DEPOIS</b> (serviço pronto).</div>'; return;
      }
      // fechamento só com prova: concluir pede as fotos do serviço realizado
      if (!pref && concl && !fotos.length) {
        $("#fr-erro", el).innerHTML = '<div class="aviso erro">Para <b>concluir</b>, tire as <b>fotos do serviço realizado</b>. Se foi só a visita para orçar, marque “Foi só a visita para o orçamento”.</div>'; return;
      }
      var s0pre = servicoPorId($("#fr-serv", el).value);
      var obrig = pedeAssin(), visivel = concl && obrig;
      var semAssin = obrig && $("#fr-sem-assin", el).checked, nomeAssin = $("#fr-assin-nome", el).value.trim();
      var usarAssin = visivel && !semAssin && !quadro.vazio();
      if (concl && obrig && !semAssin && quadro.vazio()) {
        $("#fr-erro", el).innerHTML = '<div class="aviso erro">' + (pref ? "Falta a assinatura do fiscal. Se ele não estiver, marque “Fiscal não está no local”." :
          "Falta a assinatura do responsável. Se ele não estiver, marque “Responsável não está no local”.") + "</div>"; return;
      }
      if (usarAssin && !nomeAssin) { $("#fr-erro", el).innerHTML = '<div class="aviso erro">Escreva o nome de quem assinou.</div>'; $("#fr-assin-nome", el).focus(); return; }
      if (concl && !pref && s0pre && etapaDe(s0pre) === "orcamento" && !A.confirmar("⚠️ Este serviço está marcado como 📐 ORÇAMENTO (não executar). Se você só visitou e orçou, cancele e marque “Foi só a visita para o orçamento”. Concluir mesmo assim?")) return;
      if (concl && !A.confirmar("Marcar o serviço como CONCLUÍDO? Ele sai da sua lista.")) return;
      if (orc && !A.confirmar("Enviar como VISITA DE ORÇAMENTO? O serviço sai da sua lista e fica aguardando a aprovação do orçamento.")) return;
      $("#fr-erro", el).innerHTML = "";
      A.ocupado(b, true, "Enviando...");
      var hoje = A.isoLocal(new Date());
      fotos.forEach(function (f) { if (!f.caminho) f.caminho = TOKEN + "/" + hoje + "/rel-" + A.uuid() + ".jpg"; });
      if (!pref) fotosAntes.length = 0;
      fotosAntes.forEach(function (f) { if (!f.caminho) f.caminho = TOKEN + "/" + hoje + "/antes-" + A.uuid() + ".jpg"; });
      var s0 = servicoPorId($("#fr-serv", el).value);
      var pAssin = !usarAssin ? Promise.resolve(null) : (assin ? Promise.resolve(assin) : quadro.paraJpeg([
        "Assinado por " + nomeAssin + (pref ? " (fiscal)" : "") + " · " + new Date().toLocaleString("pt-BR"),
        (s0 ? (s0.protocolo ? "OS " + s0.protocolo + " · " : "") + s0.cliente + " · " : "") + "Funcionário: " + D.funcionario.nome
      ]).then(function (blob) { assin = { blob: blob, caminho: TOKEN + "/" + hoje + "/assin-" + A.uuid() + ".jpg", enviada: false }; return assin; }));
      pAssin.then(function (a) {
        return fotosAntes.concat(fotos, a ? [a] : []).reduce(function (p, f) { return p.then(function () { return enviarFoto(f); }); }, Promise.resolve()).then(function () { return a; });
      }).then(function (a) {
        var args = {
          p_token: TOKEN, p_servico_id: $("#fr-serv", el).value, p_tipo_servico: tipoServ, p_descricao: desc,
          p_materiais: materiais, p_fotos: fotos.map(function (f) { return f.caminho; }), p_concluido: concl,
          p_assinatura: a ? a.caminho : null, p_assinado_por: a ? nomeAssin : null
        };
        if (pref) args.p_fotos_antes = fotosAntes.map(function (f) { return f.caminho; });
        if (orc) args.p_orcamento = true;
        return sb.rpc("enviar_relatorio", args);
      }).then(function (r) {
        if (r.error) throw r.error;
        j.fechar();
        A.avisar("Relatório enviado. Obrigado!", "ok");
        var sidEnv = $("#fr-serv", el).value;
        guardarRel(sidEnv, { concl: !!concl, orc: !!orc, volta: !!volta });
        carregar().then(function () {
          // enviou sem concluir e sem "preciso voltar" / "só orçamento": o serviço continua na lista — avisa em destaque
          if (concl || orc || volta || !servicoPorId(sidEnv)) return;
          var ja = A.janela('<div class="aviso erro" style="margin-top:0"><b>⚠️ Este serviço CONTINUA EM ANDAMENTO.</b><br>O relatório foi enviado, mas o serviço <b>não foi marcado como concluído</b>, por isso ele segue na sua lista.</div>' +
            '<p>Já terminou o serviço?</p><div class="acoes"><button class="prim" id="rs-concl">✅ Concluir agora</button><button id="rs-nao">Ainda não terminei</button></div>', { titulo: "Relatório enviado" });
          $("#rs-concl", ja.el).onclick = function () { ja.fechar(); fluxoRelatorio(sidEnv, null, true); };
          $("#rs-nao", ja.el).onclick = function () { ja.fechar(); };
        });
      }).catch(function (e) {
        A.ocupado(b, false);
        b.innerHTML = "↻ Tentar enviar de novo";
        $("#fr-erro", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>";
      });
    };
  }

  iniciar();
})();
