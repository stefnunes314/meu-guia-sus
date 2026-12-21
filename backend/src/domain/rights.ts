/** Conteúdo da vitrine de direitos e programas do SUS (texto simples, sem dados pessoais). */
export interface Right {
  id: string;
  title: string;
  summary: string;
  forWhat: string;
  commonRequests: string[];
  /** Pergunta que o botão "Perguntar ao Agente" preenche no chat. */
  askTopic: string;
  /** Filtro de unidades relacionado. */
  need: "" | "UBS" | "UPA" | "CAPS" | "VACINAS_REMEDIOS";
}

export const RIGHTS: Right[] = [
  { id: "r-ubs", title: "Atendimento na UBS", summary: "Consultas, curativos, vacinas e acompanhamento perto de casa.", forWhat: "É a porta de entrada do SUS para a maioria dos cuidados do dia a dia.", commonRequests: ["Documento com foto", "Cartão SUS, se tiver", "Comprovante de endereço"], askTopic: "Quero saber como ser atendido na UBS do meu bairro.", need: "UBS" },
  { id: "r-cronico", title: "Acompanhamento de condições crônicas", summary: "Cuidado contínuo para quem tem pressão alta, diabetes e outras condições de longa duração.", forWhat: "Ajuda a manter consultas, exames e receitas em dia.", commonRequests: ["Receitas e exames anteriores", "Lista dos remédios em uso"], askTopic: "Como faço para renovar a receita de uso contínuo pelo SUS?", need: "UBS" },
  { id: "r-caps", title: "Saúde mental e CAPS", summary: "Cuidado para sofrimento mental e uso de álcool e outras drogas, sem custo.", forWhat: "Atendimento com equipe multiprofissional, com acolhimento.", commonRequests: ["Documento com foto", "Encaminhamento da UBS (em alguns casos)"], askTopic: "Quero entender como funciona o atendimento no CAPS.", need: "CAPS" },
  { id: "r-vacina", title: "Vacinação", summary: "Vacinas do calendário para crianças, adultos e idosos, de graça.", forWhat: "Protege você e sua família de doenças evitáveis.", commonRequests: ["Caderneta de vacinação", "Documento com foto"], askTopic: "Quais vacinas meu filho e minha mãe precisam tomar?", need: "VACINAS_REMEDIOS" },
  { id: "r-farmacia", title: "Farmácia e insumos", summary: "Remédios e insumos disponíveis no SUS, conforme a lista da rede.", forWhat: "Retirada de medicamentos com receita da rede pública.", commonRequests: ["Receita atualizada", "Documento com foto", "Cartão SUS"], askTopic: "Onde posso retirar remédios pelo SUS?", need: "VACINAS_REMEDIOS" },
  { id: "r-prev", title: "Programas preventivos", summary: "Ações de prevenção, como pré-natal, planejamento familiar e controle de pressão.", forWhat: "Cuida da saúde antes de a pessoa ficar doente.", commonRequests: ["Documento com foto", "Cartão da gestante, se for o caso"], askTopic: "Quais programas de prevenção existem no SUS?", need: "UBS" },
];
