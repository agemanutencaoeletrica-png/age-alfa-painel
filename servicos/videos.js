// Painel (app dos Parceiros BH) — aba 🎬 COMO USAR: vídeos curtos (todos têm narração) com a legenda de cada passo ao lado, sincronizada com o vídeo.
// Os vídeos usam dados de exemplo. Para refazer: gravar de novo e ajustar os tempos [segundo, texto] abaixo.
(function () {
  "use strict";
  var A = window.AGE;
  var VIDEOS = [
    // [arquivo em videos/, título, descrição, [[segundo, texto], ...]]
    ["chamados-bh-voz-feminina", "Chamados do BH: da lista do portal ao serviço", "Colar a lista de chamados do portal, conferir na caixa, lançar e direcionar ao funcionário.",
      [[0, "Chamados do BH no app, sem digitar"], [6.2, "Tela Hoje: o resumo do dia"], [11.3, "Abra o ☰ Menu"], [14.4, "🔧 Serviços BH: seus chamados"], [19.8, "📋 Chamados BH"],
        [22.8, "Cole a lista do portal (Ctrl+V)"], [27.9, "Os chamados vão para a caixa, sem repetir"], [32.8, "Confira e toque em Lançar"],
        [38.6, "Direcione ao funcionário ou monte a rota"], [43.5, "Cada chamado vira um serviço na lista"], [49, "Pronto: é só atender e registrar"]]],
    ["baixar-chamados-voz-feminina", "Baixar os chamados do portal e anexar no app", "Imprimir cada chamado no portal 360 (gera um PDF), guardar numa pasta do computador e ler todos de uma vez no app.",
      [[0, "Dos chamados do portal 360 para o app"], [5.9, "Portal 360 → Manutenção → Meus chamados"], [11.2, "Clique na impressora 🖨 de cada chamado: baixa um PDF"], [20.7, "Os PDFs ficam na pasta Downloads"],
        [25.4, "Selecione os PDFs (clique no 1º, Shift + clique no último)"], [33.3, "Botão direito → Copiar (Ctrl + C)"], [38.2, "Em Documentos, crie a pasta “chamados BH 2026”"],
        [45.7, "Cole os PDFs na pasta (Ctrl + V): ficam todos guardados juntos"], [53.7, "No app: ☰ Menu → 🔧 Serviços BH"], [60.1, "📋 Chamados BH"], [62.7, "📄 Ler PDF das OS do portal"],
        [67, "Na pasta, Ctrl + A seleciona todos os PDFs de uma vez"], [74.8, "Abrir: o app lê todos, sem digitar"], [79.5, "Os chamados entram na caixa: confira (dá para corrigir)"], [86, "Toque em Lançar"]]],
    ["avisos-bh-voz-feminina", "Avisos do BH: pagamentos e pedidos de nota", "Colar o aviso que o BH manda, conferir só as linhas da sua empresa e guardar.",
      [[0, "Os avisos de pagamento e de nota do BH, organizados"], [8.4, "Abra o ☰ Menu"], [13, "📬 Avisos do BH"], [21.8, "➕ Colar / enviar aviso"],
        [26, "Cole o texto do e-mail ou da planilha do BH"], [32.5, "🔍 Ler e conferir: só as linhas da sua empresa vêm marcadas"],
        [39.4, "💾 Guardar as marcadas"], [44.5, "Filtre: 💰 pagamentos e 🧾 pedidos de nota"], [50.4, "Marque como conferido quando resolver"], [55.3, "Tela Hoje: o que vence e as notas pedidas"]]],
    ["equipe-agenda-rotas-voz-feminina", "Equipe, agenda e rotas", "Cadastrar o funcionário e mandar o link dele, marcar compromissos na agenda e montar a rota do dia.",
      [[0, "Equipe, agenda e rotas do dia"], [7.2, "Abra o ☰ Menu"], [10.3, "👷 Equipe: cada um tem o seu link pessoal"], [17.3, "➕ Novo funcionário: nome, WhatsApp e área"],
        [25.2, "Salvar e enviar o link pelo WhatsApp"], [31, "📅 Agenda do mês"], [35.6, "➕ Novo compromisso (visita, reunião, serviço)"],
        [42.3, "Escolha quem vai"], [45.1, "Salve: aparece no calendário e em Hoje"], [51.7, "🗺️ Rotas"], [56.8, "🧭 Montar rota: o app ordena as lojas"], [63.4, "Cada parada mostra o chamado e o serviço"]]],
    ["app-funcionario-ponto-voz-feminina", "App do funcionário e cartão de ponto", "Como o funcionário registra chegada, fotos, relatório e saída pelo celular, e como o responsável acompanha o cartão de ponto.",
      [[0, "Seu funcionário ainda anota o horário no papel?"], [5.3, "O app do funcionário: abre pelo link no celular"], [10.3, "Chegada com foto, hora e localização"], [17.2, "Foto do serviço, com hora e local"], [21.1, "Relatório e materiais usados"], [25.7, "Não terminou? Avise que volta e a data"], [30.9, "A rota do dia no Google Maps ou Waze"], [34.9, "Saída: o app calcula as horas"], [40.2, "Cartão de ponto: horas por funcionário e ajustes"], [48.7, "Menos papel, mais controle"]]],
    ["fotos-laudo-voz-feminina", "Fotos, laudo do portal e finalizados", "Arquivo de fotos com o controle do portal 360, o laudo de até 300 caracteres e o registro dos chamados finalizados.",
      [[0, "Fotos, laudo e finalizados"], [7.7, "Abra o ☰ Menu"], [10.1, "🖼 Arquivo de fotos: tudo por loja e chamado"], [18.4, "Abra o serviço para ver as fotos"],
        [23.4, "✅ Marcar como lançado no portal 360"], [28.3, "A auditoria guarda quem marcou e quando"], [34.7, "🔧 Serviços BH"], [38.9, "Abra o serviço"],
        [41.6, "📝 Laudo para o portal"], [47.4, "Preencha só o que se aplica"], [54.7, "O texto cabe nos 300 caracteres: copie e cole no portal"],
        [61.1, "📋 Chamados BH"], [64.4, "Cole a lista de Finalizados do portal"], [69.9, "Os finalizados entram sozinhos no histórico"], [74.9, "✅ Executados: filtre por finalizados no portal"]]],
    ["financeiro-pagamentos-voz-feminina", "Pagamentos da equipe", "Ler o comprovante do Pix (foto, PDF ou texto), pagar em dinheiro, ver o total do período e baixar a planilha.",
      [[0, "Pagamentos da equipe"], [5.4, "📥 Comprovante Pix: o app lê foto ou PDF"], [8.1, "📝 Colar o texto do comprovante"], [12, "O app lê e reconhece o funcionário"], [15.9, "Confira os dados antes de salvar"],
        [19.6, "Salve o pagamento"], [22.3, "💵 Em dinheiro: funcionário e valor"], [29, "Total do período por equipe e funcionário"], [35, "⬇ Planilha ou compartilhar o relatório"]]],
    ["financeiro-compras-voz-feminina", "Compras e despesas", "Lançar a compra de material por nota ou à mão, ver o resultado da obra, as notas a pagar e comparar preços.",
      [[0, "Compras e despesas"], [5.2, "📷 Nota / cupom: o app lê foto, PDF ou XML"], [8.9, "➕ Lançar à mão: loja, data e valor"], [12.7, "Escolha a área e o destino"], [15.3, "Adicione os materiais e salve"],
        [20.5, "A compra entra no resultado da obra"], [24.1, "💳 A pagar: vencimentos"], [29.2, "✔ Quitei ao pagar"], [32.1, "📊 Comparar preços entre lojas"]]],
    ["financeiro-notas-caixa-voz-feminina", "Notas, resultado e caixa", "Notas de serviço, recebimentos, resultado por obra e Caixa da empresa com o PDF do relatório.",
      [[0, "Notas e resultado"], [7, "📷 Nota de serviço: o app lê foto, PDF ou XML"], [10, "💰 Recebi um depósito: envie o comprovante"], [16.5, "📊 Resultado por obra"], [22.1, "📊 Caixa da empresa"],
        [26.1, "O que entrou, saiu e sobrou"], [32.7, "Imposto da empresa e o que falta receber"], [38.8, "📄 PDF do relatório"]]],
    ["financeiro-impostos-voz-feminina", "Impostos e dívidas", "Ler guias e comprovantes, cadastrar parcelamentos e dívidas, marcar parcelas pagas e receber o lembrete.",
      [[0, "Impostos e dívidas"], [4.2, "📄 Ler guia: o app lê foto ou PDF"], [8.7, "Cadastro à mão: nome, órgão, valor e parcelas"], [14, "Resumo: em aberto e já pago"], [20, "Ver todas as parcelas"],
        [23.6, "✅ Marcar como paga"], [28.3, "📎 Ler comprovantes"], [32.7, "🔔 Lembrete no Telegram"]]]
  ];
  function ver(c) {
    var esc = A.esc;
    c.innerHTML = '<div class="cartao"><h2>🎬 Como usar</h2><p class="mudo peq">Vídeo curto (todos têm narração do dono). A legenda de cada passo aparece ao lado e acompanha o vídeo; toque em um passo para ir até ele. As telas usam dados de exemplo.</p></div>' +
      VIDEOS.map(function (v, n) {
        return '<div class="cartao"><h3>' + esc(v[1]) + '</h3><p class="mudo peq" style="margin:2px 0 10px">' + esc(v[2]) + '</p>' +
          '<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:center">' +
          '<video controls playsinline preload="metadata" data-vd="' + n + '" style="flex:0 0 auto;width:100%;max-width:300px;border-radius:12px;background:#000" src="videos/' + v[0] + '.mp4"></video>' +
          '<ol data-vl="' + n + '" style="flex:1 1 220px;min-width:200px;margin:0;padding:0;list-style:none">' +
          v[3].map(function (p, k) { return '<li><button class="texto" data-vp="' + k + '" style="display:block;width:100%;text-align:left;padding:8px 10px;margin:0 0 4px;border-radius:10px;border:2px solid transparent;font-size:15px">' + esc(p[1]) + "</button></li>"; }).join("") +
          "</ol></div></div>";
      }).join("");
    VIDEOS.forEach(function (v, n) {
      var vid = c.querySelector('[data-vd="' + n + '"]'), btns = [].slice.call(c.querySelectorAll('[data-vl="' + n + '"] [data-vp]')), atual = -1;
      function marca() {
        var t = vid.currentTime || 0, k = 0;
        v[3].forEach(function (p, i) { if (t >= p[0]) k = i; });
        if (k === atual) return; atual = k;
        btns.forEach(function (b, i) { var on = i === k; b.style.borderColor = on ? "#1e3a5f" : "transparent"; b.style.background = on ? "#e6eef8" : ""; b.style.fontWeight = on ? "800" : ""; });
      }
      vid.addEventListener("timeupdate", marca); vid.addEventListener("seeked", marca); vid.addEventListener("loadedmetadata", marca);
      btns.forEach(function (b, i) { b.onclick = function () { vid.currentTime = v[3][i][0] + 0.05; vid.play().catch(function () {}); }; });
      marca();
    });
  }
  window.AGE_VIDEOS = { ver: ver };
})();
