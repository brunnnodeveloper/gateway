# Clara • Gateway white educacional

Simulador brasileiro de cobranças e prevenção de golpes. O servidor HTTP, as regras de negócio e a persistência SQLite funcionam localmente. Lojas, pagadores, autorizações, liquidações e devoluções são fictícios. Nenhum valor circula.

## Executar offline

Com Node.js 24 atualizado, na pasta do projeto, execute `node server.mjs`. Não há pacotes para instalar. Abra o link privado impresso no terminal no mesmo computador. Guarde a chave de análise separadamente. Para parar, use Ctrl+C. Rode os testes com `node --test`.

O serviço escuta apenas em 127.0.0.1 na porta 8787. O arquivo local.sqlite fica ao lado do servidor e persiste entre execuções. Para testar do zero, pare o servidor e mova o banco para uma pasta privada de backup. O Git ignora o banco.

## Política de tolerância zero

Neste projeto, **white** descreve uma operação que recusa cumplicidade com golpes, investiga denúncias e restitui vítimas. **Black** descreve operadores que autorizam ou ajudam a aplicar golpes em troca de uma porcentagem. São termos informais neste contexto, sem valor de classificação regulatória. A política é agir sobre todos os indícios recebidos. Nenhum sistema garante detectar toda fraude.

1. Em Casa Lima, simule uma venda normal. Crédito, débito, Apple Pay e Google Pay recebem resposta imediata. Pix e boleto exigem **Simular quitação**. O cenário Recusa encerra a tentativa sem pagamento.
2. Clique em **Denunciar** ou simule um pagamento com alerta. O segundo cenário representa um alerta após a aprovação. O valor fica em análise. Novas cobranças e quitações da loja ficam bloqueadas. Confira que Estúdio Sol continua ativa.
3. Revise cada pagamento com a chave do terminal. Um falso positivo libera o valor. A conta só volta a operar se não restarem alertas ou fraudes confirmadas.
4. Confirmar fraude bane a loja permanentemente e registra a devolução integral em centavos, vinculada ao pagamento original. Estado, registro único de reembolso e auditoria são gravados na mesma transação. Denuncie e revise também as demais vendas afetadas, inclusive após o banimento. Vendas legítimas são preservadas. Pendências de uma loja banida não podem ser quitadas.

## API local

Use Authorization com Bearer seguido do token após # no link. GET /api retorna lojas, métodos, pagamentos, devoluções e os últimos 50 eventos em UTC. POST exige application/json. Exemplo de corpo para POST /api/charge

```json
{"store":"Casa Lima","method":"Pix","cents":12500,"scenario":"Normal","request":"27c0db04-15fb-4f28-93d5-64a6dcba0804"}
```

Gere um UUID por cobrança. Repita a mesma chave e corpo em caso de dúvida sobre o resultado. Alterações com a mesma chave retornam 409. Valores de 1 até 10.000.000 centavos. Cenários Normal, Recusa e Alerta.

Os demais POST recebem apenas `{"id":1}`. Use /api/settle para quitar, /api/report para denunciar e /api/confirm ou /api/clear para confirmar fraude ou descartar o alerta. As duas decisões exigem também o cabeçalho X-Review com a chave de análise.

## Segurança e limites

- Nunca use dados reais. O esquema rejeita campos adicionais. Não existem campos de PAN, CVV, CPF ou credenciais bancárias. As carteiras não acionam SDKs externos.
- Consultas parametrizadas, validação no servidor, restrição de Host e origem, CSP, limite global de 240 chamadas de API por minuto e corpo de até 1 KiB. Não publique a porta nem compartilhe o link, o terminal ou as chaves.
- Credenciais aleatórias mudam a cada inicialização. O painel usa sessionStorage e remove o fragmento do endereço. O operador local controla as duas chaves e todas as lojas. Isso demonstra separação de ações em um laboratório individual. Não há isolamento entre usuários reais.
- SQLite sem criptografia própria. Proteja a conta do sistema e o disco. Quem controla a máquina pode alterar inclusive os registros de auditoria.
- Alertas dependem de denúncias ou cenários de teste. Não há detecção bancária, verificação de identidade ou integração com adquirentes. Em produção, devoluções dependem das instituições e regras de cada arranjo. Este laboratório não comprova conformidade com PCI DSS, LGPD ou requisitos do Banco Central.
