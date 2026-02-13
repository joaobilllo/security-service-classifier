# Security Service Classifier

Sistema de classificação de mensagens para identificar serviços de segurança, especialmente **monitoramento 24h**.

## Funcionalidades

- Classifica mensagens em categorias de serviços de segurança
- Retorna status HTTP específicos:
  - **200**: MONITORAMENTO identificado (lead qualificado)
  - **202**: Resposta vaga (precisa follow-up)
  - **404**: Outros serviços ou não identificado
- Lida com variações humanas de atendimento
- Suporte para múltiplos nomes de campos de entrada

## Instalação

```bash
npm install
```

## Configuração

1. Copie o arquivo `.env.example` para `.env`
2. Configure as variáveis de ambiente (opcional - AI APIs)

## Uso

### Iniciar servidor
```bash
npm start
```

### Endpoint principal
```
POST /classify
```

**Body aceito:**
```json
{
  "message": "Trabalhamos com monitoramento 24 horas"
}
```

Outros campos aceitos: `texto`, `conteudo`, `content`, `input`, `user_message`, `text`, `body`

### Resposta
```json
{
  "success": true,
  "message": "Trabalhamos com monitoramento 24 horas",
  "classification": "MONITORAMENTO",
  "confidence": 85,
  "services_detected": ["monitoramento"],
  "reason": "Serviço MONITORAMENTO identificado",
  "needs_follow_up": false,
  "response_message": "Serviço de MONITORAMENTO identificado!"
}
```

## Categorias de Classificação

- **MONITORAMENTO**: Serviços de monitoramento, vigilância, acompanhamento 24h
- **RESPOSTA_VAGA**: Respostas ambíguas que precisam de follow-up
- **ALARMES**: Sistemas de alarme, alertas, sensores
- **INSTALACAO**: Instalação, implementação, montagem
- **SEGURANCA_ELETRONICA**: Controle de acesso, sistemas eletrônicos
- **MULTIPLOS**: Múltiplos serviços mencionados
- **NAO_IDENTIFICADO**: Não relacionado aos serviços

## Estrutura do Projeto

```
├── simple-classifier.js    # Servidor principal
├── aiClassifier.js         # Lógica de classificação
├── package.json           # Dependências
├── .env.example          # Exemplo de configuração
└── .gitignore           # Arquivos ignorados pelo Git
```

## Health Check

```
GET /health
```

Retorna status do serviço.

## Tecnologias

- Node.js
- Express.js
- Classificação de texto baseada em palavras-chave
- Suporte opcional para OpenAI/Google AI