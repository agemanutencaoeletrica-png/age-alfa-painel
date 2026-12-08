// Painel do dono — 📁 FOTOS NO COMPUTADOR: salva sozinho as fotos dos serviços executados numa pasta do computador,
// uma subpasta por serviço: "AAAA-MM-DD - Chamado 476315 - Loja 711 – Shopping Estacao" (data do serviço, nº do chamado e loja).
// Dentro: antes-01.jpg, servico-01.jpg... (e orcamento-01.jpg quando é visita de orçamento).
// Usa o recurso do navegador "acesso a pasta" (Chrome ou Edge no computador). Você escolhe a pasta uma vez; o app lembra.
// Só salva com o painel aberto no computador. O navegador pede para liberar a pasta de novo a cada vez que é aberto (1 clique).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;
  var P = null, ocupado = false;
  var LOCAL_FEITOS = "age_pasta_feitos", LOCAL_CFG = "age_pasta_cfg", LOCAL_HASH = "age_pasta_hash";

  function suportado() { return !!window.showDirectoryPicker && !!window.indexedDB; }
  // ---------- lembrar a pasta (IndexedDB guarda o "atalho" da pasta) ----------
  function bd() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open("age_pasta", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    });
  }
  function lerPasta() { return bd().then(function (d) { return new Promise(function (ok) { var q = d.transaction("kv").objectStore("kv").get("pasta"); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; }); }).catch(function () { return null; }); }
  function gravarPasta(h) { return bd().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction("kv", "readwrite"); if (h) t.objectStore("kv").put(h, "pasta"); else t.objectStore("kv").delete("pasta"); t.oncomplete = ok; t.onerror = function () { no(t.error); }; }); }); }
  function cfg() { try { var o = JSON.parse(localStorage.getItem(LOCAL_CFG) || "{}") || {}; return { dias: o.dias === undefined ? 30 : o.dias, auto: o.auto !== false }; } catch (e) { return { dias: 30, auto: true }; } }
  function gravarCfg(o) { try { localStorage.setItem(LOCAL_CFG, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  function feitos() { try { return JSON.parse(localStorage.getItem(LOCAL_FEITOS) || "{}") || {}; } catch (e) { return {}; } }
  function gravarFeitos(f) { try { localStorage.setItem(LOCAL_FEITOS, JSON.stringify(f)); } catch (e) { /* sem armazenamento */ } }
  // impressão digital da foto (SHA-256): a mesma foto lançada em dois chamados do mesmo serviço vai uma vez só para a pasta
  function hashes() { try { return JSON.parse(localStorage.getItem(LOCAL_HASH) || "{}") || {}; } catch (e) { return {}; } }
  function gravarHashes(h) { try { localStorage.setItem(LOCAL_HASH, JSON.stringify(h)); } catch (e) { /* sem armazenamento */ } }
  function impressao(blob) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve("");
    return blob.arrayBuffer().then(function (b) { return crypto.subtle.digest("SHA-256", b); }).then(function (d) {
      return Array.prototype.map.call(new Uint8Array(d), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
    }).catch(function () { return ""; });
  }
  function permissao(h, pedir) {
    var op = { mode: "readwrite" };
    return Promise.resolve(h.queryPermission(op)).then(function (p) { return p === "granted" || !pedir ? p : h.requestPermission(op); });
  }

  // ---------- o que salvar ----------
  function limpar(t) { return String(t || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").replace(/[. ]+$/, "").trim().slice(0, 90); }
  function dataExec(s, rel) {
    if (s.concluido_em) return new Date(s.concluido_em);
    var rs = rel.filter(function (r) { return r.servico_id === s.id && r.concluido; });
    return new Date(rs.length ? rs[0].criado_em : s.criado_em);
  }
  function nomePasta(s, o, d) {
    var cl = String(o.cliente || "Servico"), ch = o.chamado ? "Chamado " + o.chamado + " - " : "";
    return limpar(A.isoLocal(d) + " - " + ch + cl);
  }
  // lista de { caminho, pasta, arquivo }
  function tarefas(dias) {
    var S = P.S, limite = dias ? Date.now() - dias * 864e5 : 0, out = [], contPasta = {};
    var ordem = (S.serv || []).slice().sort(function (a, b) { return String(a.criado_em).localeCompare(String(b.criado_em)) || String(a.id).localeCompare(String(b.id)); });
    ordem.forEach(function (s) {
      if (s.status !== "concluido") return;
      var d = dataExec(s, S.rel || []); if (d.getTime() < limite) return;
      var o = P.porId(S.obras, s.obra_id) || {}, pasta = nomePasta(s, o, d);
      var rels = (S.rel || []).filter(function (x) { return x.servico_id === s.id; }).sort(function (a, b) { return String(a.criado_em).localeCompare(String(b.criado_em)); });
      var cont = contPasta[pasta] = contPasta[pasta] || { antes: 0, servico: 0, orcamento: 0 };
      var add = function (lista, tipo) {
        (lista || []).forEach(function (cam) {
          var m = String(cam).match(/\.([a-z0-9]{3,4})$/i), ext = m ? m[1].toLowerCase() : "jpg"; cont[tipo]++;
          var id = String(cam).replace(/\.[a-z0-9]{3,4}$/i, "").replace(/[^a-z0-9]/gi, "").slice(-6).toLowerCase();
          out.push({ caminho: cam, pasta: pasta, id: id, arquivo: tipo + "-" + (cont[tipo] < 10 ? "0" : "") + cont[tipo] + "-" + id + "." + ext });
        });
      };
      rels.forEach(function (x) { if (x.orcamento) { add(x.fotos_antes, "orcamento"); add(x.fotos, "orcamento"); } else { add(x.fotos_antes, "antes"); add(x.fotos, "servico"); } });
    });
    return out;
  }
  // a foto já está na pasta? (procura pelo código curto dela no nome, mesmo que o número da sequência tenha mudado)
  function existe(dir, t) {
    var marca = "-" + t.id + ".";
    return (async function () { try { for await (var e of dir.values()) { if (e.kind === "file" && e.name.indexOf(marca) >= 0) return true; } } catch (err) { /* sem listagem */ } return false; })();
  }
  function salvar(raiz, lote, feito, prog) {
    var hs = hashes();
    // links assinados de 50 em 50
    var n = 0, ok = 0, falhas = 0;
    var blocos = []; for (var i = 0; i < lote.length; i += 50) blocos.push(lote.slice(i, i + 50));
    return blocos.reduce(function (pr, bl) {
      return pr.then(function () {
        return Promise.resolve(P.sb.storage.from("fotos").createSignedUrls(bl.map(function (t) { return t.caminho; }), 900)).then(function (r) {
          var us = {}; ((r && r.data) || r || []).forEach(function (x) { if (x && x.signedUrl) us[x.path] = x.signedUrl; });
          return bl.reduce(function (p2, t) {
            return p2.then(function () {
              n++; if (prog) prog(n, lote.length);
              if (!us[t.caminho]) { falhas++; return null; }
              return raiz.getDirectoryHandle(t.pasta, { create: true }).then(function (dir) {
                return existe(dir, t).then(function (ja) {
                  if (ja) { feito[t.caminho] = 1; return null; }
                  return fetch(us[t.caminho]).then(function (rs) { if (!rs.ok) throw new Error("HTTP " + rs.status); return rs.blob(); }).then(function (b) {
                    return impressao(b).then(function (hx) {
                      var chave = hx ? t.pasta + "|" + hx : "";
                      if (chave && hs[chave]) { feito[t.caminho] = 1; return "repetida"; }   // mesma foto já está nesta pasta
                      return dir.getFileHandle(t.arquivo, { create: true }).then(function (fh) { return fh.createWritable(); }).then(function (w) { return w.write(b).then(function () { return w.close(); }); }).then(function () { if (chave) hs[chave] = 1; return "gravada"; });
                    });
                  }).then(function (res) { if (res === "gravada") { feito[t.caminho] = 1; ok++; } });
                });
              }).catch(function () { falhas++; });
            });
          }, Promise.resolve());
        });
      });
    }, Promise.resolve()).then(function () { gravarHashes(hs); return { ok: ok, falhas: falhas }; });
  }
  // salva o que ainda não foi salvo; devolve { ok, falhas, total }
  function sincronizar(h, prog) {
    if (ocupado) return Promise.resolve({ ok: 0, falhas: 0, total: 0, ocupado: true });
    ocupado = true;
    var f = feitos(), todas = tarefas(cfg().dias);
    return nomesNaPasta(h).then(function (nomes) {
      // subpasta que não existe mais na pasta do computador (apagada ou nunca criada): salva de novo, mesmo que o app já tenha marcado como feita
      if (nomes) {
        var hs = hashes(), sumidas = {};
        todas.forEach(function (t) { if (!nomes[t.pasta]) sumidas[t.pasta] = 1; });
        Object.keys(hs).forEach(function (k) { if (sumidas[k.split("|")[0]]) delete hs[k]; });
        gravarHashes(hs);
        todas.forEach(function (t) { if (sumidas[t.pasta]) delete f[t.caminho]; });
      }
      return todas.filter(function (t) { return !f[t.caminho]; });
    }).then(function (pend) {
    if (!pend.length) { ocupado = false; return { ok: 0, falhas: 0, total: 0 }; }
    return salvar(h, pend, f, prog).then(function (r) { gravarFeitos(f); ocupado = false; r.total = pend.length; return r; }, function (e) { gravarFeitos(f); ocupado = false; throw e; });
    }).catch(function (e) { ocupado = false; throw e; });
  }
  // nomes das subpastas que existem hoje na pasta escolhida (null se não deu para listar)
  function nomesNaPasta(h) {
    return (async function () { try { var o = {}; for await (var e of h.values()) { if (e.kind === "directory") o[e.name] = 1; } return o; } catch (err) { return null; } })();
  }

  // ---------- janela ----------
  function abrir(ctx) {
    P = ctx;
    if (!suportado()) {
      A.janela('<div class="aviso">Este recurso funciona no <b>Google Chrome ou Microsoft Edge no computador</b>. No celular e em outros navegadores o navegador não permite salvar numa pasta.</div>', { titulo: "📁 Fotos no computador" });
      return;
    }
    lerPasta().then(function (h) { tela(h); });
  }
  function tela(h) {
    var c = cfg();
    var j = A.janela('<p class="peq mudo" style="margin-top:0">O app salva as fotos dos serviços <b>executados</b> numa pasta do computador, uma subpasta por serviço: <b>data - Chamado - Loja</b> (ex.: <code>2026-12-07 - Chamado 476315 - Loja 711 – Shopping Estacao</code>), com as fotos <code>antes-01.jpg</code>, <code>servico-01.jpg</code>...</p>' +
      '<div class="cartao" style="margin:6px 0"><b>Pasta:</b> <span id="pf-nome">' + (h ? esc(h.name) : "ainda não escolhida") + '</span>' +
      '<div class="acoes"><button class="prim" id="pf-esc">' + (h ? "Trocar a pasta" : "📁 Escolher a pasta") + '</button>' + (h ? '<button id="pf-salvar">⬇️ Salvar agora</button>' : "") + '</div></div>' +
      '<label for="pf-dias">Salvar os serviços dos últimos</label><select id="pf-dias"><option value="30">30 dias</option><option value="90">90 dias</option><option value="365">1 ano</option><option value="0">todos</option></select>' +
      '<label class="marca-linha"><input type="checkbox" id="pf-auto"' + (c.auto ? " checked" : "") + '> Salvar sozinho as fotos novas quando eu abrir o painel</label>' +
      '<div id="pf-st" class="peq" style="margin-top:8px"></div>' +
      (h ? '<div class="acoes"><button class="peq" id="pf-refazer">Salvar tudo de novo</button><button class="peq perigo" id="pf-desligar">Desligar</button></div>' : ""), { titulo: "📁 Fotos no computador", larga: true }), el = j.el;
    $("#pf-dias", el).value = String(c.dias);
    var st = function (t) { $("#pf-st", el).innerHTML = t; };
    $("#pf-dias", el).onchange = function () { c.dias = Number(this.value); gravarCfg(c); };
    $("#pf-auto", el).onchange = function () { c.auto = this.checked; gravarCfg(c); };
    $("#pf-esc", el).onclick = function () {
      window.showDirectoryPicker({ mode: "readwrite", id: "age-fotos" }).then(function (nh) { return gravarPasta(nh).then(function () { j.fechar(); tela(nh); }); })
        .catch(function (e) { if (e && e.name !== "AbortError") A.avisar("Não foi possível usar essa pasta: " + (e.message || e), "erro"); });
    };
    if (!h) return;
    $("#pf-salvar", el).onclick = function () {
      var b = this; A.ocupado(b, true, "Salvando...");
      permissao(h, true).then(function (p) {
        if (p !== "granted") throw new Error("Pasta não liberada. Toque em Permitir.");
        return sincronizar(h, function (n, t) { st("⏳ Salvando foto " + n + " de " + t + "..."); });
      }).then(function (r) {
        A.ocupado(b, false);
        st(r.ocupado ? "Já está salvando, aguarde." : !r.total ? "✅ Tudo em dia: nenhuma foto nova para salvar." : "✅ " + r.ok + " foto(s) salva(s)" + (r.falhas ? " · ⚠️ " + r.falhas + " não salvas (tente de novo)" : "") + ".");
      }).catch(function (e) { A.ocupado(b, false); st('<span style="color:var(--critico)">' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</span>"); });
    };
    $("#pf-refazer", el).onclick = function () { if (!A.confirmar("Salvar de novo todas as fotos do período? (as que já existem na pasta não são repetidas)")) return; gravarFeitos({}); gravarHashes({}); st("Pronto: toque em Salvar agora."); };
    $("#pf-desligar", el).onclick = function () { if (!A.confirmar("Desligar? As fotos já salvas ficam na pasta.")) return; gravarFeitos({}); gravarHashes({}); gravarPasta(null).then(function () { j.fechar(); A.avisar("Desligado"); }); };
  }
  // ao abrir o painel: se a pasta já está liberada, salva as fotos novas em silêncio.
  // Se o navegador pediu para liberar de novo (acontece a cada vez que abre), mostra um botão de 1 toque (o navegador só deixa liberar com um toque seu).
  function auto(ctx, box) {
    P = ctx;
    if (!suportado() || !cfg().auto || ocupado) return;
    var msg = function (html, bt) {
      if (!box) return;
      box.innerHTML = html ? '<div class="aviso" style="margin-bottom:12px">' + html + (bt ? ' <button class="prim" id="pf-lib">' + bt + "</button>" : "") + "</div>" : "";
    };
    var rodar = function (h, manual) {
      return sincronizar(h, manual ? function (n, t) { msg("⏳ Salvando foto " + n + " de " + t + " na pasta do computador..."); } : null).then(function (r) {
        if (r && r.ok) { A.avisar("📁 " + r.ok + " foto(s) salva(s) na pasta do computador", "ok"); }
        msg(manual ? (r && r.ok ? "✅ " + r.ok + " foto(s) salva(s) na pasta do computador." : "✅ Pasta em dia.") : "");
        if (manual) setTimeout(function () { msg(""); }, 6000);
      });
    };
    lerPasta().then(function (h) {
      if (!h) { msg("📁 <b>Fotos dos serviços no computador:</b> a pasta ainda não foi escolhida.", "Escolher a pasta"); if (box && $("#pf-lib", box)) $("#pf-lib", box).onclick = function () { abrir(ctx); }; return; }
      return permissao(h, false).then(function (p) {
        if (p === "granted") return rodar(h, false);
        msg("📁 <b>Fotos dos serviços no computador:</b> toque para liberar a pasta “" + esc(h.name) + "” e salvar as fotos novas.", "Liberar e salvar");
        var liberar = function () {
          permissao(h, true).then(function (p2) {
            if (p2 !== "granted") { msg("Pasta não liberada. Toque em Permitir quando o navegador perguntar.", "Tentar de novo"); if ($("#pf-lib", box)) $("#pf-lib", box).onclick = liberar; return null; }
            return rodar(h, true);
          }).catch(function (e) { msg("⚠️ " + esc(e.message || e)); });
        };
        if (box && $("#pf-lib", box)) $("#pf-lib", box).onclick = liberar;
      });
    }).catch(function () { /* sem pasta */ });
  }

  window.AGE_PASTA = { abrir: abrir, auto: auto, tarefas: function (ctx, dias) { P = ctx; return tarefas(dias || 0); }, suportado: suportado };
})();
