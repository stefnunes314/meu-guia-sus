# Documento de Requisitos: Agente Comunitário Digital & Plataforma Territorial de Saúde Pública

## Introdução

Aplicação web que aproxima cidadãos e cuidadores da rede pública de saúde (SUS) e transforma relatos do cotidiano em prioridades operacionais para equipes no território. O produto usa um único banco de dados e uma única camada de regras, compartilhados por quatro áreas: Chat do Agente, Onde Ir & Direitos SUS, Minha Carteira Viva e Painel Territorial.

Prazo de entrega: 21/12, 23h59.

### Personas

- **Cuidadora Familiar (Ana):** cuida de mãe idosa hipertensa. Precisa saber onde renovar receita, registrar lembretes e avisar sobre piora ou falta de medicamento.
- **Cidadão em acompanhamento (Carlos):** está em pós-consulta ou pós-tratamento. Precisa responder check-ins curtos e saber quando procurar a unidade.
- **Equipe Territorial / Agente Comunitário / Gestão Local:** precisa ver onde estão os casos de maior atenção, atualizar a disponibilidade das unidades e responder ao cidadão.

### Glossário

- **Agente:** assistente conversacional (Gemini mais regras determinísticas).
- **Perfil:** titular ou dependente vinculado a um mesmo contato.
- **Caso:** alerta gerado a partir de uma interação do chat ou de um check-in, com prioridade e status.
- **Prioridade:** Vermelho (Urgência), Amarelo (Prioritário) ou Verde (Rotina).
- **Status do caso:** Aberto, Em acompanhamento ou Resolvido.
- **Status da unidade:** Disponível, Atenção/Fila/Restrição ou Sem informação atualizada.
- **Orientação ativa:** mensagem enviada pela equipe, pelo painel, ao chat do cidadão.
- **CNES / IBGE / ViaCEP:** fontes públicas de estabelecimentos, localidades e CEP.

### Fora de escopo

- Autenticação real e uso de CPF.
- Diagnóstico, prescrição ou ajuste de dose.
- Integração com prontuário oficial do SUS.
- Aplicativo nativo.

---

## Requisitos

### R1. Guardrails clínicos

**História de usuário:** Como cidadão, quero orientação segura, para não receber diagnóstico nem prescrição indevidos.

**Critérios de aceite**
1. O Agente NÃO DEVE afirmar que o usuário "tem" uma doença ou condição com base em sintomas relatados.
2. O Agente NÃO DEVE recomendar início, suspensão, troca ou ajuste de dose de medicamento.
3. QUANDO o usuário enviar imagem de receita, exame ou orientação, ENTÃO o sistema DEVE tratar o conteúdo como anotação de apoio ou rascunho de lembrete e exibir aviso para conferência com profissional de saúde ou farmacêutico.
4. O Chat DEVE exibir, de forma permanente, uma faixa de aviso informando que o Agente oferece orientação e navegação no SUS e não substitui avaliação médica.
5. QUANDO a resposta do modelo violar os itens 1 ou 2, ENTÃO o backend DEVE substituí-la por uma resposta segura padrão (filtro pós-geração).

### R2. Classificação de risco e priorização

**História de usuário:** Como equipe, quero que os relatos sejam classificados por gravidade, para atender primeiro os casos mais urgentes.

**Critérios de aceite**
1. QUANDO uma mensagem for processada, ENTÃO o sistema DEVE combinar a extração estruturada do Gemini (JSON Schema) com regras determinísticas de palavras-chave no backend.
2. SE as regras determinísticas ou o modelo indicarem sinal grave (dor no peito, falta de ar intensa, desmaio, sinais neurológicos súbitos como perda de força ou fala, sangramento grave, crise grave), ENTÃO a prioridade DEVE ser Vermelho.
3. A regra determinística DEVE prevalecer: o modelo NÃO DEVE rebaixar um Vermelho detectado por palavra-chave.
4. SE houver condição crônica com falta de medicação ou receita, piora em pós-consulta ou pós-tratamento, ou necessidade de acompanhamento próximo, sem sinal vermelho, ENTÃO a prioridade DEVE ser Amarelo.
5. SE a mensagem for dúvida geral, localização de unidade, prevenção, educação em saúde ou check-in sem alerta, ENTÃO a prioridade DEVE ser Verde.
6. SE o Gemini falhar ou exceder o tempo limite, ENTÃO o sistema DEVE classificar apenas pelas regras determinísticas e responder com mensagem de fallback.
7. QUANDO a prioridade for Vermelho, ENTÃO a resposta no chat DEVE orientar imediatamente UPA/Pronto-Socorro ou SAMU (192) e NÃO DEVE sugerir espera ou cuidados caseiros.
8. QUANDO a prioridade for Amarelo, ENTÃO a resposta DEVE orientar a busca da unidade adequada (UBS ou serviço indicado).

### R3. Chat do Agente

**História de usuário:** Como cidadão ou cuidador, quero conversar por texto, áudio ou imagem, para me comunicar com o mínimo de esforço.

**Critérios de aceite**
1. O header DEVE exibir nome do Agente, seletor de Perfil Ativo, indicador de status e botão "Simular Check-in".
2. A timeline DEVE diferenciar visualmente mensagens de Cidadão, Agente, Check-in Ativo e Equipe Territorial, identificando claramente as mensagens vindas da equipe.
3. A timeline DEVE permitir reproduzir áudio e visualizar imagem enviada.
4. O composer DEVE ter campo de texto, gravar/anexar áudio, anexar imagem e enviar.
5. O sistema PODE exibir chips de atalho ("Onde tem UBS perto?", "Acompanhar rotina", "Dúvida sobre receita") sem bloquear o texto livre.
6. QUANDO uma mensagem for enviada, ENTÃO o cliente DEVE gerar um `clientMessageId` único, e o backend DEVE ignorar duplicatas com o mesmo id (idempotência).
7. ENQUANTO o backend processa, o Chat DEVE exibir estado de carregamento.
8. SE a IA ou o processamento multimídia falhar, ENTÃO o Chat DEVE exibir mensagem acolhedora pedindo nova tentativa ou envio por texto, sem expor erro técnico.
9. QUANDO chegar resposta ou mensagem da equipe, ENTÃO o Chat DEVE atualizar a conversa por polling, sem recarregar a página.
10. QUANDO o usuário clicar em "Simular Check-in", ENTÃO o sistema DEVE disparar um check-in ativo (crônico ou pós-tratamento) para o perfil ativo.
11. Os limites de upload DEVEM ser validados no backend: tipo MIME permitido, tamanho máximo de imagem e duração/tamanho máximo de áudio.

### R4. Multiperfil

**História de usuário:** Como cuidadora, quero alternar entre meu perfil e o de quem eu cuido, para manter o histórico de cada pessoa separado.

**Critérios de aceite**
1. Um mesmo contato DEVE poder alternar entre Titular e Dependentes.
2. Cada mensagem, relato e caso DEVE ser associado a exatamente um perfil.
3. A troca de perfil NÃO DEVE misturar ou perder o histórico individual.

### R5. Onde Ir & Direitos SUS

**História de usuário:** Como cidadão, quero achar uma unidade real perto de mim e entender meus direitos no SUS.

**Critérios de aceite**
1. A tela DEVE ter busca por CEP ou bairro e filtro por tipo de serviço (UBS, UPA, CAPS, Vacinação/Farmácia/Programas).
2. A lista e/ou o mapa DEVEM mostrar unidades do CNES com nome, tipo, endereço/bairro, distância aproximada (quando houver referência geográfica) e status operacional.
3. SE não houver resultado exato para o CEP, ENTÃO o sistema DEVE exibir as unidades mais próximas da região e orientar como ajustar a busca.
4. QUANDO a equipe alterar o status de uma unidade, ENTÃO o novo status DEVE aparecer nesta tela.
5. A vitrine DEVE ter cards em linguagem simples com "para que serve", "o que costuma pedir" e o botão "Perguntar ao Agente", que abre o chat com contexto do tema.
6. O sistema NÃO DEVE exibir unidades inventadas.

### R6. Minha Carteira Viva

**História de usuário:** Como cidadão, quero um resumo organizado do meu cuidado, para levar às consultas.

**Critérios de aceite**
1. A tela DEVE ter seletor de perfil e cartão de resumo (nome, vínculo/faixa etária, bairro/CEP, alertas ativos).
2. O bloco "Condições e Sintomas Relatados" DEVE listar o que foi mencionado, com data do último relato.
3. O bloco "Medicamentos e Cuidados Anotados" DEVE exibir cada item com o selo "Anotação do usuário — conferir com profissional/receita original".
4. A linha do tempo DEVE listar conversas, check-ins e retornos da equipe em ordem cronológica.
5. SE o perfil não tiver histórico, ENTÃO a tela DEVE exibir estado vazio orientando iniciar conversa ou simular check-in.
6. QUANDO uma mensagem for processada, ENTÃO o resumo do perfil correspondente DEVE ser atualizado automaticamente.

### R7. Painel Territorial

**História de usuário:** Como equipe, quero ver e tratar os casos do território, para responder rápido ao cidadão.

**Critérios de aceite**
1. O mapa DEVE exibir unidades reais do CNES e marcadores de casos, com filtro por prioridade (Vermelho, Amarelo, Verde) e por status (Aberto, Em acompanhamento, Resolvido).
2. A fila DEVE ordenar por prioridade (Vermelho, Amarelo, Verde) e, dentro da mesma prioridade, do mais recente para o mais antigo. A ordenação DEVE ser determinística.
3. Cada card DEVE mostrar prioridade, motivo/resumo, perfil afetado e bairro.
4. QUANDO o caso for Vermelho, ENTÃO o card DEVE aparecer no topo da fila com tag de urgência.
5. A ação "Enviar Orientação Ativa" DEVE gravar a mensagem no histórico do perfil e exibi-la no chat sem recarregar a página.
6. A ação "Atualizar Status" DEVE alternar o caso entre Em acompanhamento e Resolvido.
7. O controle operacional DEVE permitir escolher uma unidade e atualizar status e observação.
8. O disparo de campanha DEVE permitir escolher tema/mensagem e público/região-alvo, enviando a mensagem ao chat dos perfis correspondentes.
9. Casos registrados SOMENTE para o mesmo perfil e conversa DEVEM ser agrupados, para evitar duplicidade de alertas idênticos em aberto.

### R8. Dados territoriais reais

**Critérios de aceite**
1. As unidades DEVEM vir de fontes públicas (CNES), as localidades do IBGE e o CEP do ViaCEP com geocodificação.
2. Os dados DEVEM ser carregados por script de seed e guardados em cache local, para a demonstração não depender da disponibilidade das APIs em tempo real.
3. SE uma API externa falhar, ENTÃO o sistema DEVE usar o cache e informar a limitação na interface.
4. A região da demonstração DEVE ser configurável por variável de ambiente. O valor padrão é o bairro Rio do Ouro, São Gonçalo/RJ (município IBGE 3304904; o CNES usa o código de 6 dígitos, 330490).
5. O ponto de referência da demonstração DEVE ser o Polo Sanitário Rio do Ouro Dr. Augusto Senna (CNES 2297256, CEP 24753-000, lat -22.888806, lng -42.988861).
6. O seed DEVE descartar estabelecimentos desabilitados (`codigo_motivo_desabilitacao_estabelecimento` preenchido), sem coordenadas ou com coordenadas fora do município (caixa delimitadora de São Gonçalo), e priorizar natureza jurídica pública (código iniciado em 1) para os resultados de busca.
7. O seed DEVE carregar os estabelecimentos do município de São Gonçalo e marcar quais estão em Rio do Ouro e nos bairros vizinhos, para a busca por proximidade funcionar quando não houver unidade no próprio bairro.
8. Os perfis e casos fictícios da demonstração DEVEM usar Rio do Ouro como bairro de referência.

### R9. Privacidade e LGPD

**Critérios de aceite**
1. O sistema NÃO DEVE exigir CPF real nem dados sensíveis desnecessários.
2. A demonstração DEVE usar perfis fictícios e exibir aviso de finalidade educativa e não clínica.
3. Segredos (chave Gemini) DEVEM ficar apenas em variáveis de ambiente, nunca no Git nem em logs.
4. Os logs NÃO DEVEM conter o texto das mensagens dos cidadãos.

### R10. Ambiente replicável

**Critérios de aceite**
1. DEVE existir endpoint de reset de demonstração (`POST /api/demo/reset`) que restaure o banco ao estado inicial (perfis fictícios e unidades). A interface não exibe botão de reset.
2. O reset DEVE ser protegido por flag de ambiente (`DEMO_MODE=true`) e ficar desativado fora da demonstração.
3. DEVE existir `.env.example` documentado, sem segredos.
4. O `README.md` DEVE explicar instalação, variáveis, seed, execução, reset e roteiro de teste dos cenários.

### R11. Fluxo ponta a ponta (aceite geral)

1. QUANDO o usuário enviar mensagem (texto, áudio ou imagem), ENTÃO a Carteira Viva DEVE ser atualizada, o alerta DEVE aparecer no Painel Territorial, a equipe DEVE poder enviar resposta ativa e a mensagem DEVE chegar ao chat.
2. QUANDO o cenário de urgência for testado ("estou com dor no peito e falta de ar"), ENTÃO a resposta DEVE conter UPA/SAMU 192 e o caso DEVE aparecer como Vermelho no topo da fila.
3. A aplicação DEVE estar publicada e acessível por URL pública até o prazo.

### Requisitos não funcionais

- **RNF1 Desempenho:** resposta do chat em até 10 s no percentil 95, com timeout do Gemini de 8 s e fallback.
- **RNF2 Acessibilidade:** contraste adequado, alvos de toque de pelo menos 44 px, rótulos para leitores de tela, fonte legível para idosos.
- **RNF3 Responsividade:** uso em celular e desktop.
- **RNF4 Testabilidade:** regras de classificação e guardrails cobertos por testes automatizados.
