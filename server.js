
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "public");
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  });

  res.end(typeof data === "string" ? data : JSON.stringify(data));
}

function readBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let chunks = [];
    let size = 0;

    req.on("data", chunk => {
      size += chunk.length;

      if (size > maxBytes) {
        reject(new Error("Pedido demasiado grande."));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });

    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new Error("JSON inválido."));
      }
    });

    req.on("error", reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // Estado do servidor
  if (req.method === "GET" && url.pathname === "/api/health") {
    return send(res, 200, {
      ok: true,
      service: "Nexus UniCalc"
    });
  }

  // Resolução de exercícios
  if (req.method === "POST" && url.pathname === "/api/solve") {
    try {
      if (!GEMINI_API_KEY) {
        return send(res, 503, {
          error: "O Nexus UniCalc ainda não está configurado. Tenta novamente mais tarde."
        });
      }

      const body = await readBody(req);

      const prompt = String(body.prompt || "").trim();
      const image = body.image;
      const explain = body.explain !== false;
      const subject = String(body.subject || "Geral").slice(0, 80);

      if (!prompt && !image) {
        return send(res, 400, {
          error: "Escreve um exercício ou envia uma fotografia."
        });
      }

      const parts = [];

      parts.push({
        text: `
És o Nexus UniCalc, um assistente educativo rigoroso e claro.

Resolve o exercício fornecido.

Área indicada: ${subject}.

Preferência:
${explain
  ? "Explicar passo a passo, mostrando fórmulas, substituições, unidades e verificação quando aplicável."
  : "Dar uma resposta direta e concisa, sem explicação longa."}

Se a imagem contiver mais de um exercício, identifica-os e resolve o que o utilizador pediu.

Se não especificou qual, resolve o exercício principal.

Se algum texto estiver ilegível ou faltarem dados, diz exatamente o que não consegues ler. Não inventes valores.

Para perguntas de texto, responde diretamente ao que foi pedido.

Usa português claro. Organiza com títulos e fórmulas quando útil.

Entrada do utilizador:
${prompt || "Resolve o exercício que aparece na imagem."}
`
      });

      // Fotografia enviada pelo utilizador
      if (image) {
        const match = String(image).match(
          /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/
        );

        if (!match) {
          return send(res, 400, {
            error: "Formato de imagem não suportado. Usa JPG, PNG ou WebP."
          });
        }

        if (match[2].length > 10 * 1024 * 1024) {
          return send(res, 413, {
            error: "A imagem é demasiado grande."
          });
        }

        parts.push({
          inline_data: {
            mime_type: match[1],
            data: match[2]
          }
        });
      }

      // Comunicação privada com o serviço de IA
      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts
            }
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 4096
          }
        })
      });

      const result = await upstream.json().catch(() => ({}));

      // Não expor erros ou mensagens técnicas do fornecedor
      if (!upstream.ok) {
        console.error(
          "Erro interno do serviço de IA:",
          result.error?.message || upstream.status
        );

        return send(res, 503, {
          error: "O Nexus UniCalc está temporariamente ocupado. Aguarda um pouco e tenta novamente."
        });
      }

      const answer = (result.candidates || [])
        .flatMap(c => c.content?.parts || [])
        .map(p => p.text || "")
        .join("\n")
        .trim();

      if (!answer) {
        return send(res, 503, {
          error: "Não foi possível concluir a resolução. Tenta novamente."
        });
      }

      // Apenas a resposta do Nexus UniCalc é devolvida
      return send(res, 200, {
        answer
      });

    } catch (error) {
      console.error("Erro interno:", error.message);

      return send(res, 500, {
        error: "Ocorreu um problema ao processar o exercício. Tenta novamente."
      });
    }
  }

  // Conversor de moedas
  if (req.method === "GET" && url.pathname.startsWith("/api/rates/")) {
    const base = url.pathname.split("/").pop().toUpperCase();

    if (!/^[A-Z]{3}$/.test(base)) {
      return send(res, 400, {
        error: "Código de moeda inválido."
      });
    }

    try {
      const response = await fetch(
        `https://open.er-api.com/v6/latest/${base}`
      );

      const data = await response.json();

      if (!response.ok || data.result !== "success") {
        return send(res, 502, {
          error: "Não foi possível obter as taxas neste momento."
        });
      }

      return send(res, 200, {
        base: data.base_code,
        date: data.time_last_update_utc,
        rates: data.rates
      });

    } catch {
      return send(res, 502, {
        error: "Sem ligação à internet para atualizar as taxas."
      });
    }
  }

  // Página inicial
  if (req.method === "GET" && url.pathname === "/") {
    req.url = "/index.html";
  }

  // Ficheiros públicos
  const pathname = decodeURIComponent(
    (req.url || "/").split("?")[0]
  );

  const safe = path.normalize(
    path.join(ROOT, pathname)
  );

  if (!safe.startsWith(ROOT + path.sep) && safe !== ROOT) {
    return send(res, 403, {
      error: "Acesso negado."
    });
  }

  fs.readFile(safe, (error, buffer) => {
    if (error) {
      return send(res, 404, "Não encontrado", "text/plain; charset=utf-8");
    }

    res.writeHead(200, {
      "Content-Type": MIME[path.extname(safe)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": path.basename(safe) === "service-worker.js"
        ? "no-cache"
        : "public, max-age=3600"
    });

    res.end(buffer);
  });
}

http.createServer(handle).listen(PORT, () => {
  console.log(`Nexus UniCalc ativo na porta ${PORT}`);
});
