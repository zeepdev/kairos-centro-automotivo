// Páginas de serviço (SEO local). Fonte única de verdade dos textos:
//  - src/components/ServicoPage.jsx renderiza estes blocos na tela;
//  - scripts/seo-pages.mjs grava os MESMOS blocos como HTML simples dentro de <div id="root"> no build
//    (o React substitui ao montar) e gera o JSON-LD (Service + BreadcrumbList + FAQPage).
// JS puro (sem JSX) para rodar também no Node. Não colocar preço, prazo, garantia ou marca de peça aqui.
import { OFICINA } from './oficina.js';

const SITE_URL = OFICINA.siteUrl.replace(/\/+$/, '');

export const SERVICOS = [
  {
    slug: 'troca-de-oleo-goiania',
    nome: 'Troca de óleo',
    h1: 'Troca de óleo em Goiânia',
    title: 'Troca de Óleo em Goiânia | Oficina Kairós Centro Automotivo',
    description:
      'Troca de óleo em Goiânia, no Residencial Humaitá: veja os sinais de troca, o que verificamos e peça seu orçamento pelo WhatsApp com a Kairós.',
    lead:
      'A Kairós Centro Automotivo, oficina mecânica no Residencial Humaitá, em Goiânia, faz a troca de óleo do motor. Peça seu orçamento pelo WhatsApp.',
    serviceType: 'Troca de óleo do motor',
    whatsappMsg: 'Olá! Gostaria de um orçamento de troca de óleo em Goiânia.',
    secoes: [
      {
        h2: 'Para que serve a troca de óleo',
        paras: [
          'O óleo lubrifica as peças internas do motor, ajuda a controlar a temperatura e a manter o conjunto limpo. Com o tempo ele perde as propriedades e protege menos. Por isso a troca periódica não deve ficar para depois.',
          'Na Kairós, usamos o óleo que o seu carro pede, no tipo e na especificação certos. Para o orçamento, basta dizer o modelo, o ano e o motor.',
        ],
      },
      {
        h2: 'Sinais de que o carro precisa de troca de óleo',
        paras: ['Alguns sinais indicam que está na hora de olhar o óleo:'],
        itens: [
          'Luz de óleo ou de manutenção acesa no painel.',
          'Motor mais barulhento ou com ruído mais áspero que o normal.',
          'Óleo muito escuro, grosso ou com cheiro de queimado na vareta.',
          'Consumo de combustível maior sem motivo aparente.',
          'Fumaça saindo do escapamento.',
          'Troca vencida pela quilometragem ou pelo tempo indicados no manual.',
        ],
      },
      {
        h2: 'O que fazemos na troca de óleo',
        paras: [
          'Em geral, a gente drena o óleo usado, troca o filtro de óleo quando for o caso e coloca no motor o óleo adequado, no nível correto.',
          'Aproveitamos para olhar vazamentos, o nível dos outros fluidos e o que dá para ver no cofre do motor. Se algo chamar atenção, avisamos.',
        ],
      },
      {
        h2: 'De quanto em quanto tempo trocar o óleo',
        paras: [
          'O intervalo depende do tipo de óleo, do motor e do uso do carro. Trânsito pesado, trajetos curtos, poeira e reboque pedem mais atenção. Vale o que diz o manual do proprietário, com a quilometragem e o prazo em meses que o fabricante indica. Se o carro roda pouco, vale o prazo em meses: o óleo envelhece mesmo com o carro parado.',
        ],
      },
    ],
    faq: [
      {
        q: 'De quanto em quanto tempo devo trocar o óleo do carro?',
        a: 'Siga o manual do fabricante, que traz a quilometragem e o prazo em meses. Se o uso é severo, como trânsito pesado e trajetos curtos, a troca pode vir antes.',
      },
      {
        q: 'Qual óleo devo usar no meu carro?',
        a: 'O que o manual do proprietário especifica para o seu motor, com a viscosidade e a norma indicadas. Ao pedir o orçamento, diga o modelo, o ano e o motor, e a gente confere a especificação certa.',
      },
      {
        q: 'Preciso trocar o filtro de óleo junto com o óleo?',
        a: 'Em geral, sim. O filtro usado fica cheio de sujeira e pode contaminar o óleo novo. No orçamento, confirmamos o que o seu carro pede.',
      },
      {
        q: 'A luz de óleo acendeu no painel. O que eu faço?',
        a: 'Se a luz de pressão do óleo acender com o carro andando, pare num lugar seguro e desligue o motor. Continuar rodando assim pode causar danos graves. Chame a gente no WhatsApp para combinar o atendimento.',
      },
      {
        q: 'Como peço orçamento de troca de óleo em Goiânia?',
        a: 'Pelo WhatsApp da Kairós, com modelo, ano, motor e quilometragem aproximada do carro. Você também pode usar o formulário de orçamento do site.',
      },
    ],
  },
  {
    slug: 'suspensao-automotiva-goiania',
    nome: 'Suspensão e amortecedor',
    h1: 'Suspensão automotiva e amortecedor em Goiânia',
    title: 'Suspensão e Amortecedor em Goiânia | Kairós Centro Automotivo',
    description:
      'Suspensão automotiva e amortecedor em Goiânia: sinais de desgaste, o que a Kairós verifica no Residencial Humaitá e orçamento rápido pelo WhatsApp.',
    lead:
      'Na Kairós Centro Automotivo, no Residencial Humaitá, em Goiânia, avaliamos e consertamos a suspensão e os amortecedores. Peça seu orçamento pelo WhatsApp.',
    serviceType: 'Suspensão e amortecedores',
    whatsappMsg: 'Olá! Gostaria de um orçamento de suspensão e amortecedor em Goiânia.',
    secoes: [
      {
        h2: 'Para que serve a suspensão',
        paras: [
          'A suspensão liga as rodas à carroceria e é formada por amortecedores, molas, buchas, pivôs, terminais, bandejas e barra estabilizadora. Ela mantém os pneus no chão e interfere no conforto, na estabilidade nas curvas e na distância de frenagem.',
          'A suspensão trabalha o tempo todo e se desgasta aos poucos, então muita gente só percebe meses depois. Uma avaliação na oficina ajuda a achar o problema mais cedo.',
        ],
      },
      {
        h2: 'Sinais de problema na suspensão ou nos amortecedores',
        paras: ['Fique atento a estes sintomas:'],
        itens: [
          'Batidas ou estalos ao passar por buracos, lombadas e valetas.',
          'Carro que balança ou continua pulando depois de uma lombada.',
          'Frente do carro mergulhando ao frear.',
          'Instabilidade em curvas ou sensação de carro solto.',
          'Desgaste irregular dos pneus.',
          'Marcas de óleo na carcaça do amortecedor.',
          'Carro mais baixo de um lado ou com a altura alterada.',
        ],
      },
      {
        h2: 'O que verificamos na suspensão',
        paras: [
          'Inspecionamos amortecedores, molas, coxins, buchas, pivôs, terminais, bandejas e barra estabilizadora, atrás de vazamentos, folgas, trincas e ruídos. Se algo precisar de troca, explicamos o que encontramos e passamos o orçamento.',
          'Em geral, os amortecedores são trocados em par, no mesmo eixo. E depois de mexer na suspensão, costuma valer conferir o alinhamento.',
        ],
      },
      {
        h2: 'Qual a periodicidade de inspeção',
        paras: [
          'Não existe um número único: o desgaste depende do estado das ruas, do peso transportado e do jeito de dirigir. O manual do fabricante traz a recomendação de inspeção para o seu modelo. Apareceu um dos sinais acima? Leve o carro à oficina.',
        ],
      },
    ],
    faq: [
      {
        q: 'Quando é hora de trocar os amortecedores?',
        a: 'Quando há vazamento de óleo, balanço demais, batidas, instabilidade em curvas ou desgaste irregular dos pneus. Só a inspeção confirma o estado de cada peça.',
      },
      {
        q: 'Barulho ao passar em buracos é problema na suspensão?',
        a: 'Pode ser. Buchas, pivôs, terminais, coxins e amortecedores gastos costumam fazer barulho nessas horas. Na avaliação, a gente acha a origem.',
      },
      {
        q: 'Posso trocar só um amortecedor?',
        a: 'Em geral, a troca é em par, no mesmo eixo, para o carro não ficar desequilibrado. Avaliamos o seu caso e orientamos.',
      },
      {
        q: 'Depois de trocar amortecedor precisa alinhar o carro?',
        a: 'Costuma valer conferir o alinhamento depois de mexer na suspensão. Você pode pedir os dois serviços no mesmo orçamento.',
      },
      {
        q: 'Como peço orçamento de suspensão em Goiânia?',
        a: 'Pelo WhatsApp da Kairós, contando o sintoma e dizendo o modelo e o ano do carro. Você também pode usar o formulário de orçamento do site.',
      },
    ],
  },
  {
    slug: 'alinhamento-e-balanceamento-goiania',
    nome: 'Alinhamento e balanceamento',
    h1: 'Alinhamento e balanceamento em Goiânia',
    title: 'Alinhamento e Balanceamento Goiânia | Kairós Centro Automotivo',
    description:
      'Alinhamento e balanceamento em Goiânia: sinais de que o carro precisa, diferença entre os dois serviços e orçamento pelo WhatsApp com a Kairós.',
    lead:
      'Na Kairós Centro Automotivo, no Residencial Humaitá, em Goiânia, fazemos alinhamento e balanceamento de rodas. Peça seu orçamento pelo WhatsApp.',
    serviceType: 'Alinhamento e balanceamento de rodas',
    whatsappMsg: 'Olá! Gostaria de um orçamento de alinhamento e balanceamento em Goiânia.',
    secoes: [
      {
        h2: 'Alinhamento e balanceamento: qual a diferença',
        paras: [
          'O alinhamento ajusta os ângulos das rodas em relação à carroceria, como cambagem, caster e convergência, para o carro seguir reto e os pneus trabalharem do jeito certo. O balanceamento compensa diferenças de peso no conjunto roda e pneu, com contrapesos, para tirar a vibração.',
          'São dois serviços diferentes, que se complementam. É comum fazer os dois juntos, principalmente quando os pneus são trocados.',
        ],
      },
      {
        h2: 'Sinais de que o carro precisa de alinhamento e balanceamento',
        paras: ['Procure a oficina quando notar:'],
        itens: [
          'Volante torto em linha reta ou carro puxando para um dos lados.',
          'Vibração no volante ou no banco em determinadas velocidades.',
          'Desgaste irregular ou mais rápido em um dos lados do pneu.',
          'Volante que não volta sozinho ao centro depois da curva.',
          'Batida forte em buraco, guia ou lombada.',
          'Pneus novos ou serviço recente em suspensão e direção.',
        ],
      },
      {
        h2: 'O que fazemos no alinhamento e no balanceamento',
        paras: [
          'Em geral, começamos olhando o estado dos pneus e da suspensão, porque peça com folga atrapalha o resultado. Depois ajustamos os ângulos das rodas conforme a especificação do fabricante do veículo e balanceamos cada roda com os contrapesos necessários.',
          'Se uma peça gasta impedir o ajuste correto, avisamos e passamos o orçamento antes de qualquer troca.',
        ],
      },
      {
        h2: 'Quando fazer alinhamento e balanceamento',
        paras: [
          'Não há um número que sirva para todo carro: o manual do fabricante traz a recomendação para o seu modelo. Na prática, vale conferir quando você troca os pneus, depois de mexer em suspensão ou direção, depois de um impacto forte e quando aparecer qualquer um dos sinais acima.',
        ],
      },
    ],
    faq: [
      {
        q: 'Qual a diferença entre alinhamento e balanceamento?',
        a: 'O alinhamento ajusta os ângulos das rodas para o carro andar reto. O balanceamento corrige diferenças de peso no conjunto roda e pneu para evitar vibração.',
      },
      {
        q: 'Preciso fazer os dois serviços juntos?',
        a: 'Nem sempre, mas é comum fazer juntos, principalmente na troca de pneus. A avaliação mostra o que o seu carro precisa.',
      },
      {
        q: 'Meu volante vibra em alta velocidade. É balanceamento?',
        a: 'Costuma ser desbalanceamento, mas o estado dos pneus, das rodas e da suspensão também pesa. A inspeção na oficina confirma a causa.',
      },
      {
        q: 'Bati em um buraco. Preciso alinhar?',
        a: 'Uma batida forte pode desregular o alinhamento e danificar peças. Se o carro puxar para um lado, o volante ficar torto ou aparecer vibração, vale uma avaliação.',
      },
      {
        q: 'Como peço orçamento de alinhamento e balanceamento em Goiânia?',
        a: 'Pelo WhatsApp da Kairós, com o modelo e o ano do carro. Você também pode usar o formulário de orçamento do site.',
      },
    ],
  },
  {
    slug: 'freios-goiania',
    nome: 'Freios',
    h1: 'Freios e pastilhas de freio em Goiânia',
    title: 'Freios e Pastilhas em Goiânia | Kairós Centro Automotivo',
    description:
      'Freio de carro e troca de pastilha de freio em Goiânia: sinais de desgaste, o que a Kairós verifica no Residencial Humaitá e orçamento pelo WhatsApp.',
    lead:
      'Na Kairós Centro Automotivo, no Residencial Humaitá, em Goiânia, revisamos e consertamos o sistema de freios. Peça seu orçamento pelo WhatsApp.',
    serviceType: 'Revisão e reparo de freios',
    whatsappMsg: 'Olá! Gostaria de um orçamento de freios e troca de pastilha em Goiânia.',
    secoes: [
      {
        h2: 'Por que cuidar dos freios',
        paras: [
          'O freio é item de segurança. Pastilhas, discos, lonas, fluido, mangueiras e pedal trabalham juntos, e o desgaste de qualquer parte muda como o carro responde quando você precisa parar.',
          'Sintoma de freio não deve ficar para depois. Quanto antes o problema é avaliado, menor o risco e, em geral, menor o reparo.',
        ],
      },
      {
        h2: 'Sinais de que os freios precisam de atenção',
        paras: ['Leve o carro para avaliação se notar:'],
        itens: [
          'Chiado agudo ao frear, que costuma indicar pastilha no fim.',
          'Ruído metálico ou de raspagem ao pisar no pedal.',
          'Pedal baixo, mole ou que afunda mais do que o normal.',
          'Carro puxando para um lado na frenagem.',
          'Vibração no pedal ou no volante ao frear.',
          'Luz de freio acesa no painel.',
          'Distância de frenagem maior ou cheiro de queimado depois de frear.',
        ],
      },
      {
        h2: 'O que verificamos nos freios',
        paras: [
          'Olhamos o estado das pastilhas e dos discos, ou das lonas e tambores nos carros que usam esse sistema. Também vemos o fluido de freio, as mangueiras, as pinças e possíveis vazamentos. Se houver peça para trocar, como as pastilhas de freio, explicamos o motivo e passamos o orçamento.',
        ],
      },
      {
        h2: 'Com que frequência revisar os freios',
        paras: [
          'A pastilha gasta conforme o trânsito, o peso do carro e o jeito de dirigir, então não há um número que valha para todos. O manual do fabricante traz as recomendações de inspeção e o prazo de troca do fluido de freio, que absorve umidade com o tempo. Inclua os freios nas revisões periódicas e leve o carro assim que aparecer algum sintoma.',
        ],
      },
    ],
    faq: [
      {
        q: 'Quando trocar a pastilha de freio?',
        a: 'Quando ela chega ao limite de desgaste, o que costuma aparecer como chiado ou ruído metálico ao frear. A inspeção mede o desgaste e mostra se é hora de trocar.',
      },
      {
        q: 'Meu freio faz barulho. É grave?',
        a: 'Pode ser pastilha gasta, sujeira ou outro problema. Freio é segurança, então o ideal é avaliar logo, principalmente se o ruído for metálico.',
      },
      {
        q: 'Trocando a pastilha, preciso trocar o disco também?',
        a: 'Depende do estado do disco: espessura, empenamento, marcas de desgaste. Medimos na avaliação e só indicamos a troca quando precisa.',
      },
      {
        q: 'O fluido de freio precisa ser trocado?',
        a: 'Sim. O manual do fabricante define o prazo, porque o fluido absorve umidade e perde desempenho com o tempo.',
      },
      {
        q: 'Como peço orçamento de freios em Goiânia?',
        a: 'Pelo WhatsApp da Kairós, contando o sintoma e dizendo o modelo e o ano do carro. Você também pode usar o formulário de orçamento do site.',
      },
    ],
  },
];

// Cards de "Nossos Serviços" da home: usados pelo Services.jsx e pelo HTML estático da home (seo-pages.mjs).
export const SERVICOS_HOME = [
  { title: 'Troca de Óleo', desc: 'Lubrificação e proteção para o motor.', icon: 'oleo', to: '/troca-de-oleo-goiania' },
  { title: 'Suspensão', desc: 'Mais estabilidade, conforto e segurança.', icon: 'suspensao', to: '/suspensao-automotiva-goiania' },
  { title: 'Alinhamento e Balanceamento', desc: 'Mais segurança e vida útil dos pneus.', icon: 'alinhamento', to: '/alinhamento-e-balanceamento-goiania' },
  { title: 'Freios', desc: 'Segurança que você pode confiar.', icon: 'freios', to: '/freios-goiania' },
  { title: 'Revisão Completa', desc: 'Seu carro sempre pronto para qualquer caminho.', icon: 'revisao', to: '/revisoes' },
];

export const servicoPath = (slug) => `/${slug}`;
export const getServico = (slug) => SERVICOS.find((s) => s.slug === slug);

export const whatsappLink = (mensagem) =>
  `https://wa.me/${OFICINA.whatsapp}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''}`;

/**
 * Blocos de texto da página (ordem de leitura), usados igual pelo React e pelo HTML estático:
 * { tipo: 'h2' | 'p' | 'ul', texto?, itens? }. Inclui as seções genéricas (orçamento, endereço).
 */
export function getBlocos(servico) {
  const blocos = [];
  for (const s of servico.secoes) {
    blocos.push({ tipo: 'h2', texto: s.h2 });
    (s.paras || []).forEach((texto) => blocos.push({ tipo: 'p', texto }));
    if (s.itens) blocos.push({ tipo: 'ul', itens: s.itens });
  }
  blocos.push({ tipo: 'h2', texto: `Como pedir orçamento de ${servico.nome.toLowerCase()}` });
  blocos.push({
    tipo: 'p',
    texto: `Chame a Kairós no WhatsApp, no número ${OFICINA.telefone}, e conte o que está acontecendo com o carro, com modelo, ano e quilometragem aproximada. Você também pode preencher o formulário de orçamento do nosso site. Os valores são informados no orçamento, de acordo com o seu veículo.`,
  });
  blocos.push({ tipo: 'h2', texto: `Onde fazer ${servico.nome.toLowerCase()} em Goiânia` });
  blocos.push({
    tipo: 'p',
    texto: `A ${OFICINA.nome} fica na ${OFICINA.endereco}. Atendemos de ${OFICINA.horario}.`,
  });
  return blocos;
}

export const FAQ_TITULO = 'Perguntas frequentes';
export const CTA_WHATSAPP = 'Pedir orçamento pelo WhatsApp';
export const CTA_FORMULARIO = 'Orçamento pelo site';
export const LINKS_TITULO = 'Outros serviços da Kairós';

/** Links internos de uma página de serviço: as outras 3 páginas de serviço, revisões e home. */
export function getLinksRelacionados(slug) {
  return [
    ...SERVICOS.filter((s) => s.slug !== slug).map((s) => ({ href: servicoPath(s.slug), label: s.nome })),
    { href: '/revisoes', label: 'Pacotes de revisão' },
    { href: '/', label: 'Página inicial da Kairós' },
  ];
}

/** JSON-LD da página: Service + BreadcrumbList + FAQPage (FAQ igual ao texto visível). */
export function buildJsonLd(servico) {
  const url = `${SITE_URL}${servicoPath(servico.slug)}`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#servico`,
      name: servico.h1,
      serviceType: servico.serviceType,
      description: servico.description,
      url,
      provider: { '@id': `${SITE_URL}/#oficina` },
      areaServed: { '@type': 'City', name: 'Goiânia' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: servico.nome, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: servico.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];
}
