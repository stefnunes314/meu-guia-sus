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

/** Usada quando o modelo manda a pessoa para fora do site (mapas, aplicativos, outros sites). */
export const NO_EXTERNAL_REPLY =
  'Para achar a unidade de saúde certa, use a aba "Onde Ir & SUS" aqui no site. Ela mostra as unidades reais perto de você.';

/** Abre a resposta quando a IA falhou mas já temos a unidade para indicar (não faz sentido assustar a pessoa com um erro). */
export const LOCATOR_LEAD = "Aqui está o que encontrei perto de você.";

/** Usada quando a IA falha ou excede o tempo. */
export const FALLBACK_REPLY =
  "Estou com dificuldade para responder agora. Pode tentar de novo em instantes ou escrever de um jeito mais curto? " +
  "Se for algo urgente, procure uma UPA ou ligue para o SAMU no 192.";

/** Usada quando a IA falha e as regras indicam atenção (AMARELO). */
export const YELLOW_FALLBACK =
  "Entendi, isso merece atenção. O melhor é procurar a UBS mais próxima para uma avaliação. " +
  "Anotei o que você contou na sua Carteira Viva. Se piorar ou aparecer algum sinal de gravidade, vá a uma UPA ou ligue 192 (SAMU).";

