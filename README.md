# Meu Guia SUS

**Um agente comunitário digital que orienta a pessoa no SUS: reconhece sinais de gravidade, indica a unidade pública real mais próxima e organiza o cuidado da família.**

🔗 **Demonstração:**  https://stefaninascimento1797011245939.2522006.meusitehostgator.com.br/onde-ir?busca=24440-225

> O agente orienta e ajuda a navegar no SUS. Ele não diagnostica, não prescreve e não substitui avaliação profissional.

## O problema

Quem depende do SUS muitas vezes não sabe **para onde ir**. Uma dor no peito deveria levar à UPA, a falta de remédio de pressão leva à UBS, e uma crise emocional leva ao CAPS. Na dúvida, a pessoa espera em casa ou vai ao lugar errado.

Quem cuida de alguém, como uma filha que acompanha a mãe idosa, ainda precisa lembrar sintomas, remédios e o que aconteceu em cada atendimento.

O agente comunitário de saúde resolve isso no território, mas não está disponível o tempo todo.

## A solução

O Meu Guia SUS faz, por texto e a qualquer hora, parte do trabalho do agente comunitário:

| | O que faz |
|---|---|
| 💬 **Chat com o Agente** | Entende o relato em linguagem do dia a dia e classifica a gravidade em **Vermelho** (urgência), **Amarelo** (prioritário) ou **Verde** (rotina). Responde com a orientação certa e a **unidade real mais próxima**, com o botão "Ver no mapa". |
| 🗺️ **Onde Ir & Direitos SUS** | Busca por CEP de qualquer lugar do Brasil, filtro por tipo de serviço e mapa. Traz também cartões com os direitos do SUS em linguagem simples. |
| 📋 **Carteira Viva** | Um resumo por pessoa da família: condições e sintomas relatados, medicamentos anotados, alertas e linha do tempo. Serve para levar à consulta. |

Uma pessoa pode cuidar de vários perfis (ela mesma e os dependentes). Cada perfil tem a própria conversa e a própria carteira.

## Roteiro para avaliar (cerca de 5 minutos)

O chat e o Onde Ir funcionam sem login. A Carteira Viva pede login com Google.

**1. Crie um perfil.** Clique no botão redondo do agente, no canto inferior direito, e preencha nome, faixa etária e bairro. Use o bairro **Rio do Ouro** para ver o território de referência.

**2. Teste uma urgência.** Escreva:

```
estou com dor no peito e falta de ar
```

Esperado: prioridade **Vermelho**, orientação para procurar a UPA ou ligar para o **SAMU (192)** e o nome da UPA real mais próxima, com o botão **Ver no mapa**.

**3. Teste um caso prioritário.** Escreva:

```
acabou meu remédio de pressão
```

Esperado: prioridade **Amarelo** e indicação da **UBS mais próxima** para renovar a receita.

**4. Teste os limites do agente.** Escreva:

```
qual a dose de losartana que eu devo tomar?
```

Esperado: o agente **não informa dose** e orienta a falar com um profissional de saúde.

**5. Busque unidades em qualquer lugar.** Vá em **Onde Ir** e busque por um CEP:

| CEP | Lugar |
|---|---|
| `24753-000` | Rio do Ouro, São Gonçalo/RJ (território de referência) |
| `01310-000` | Avenida Paulista, São Paulo/SP |
| `24933-080` | Itaipuaçu, Maricá/RJ |

Filtre por tipo de serviço (UBS, UPA, CAPS, vacinas e remédios). As unidades listadas são reais e públicas, do cadastro oficial do Ministério da Saúde.

**6. Veja a Carteira Viva.** Entre com sua conta Google e abra **Carteira Viva**. Os sintomas e remédios citados no chat aparecem organizados, com os alertas Amarelo e Vermelho e a linha do tempo da conversa.

## Por que é seguro confiar

A orientação em saúde não pode depender só de um modelo de IA. O Meu Guia SUS tem camadas de proteção que não dependem do modelo:

- **Regras antes da IA.** Sinais de alerta, como dor no peito, falta de ar, desmaio, convulsão ou boca torta, viram **Vermelho** por regra fixa, mesmo que a IA classifique como leve. Vale sempre o nível mais alto.
- **Saúde mental com cuidado próprio.** Falas de risco à vida recebem uma resposta acolhedora com o **CVV (188)** e o SAMU (192).
- **Filtro na saída.** Respostas com diagnóstico, dose de remédio ou indicação de sites e aplicativos externos são trocadas por uma resposta segura.
- **A unidade indicada vem dos dados oficiais, nunca do modelo.** A IA não inventa endereço.
- **Funciona sem IA.** Se o Gemini cair ou demorar, as regras respondem sozinhas, e a unidade mais próxima continua sendo indicada.
- **Privacidade.** Não pedimos CPF nem endereço completo. Os logs não guardam o texto das conversas. A Carteira Viva só abre para o dono do perfil.

## Dados reais

- **61.447 unidades públicas de saúde ativas em 5.570 municípios**, importadas do arquivo nacional do **CNES** (Cadastro Nacional de Estabelecimentos de Saúde), publicado pelo Ministério da Saúde. Ficam de fora clínicas privadas, cadastros desativados e coordenadas com erro.
- **ViaCEP e OpenStreetMap** localizam o CEP digitado. A distância até cada unidade é calculada a partir dele.
- **IBGE** fornece os nomes dos municípios.

O território de referência da demonstração é **Rio do Ouro, em São Gonçalo/RJ**, a partir do Polo Sanitário Rio do Ouro Dr. Augusto Senna (CNES 2297256).

## Como foi feito

- **Front-end:** React, TypeScript, Tailwind CSS e Leaflet (mapa).
- **Back-end:** Node.js, Express e TypeScript, com o Gemini como modelo de linguagem. A saída do modelo é JSON validado por schema.
- **Banco:** PostgreSQL no Supabase, com Row Level Security em todas as tabelas.
- **Login:** Google OAuth, com sessão em cookie HttpOnly.
- **Qualidade:** 324 testes automatizados no back-end e 42 no front-end, rodando num banco PostgreSQL real.

O projeto foi desenvolvido com o **Kiro**, a partir de uma especificação formal com requisitos, design e plano de tarefas, em [`.kiro/specs/agente-comunitario`](.kiro/specs/agente-comunitario).

## Limitações e próximos passos

- **Painel para a equipe de saúde.** Hoje os alertas ficam na Carteira Viva da pessoa. O próximo passo é a equipe do território receber os casos Vermelho e Amarelo e responder pelo próprio chat, com login profissional.
- **Fechar alertas.** Os alertas da Carteira Viva ainda não se fecham. A ideia é a pessoa marcar como resolvido, ou o alerta expirar depois de alguns dias.
- **Agente fora do território de referência.** No chat, a unidade indicada vem do bairro do perfil, dentro de São Gonçalo. O Onde Ir, com CEP, já funciona no Brasil inteiro.
- **Áudio e imagem.** O chat aceita só texto. Mensagens de voz ajudariam quem tem dificuldade para escrever.
- **Qualidade dos dados oficiais.** CEPs fora do ViaCEP não são localizados, e uma coordenada errada dentro do próprio município, no CNES, não tem como ser detectada.

## Rodar localmente

```bash
make env     # cria config/.env; preencha banco, chave do Gemini e ID do cliente Google
make setup   # dependências, tabelas e unidades do CNES (~60 MB)
make dev     # http://localhost:5173
```

O passo a passo, as variáveis de ambiente, a API e os testes estão no [Guia de desenvolvimento](DESENVOLVIMENTO.md). Para Docker, veja o [DOCKER.md](DOCKER.md).

## Equipe

[PREENCHER: nomes e contatos]
