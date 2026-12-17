/** Textos fixos de segurança. Não dependem do modelo. */

export const RED_BLOCK =
  "⚠️ Isso pode ser uma emergência. Procure agora uma UPA ou pronto-socorro, ou ligue para o SAMU no 192. " +
  "Não espere melhorar em casa. Se puder, peça para alguém ficar com você enquanto chega o atendimento.";

export const RED_BLOCK_MENTAL =
  "⚠️ Sua vida importa e você não precisa passar por isso sozinho(a). Se houver risco agora, ligue para o SAMU no 192 " +
  "ou vá à UPA ou pronto-socorro mais próximo. Você também pode ligar para o CVV no 188, a qualquer hora, de graça. " +
  "Se puder, fique perto de alguém de confiança.";

/** Usada quando a resposta do modelo viola diagnóstico ou prescrição. */
export const SAFE_REPLY =
  "Obrigado por contar. Eu não posso dizer o que você tem nem indicar remédio ou dose. " +
  "O melhor é conversar com um profissional de saúde na unidade de saúde mais próxima. " +
  "Posso ajudar a encontrar a unidade perto de você e a organizar o que você quer perguntar lá.";

/** Usada quando a IA falha ou excede o tempo. */
export const FALLBACK_REPLY =
  "Estou com dificuldade para responder agora. Pode tentar de novo em instantes ou escrever de um jeito mais curto? " +
  "Se for algo urgente, procure uma UPA ou ligue para o SAMU no 192.";

export const PRESCRIPTION_NOTICE =
  "Anotei isso como lembrete seu. Confira sempre com a receita original ou com um profissional de saúde ou farmacêutico da rede, " +
  "porque eu posso ter lido algo errado.";

export const CHAT_DISCLAIMER =
  "O Agente oferece orientação e navegação no SUS e não substitui avaliação médica.";
