
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// ======================================================
// CONFIGURAÇÕES
// ======================================================

app.disable("x-powered-by");

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

const BACKEND_DIR = __dirname;
const DB_FILE = path.join(BACKEND_DIR, "db.json");

// Procura a pasta do frontend em locais comuns do projeto.
const pastasFrontend = [
    path.join(BACKEND_DIR, "../front-end"),
    path.join(BACKEND_DIR, "../frontend"),
    path.join(BACKEND_DIR, "front-end"),
    path.join(BACKEND_DIR, "frontend")
];

const FRONTEND_DIR = pastasFrontend.find(pasta =>
    fs.existsSync(path.join(pasta, "index.html"))
);

if (!FRONTEND_DIR) {
    console.error("ERRO: não encontrei a pasta do frontend com index.html.");
} else {
    console.log("Frontend encontrado:", FRONTEND_DIR);
    app.use(express.static(FRONTEND_DIR));
}

// ======================================================
// BANCO DE DADOS JSON
// ======================================================

function bancoInicial() {
    return {
        usuarios: [
            { usuario: "atendimento", senha: "123", tipo: "atendimento" },
            { usuario: "triagem", senha: "123", tipo: "triagem" },
            { usuario: "medico", senha: "123", tipo: "medico" }
        ],
        pacientes: [],
        triagens: [],
        consultas: [],
        tv_chamada: null,
        tv_historico: []
    };
}

function salvarBanco(db) {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function lerBanco() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            const novoBanco = bancoInicial();
            salvarBanco(novoBanco);
            return novoBanco;
        }

        const conteudo = fs.readFileSync(DB_FILE, "utf8");

        if (!conteudo.trim()) {
            const novoBanco = bancoInicial();
            salvarBanco(novoBanco);
            return novoBanco;
        }

        const db = JSON.parse(conteudo);

        db.usuarios = Array.isArray(db.usuarios)
            ? db.usuarios
            : bancoInicial().usuarios;

        db.pacientes = Array.isArray(db.pacientes)
            ? db.pacientes
            : [];

        db.triagens = Array.isArray(db.triagens)
            ? db.triagens
            : [];

        db.consultas = Array.isArray(db.consultas)
            ? db.consultas
            : [];

        db.tv_historico = Array.isArray(db.tv_historico)
            ? db.tv_historico
            : [];

        if (!Object.prototype.hasOwnProperty.call(db, "tv_chamada")) {
            db.tv_chamada = null;
        }

        return db;

    } catch (erro) {
        console.error("Erro ao ler db.json:", erro.message);
        throw new Error("Não foi possível ler o banco de dados.");
    }
}

// Garante que o banco exista ao iniciar.
lerBanco();

// ======================================================
// FUNÇÕES AUXILIARES
// ======================================================

function gerarId() {
    return crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${crypto.randomBytes(5).toString("hex")}`;
}

function texto(valor) {
    return String(valor ?? "").trim();
}

function normalizarTexto(valor) {
    return texto(valor)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function respostaErro(res, status, mensagem) {
    return res.status(status).json({
        sucesso: false,
        mensagem
    });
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

function classificarRisco(sintoma, temperatura) {
    const sintomaNormalizado = normalizarTexto(sintoma);
    const temp = Number(String(temperatura).replace(",", "."));

    const sintomasGraves = [
        "dor no peito",
        "falta de ar",
        "desmaio",
        "convulsao",
        "sangramento intenso",
        "inconsciente"
    ];

    if (
        sintomasGraves.some(item =>
            sintomaNormalizado.includes(item)
        ) ||
        temp >= 39.5
    ) {
        return "vermelho";
    }

    if (
        temp >= 38 ||
        sintomaNormalizado.includes("febre") ||
        sintomaNormalizado.includes("dor intensa")
    ) {
        return "amarelo";
    }

    return "verde";
}

// ======================================================
// PÁGINAS
// ======================================================

app.get("/", (req, res) => {
    if (!FRONTEND_DIR) {
        return res.status(500).send("Pasta do frontend não encontrada.");
    }

    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.get("/atendimento.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "atendimento.html"));
});

app.get("/triagem.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "triagem.html"));
});

app.get("/medico.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "medico.html"));
});

app.get("/alta.html", (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, "alta.html"));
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
        const usuario = texto(req.body.usuario);
        const senha = texto(req.body.senha);

        if (!usuario || !senha) {
            return respostaErro(
                res,
                400,
                "Informe usuário e senha."
            );
        }

        const db = lerBanco();

        const encontrado = db.usuarios.find(item =>
            item.usuario === usuario &&
            item.senha === senha
        );

        if (!encontrado) {
            return respostaErro(
                res,
                401,
                "Usuário ou senha incorretos."
            );
        }

        return res.json({
            sucesso: true,
            mensagem: "Login realizado com sucesso.",
            usuario: encontrado.usuario,
            tipo: encontrado.tipo
        });

    } catch (erro) {
        console.error("Erro no login:", erro);
        return respostaErro(res, 500, "Erro ao realizar login.");
    }
});

// ======================================================
// CADASTRO DE PACIENTES - ATENDIMENTO
// ======================================================

app.post("/atendimento", (req, res) => {
    try {
        const nome = texto(req.body.nome);
        const cpf = texto(req.body.cpf);
        const tipo = texto(req.body.tipo) || "Particular";

        if (!nome) {
            return respostaErro(res, 400, "Informe o nome do paciente.");
        }

        const db = lerBanco();

        if (cpf) {
            const cpfExistente = db.pacientes.some(p =>
                texto(p.cpf) === cpf
            );

            if (cpfExistente) {
                return respostaErro(
                    res,
                    409,
                    "Já existe um paciente cadastrado com esse CPF."
                );
            }
        }

        const paciente = {
            id: gerarId(),
            nome,
            cpf,
            tipo,
            status: "triagem",
            criadoEm: new Date().toISOString()
        };

        db.pacientes.push(paciente);
        salvarBanco(db);

        return res.status(201).json({
            sucesso: true,
            mensagem: "Paciente cadastrado com sucesso.",
            paciente
        });

    } catch (erro) {
        console.error("Erro no cadastro:", erro);
        return respostaErro(res, 500, "Erro ao cadastrar paciente.");
    }
});

// ======================================================
// LISTAR TODOS OS PACIENTES
// ======================================================

app.get("/pacientes", (req, res) => {
    try {
        const db = lerBanco();
        res.json(db.pacientes);
    } catch (erro) {
        console.error("Erro ao listar pacientes:", erro);
        respostaErro(res, 500, "Erro ao buscar pacientes.");
    }
});

// ======================================================
// PACIENTES AGUARDANDO TRIAGEM
// ======================================================

app.get("/pacientes/triagem", (req, res) => {
    try {
        const db = lerBanco();

        const pacientes = db.pacientes.filter(p =>
            p.status === "triagem"
        );

        res.json(pacientes);

    } catch (erro) {
        console.error("Erro ao buscar pacientes para triagem:", erro);
        respostaErro(res, 500, "Erro ao buscar pacientes.");
    }
});

// ======================================================
// REGISTRAR TRIAGEM
// ======================================================

app.post("/triagem", (req, res) => {
    try {
        const pacienteId = texto(req.body.pacienteId);
        const sintoma = texto(req.body.sintoma || req.body.sintomas);
        const temperatura = texto(
            req.body.temperatura ?? req.body.temp
        );

        if (!pacienteId || !sintoma || !temperatura) {
            return respostaErro(
                res,
                400,
                "Informe paciente, sintomas e temperatura."
            );
        }

        const db = lerBanco();

        const paciente = db.pacientes.find(p =>
            String(p.id) === pacienteId
        );

        if (!paciente) {
            return respostaErro(res, 404, "Paciente não encontrado.");
        }

        if (paciente.status !== "triagem") {
            return respostaErro(
                res,
                409,
                "Este paciente não está aguardando triagem."
            );
        }

        const risco = classificarRisco(sintoma, temperatura);

        const triagem = {
            id: gerarId(),
            pacienteId: paciente.id,
            paciente: paciente.nome,
            nome: paciente.nome,
            sintoma,
            temperatura,
            risco,
            status: "aguardando_medico",
            criadoEm: new Date().toISOString()
        };

        db.triagens.push(triagem);

        paciente.status = "aguardando_medico";

        salvarBanco(db);

        return res.status(201).json({
            sucesso: true,
            mensagem: "Triagem registrada com sucesso.",
            triagem
        });

    } catch (erro) {
        console.error("Erro na triagem:", erro);
        return respostaErro(res, 500, "Erro ao registrar triagem.");
    }
});

// ======================================================
// LISTAR TRIAGENS
// ======================================================

app.get("/triagens", (req, res) => {
    try {
        const db = lerBanco();

        const triagens = db.triagens
            .filter(t => t.status === "aguardando_medico")
            .map(t => {
                const paciente = db.pacientes.find(p =>
                    String(p.id) === String(t.pacienteId)
                );

                return {
                    ...t,
                    paciente: paciente ? paciente.nome : t.paciente || t.nome
                };
            });

        res.json(triagens);

    } catch (erro) {
        console.error("Erro ao listar triagens:", erro);
        respostaErro(res, 500, "Erro ao buscar triagens.");
    }
});

// ======================================================
// TRIAGENS AGUARDANDO ATENDIMENTO MÉDICO
// ======================================================

app.get("/triagens/aguardando", (req, res) => {
    try {
        const db = lerBanco();

        res.json(
            db.triagens.filter(t =>
                t.status === "aguardando_medico"
            )
        );

    } catch (erro) {
        console.error("Erro ao buscar triagens:", erro);
        respostaErro(res, 500, "Erro ao buscar triagens.");
    }
});

// ======================================================
// REGISTRAR CONSULTA MÉDICA
// ======================================================

app.post("/consulta", (req, res) => {
    try {
        const pacienteId = texto(req.body.pacienteId);
        const triagemId = texto(req.body.triagemId);
        const nomeInformado = texto(
            req.body.paciente || req.body.nome
        );

        const diagnostico = texto(req.body.diagnostico);
        const medicacao = texto(req.body.medicacao);
        const obs = texto(req.body.obs || req.body.observacao);

        if (!diagnostico) {
            return respostaErro(res, 400, "Informe o diagnóstico.");
        }

        const db = lerBanco();

        let paciente = null;
        let triagem = null;

        if (pacienteId) {
            paciente = db.pacientes.find(p =>
                String(p.id) === pacienteId
            );
        }

        if (!paciente && nomeInformado) {
            paciente = db.pacientes.find(p =>
                normalizarTexto(p.nome) === normalizarTexto(nomeInformado) &&
                p.status === "aguardando_medico"
            );
        }

        if (!paciente) {
            return respostaErro(res, 404, "Paciente não encontrado.");
        }

        if (triagemId) {
            triagem = db.triagens.find(t =>
                String(t.id) === triagemId
            );
        }

        if (!triagem) {
            triagem = db.triagens.find(t =>
                String(t.pacienteId) === String(paciente.id) &&
                t.status === "aguardando_medico"
            );
        }

        if (paciente.status !== "aguardando_medico") {
            return respostaErro(
                res,
                409,
                "Este paciente não está aguardando consulta."
            );
        }

        const consulta = {
            id: gerarId(),
            pacienteId: paciente.id,
            triagemId: triagem ? triagem.id : null,
            paciente: paciente.nome,
            nome: paciente.nome,
            diagnostico,
            medicacao,
            obs,
            data: new Date().toISOString()
        };

        db.consultas.push(consulta);

        paciente.status = "consulta_finalizada";

        if (triagem) {
            triagem.status = "atendido";
        }

        salvarBanco(db);

        return res.status(201).json({
            sucesso: true,
            mensagem: "Consulta registrada com sucesso.",
            consulta
        });

    } catch (erro) {
        console.error("Erro ao registrar consulta:", erro);
        return respostaErro(res, 500, "Erro ao registrar consulta.");
    }
});

// ======================================================
// HISTÓRICO DE CONSULTAS
// ======================================================

app.get("/consultas", (req, res) => {
    try {
        const db = lerBanco();

        const consultas = [...db.consultas].reverse();

        res.json(consultas);

    } catch (erro) {
        console.error("Erro ao buscar consultas:", erro);
        respostaErro(res, 500, "Erro ao buscar consultas.");
    }
});

// ======================================================
// MEDICAÇÕES
// ======================================================

app.get("/lista-medicacoes", (req, res) => {
    res.json(listaMedicacoes());
});

// Mantida para compatibilidade com páginas antigas.
app.get("/medicacoes", (req, res) => {
    res.json(listaMedicacoes());
});

// ======================================================
// ALTA MÉDICA
// ======================================================

app.post("/alta", (req, res) => {
    try {
        const pacienteId = texto(req.body.pacienteId);
        const orientacoes = texto(
            req.body.orientacoes || req.body.observacao
        );

        if (!pacienteId) {
            return respostaErro(
                res,
                400,
                "Selecione um paciente."
            );
        }

        if (!orientacoes) {
            return respostaErro(
                res,
                400,
                "Informe as orientações médicas."
            );
        }

        const db = lerBanco();

        const paciente = db.pacientes.find(p =>
            String(p.id) === pacienteId
        );

        if (!paciente) {
            return respostaErro(
                res,
                404,
                "Paciente não encontrado."
            );
        }

        if (
            paciente.status !== "consulta_finalizada" &&
            paciente.status !== "finalizado"
        ) {
            return respostaErro(
                res,
                409,
                "Este paciente não está disponível para alta."
            );
        }

        const agora = new Date().toISOString();

        paciente.status = "alta";
        paciente.altaEm = agora;
        paciente.observacaoAlta = orientacoes;

        const triagem = db.triagens.find(t =>
            String(t.pacienteId) === String(paciente.id) &&
            t.status === "atendido"
        );

        if (triagem) {
            triagem.status = "alta";
        }

        const consulta = [...db.consultas].reverse().find(c =>
            String(c.pacienteId) === String(paciente.id)
        );

        if (consulta) {
            consulta.altaEm = agora;
            consulta.orientacoesAlta = orientacoes;
        }

        salvarBanco(db);

        return res.json({
            sucesso: true,
            mensagem: "Alta médica registrada com sucesso.",
            paciente
        });

    } catch (erro) {
        console.error("Erro ao registrar alta:", erro);
        return respostaErro(res, 500, "Erro ao registrar alta médica.");
    }
});

// ======================================================
// CHAMADA DE PACIENTE NA TV
// ======================================================

app.post("/tv/chamar", (req, res) => {
    try {
        const paciente = texto(
            req.body.paciente || req.body.nome
        );

        const localTipo = texto(req.body.localTipo) || "CONSULTÓRIO";
        const localNumero = texto(req.body.localNumero) || "01";

        if (!paciente) {
            return respostaErro(res, 400, "Informe o nome do paciente.");
        }

        const db = lerBanco();

        const chamada = {
            id: gerarId(),
            paciente,
            localTipo,
            localNumero,
            data: new Date().toISOString()
        };

        db.tv_chamada = chamada;
        db.tv_historico.unshift(chamada);

        db.tv_historico = db.tv_historico.slice(0, 50);

        salvarBanco(db);

        res.json({
            sucesso: true,
            mensagem: "Paciente chamado na TV.",
            chamada
        });

    } catch (erro) {
        console.error("Erro ao chamar paciente:", erro);
        respostaErro(res, 500, "Erro ao realizar chamada.");
    }
});

// ======================================================
// CHAMADA ATUAL DA TV
// ======================================================

app.get("/tv/chamada", (req, res) => {
    try {
        const db = lerBanco();

        res.set("Cache-Control", "no-store");
        res.json(db.tv_chamada);

    } catch (erro) {
        console.error("Erro ao buscar chamada:", erro);
        respostaErro(res, 500, "Erro ao buscar chamada.");
    }
});

// ======================================================
// HISTÓRICO DE CHAMADAS
// ======================================================

app.get("/tv/historico", (req, res) => {
    try {
        const db = lerBanco();
        res.json(db.tv_historico);
    } catch (erro) {
        console.error("Erro ao buscar histórico da TV:", erro);
        respostaErro(res, 500, "Erro ao buscar histórico.");
    }
});

// ======================================================
// LIMPAR CHAMADA DA TV
// ======================================================

app.post("/tv/limpar", (req, res) => {
    try {
        const db = lerBanco();

        db.tv_chamada = null;

        salvarBanco(db);

        res.json({
            sucesso: true,
            mensagem: "Chamada limpa."
        });

    } catch (erro) {
        console.error("Erro ao limpar chamada:", erro);
        respostaErro(res, 500, "Erro ao limpar chamada.");
    }
});

// ======================================================
// STATUS DO SERVIDOR
// ======================================================

app.get("/status", (req, res) => {
    res.json({
        sucesso: true,
        mensagem: "Servidor Saúde Integra funcionando.",
        data: new Date().toISOString()
    });
});

// ======================================================
// ROTA NÃO ENCONTRADA
// ======================================================

app.use((req, res) => {
    res.status(404).json({
        sucesso: false,
        mensagem: "Rota não encontrada.",
        caminho: req.originalUrl
    });
});

// ======================================================
// TRATAMENTO DE ERROS
// ======================================================

app.use((erro, req, res, next) => {
    console.error("Erro interno:", erro);

    if (res.headersSent) {
        return next(erro);
    }

    res.status(500).json({
        sucesso: false,
        mensagem: "Ocorreu um erro interno no servidor."
    });
});

// ======================================================
// INICIAR SERVIDOR
// ======================================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("======================================");
    console.log(" SAÚDE INTEGRA - SERVIDOR INICIADO");
    console.log(" Porta:", PORT);
    console.log(" Frontend:", FRONTEND_DIR || "NÃO ENCONTRADO");
    console.log(" Banco:", DB_FILE);
    console.log("======================================");
});

