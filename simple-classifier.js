require('dotenv').config();
const express = require('express');
const cors = require('cors');
const AIClassifier = require('./aiClassifier');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

const aiClassifier = new AIClassifier(process.env.GOOGLE_AI_API_KEY || process.env.OPENAI_API_KEY);

app.post('/classify', async (req, res) => {
    const startTime = new Date();
    const clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 'unknown';
    
    try {
        const { message, texto, conteudo, content, input, user_message, text, body } = req.body;
        const userText = message || texto || conteudo || content || input || user_message || text || body;
        
        console.log(`\n[${startTime.toLocaleTimeString()}] Nova requisição:`);
        console.log(`   IP: ${clientIP}`);
        console.log(`   Mensagem: "${userText}"`);
        
        if (!userText) {
            console.log(`   Erro: Nenhum texto fornecido (campos aceitos: message, texto, conteudo, content, input, user_message, text, body)`);
            return res.status(400).json({ error: 'Texto é obrigatório. Use: message, texto, conteudo, content, input, user_message, text ou body' });
        }

        const result = await aiClassifier.classifySecurityServiceResponse(userText);
        
        let statusCode;
        let responseMessage;
        let needsFollowUp = false;
        
        if (result.category === 'MONITORAMENTO') {
            statusCode = 200;
            responseMessage = 'Serviço de MONITORAMENTO identificado!';
        } else if (result.category === 'RESPOSTA_VAGA') {
            statusCode = 202; 
            responseMessage = 'Resposta muito vaga. Precisa perguntar especificamente sobre os serviços.';
            needsFollowUp = true;
        } else if (result.category === 'MULTIPLOS') {
            if (result.found_categories && result.found_categories.includes('MONITORAMENTO')) {
                statusCode = 200;
                responseMessage = 'MONITORAMENTO detectado junto com outros serviços!';
            } else {
                statusCode = 404;
                responseMessage = 'Outros serviços detectados, mas não MONITORAMENTO';
            }
        } else {
            statusCode = 404;
            responseMessage = 'Não é sobre MONITORAMENTO';
        }
        
        const processingTime = new Date() - startTime;
        
        console.log(`   Resultado: ${result.category} (${Math.round(result.confidence * 100)}%)`);
        console.log(`   Motivo: ${result.reason || 'N/A'}`);
        console.log(`   Status HTTP: ${statusCode} ${statusCode === 200 ? 'OK' : statusCode === 202 ? 'WAIT' : 'NO'}`);
        console.log(`   Tempo: ${processingTime}ms`);
        
        const responseData = {
            success: result.category === 'MONITORAMENTO',
            message: userText,
            classification: result.category,
            confidence: Math.round(result.confidence * 100),
            services_detected: result.services_mentioned || [],
            reason: result.reason || '',
            needs_follow_up: needsFollowUp,
            response_message: responseMessage
        };
        
        if (result.category === 'RESPOSTA_VAGA') {
            responseData.suggested_questions = [
                "Vocês trabalham com monitoramento 24 horas?",
                "A empresa oferece serviços de monitoramento?",
                "Fazem monitoramento predial/residencial?"
            ];
        }
        
        res.status(statusCode).json(responseData);
    } catch (error) {
        console.error(`   [${startTime.toLocaleTimeString()}] Classification error:`, error);
        res.status(500).json({ 
            success: false,
            error: 'Erro na classificação', 
            details: error.message 
        });
    }
});

app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        service: 'AI Service Classifier',
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Service Classifier rodando na porta ${PORT}`);
    console.log(`Acesso local: http://localhost:${PORT}/health`);
    console.log(`Acesso externo: http://192.168.1.11:${PORT}/health`);
    console.log(`Para seu chatbot usar: http://192.168.1.11:${PORT}/classify`);
});

module.exports = app;