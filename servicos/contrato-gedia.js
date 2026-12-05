// 📜 Contrato de locação do GEDia — monta o texto a partir da ficha do cliente (suporte.html).
// Modelo-base: peça a um advogado ou ao contador para revisar antes de usar com cliente real.
(function () {
  "use strict";
  var A = window.AGE;
  var PLANOS = { basico: "Básico", medio: "Médio", completo: "Completo" };
  function dinheiro(v) { return "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function dt(iso) { return iso ? String(iso).slice(8, 10) + "/" + String(iso).slice(5, 7) + "/" + String(iso).slice(0, 4) : ""; }
  function extenso(iso) {
    var M = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    return Number(iso.slice(8, 10)) + " de " + M[Number(iso.slice(5, 7)) - 1] + " de " + iso.slice(0, 4);
  }
  function ou(v, rotulo) { v = String(v == null ? "" : v).trim(); return v || "[PREENCHER: " + rotulo + "]"; }

  // cli = ficha do cliente; age = ficha da AGE (contratada); mods = [[id, rótulo]] já filtrados; opts = { numero, data, cota }
  function gerar(cli, age, mods, opts) {
    opts = opts || {};
    var pend = [];
    function f(v, rotulo) { v = String(v == null ? "" : v).trim(); if (!v) pend.push(rotulo); return ou(v, rotulo); }
    var contratada = (age && age.nome && String(age.nome).trim().toUpperCase() !== "AGE" ? age.nome : "AGE Elétrica e Pintura");
    var cDoc = f(age && age.documento, "CNPJ da AGE"), cEnd = f([age && age.endereco, age && age.cidade].filter(Boolean).join(", "), "endereço da AGE");
    var nome = f(cli.nome, "nome da empresa do cliente"), doc = f(cli.documento, "CNPJ/CPF do cliente");
    var end = f([cli.endereco, cli.cidade, cli.cep ? "CEP " + cli.cep : ""].filter(Boolean).join(", "), "endereço do cliente");
    var resp = f(cli.responsavel, "responsável do cliente");
    var mensal = Number(cli.mensalidade) || 0; if (!(mensal > 0)) pend.push("mensalidade");
    var setup = Number(cli.taxa_setup) || 0;
    var plano = PLANOS[cli.plano_id] || "";
    var listaMods = mods && mods.length ? mods.map(function (m) { return m[1].replace(/^[^\wÀ-ú]+\s*/, ""); }).join(", ") : (plano ? "módulos do plano " + plano : "");
    if (!listaMods) pend.push("módulos do cliente");
    var venc = Number(cli.vencimento_dia) || (cli.teste_ate ? Number(String(cli.teste_ate).slice(8, 10)) : 0);
    var data = opts.data || A.isoLocal(new Date());
    var cidadeForo = (age && age.cidade) || "Belo Horizonte/MG";

    var S = [];
    S.push({ t: "CONTRATO DE LOCAÇÃO DE USO DO SISTEMA GEDia (Gestão Empresarial em Dia)", p: ["Contrato nº " + (opts.numero || "[número]") + "."] });
    S.push({ t: "PARTES", p: [
      "CONTRATADA: " + contratada + ", CNPJ " + cDoc + ", com endereço em " + cEnd + ", doravante denominada AGE.",
      "CONTRATANTE: " + nome + ", CNPJ/CPF " + doc + ", com endereço em " + end + ", representada por " + resp + ", doravante denominada CONTRATANTE."] });
    S.push({ t: "CLÁUSULA 1 — OBJETO", p: [
      "1.1. A AGE concede à CONTRATANTE o direito de uso, não exclusivo e intransferível, do sistema de gestão GEDia, na forma de locação mensal, acessado pelo navegador ou instalado como aplicativo no celular ou computador.",
      "1.2. Plano contratado: " + (plano || "[PREENCHER: plano]") + ". Módulos liberados: " + listaMods + ". Os módulos Hoje, Dados da empresa e Lixeira acompanham todos os planos.",
      "1.3. Somente a AGE libera ou altera os módulos da CONTRATANTE. Módulo adicional contratado depois é cobrado à parte, no valor de R$ 30,00 por mês cada, salvo acordo diferente por escrito."] });
    S.push({ t: "CLÁUSULA 2 — PREÇO E PAGAMENTO", p: [
      "2.1. Mensalidade: " + (mensal > 0 ? dinheiro(mensal) : "[PREENCHER: mensalidade]") + (venc ? ", com vencimento todo dia " + venc : "") + ".",
      "2.2. Implantação (configuração e treinamento): " + (setup > 0 ? dinheiro(setup) + ", cobrança única." : "sem taxa de implantação."),
      "2.3. A cobrança é feita por meio da plataforma Asaas (Pix, boleto ou cartão), com envio do link de pagamento à CONTRATANTE." + (cli.teste_ate ? " Há um período de teste grátis até " + dt(cli.teste_ate) + "; a primeira mensalidade vence ao fim do teste." : ""),
      "2.4. O valor da mensalidade poderá ser reajustado uma vez por ano, pela variação do IPCA ou índice que o substitua, com aviso prévio de 30 dias."] });
    S.push({ t: "CLÁUSULA 3 — ATRASO E SUSPENSÃO", p: [
      "3.1. Em caso de atraso, a CONTRATANTE será avisada no próprio sistema. Se a mensalidade continuar em aberto 5 dias após o vencimento, o acesso ao sistema poderá ser suspenso até a regularização.",
      "3.2. A suspensão não apaga dados. Pago o débito, o acesso é liberado.",
      "3.3. Sobre valores pagos com atraso incidem multa de 2% e juros de 1% ao mês, calculados dia a dia."] });
    S.push({ t: "CLÁUSULA 4 — VIGÊNCIA E RESCISÃO", p: [
      "4.1. O contrato vigora por prazo indeterminado a partir de " + (cli.entrada ? dt(cli.entrada) : "[PREENCHER: data de início]") + ".",
      "4.2. Qualquer parte pode encerrá-lo a qualquer momento, com aviso por escrito (mensagem) de 30 dias, sem multa, quitadas as mensalidades até o encerramento.",
      "4.3. Encerrado o contrato, a AGE desativa o acesso. A CONTRATANTE deve exportar seus dados antes do encerramento."] });
    S.push({ t: "CLÁUSULA 5 — SUPORTE", p: [
      "5.1. O suporte é prestado pelo WhatsApp e e-mail da AGE, em dias úteis e horário comercial, com meta de resposta em até 1 dia útil.",
      "5.2. O app oferece o botão Enviar diagnóstico (em Configurações), que envia à AGE um resumo técnico, sem valores, clientes ou documentos da CONTRATANTE."] });
    S.push({ t: "CLÁUSULA 6 — SUPORTE REMOTO", p: [
      "O CONTRATANTE autoriza a AGE a prestar suporte técnico à distância, sempre mediante solicitação do próprio CONTRATANTE. Qualquer acesso à tela ou aos dados do sistema ocorre apenas durante o atendimento, com o CONTRATANTE ciente e acompanhando, ou mediante convite expresso por escrito (mensagem) ao e-mail da AGE. A AGE não consulta o conteúdo dos dados do CONTRATANTE por conta própria (o acesso técnico à infraestrutura está descrito na Cláusula 7.4), usa as informações acessadas somente para resolver o chamado e encerra o acesso ao final. Os dados do negócio pertencem ao CONTRATANTE, e a AGE não os compartilha com terceiros."] });
    S.push({ t: "CLÁUSULA 7 — DADOS E PRIVACIDADE", p: [
      "7.1. Os dados lançados no sistema (clientes, orçamentos, valores, documentos) pertencem à CONTRATANTE, que responde pelo seu conteúdo e pelo uso legal deles.",
      "7.2. A AGE trata dados pessoais somente o necessário para prestar o serviço e cobrar a mensalidade, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). A CONTRATANTE é a responsável pelos dados pessoais de seus próprios clientes e funcionários que inserir no sistema.",
      "7.3. A CONTRATANTE deve guardar com cuidado suas senhas e fazer cópias (exportações) de seus dados com regularidade.",
      "7.4. HOSPEDAGEM. Os dados da CONTRATANTE ficam em um banco de dados contratado pela AGE em provedor de nuvem de terceiros (Supabase), em conta administrada pela AGE. Por isso, a AGE tem acesso técnico à infraestrutura, necessário para instalar, atualizar, proteger, copiar e manter o sistema. A AGE se compromete a não consultar o conteúdo dos dados da CONTRATANTE (clientes, orçamentos, valores, documentos), exceto durante um atendimento solicitado pela CONTRATANTE, na forma da Cláusula 6, ou quando exigido por lei ou ordem de autoridade.",
      "7.5. Encerrado o contrato, a AGE mantém os dados por 30 dias, para que a CONTRATANTE possa pedir a exportação, e depois os apaga, salvo o que a lei obrigue a guardar."] });
    S.push({ t: "CLÁUSULA 8 — LIMITES DO SISTEMA", p: [
      "8.1. O GEDia é uma ferramenta de apoio à gestão. Cálculos de preço, impostos, ISS, DAS e retenções são estimativas e não substituem o contador. A CONTRATANTE deve conferir tudo com o seu contador.",
      "8.2. O sistema não emite nota fiscal por conta própria. Ele prepara os dados e registra o resultado; a emissão é feita pela CONTRATANTE no portal oficial, com o login ou certificado dela, e a responsabilidade fiscal é da CONTRATANTE.",
      "8.3. A AGE empenha-se em manter o sistema disponível, mas não garante funcionamento ininterrupto. A AGE não responde por falhas de internet, de serviços de terceiros (hospedagem, banco de dados, cobrança), por mau uso, nem por lucros cessantes. Em qualquer hipótese, a responsabilidade da AGE fica limitada ao valor pago pela CONTRATANTE nos últimos 3 meses de mensalidade."] });
    S.push({ t: "CLÁUSULA 9 — PROPRIEDADE INTELECTUAL", p: [
      "9.1. O código, o desenho e as marcas do GEDia são da AGE. Este contrato concede apenas o direito de uso.",
      "9.2. A CONTRATANTE não pode copiar, revender, sublicenciar, ceder a terceiros nem fazer engenharia reversa do sistema."] });
    S.push({ t: "CLÁUSULA 10 — PROGRAMA DE INDICAÇÃO", p: [
      "10.1. A CONTRATANTE pode receber um link de indicação. Quando um indicado se tornar cliente e pagar a primeira mensalidade, a CONTRATANTE ganha 1 mês grátis, acumulável, aplicado na próxima cobrança em aberto.",
      "10.2. O benefício não é convertido em dinheiro nem transferido a terceiros. A AGE pode alterar ou encerrar o programa para indicações futuras, sem afetar os meses já conquistados."] });
    S.push({ t: "CLÁUSULA 11 — ACEITE E FORO", p: [
      "11.1. As partes reconhecem a validade da assinatura eletrônica ou do aceite por mensagem (WhatsApp ou e-mail) que confirme a leitura e a concordância com este contrato.",
      "11.2. Fica eleito o foro da comarca de " + cidadeForo + " para resolver questões deste contrato, com renúncia a qualquer outro."] });
    S.push({ t: "ASSINATURAS", p: [
      cidadeForo.split("/")[0] + ", " + extenso(data) + ".",
      "______________________________________\n" + contratada + " (CONTRATADA)",
      "______________________________________\n" + nome + " — " + resp + " (CONTRATANTE)"] });
    var texto = S.map(function (s) { return s.t + "\n\n" + s.p.join("\n\n"); }).join("\n\n\n");
    return { secoes: S, texto: texto, pendencias: pend.filter(function (v, i, a) { return a.indexOf(v) === i; }) };
  }

  // página para imprimir ou salvar em PDF
  function html(secoes, titulo) {
    var esc = A.esc;
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo) + '</title><style>body{font:14px/1.5 Georgia,serif;max-width:760px;margin:24px auto;padding:0 18px;color:#111}' +
      'h1{font-size:18px;text-align:center}h2{font-size:14px;margin:20px 0 6px}p{margin:6px 0;text-align:justify;white-space:pre-line}@media print{body{margin:0}h2{break-after:avoid}p{break-inside:avoid}}</style></head><body>' +
      secoes.map(function (s, i) { return (i === 0 ? "<h1>" : "<h2>") + esc(s.t) + (i === 0 ? "</h1>" : "</h2>") + s.p.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join(""); }).join("") +
      "</body></html>";
  }

  // volta do texto guardado para as seções (o contrato fechado fica congelado como foi assinado)
  function ler(texto) {
    return String(texto || "").split("\n\n\n").map(function (b) { var p = b.split("\n\n"); return { t: p.shift(), p: p }; });
  }

  window.GEDIA_CONTRATO = { gerar: gerar, html: html, ler: ler };
})();
