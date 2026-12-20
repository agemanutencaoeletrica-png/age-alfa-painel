// 📖 Como funciona o app do funcionário (um guia só: parte comum a todos + parte de quem dirige o carro da empresa).
// window.AGE_GUIA.abrir(D) — D = dados do app (usa só D.veiculos para dizer se a parte do carro já vale para quem lê).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc;

  // Cada passo aparece uma vez. A parte do carro só explica o que muda para quem dirige.
  var COMUM = [
    ["📲", "Seu link", "O link que o responsável enviou é só seu: não passe para ninguém. Abra no navegador e use “Adicionar à tela inicial” para ter o app como ícone. Toque em ↻ para atualizar."],
    ["🧭", "Passo a passo do dia", "No alto da tela o cartão 🧭 mostra sempre o próximo passo e tem um botão grande para fazê-lo. Os passos seguem uma ordem: o app avisa se você tentar pular uma etapa."],
    ["📍", "1. Chegada", "Ao chegar na loja ou no cliente, toque em Chegada, escolha o serviço e tire a foto na hora (só vale foto tirada na hora). O app guarda hora e GPS. Numa loja só se registra uma chegada por dia: vale para todos os chamados dela."],
    ["📷", "2. Foto do serviço", "Durante o trabalho, toque em Foto do serviço e tire quantas fotos precisar (até 10 de uma vez). Fotografe o antes, o durante e o depois."],
    ["📝", "3. Relatório e materiais", "Antes de sair, envie o relatório do serviço: o que foi feito e os materiais usados. Marque se está concluído, se foi só a visita para o orçamento ou se você precisa voltar (informe a data e o que falta). Serviço concluído exige foto do serviço feito."],
    ["🏁", "4. Saída", "Só depois do relatório: toque em Saída e tire a foto. Depois o app pergunta para onde você vai agora (próxima loja ou voltar para a empresa)."],
    ["📦", "Material e aviso de coleta", "Se o serviço está aguardando material, aparece o aviso. Quando o BH liberar material para coleta, a faixa aparece no topo."],
    ["📅", "Agenda e rotas", "Seus compromissos do dia e a rota combinada aparecem na tela. Toque em Ver rota no mapa para ir até o endereço sem sair do app."],
    ["🔎", "Buscar", "A caixa de busca no alto acha serviço, loja, chamado ou compromisso pelo número ou pelo nome."],
    ["📅", "Meus dias trabalhados", "Mostra, só para você conferir, os dias com entrada, saída e onde esteve."]
  ];
  var CARRO = [
    ["🚗", "Saída do veículo", "Antes de sair com o carro, registre a Saída do veículo: KM, nível de combustível e a foto do painel tirada na hora. Se acender alguma luz de alerta com o motor ligado, marque."],
    ["📍", "Chegada e Saída com o carro", "Quem dirige não tira foto do local: na Chegada e na Saída da loja o app pede o KM, o combustível e a foto do painel, e já registra o ponto junto. Em cada registro, se abasteceu, informe o abastecimento (ou leia o comprovante)."],
    ["🏢", "Fim do veículo", "Ao devolver o carro na empresa, registre o Fim do veículo (KM e combustível). Só vale depois de ter registrado a Saída do veículo e de ter saído da última loja."],
    ["🆘", "Se der problema", "Use Preciso de ajuda (carro com problema) para ligar para quem o responsável cadastrou e enviar sua localização. Use Problema ou batida no veículo para registrar o ocorrido com fotos."],
    ["⚠️", "Regras", "KM nunca pode ser muito maior que o último registro do carro. Só dirige quem o responsável liberou e está com a CNH dentro da validade."]
  ];

  function lista(L) {
    return L.map(function (x) { return '<div class="cartao" style="margin:6px 0"><b>' + x[0] + " " + esc(x[1]) + "</b><div class=\"peq\" style=\"margin-top:3px\">" + esc(x[2]) + "</div></div>"; }).join("");
  }
  function abrir(D) {
    var dirige = !!(D && (D.veiculos || []).length);
    A.janela('<div class="cartao" style="margin:0 0 8px"><b>▶️ Vídeo: como usar o app</b><video src="videos/app-funcionario-ponto-voz-feminina.mp4" controls playsinline preload="none" style="width:100%;max-height:60vh;margin-top:6px;border-radius:8px"></video><div class="peq mudo">Com som. Dura cerca de 1 minuto.</div></div>' +
      '<h3 style="margin:0 0 4px">Para todos</h3>' + lista(COMUM) +
      '<h3 style="margin:14px 0 4px">🚗 Quem dirige o carro da empresa</h3>' +
      (dirige ? '<p class="peq mudo">Você está liberado para dirigir: estes passos valem para você, junto com os de cima.</p>'
        : '<p class="peq mudo">Você ainda <b>não está liberado</b> para dirigir o carro: nada desta parte aparece no seu app por enquanto. Está aqui só para você conhecer. Quando o responsável liberar, os botões do veículo aparecem sozinhos.</p>') +
      lista(CARRO) +
      '<p class="peq mudo" style="margin-top:10px">Dúvida? Fale com o responsável pelo WhatsApp.</p>', { titulo: "📖 Como funciona o app", larga: true });
  }
  window.AGE_GUIA = { abrir: abrir };
})();
