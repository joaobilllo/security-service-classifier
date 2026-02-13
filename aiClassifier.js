const OpenAI = require('openai');

let GoogleGenerativeAI, HarmBlockThreshold, HarmCategory;
try {
    const googleAI = require('@google/generative-ai');
    GoogleGenerativeAI = googleAI.GoogleGenerativeAI;
} catch (e) {
    console.log('Google AI not available, using basic classification');
}

class AIClassifier {
    constructor(apiKey) {
        this.openai = null;
        this.genAI = null;
        this.model = null;
        this.useGoogle = false;
        this.useOpenAI = false;
        
        if (apiKey && apiKey.startsWith('AIza') && GoogleGenerativeAI) {
            this.genAI = new GoogleGenerativeAI(apiKey);
            this.model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
            this.useGoogle = true;
        } else if (apiKey && !apiKey.startsWith('AIza')) {
            this.openai = new OpenAI({ apiKey: apiKey });
            this.useOpenAI = true;
        }
    }

    basicClassify(message) {
        const msg = message.toLowerCase();
        
        const categories = {
            MONITORAMENTO: ['monitoramento', 'monitorar', 'vigilia', 'vigilancia', '24h', 'acompanhamento', 'supervisao'],
            SEGURANCA_ELETRONICA: ['segurança eletronica', 'seguranca eletronica', 'controle de acesso', 'eletronic', 'sistemas eletronicos', 'acesso'],
            INSTALACAO: ['instalação', 'instalacao', 'instalar', 'implementar', 'montar', 'setup', 'implementacao'],
            ALARMES: ['alarme', 'alarmes', 'alerta', 'alertas', 'sirene', 'sirenes', 'notificacao'],
        };
        
        const results = [];
        
        for (const [category, keywords] of Object.entries(categories)) {
            const foundKeywords = keywords.filter(keyword => msg.includes(keyword));
            
            if (foundKeywords.length > 0) {
                const confidence = Math.min((foundKeywords.length / keywords.length) * 1.5, 1.0);
                results.push({
                    category: category,
                    confidence: confidence,
                    keywords_found: foundKeywords
                });
            }
        }
        
        if (results.length === 0) {
            return {
                category: 'NAO_IDENTIFICADO',
                confidence: 0.1,
                keywords_found: [],
                services_mentioned: []
            };
        }
        
        if (results.length === 1) {
            return {
                category: results[0].category,
                confidence: results[0].confidence,
                keywords_found: results[0].keywords_found,
                services_mentioned: [results[0].category.toLowerCase()]
            };
        }
        
        return {
            category: 'MULTIPLOS',
            confidence: Math.max(...results.map(r => r.confidence)),
            keywords_found: results.flatMap(r => r.keywords_found),
            services_mentioned: results.map(r => r.category.toLowerCase())
        };
    }

    async classifyResponse(userMessage, context = 'general') {
        if (!this.openai) {
            return this.basicClassify(userMessage);
        }
        
        const prompt = this.buildClassificationPrompt(userMessage, context);
        
        try {
            const response = await this.openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'Identificador de serviços de segurança. Apenas identifique, não converse.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.3,
                max_tokens: 150
            });

            return this.parseClassificationResult(response.choices[0].message.content);
        } catch (error) {
            console.error('AI Classification Error:', error);
            return this.basicClassify(userMessage);
        }
    }

    buildClassificationPrompt(message, context) {
        const basePrompt = `
        Identifique se a mensagem do usuário está relacionada a:

        MONITORAMENTO: Monitoramento, vigilância, observação, acompanhamento
        SEGURANCA_ELETRONICA: Segurança eletrônica, sistemas eletrônicos, controle de acesso
        INSTALACAO: Instalação, implementação, montagem, setup
        ALARMES: Alarmes, alertas, sirenes, notificações
        NAO_RELACIONADO: Não relacionado aos serviços acima

        Mensagem: "${message}"

        Retorne apenas JSON:
        {
            "category": "categoria_identificada",
            "confidence": 0.0-1.0,
            "keywords_found": ["palavra1", "palavra2"]
        }
        `;

        return basePrompt;
    }

    parseClassificationResult(result) {
        try {
            const cleanResult = result.replace(/```json|```/g, '').trim();
            return JSON.parse(cleanResult);
        } catch (error) {
            return { 
                category: 'parsing_error', 
                confidence: 0, 
                intent: 'system_error',
                next_action: 'fallback'
            };
        }
    }

    async classifySecurityServiceResponse(userMessage) {
        return this.basicClassifyService(userMessage);
    }

    async classifyWithGoogle(userMessage) {
        const prompt = `
        Analise esta mensagem do usuário e identifique APENAS se ela está relacionada a serviços de segurança.
        
        Mensagem: "${userMessage}"
        
        Classifique em uma dessas categorias exatas:
        - MONITORAMENTO: Serviços de monitoramento e vigilância
        - SEGURANCA_ELETRONICA: Segurança eletrônica e controle de acesso  
        - INSTALACAO: Instalação de sistemas de segurança
        - ALARMES: Sistemas de alarme
        - MULTIPLOS: Menciona múltiplos serviços
        - NAO_IDENTIFICADO: Não menciona serviços de segurança específicos
        
        Responda APENAS com um JSON no formato:
        {
            "category": "categoria",
            "confidence": 0.95,
            "services_mentioned": ["lista", "de", "servicos", "detectados"]
        }
        `;

        try {
            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            const cleanResult = text.replace(/```json|```/g, '').trim();
            return JSON.parse(cleanResult);
        } catch (error) {
            console.error('Google AI Classification Error:', error);
            return this.basicClassifyService(userMessage);
        }
    }

    async classifyWithOpenAI(userMessage) {
        const specificPrompt = `
        Identifique qual serviço a mensagem menciona:
        
        Mensagem: "${userMessage}"
        
        Categorias:
        - MONITORAMENTO: Relacionado a monitoramento, vigilância, observação
        - SEGURANCA_ELETRONICA: Relacionado a segurança eletrônica, controle de acesso
        - INSTALACAO: Relacionado a instalação, implementação, montagem  
        - ALARMES: Relacionado a alarmes, alertas, sirenes
        - MULTIPLOS: Menciona múltiplos serviços
        - NAO_IDENTIFICADO: Não menciona nenhum serviço específico
        
        Retorne apenas JSON:
        {
            "category": "categoria",
            "confidence": 0.0-1.0,
            "services_mentioned": ["lista dos serviços mencionados"]
        }
        `;

        try {
            const response = await this.openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'Identificador de serviços de segurança. Apenas identifique, não converse.'
                    },
                    {
                        role: 'user',
                        content: specificPrompt
                    }
                ],
                temperature: 0.2,
                max_tokens: 100
            });

            return this.parseClassificationResult(response.choices[0].message.content);
        } catch (error) {
            console.error('OpenAI Classification Error:', error);
            return this.basicClassifyService(userMessage);
        }
    }

    basicClassifyService(userMessage) {
        const msg = userMessage.toLowerCase().trim();
        
        const negativePatterns = [
            'não', 'nao', 'nunca', 'jamais', 'não temos', 'não oferecemos', 
            'não trabalha', 'não faz', 'não tem', 'não fazemos'
        ];
        
        const hasNegative = negativePatterns.some(pattern => msg.includes(pattern));
        
        if (hasNegative) {
            return {
                category: 'NAO_IDENTIFICADO',
                confidence: 0.1,
                services_mentioned: [],
                reason: 'Resposta negativa detectada'
            };
        }

        const categories = {
            MONITORAMENTO: [
                'monitoramento', 'monitorar', 'monitora', 'vigilia', 'vigilancia', '24h', 
                'acompanhamento', 'supervisao', 'observar', 'vigiar', 'vigia',
                'central de monitoramento', 'servico de monitoramento', 'monitoramento predial',
                'monitoramento residencial', 'monitoramento empresarial', 'monitoramento 24 horas',
                'acompanhar', 'vigiar', 'observação', 'supervisionar'
            ],
            SEGURANCA_ELETRONICA: [
                'segurança eletronica', 'seguranca eletronica', 'controle de acesso', 
                'eletronic', 'sistemas eletronicos', 'acesso', 'eletrônica', 'cartao', 'biometria',
                'portão eletrônico', 'portao eletronico', 'fechadura eletronica',
                'interfone', 'video porteiro', 'biometrico', 'digital'
            ],
            INSTALACAO: [
                'instalação', 'instalacao', 'instalar', 'implementar', 'montar', 'setup', 
                'implementacao', 'instalamos', 'montagem', 'instalação', 'instalações',
                'fazemos instalação', 'fazer instalação', 'instalação de', 'montamos',
                'implementamos', 'colocamos', 'instalo', 'monto'
            ],
            ALARMES: [
                'alarme', 'alarmes', 'alerta', 'alertas', 'sirene', 'sirenes', 
                'notificacao', 'sinal', 'sensor', 'sensores', 'sistema de alarme',
                'alarme residencial', 'alarme comercial', 'detectores', 'detector',
                'movimento', 'presença', 'sensor de movimento'
            ]
        };

        const vagueAffirmative = [
            'sim', 'yes', 'claro', 'certo', 'exato', 'isso', 'correto', 'ok',
            'oferecemos', 'fazemos', 'temos', 'trabalhamos', 'disponível',
            'a empresa', 'nossa empresa', 'nossa equipe', 'nosso time',
            'serviços', 'atendemos', 'prestamos', 'fornecemos', 'vários',
            'pode falar', 'posso ajudar', 'estou aqui', 'disponível',
            'como posso ajudar', 'trabalha com isso', 'fazemos isso',
            'trabalho com', 'lidamos com', 'oferece', 'disponibiliza'
        ];

        const detected = [];
        const foundCategories = [];
        let hasVagueResponse = false;
        
        hasVagueResponse = vagueAffirmative.some(word => msg.includes(word));
        
        for (const [category, keywords] of Object.entries(categories)) {
            const found = keywords.filter(keyword => msg.includes(keyword));
            if (found.length > 0) {
                foundCategories.push(category);
                detected.push(...found);
            }
        }
        
        let finalCategory;
        let confidence;
        let reason = '';
        
        if (foundCategories.length === 0) {
            if (hasVagueResponse && msg.length < 50) { 
                finalCategory = 'RESPOSTA_VAGA';
                confidence = 0.2;
                reason = 'Resposta afirmativa mas sem especificação do serviço';
            } else if (msg.includes('vários') || msg.includes('varios') || 
                      msg.includes('trabalha com isso') || msg.includes('fazemos isso') ||
                      (msg.includes('serviços') && msg.length < 40)) {
                finalCategory = 'RESPOSTA_VAGA';
                confidence = 0.25;
                reason = 'Menciona serviços de forma genérica, precisa especificar';
            } else {
                finalCategory = 'NAO_IDENTIFICADO';
                confidence = 0.3;
                reason = 'Nenhum serviço específico mencionado';
            }
        } else if (foundCategories.length === 1) {
            finalCategory = foundCategories[0];
            confidence = hasVagueResponse ? 0.75 : 0.85; 
            reason = `Serviço ${finalCategory} identificado`;
        } else {
            if (foundCategories.includes('MONITORAMENTO')) {
                finalCategory = 'MONITORAMENTO';
                confidence = 0.8;
                reason = 'Múltiplos serviços, priorizando MONITORAMENTO';
            } else {
                finalCategory = 'MULTIPLOS';
                confidence = 0.9;
                reason = 'Múltiplos serviços identificados';
            }
        }
        
        return {
            category: finalCategory,
            confidence: confidence,
            services_mentioned: [...new Set(detected)],
            reason: reason,
            has_vague_response: hasVagueResponse,
            found_categories: foundCategories
        };
    }
}

module.exports = AIClassifier;