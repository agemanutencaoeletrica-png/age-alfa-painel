// =====================================================================
// CONFIGURAÇÃO DO APP — preencha uma vez (veja LEIA-ME.md, passo 3).
// A "anon public key" do Supabase pode ficar aqui: ela é pública por
// natureza. Quem protege os dados são as regras do arquivo supabase.sql.
// NUNCA coloque aqui a chave "service_role".
// =====================================================================
window.AGE_CONFIG = {
  SUPABASE_URL: "https://upghiadxztkojeolkmhd.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_A48O8Jdg0fih1oTD8XK-wg_1ChzO1t8",  // chave pública (publishable)

  // ---- App dos PARCEIROS do BH (veja ../parceiros-bh/README.md) ----
  // MODO "parceiro-bh": mostra só as abas ABAS_PERMITIDAS, esconde o que é da AGE (suporte GEDia) e não cria os dados padrão da AGE.
  VAPID_PUBLIC_KEY: "",   // chave pública dos avisos com o app fechado (gerar em gerar-chaves-push.html); vazio = só toca com o app aberto
  MODO: "",
  ABAS_PERMITIDAS: null,   // ex.: ["hoje","agenda","servicos","avisosbh","executados","lojas","faturamento","empresa","equipe"]
  // como o BH escreve o NOME/CNPJ do prestador nas listas e PDFs (para achar as linhas e os chamados do próprio prestador)
  IDENTIDADE: { cnpj: "17134491000166", nomes: ["AGE"], palavras: ["SOLUC", "MANUT", "ELETRIC", "PINTUR"] },
  BANCO_PADRAO: "Itaú · agência 9748 · conta 99892-0",   // sai na mensagem ao contador quando não há banco em Dados da empresa

  // Ponto de partida padrão das rotas (opcional). Ex.: { nome: "Oficina AGE", lat: -19.93, lng: -44.05 }
  // Dica: no Google Maps, toque e segure no local e copie os números que aparecem.
  BASE: null,

  // Chamados do portal (Supermercados BH): só entram no app os abertos a partir desta data (aaaa-mm-dd).
  // Os mais antigos que já estão no app continuam recebendo as atualizações (finalizado, valor, reprovação).
  CHAMADOS_DESDE: "2026-10-22",

  // Base de saída e volta dos carros (botão "Voltar para a empresa" no app do funcionário). Não é o endereço do CNPJ (esse segue em EMPRESA).
  BASE: { nome: "Base AGE", endereco: "Rua das Canárias, 249 - Palmeiras, Ibirité - MG" },

  // Dados que saem no cabeçalho do orçamento impresso / PDF
  EMPRESA: {
    nome: "AGE Elétrica e Pintura",
    documento: "CNPJ 17.134.491/0001-66",   // CNPJ ou CPF
    inscricoes: "IE 20553960040 · IM 4694270019",   // inscrição estadual e municipal (saem no cabeçalho da proposta de projeto)
    telefone: "(31) 98858-9772",
    email: "agemanutencaoeletrica@gmail.com",
    endereco: "R. das Petúnias, 1319",   // endereço do CNPJ (o mesmo do cadastro na Caixa Escolar)
    cidade: "Belo Horizonte - MG, 30690-020",
    // link para o cliente avaliar a AGE no Google (Perfil da Empresa → Pedir avaliações)
    avaliacao: "https://g.page/r/CXdHVPjUS_tXEBM/review",
    sitePintura: "https://pintura.ageeletrica.com.br/",   // site de pintura industrial (repositório age-pintura)
    maps: "https://maps.google.com/?cid=6339744278525527927",   // AGE no Google Maps (Perfil da Empresa)
    facebook: "https://www.facebook.com/share/1DjvBreye9/",   // página da AGE (aparece no site; coloque aqui também o Instagram e o Telegram quando criar)
    instagram: "https://www.instagram.com/ageeletricaepintura/",
    telegram: "https://t.me/ageeletricaepintura",
    // frase no fim de todo orçamento (PDF, impressão e WhatsApp); deixe "" para não usar
    fraseOrcamento: "Qualquer dúvida, é só chamar. A AGE está pronta para atender você."
  }
};
