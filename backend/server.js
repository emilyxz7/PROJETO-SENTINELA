
const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const OpenAI = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;

const openai = process.env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
    })
    : null;

// ======================================================
// CONFIGURAÇÕES
// ======================================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ======================================================
// CAMINHOS
// ======================================================

const BACKEND_DIR = __dirname;
const FRONTEND_DIR = path.join(__dirname, "../front-end");
const CSS_DIR = path.join(FRONTEND_DIR, "css");
const DB_FILE = path.join(BACKEND_DIR, "db.json");

// ======================================================
// INFORMAÇÕES DO SISTEMA
// ======================================================

console.log("==========================================");
console.log("      SENTINELA - SISTEMA HOSPITALAR");
console.log("==========================================");
console.log("Backend:", BACKEND_DIR);
console.log("Front-end:", FRONTEND_DIR);
console.log("CSS:", CSS_DIR);
console.log("Banco:", DB_FILE);

if (!fs.existsSync(FRONTEND_DIR)) {
    console.error("ERRO: Pasta front-end não encontrada!");
}

if (!fs.existsSync(CSS_DIR)) {
    console.error("ERRO: Pasta css não encontrada!");
}

// ======================================================
// FRONT-END
// ======================================================

app.use(express.static(FRONTEND_DIR, {
    etag: false,
    lastModified: false,
    maxAge: 0
}));

app.use("/css", express.static(CSS_DIR, {
    etag: false,
    lastModified: false,
    maxAge: 0
}));

app.get("/style.css", (req, res) => {
    const arquivoCSS = path.join(CSS_DIR, "style.css");

    if (!fs.existsSync(arquivoCSS)) {
        return res.status(404).send("Arquivo style.css não encontrado.");
    }

    res.sendFile(arquivoCSS);
});

// ======================================================
// BANCO INICIAL
// ======================================================

function bancoInicial() {
    return {
        usuarios: [
            {
                usuario: "triagem",
                senha: "123",
                tipo: "triagem"
            },
            {
                usuario: "medico",
                senha: "123",
                tipo: "medico"
            },
            {
                usuario: "atendimento",
                senha: "123",
                tipo: "atendimento"
            }
        ],
        pacientes: [],
        triagens: [],
        consultas: [],
        tv_chamada: null,
        tv_historico: []
    };
}

// ======================================================
// LER BANCO
// ======================================================

function readDB() {
    if (!fs.existsSync(DB_FILE)) {
        const banco = bancoInicial();
        writeDB(banco);
        return banco;
    }

    const conteudo = fs.readFileSync(DB_FILE, "utf8");

    if (!conteudo.trim()) {
        const banco = bancoInicial();
        writeDB(banco);
        return banco;
    }

    const db = JSON.parse(conteudo);
    const inicial = bancoInicial();

    db.usuarios = Array.isArray(db.usuarios)
        ? db.usuarios
        : inicial.usuarios;

    db.pacientes = Array.isArray(db.pacientes)
        ? db.pacientes
        : [];

    db.triagens = Array.isArray(db.triagens)
        ? db.triagens
        : [];

    db.consultas = Array.isArray(db.consultas)
        ? db.consultas
        : [];

    db.tv_chamada = db.tv_chamada ?? null;

    db.tv_historico = Array.isArray(db.tv_historico)
        ? db.tv_historico
        : [];

    return db;
}

// ======================================================
// SALVAR BANCO
// ======================================================

function writeDB(data) {
    fs.writeFileSync(
        DB_FILE,
        JSON.stringify(data, null, 2),
        "utf8"
    );
}

// ======================================================
// FUNÇÕES AUXILIARES
// ======================================================

function normalizarTexto(valor) {
    return String(valor || "")
        .trim()
        .toLowerCase();
}

function listaMedicacoes() {
    return [
        "Dipirona",
        "Paracetamol",
        "Ibuprofeno",
        "Amoxicilina",
        "Azitromicina",
        "Loratadina",
        "Omeprazol",
        "Buscopan",
        "Dramin",
        "Soro fisiológico"
    ];
}

// ======================================================
// CLASSIFICAÇÃO DEMONSTRATIVA DE RISCO
// ======================================================

function classificarRisco(sintoma, temperatura) {
    const temp = Number(temperatura);
    const sintomaNormalizado = normalizarTexto(sintoma);

    const sintomasVermelhos = [
        "infarto",
        "avc",
        "convulsao",
        "convulsão",
        "hemorragia",
        "falta_ar_grave",
        "falta de ar grave"
    ];

    const sintomasAmarelos = [
        "febre",
        "vomito",
        "vômito",
        "diarreia",
        "falta_ar_moderada",
        "falta de ar moderada"
    ];

    if (
        temp >= 39 ||
        sintomasVermelhos.includes(sintomaNormalizado)
    ) {
        return "vermelho";
    }

    if (
        temp >= 38 ||
        sintomasAmarelos.includes(sintomaNormalizado)
    ) {
        return "amarelo";
    }

    return "verde";
}

// ======================================================
// ANÁLISE DE RISCO COM IA
// ======================================================

async function analisarRiscoComIA({
    sintoma,
    temperatura,
    observacao
}) {
    if (!openai) {
        throw new Error("OPENAI_API_KEY não configurada.");
    }

    const resposta = await openai.responses.create({
        model: "gpt-4.1-mini",

        instructions: `
Você é um assistente de apoio à triagem hospitalar.
Analise apenas os dados fornecidos.
Não invente informações nem faça diagnósticos definitivos.
Não considere dados ausentes como prova de baixo risco.

Responda em JSON com:
{
  "risco": "vermelho, amarelo, verde ou indeterminado",
  "justificativa": "motivo da sugestão",
  "alerta": "sinais de alerta identificados"
}

Use "indeterminado" quando os dados forem insuficientes.
A classificação deve ser revisada por um profissional de saúde.
Não substitua protocolos clínicos institucionais.
`,

        input: JSON.stringify({
            sintoma,
            temperatura,
            observacao
        })
    });

    const resultado = JSON.parse(resposta.output_text);

    const riscosPermitidos = [
        "vermelho",
        "amarelo",
        "verde",
        "indeterminado"
    ];

    if (!riscosPermitidos.includes(resultado.risco)) {
        throw new Error("Classificação retornada pela IA é inválida.");
    }

    return {
        risco: resultado.risco,
        justificativa: String(resultado.justificativa || ""),
        alerta: String(resultado.alerta || ""),
        revisao_profissional: true
    };
}

// ======================================================
// PÁGINA INICIAL
// ======================================================

app.get("/", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

// ======================================================
// PÁGINAS DO SISTEMA
// ======================================================

app.get("/atendimento.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "atendimento.html"));
});

app.get("/triagem.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "triagem.html"));
});

app.get("/medico.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "medico.html"));
});

app.get("/medicacoes.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "medicacoes.html"));
});

app.get("/tv.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "tv.html"));
});

// ======================================================
// LOGIN
// ======================================================

app.post("/login", (req, res) => {
    try {
        const db = readDB();

        const usuario = String(req.body.usuario || "").trim();
        const senha = String(req.body.senha || "").trim();

        const user = db.usuarios.find(u =>
            u.usuario === usuario && u.senha === senha
        );

        if (!user) {
            return res.status(401).json({
                sucesso: false,
                erro: "Login inválido"
            });
        }

        return res.json({
            sucesso: true,
            usuario: user,
            tipo: user.tipo
        });

    } catch (erro) {
        console.error("Erro no login:", erro);

        return res.status(500).json({
            sucesso: false,
            erro: "Erro interno no login"
        });
    }
});

// ======================================================
// CADASTRO DE PACIENTE
// ======================================================

app.post("/atendimento", (req, res) => {
    try {
        const db = readDB();

        const nome = String(req.body.nome || "").trim();
        const cpf = String(req.body.cpf || "").trim();
        const tipo = String(req.body.tipo || "Particular").trim();

        if (!nome) {
            return res.status(400).json({
                erro: "Nome do paciente é obrigatório."
            });
        }

        const paciente = {
            id: Date.now(),
            nome,
            cpf,
            tipo,
            status: "triagem",
            createdAt: new Date().toISOString()
        };

        db.pacientes.push(paciente);

        writeDB(db);

        return res.status(201).json({
            sucesso: true,
            mensagem: "Paciente cadastrado com sucesso.",
            paciente
        });

    } catch (erro) {
        console.error("Erro no atendimento:", erro);

        return res.status(500).json({
            erro: "Erro ao cadastrar paciente."
        });
    }
});

// ======================================================
// LISTAR TODOS OS PACIENTES
// ======================================================

app.get("/pacientes", (req, res) => {
    try {
        const db = readDB();

        return res.json(db.pacientes);

    } catch (erro) {
        console.error("Erro ao buscar pacientes:", erro);

        return res.status(500).json({
            erro: "Erro ao buscar pacientes."
        });
    }
});

// ======================================================
// PACIENTES AGUARDANDO TRIAGEM
// ======================================================

app.get("/pacientes/triagem", (req, res) => {
    try {
        const db = readDB();

        const pacientes = db.pacientes.filter(
            p => p.status === "triagem"
        );

        return res.json(pacientes);

    } catch (erro) {
        console.error("Erro ao buscar fila de triagem:", erro);

        return res.status(500).json({
            erro: "Erro ao buscar fila de triagem."
        });
    }
});

// ======================================================
// REGISTRAR TRIAGEM
// ======================================================

app.post("/triagem", (req, res) => {
    try {
        const db = readDB();

        const pacienteId = req.body.pacienteId;
        const sintoma = String(req.body.sintoma || "").trim();
        const temperatura = Number(req.body.temperatura);
        const alergia = String(req.body.alergia || "").trim();
        const observacao = String(req.body.observacao || "").trim();

        if (!pacienteId) {
            return res.status(400).json({
                erro: "Selecione um paciente."
            });
        }

        if (!sintoma) {
            return res.status(400).json({
                erro: "Sintoma é obrigatório."
            });
        }

        if (
            !Number.isFinite(temperatura) ||
            temperatura < 1 ||
            temperatura > 50
        ) {
            return res.status(400).json({
                erro: "Temperatura inválida."
            });
        }

        const paciente = db.pacientes.find(
            p => String(p.id) === String(pacienteId)
        );

        if (!paciente) {
            return res.status(404).json({
                erro: "Paciente não encontrado."
            });
        }

        if (paciente.status !== "triagem") {
            return res.status(409).json({
                erro: "Este paciente não está aguardando triagem."
            });
        }

        const risco = classificarRisco(sintoma, temperatura);

        const triagem = {
            id: Date.now(),
            pacienteId: paciente.id,
            nome: paciente.nome,
            cpf: paciente.cpf || "",
            sintoma,
            temperatura,
            alergia,
            observacao,
            risco,
            status: "aguardando_medico",
            createdAt: new Date().toISOString()
        };

        paciente.status = "aguardando_medico";
        paciente.risco = risco;
        paciente.triagemId = triagem.id;

        db.triagens.push(triagem);

        writeDB(db);

        return res.status(201).json({
            sucesso: true,
            mensagem: "Triagem registrada.",
            triagem,
            paciente
        });

    } catch (erro) {
        console.error("Erro na triagem:", erro);

        return res.status(500).json({
            erro: "Erro ao salvar triagem."
        });
    }
});

// ======================================================
// LISTAR TRIAGENS
// ======================================================

app.get("/triagens", (req, res) => {
    try {
        const db = readDB();

        return res.json(db.triagens);

    } catch (erro) {
        console.error("Erro ao buscar triagens:", erro);

        return res.status(500).json({
            erro: "Erro ao buscar triagens."
        });
    }
});

// ======================================================
// TRIAGENS AGUARDANDO MÉDICO
// ======================================================

app.get("/triagens/aguardando", (req, res) => {
    try {
        const db = readDB();

        const fila = db.triagens.filter(
            t => t.status === "aguardando_medico"
        );

        return res.json(fila);

    } catch (erro) {
        console.error("Erro ao buscar fila médica:", erro);

        return res.status(500).json({
            erro: "Erro ao buscar fila médica."
        });
    }
});

// ======================================================
// TV - CHAMAR PACIENTE
// ======================================================

app.post("/tv/chamar", (req, res) => {
    try {
        const db = readDB();

        const paciente = String(req.body.paciente || "").trim();
        const localTipo = String(req.body.localTipo || "GUICHÊ").trim();
        const localNumero = String(req.body.localNumero || "01").trim();

        if (!paciente) {
            return res.status(400).json({
                sucesso: false,
                erro: "Nome do paciente é obrigatório."
            });
        }

        const chamada = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            paciente,
            localTipo,
            localNumero,
            hora: new Date().toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit"
            }),
            createdAt: new Date().toISOString()
        };

        db.tv_chamada = chamada;

        db.tv_historico.unshift(chamada);
        db.tv_historico = db.tv_historico.slice(0, 5);

        writeDB(db);

        return res.json({
            sucesso: true,
            chamada,
            historico: db.tv_historico
        });

    } catch (erro) {
        console.error("Erro ao chamar paciente:", erro);

        return res.status(500).json({
            sucesso: false,
            erro: "Erro ao realizar chamada."
        });
    }
});

// ======================================================
// TV - CONSULTAR CHAMADA
// ======================================================

app.get("/tv/chamada", (req, res) => {
    try {
        const db = readDB();

        res.set("Cache-Control", "no-store");

        return res.json({
            chamada: db.tv_chamada,
            historico: db.tv_historico || []
        });

    } catch (erro) {
        console.error("Erro ao consultar chamadas:", erro);

        return res.status(500).json({
            erro: "Erro ao consultar chamadas."
        });
    }
});

// ======================================================
// TV - LIMPAR CHAMADA
// ======================================================

app.post("/tv/limpar", (req, res) => {
    try {
        const db = readDB();

        db.tv_chamada = null;

        writeDB(db);

        return res.json({
            sucesso: true
        });

    } catch (erro) {
        console.error("Erro ao limpar chamada:", erro);

        return res.status(500).json({
            erro: "Erro ao limpar chamada."
        });
    }
});

// ======================================================
// LISTA DE MEDICAÇÕES
// ======================================================

app.get("/lista-medicacoes", (req, res) => {
    return res.json(listaMedicacoes());
});

// Compatibilidade com páginas que usam /medicacoes

app.get("/medicacoes", (req, res) => {
    return res.json(listaMedicacoes());
});

// ======================================================
// CONSULTA MÉDICA
// ======================================================

app.post("/consulta", (req, res) => {
    try {
        const db = readDB();

        const paciente = String(req.body.paciente || "").trim();
        const diagnostico = String(req.body.diagnostico || "").trim();
        const medicacao = String(req.body.medicacao || "").trim();
        const obs = String(req.body.obs || "").trim();

        if (!paciente) {
            return res.status(400).json({
                erro: "Paciente é obrigatório."
            });
        }

        const consulta = {
            id: Date.now(),
            paciente,
            diagnostico,
            medicacao,
            obs,
            status: "finalizada",
            createdAt: new Date().toISOString()
        };

        db.consultas.push(consulta);

        const pacienteEncontrado = db.pacientes.find(
            p => normalizarTexto(p.nome) === normalizarTexto(paciente)
        );

        if (pacienteEncontrado) {
            pacienteEncontrado.status = "finalizado";
            pacienteEncontrado.consultaId = consulta.id;
        }

        const triagemEncontrada = db.triagens.find(
            t =>
                normalizarTexto(t.nome) === normalizarTexto(paciente) &&
                t.status === "aguardando_medico"
        );

        if (triagemEncontrada) {
            triagemEncontrada.status = "atendido";
            triagemEncontrada.consultaId = consulta.id;
        }

        writeDB(db);

        return res.status(201).json({
            sucesso: true,
            consulta
        });

    } catch (erro) {
        console.error("Erro na consulta:", erro);

        return res.status(500).json({
            erro: "Erro ao salvar consulta."
        });
    }
});

// ======================================================
// LISTAR CONSULTAS
// ======================================================

app.get("/consultas", (req, res) => {
    try {
        const db = readDB();

        return res.json(db.consultas);

    } catch (erro) {
        console.error("Erro ao buscar consultas:", erro);

        return res.status(500).json({
            erro: "Erro ao buscar consultas."
        });
    }
});

// ======================================================
// ANÁLISE DE RISCO COM IA
// ======================================================

app.post("/triagem/analisar-risco", async (req, res) => {
    try {
        const sintoma = String(req.body.sintoma || "").trim();
        const temperatura = Number(req.body.temperatura);
        const observacao = String(req.body.observacao || "").trim();

        if (
            !sintoma ||
            !Number.isFinite(temperatura) ||
            temperatura <= 0
        ) {
            return res.status(400).json({
                erro: "Informe sintoma e temperatura válidos."
            });
        }

        const analise = await analisarRiscoComIA({
            sintoma,
            temperatura,
            observacao
        });

        return res.json({
            sucesso: true,
            analise
        });

    } catch (erro) {
        console.error("Erro na análise de risco:", erro.message);

        return res.status(502).json({
            sucesso: false,
            erro: "Não foi possível analisar o risco com a IA.",
            revisao_profissional: true
        });
    }
});

// ======================================================
// STATUS DO SERVIDOR
// ======================================================

app.get("/status", (req, res) => {
    return res.json({
        online: true,
        sistema: "Sentinela - Sistema Hospitalar",
        servidor: "Node.js + Express",
        porta: PORT,
        horario: new Date().toISOString()
    });
});

// ======================================================
// ROTA NÃO ENCONTRADA
// ======================================================

app.use((req, res) => {
    return res.status(404).json({
        erro: "Rota não encontrada",
        rota: req.originalUrl,
        metodo: req.method
    });
});

// ======================================================
// TRATAMENTO DE ERROS
// ======================================================

app.use((erro, req, res, next) => {
    console.error("Erro interno:", erro);

    return res.status(500).json({
        erro: "Erro interno do servidor."
    });
});

// ======================================================
// INICIAR SERVIDOR
// ======================================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("");
    console.log("Servidor Sentinela iniciado com sucesso!");
    console.log(`Rodando na porta ${PORT}`);
    console.log("");
});
