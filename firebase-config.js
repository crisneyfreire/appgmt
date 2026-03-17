
// ============================================
// CONFIGURAÇÃO FIREBASE - GESTOR DE MANUTENÇÃO
// ============================================

const firebaseConfig = {
    apiKey: "AIzaSyArkRZLVVJNzx6I6GcWVF7NnjIkrF1jrcU",
    authDomain: "painelmastercomplet.firebaseapp.com",
    projectId: "painelmastercomplet",
    storageBucket: "painelmastercomplet.firebasestorage.app",
    messagingSenderId: "87580974705",
    appId: "1:87580974705:web:bd17f8609687f25ee4c5d0"
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);

// Inicializar serviços
const db = firebase.firestore();
const storage = firebase.storage();

// Configurações adicionais
db.settings({
    timestampsInSnapshots: true,
    ignoreUndefinedProperties: true
});

// ============================================
// FUNÇÕES UTILITÁRIAS COMPARTILHADAS
// ============================================

const AppServico = {
    
    // Formatar data completa
    formatarData: function(data) {
        if (!data) return '-';
        return new Date(data).toLocaleString('pt-BR');
    },
    
    // Formatar data apenas (sem hora)
    formatarDataSimples: function(data) {
        if (!data) return '-';
        return new Date(data).toLocaleDateString('pt-BR');
    },
    
    // Formatar hora
    formatarHora: function(data) {
        if (!data) return '-';
        return new Date(data).toLocaleTimeString('pt-BR');
    },
    
    // Calcular próxima manutenção
    calcularProximaManutencao: function(ultimaManutencao, tipoIntervalo, valorIntervalo) {
        if (!ultimaManutencao) return null;
        
        try {
            const dataUltima = new Date(ultimaManutencao);
            if (isNaN(dataUltima.getTime())) return null;
            
            let proxima = new Date(dataUltima);
            
            switch(tipoIntervalo) {
                case "dias":
                    proxima.setDate(proxima.getDate() + parseInt(valorIntervalo));
                    break;
                case "meses":
                    proxima.setMonth(proxima.getMonth() + parseInt(valorIntervalo));
                    break;
                case "horas":
                case "horimetro":
                    // Estimativa: 24h de uso = 1 dia
                    const diasEstimados = Math.ceil(parseInt(valorIntervalo) / 24);
                    proxima.setDate(proxima.getDate() + diasEstimados);
                    break;
                case "km":
                case "quilometragem":
                    // Estimativa: 200km por dia
                    const diasPorKm = Math.ceil(parseInt(valorIntervalo) / 200);
                    proxima.setDate(proxima.getDate() + diasPorKm);
                    break;
                default:
                    proxima.setDate(proxima.getDate() + parseInt(valorIntervalo));
            }
            
            return proxima.toISOString();
            
        } catch (error) {
            console.error('Erro ao calcular próxima manutenção:', error);
            return null;
        }
    },
    
    // Status do equipamento
    getStatusEquipamento: function(equipamento, ordensAtivas = []) {
        if (!equipamento) return { cor: '#b0b0b0', texto: 'Desconhecido' };
        
        // Verificar se está em manutenção
        const emManutencao = ordensAtivas.some(os => 
            os.equipamentoId === equipamento.id && 
            ['em_execucao', 'nova', 'em_analise'].includes(os.status)
        );
        
        if (emManutencao) {
            return { cor: '#9c27b0', texto: 'Em Manutenção', classe: 'status-manutencao' };
        }
        
        // Verificar preventiva
        if (equipamento.planoPreventivo?.proximaManutencao) {
            const hoje = new Date();
            const proxima = new Date(equipamento.planoPreventivo.proximaManutencao);
            const diasRestantes = Math.ceil((proxima - hoje) / (1000 * 60 * 60 * 24));
            
            if (diasRestantes < 0) {
                return { cor: '#f44336', texto: 'Vencido', classe: 'status-vencido' };
            } else if (diasRestantes <= 7) {
                return { cor: '#ff9800', texto: 'Atenção', classe: 'status-atencao' };
            }
        }
        
        return { cor: '#4CAF50', texto: 'OK', classe: 'status-ok' };
    },
    
    // Status da OS com cores e labels
    statusOS: {
        'nova': { 
            label: '🆕 Nova', 
            cor: '#2196F3',
            classe: 'status-nova'
        },
        'em_analise': { 
            label: '🔍 Em Análise', 
            cor: '#FF9800',
            classe: 'status-analise'
        },
        'agendada': { 
            label: '📅 Agendada', 
            cor: '#9C27B0',
            classe: 'status-agendada'
        },
        'em_execucao': { 
            label: '⚡ Em Execução', 
            cor: '#2196F3',
            classe: 'status-execucao'
        },
        'aguardando_confirmacao': { 
            label: '⏳ Aguardando', 
            cor: '#FF9800',
            classe: 'status-aguardando'
        },
        'concluida': { 
            label: '✅ Concluída', 
            cor: '#4CAF50',
            classe: 'status-concluida'
        },
        'cancelada': { 
            label: '❌ Cancelada', 
            cor: '#f44336',
            classe: 'status-cancelada'
        }
    },
    
    // Tipos de intervalo
    tiposIntervalo: [
        { valor: 'dias', label: 'Dias' },
        { valor: 'meses', label: 'Meses' },
        { valor: 'horas', label: 'Horas (Horímetro)' },
        { valor: 'km', label: 'Quilometragem' }
    ],
    
    // Mensagens
    sucesso: function(msg) {
        alert('✅ ' + msg);
    },
    
    erro: function(msg) {
        alert('❌ ' + msg);
    },
    
    confirmar: function(msg) {
        return confirm(msg);
    },
    
    // Upload de arquivo
    uploadArquivo: async function(file, path) {
        try {
            const ref = storage.ref().child(path);
            await ref.put(file);
            return await ref.getDownloadURL();
        } catch (error) {
            console.error('Erro no upload:', error);
            throw error;
        }
    },
    
    // Adicionar evento à OS
    adicionarEvento: async function(osId, evento) {
        try {
            await db.collection('ordens_servico')
                .doc(osId)
                .collection('eventos')
                .add({
                    ...evento,
                    quando: new Date().toISOString()
                });
            
            // Incrementar contador
            await db.collection('ordens_servico').doc(osId).update({
                eventosCount: firebase.firestore.FieldValue.increment(1)
            });
            
        } catch (error) {
            console.error('Erro ao adicionar evento:', error);
        }
    },
    
    // Gerar token único
    gerarToken: function() {
        return Math.random().toString(36).substring(2, 15) + 
               Math.random().toString(36).substring(2, 15) +
               Math.random().toString(36).substring(2, 15);
    }
};

// Disponibilizar globalmente
window.AppServico = AppServico;
window.db = db;
window.storage = storage;
