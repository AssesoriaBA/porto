// Dados fixos do sistema: taxas (anotações de treino do Bruno) e tabelas oficiais Porto Week lidas em 17/12/2026.
window.DADOS = {
  // Faixas para a calculadora (anotações de treino 15/12 e 16/12)
  faixas: {
    'Imóvel': [
      { de: 70000, ate: 140000, ta: 23, fr: 2, prazo: 200 },
      { de: 140000, ate: 280000, ta: 21, fr: 2, prazo: 200 },
      { de: 280000, ate: 560000, ta: 19, fr: 2, prazo: 200 },
      { de: 600000, ate: 1000000, ta: 17.5, fr: 2, prazo: 200 }
    ],
    'Automóvel': [
      { de: 25000, ate: 50000, ta: 18, fr: 2, prazo: 50 },
      { de: 34000, ate: 65000, ta: 18, fr: 2, prazo: 72 },
      { de: 62500, ate: 125000, ta: 16, fr: 2, prazo: 80 },
      { de: 125000, ate: 200000, ta: 15, fr: 2, prazo: 90 }
    ],
    'Pesados': [
      { de: 180000, ate: 360000, ta: 14, fr: 2, prazo: 120 }
    ]
  },
  prestamista: 0.038, // % por parcela, sobre carta + taxas
  entradaImovel: 2,   // % na 1ª parcela do plano tradicional de imóvel
  // Tabelas oficiais Porto Week 2026 (imóvel PF, entrada diluída no prazo do grupo). Válidas até 31/12/2026.
  // [crédito, sem oferta, com oferta]
  promo: {
    '50% de redução': {
      nota: 'Parcela reduzida em 50% até a contemplação; depois a diferença é compensada nas parcelas seguintes.',
      linhas: [[50000,341,182],[60000,409,219],[70000,478,256],[80000,546,292],[90000,614,329],[100000,683,365],
        [300000,1985,1062],[325000,2150,1151],[350000,2316,1239],[375000,2481,1328],[400000,2646,1416],[425000,2812,1505],[450000,2977,1594],[475000,3143,1682],[500000,3308,1771],[525000,3474,1859],[550000,3639,1948]]
    },
    '25% de redução + 10% OFF na taxa': {
      nota: 'Parcela reduzida em 25% até a contemplação, com 10% de desconto na taxa de administração.',
      linhas: [[50000,341,257],[60000,409,308],[70000,478,359],[80000,546,411],[90000,614,462],[100000,683,514],[110000,751,565],[120000,819,617],[130000,888,668],[140000,956,719],
        [150000,1008,760],[170000,1143,861],[190000,1277,962],[200000,1345,1013],[210000,1412,1064],[230000,1546,1165],[250000,1681,1266],[270000,1815,1368],
        [300000,1985,1497],[325000,2150,1622],[350000,2316,1747],[375000,2481,1872],[400000,2646,1997],[425000,2812,2122],[450000,2977,2246],[475000,3143,2371],[500000,3308,2496],[525000,3474,2621],[550000,3639,2746],
        [600000,3922,2962],[650000,4248,3209],[700000,4575,3456],[750000,4902,3703],[800000,5229,3949],[850000,5556,4196],[900000,5883,4443],[950000,6209,4690],[1000000,6536,4937]]
    },
    'Sem redução + 20% OFF na taxa': {
      nota: 'Parcela cheia com 20% de desconto na taxa de administração.',
      linhas: [[300000,1985,1917],[325000,2150,2077],[350000,2316,2237],[375000,2481,2396],[400000,2646,2556],[425000,2812,2716],[450000,2977,2876],[475000,3143,3035],[500000,3308,3195],[525000,3474,3355],[550000,3639,3515]]
    }
  },
  materiais: [
    { t: 'Manual do Bruno', d: 'Faixas, taxas, lances, prestamista, fichas e regras de atendimento.', u: 'https://claude.ai/artifact/YMAGC5167ax3qZsMq3R8VD' },
    { t: 'Roteiro de ligação', d: 'O passo a passo da ligação, do primeiro alô ao fechamento.', u: 'https://claude.ai/artifact/1wSjQrLGMfcNKuvtBwVU2y' },
    { t: 'Painel de objeções', d: 'Respostas para as objeções mais comuns.', u: 'https://claude.ai/artifact/VS5r69q6bhCRhZCkfhysY5' },
    { t: 'Simulado de taxas', d: 'Treino de faixas, taxas e prazos.', u: 'https://claude.ai/artifact/VFESiJ2NRJdJr4FPqyfCBq' }
  ],
  lances: [
    ['Só um tipo por assembleia', 'O cliente escolhe um tipo de lance em cada assembleia.'],
    ['Lance livre', 'Mínimo de uma parcela. Pode ser com recurso próprio, FGTS ou embutido.'],
    ['Lance fixo', '40% do crédito.'],
    ['Lance fidelidade', 'A partir de 12 meses, 20%, com os pagamentos em dia.'],
    ['Lance embutido', '30% do crédito, saindo da própria carta (dinheiro da Porto, sem taxa).'],
    ['Prazo para pagar', 'Lance não pago em 48h: o 2º colocado pode ser contemplado.'],
    ['Imóvel', 'Terreno até 50% da carta; construção até 100%.']
  ],
  regras: [
    'Nunca inventar nada nas mensagens.',
    'Nunca mandar simulação sem conversar antes.',
    'Toda mensagem depois da ligação começa com a apresentação.',
    'CPF e CNPJ nunca entram no sistema: só no sistema da Porto.',
    'Meta: 6 ligações por lead, com registro de cada uma.',
    'Abaixo de R$ 25 mil é empréstimo: dispensar com educação e pedir indicação.'
  ]
};
