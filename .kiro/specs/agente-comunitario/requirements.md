# Documento de Requisitos: Agente Comunitário Digital & Plataforma Territorial de Saúde Pública

## Introdução

Aplicação web que aproxima cidadãos e cuidadores da rede pública de saúde (SUS) e organiza os relatos do cotidiano por gravidade. O produto usa um único banco de dados e uma única camada de regras, compartilhados por três áreas: Chat do Agente, Onde Ir & Direitos SUS e Minha Carteira Viva.

Prazo de entrega: 21/12, 23h59.

### Personas

- **Cuidadora Familiar (Ana):** cuida de mãe idosa hipertensa. Precisa saber onde renovar receita, registrar lembretes e avisar sobre piora ou falta de medicamento.
- **Cidadão em acompanhamento (Carlos):** está em pós-consulta ou pós-tratamento. Precisa saber quando procurar a unidade.

### Glossário

- **Agente:** assistente conversacional (Gemini mais regras determinísticas).
- **Perfil:** titular ou dependente vinculado a um mesmo contato.
- **Caso:** alerta gerado a partir de uma interação do chat, com prioridade. Aparece na Carteira Viva.
- **Prioridade:** Vermelho (Urgência), Amarelo (Prioritário) ou Verde (Rotina).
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
4. O Chat DEVE exibir, de forma permanente, uma faixa de aviso informando que o Agente oferece orientação e navegação no SUS e não substitui avaliação médica.
5. QUANDO a resposta do modelo violar os itens 1 ou 2, ENTÃO o backend DEVE substituí-la por uma resposta segura padrão (filtro pós-geração).

### R2. Classificação de risco e priorização

**História de usuário:** Como cidadão, quero que meu relato seja classificado por gravidade, para receber a orientação certa na hora.

**Critérios de aceite**
1. QUANDO uma mensagem for processada, ENTÃO o sistema DEVE combinar a extração estruturada do Gemini (JSON Schema) com regras determinísticas de palavras-chave no backend.
2. SE as regras determinísticas ou o modelo indicarem sinal grave (dor no peito, falta de ar intensa, desmaio, sinais neurológicos súbitos como perda de força ou fala, sangramento grave, crise grave), ENTÃO a prioridade DEVE ser Vermelho.
3. A regra determinística DEVE prevalecer: o modelo NÃO DEVE rebaixar um Vermelho detectado por palavra-chave.
4. SE houver condição crônica com falta de medicação ou receita, piora em pós-consulta ou pós-tratamento, ou necessidade de acompanhamento próximo, sem sinal vermelho, ENTÃO a prioridade DEVE ser Amarelo.
5. SE a mensagem for dúvida geral, localização de unidade, prevenção ou educação em saúde, sem alerta, ENTÃO a prioridade DEVE ser Verde.
6. SE o Gemini falhar ou exceder o tempo limite, ENTÃO o sistema DEVE classificar apenas pelas regras determinísticas e responder com mensagem de fallback.
7. QUANDO a prioridade for Vermelho, ENTÃO a resposta no chat DEVE orientar imediatamente UPA/Pronto-Socorro ou SAMU (192) e NÃO DEVE sugerir espera ou cuidados caseiros.
8. QUANDO a prioridade for Amarelo, ENTÃO a resposta DEVE orientar a busca da unidade adequada (UBS ou serviço indicado).

### R3. Chat do Agente

**História de usuário:** Como cidadão ou cuidador, quero conversar por texto, para me comunicar com o mínimo de esforço.

**Critérios de aceite**
1. O header DEVE exibir nome do Agente, seletor de Perfil Ativo e indicador de status.
2. A timeline DEVE diferenciar visualmente as mensagens do Cidadão e do Agente.
3. O composer DEVE ter campo de texto e botão de enviar. O chat aceita só texto (sem áudio nem imagem).
4. O sistema PODE exibir chips de atalho ("Onde tem UBS perto?", "Acompanhar rotina", "Dúvida sobre receita") sem bloquear o texto livre.
5. QUANDO uma mensagem for enviada, ENTÃO o cliente DEVE gerar um `clientMessageId` único, e o backend DEVE ignorar duplicatas com o mesmo id (idempotência).
6. ENQUANTO o backend processa, o Chat DEVE exibir estado de carregamento.
7. SE a IA falhar, ENTÃO o Chat DEVE exibir mensagem acolhedora pedindo nova tentativa, sem expor erro técnico.
8. QUANDO chegar a resposta do agente, ENTÃO o Chat DEVE atualizar a conversa sem recarregar a página.

### R13. O agente guia dentro do site

**História de usuário:** Como cidadão, quero que o agente me diga a unidade certa e me leve ao mapa do próprio site, para não precisar procurar em outros lugares.

**Critérios de aceite**
1. QUANDO a pessoa perguntar onde ir (renovar receita, vacinar, consultar, UPA, CAPS, remédio) ou houver urgência ou atenção prioritária, a resposta DEVE citar a unidade pública real mais próxima do bairro do perfil, com endereço e distância, e o aviso da equipe quando existir.
2. A unidade citada DEVE vir dos dados do CNES guardados no banco, nunca do texto gerado pelo modelo. O modelo DEVE receber a lista e só pode indicar unidades dela.
3. O agente NÃO DEVE mandar a pessoa para fora do site (Google Maps, Conecte SUS, aplicativos, links). Uma resposta do modelo que faça isso DEVE ser substituída por uma que aponte a aba "Onde Ir & SUS".
4. Em urgência, a resposta DEVE trazer a UPA ou o hospital mais próximo, mesmo se a IA estiver fora do ar.
5. A resposta com unidade indicada DEVE ter o botão "Ver no mapa", que abre "Onde Ir & SUS" já filtrado pelo tipo de unidade e pelo bairro do perfil.
6. Sem unidades cadastradas, a resposta DEVE apontar a aba "Onde Ir & SUS", sem inventar unidades.

### R4. Multiperfil

**História de usuário:** Como cuidadora, quero alternar entre meu perfil e o de quem eu cuido, para manter o histórico de cada pessoa separado.

**Critérios de aceite**
1. Um mesmo contato DEVE poder alternar entre Titular e Dependentes.
2. Cada mensagem, relato e caso DEVE ser associado a exatamente um perfil.
3. A troca de perfil NÃO DEVE misturar ou perder o histórico individual.
4. O sistema NÃO DEVE trazer perfis pré-cadastrados. Cada pessoa DEVE criar os próprios perfis (nome ou apelido, vínculo, faixa de idade, bairro e CEP opcional), sem CPF.
5. Cada navegador DEVE ser identificado por um cookie `HttpOnly` assinado. Só quem criou um perfil DEVE conseguir ler ou escrever nele. Para qualquer outro, o perfil DEVE parecer inexistente (404).
6. Cada contato DEVE ter no máximo 1 perfil titular e 10 perfis no total.

### R5. Onde Ir & Direitos SUS

**História de usuário:** Como cidadão, quero achar uma unidade real perto de mim e entender meus direitos no SUS.

**Critérios de aceite**
1. A tela DEVE ter busca por CEP ou bairro e filtro por tipo de serviço (UBS, UPA, CAPS, Vacinação/Farmácia/Programas).
2. A lista e/ou o mapa DEVEM mostrar unidades do CNES com nome, tipo, endereço/bairro, e distância aproximada (quando houver referência geográfica).
3. SE não houver resultado exato para o CEP, ENTÃO o sistema DEVE exibir as unidades mais próximas da região e orientar como ajustar a busca.
4. A vitrine DEVE ter cards em linguagem simples com "para que serve", "o que costuma pedir" e o botão "Perguntar ao Agente", que abre o chat com contexto do tema.
5. O sistema NÃO DEVE exibir unidades inventadas.

### R6. Minha Carteira Viva

**História de usuário:** Como cidadão, quero um resumo organizado do meu cuidado, para levar às consultas.

**Critérios de aceite**
1. A tela DEVE ter seletor de perfil e cartão de resumo (nome, vínculo/faixa etária, bairro/CEP, alertas ativos).
2. O bloco "Condições e Sintomas Relatados" DEVE listar o que foi mencionado, com data do último relato.
3. O bloco "Medicamentos e Cuidados Anotados" DEVE exibir cada item com o selo "Anotação do usuário — conferir com profissional/receita original".
4. A linha do tempo DEVE listar conversas e alertas em ordem cronológica.
5. SE o perfil não tiver histórico, ENTÃO a tela DEVE exibir estado vazio orientando iniciar conversa.
6. QUANDO uma mensagem for processada, ENTÃO o resumo do perfil correspondente DEVE ser atualizado automaticamente.

### R8. Dados territoriais reais

**Critérios de aceite**
1. As unidades DEVEM vir de fontes públicas (CNES), as localidades do IBGE e o CEP do ViaCEP com geocodificação.
2. Os dados DEVEM ser importados do arquivo nacional do CNES (Portal de Dados Abertos do SUS) por um comando executado manualmente (`make cnes-importar`), e a busca NÃO DEVE depender da API do CNES.
3. SE uma API externa falhar, ENTÃO o sistema DEVE usar o cache e informar a limitação na interface.
4. A região da demonstração DEVE ser configurável por variável de ambiente. O valor padrão é o bairro Rio do Ouro, São Gonçalo/RJ (município IBGE 3304904; o CNES usa o código de 6 dígitos, 330490).
5. O ponto de referência da demonstração DEVE ser o Polo Sanitário Rio do Ouro Dr. Augusto Senna (CNES 2297256, CEP 24753-000, lat -22.888806, lng -42.988861).
6. O seed DEVE descartar estabelecimentos desabilitados (`codigo_motivo_desabilitacao_estabelecimento` preenchido), sem coordenadas ou com coordenadas fora do município (caixa delimitadora de São Gonçalo), e priorizar natureza jurídica pública (código iniciado em 1) para os resultados de busca.
7. O seed DEVE carregar os estabelecimentos do município de São Gonçalo e marcar quais estão em Rio do Ouro e nos bairros vizinhos, para a busca por proximidade funcionar quando não houver unidade no próprio bairro.
8. Os perfis e casos fictícios da demonstração DEVEM usar Rio do Ouro como bairro de referência.

### R9. Privacidade e LGPD

**Critérios de aceite**
1. O sistema NÃO DEVE exigir CPF real nem dados sensíveis desnecessários.
2. A demonstração NÃO DEVE trazer dados de pessoas pré-cadastradas. Os avaliadores criam os próprios perfis, e o app DEVE exibir aviso de finalidade educativa e não clínica.
3. Segredos (chave Gemini) DEVEM ficar apenas em variáveis de ambiente, nunca no Git nem em logs.
4. Os logs NÃO DEVEM conter o texto das mensagens dos cidadãos.

### R10. Ambiente replicável

**Critérios de aceite**
1. DEVE existir endpoint de reset de demonstração (`POST /api/demo/reset`) que restaure o banco ao estado inicial: sem perfis, conversas nem casos, mantendo as unidades do CNES. A interface não exibe botão de reset.
2. O reset DEVE ser protegido por flag de ambiente (`DEMO_MODE=true`) e ficar desativado fora da demonstração.
3. DEVE existir `.env.example` documentado, sem segredos.
4. O `README.md` DEVE explicar instalação, variáveis, importação das unidades, execução e reset.

### R11. Fluxo ponta a ponta (aceite geral)

1. QUANDO o usuário enviar mensagem, ENTÃO o agente DEVE responder no chat e a Carteira Viva DEVE ser atualizada, com o alerta quando houver.
2. QUANDO o cenário de urgência for testado ("estou com dor no peito e falta de ar"), ENTÃO a resposta DEVE conter UPA/SAMU 192 e a Carteira Viva DEVE mostrar um alerta Vermelho.
3. A aplicação DEVE estar publicada e acessível por URL pública até o prazo.

### R12. Login com Google (OAuth 2.0)

**História de usuário:** Como cidadão, quero entrar com minha conta Google, para que minha Carteira Viva fique ligada a mim.

**Critérios de aceite**
1. O front DEVE enviar o ID token do Google ao back-end, e o back-end DEVE validá-lo (assinatura, validade e `audience` igual a `GOOGLE_CLIENT_ID`) antes de criar a sessão.
2. O back-end SÓ DEVE aceitar e-mail já verificado pelo Google.
3. A sessão DEVE ser um token assinado, com expiração, entregue em cookie `HttpOnly`, `SameSite=Lax` e `Secure` em produção. O token NÃO DEVE ir no corpo da resposta nem ser guardado em `localStorage`.
4. DEVEM existir `POST /api/auth/google`, `GET /api/auth/me` e `POST /api/auth/logout`. O login DEVE ter limite de tentativas por IP.
5. A Carteira Viva DEVE exigir sessão válida e que o perfil seja do navegador, no front e no back-end. Chat e Onde Ir NÃO DEVEM exigir login.
6. O modal de login DEVE exibir o aviso de privacidade, estado de carregamento e mensagem amigável em caso de erro.
7. O cabeçalho DEVE mostrar foto e nome discretos com opção Sair quando houver sessão, e Entrar quando não houver.
8. Os usuários DEVEM ser guardados no banco (chave: `sub` do Google), para a sessão e os perfis sobreviverem a reinícios do servidor.
9. Ao entrar, os perfis criados antes do login no navegador DEVEM passar a ser da conta. Se a conta já tiver perfis, os dois conjuntos DEVEM se juntar, com no máximo 1 titular e 10 perfis. Um contato que já pertence a outra conta NÃO DEVE ser adotado.
10. Logado, a pessoa DEVE ver seus perfis em qualquer navegador. Depois de sair, o navegador NÃO DEVE mais acessar os perfis da conta.
11. Segredos (`SESSION_SECRET`) NUNCA DEVEM ir ao front. Em produção o servidor DEVE se recusar a subir sem `SESSION_SECRET`.

### Requisitos não funcionais

- **RNF1 Desempenho:** resposta do chat em até 10 s no percentil 95, com timeout do Gemini de 8 s e fallback.
- **RNF2 Acessibilidade:** contraste adequado, alvos de toque de pelo menos 44 px, rótulos para leitores de tela, fonte legível para idosos.
- **RNF3 Responsividade:** uso em celular e desktop.
- **RNF4 Testabilidade:** regras de classificação e guardrails cobertos por testes automatizados.
