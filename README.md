Nexus UniCalc
Aplicação web/PWA para resolver exercícios científicos com Gemini, receber imagens pela galeria/câmara, converter moedas e continuar a abrir offline.
1. Requisitos
Node.js 20 ou superior
Uma chave da API Gemini: https://aistudio.google.com/app/apikey
Conta Render para publicação
2. Executar localmente
Descompacta o ZIP.
No terminal, entra na pasta Nexus-UniCalc.
Executa npm start.
Abre http://localhost:3000.
Define as variáveis de ambiente GEMINI_API_KEY e, opcionalmente, GEMINI_MODEL. Não coloques a chave no HTML/JavaScript do navegador.
3. Publicar no Render
Envia a pasta para um repositório GitHub.
No Render, escolhe New + → Blueprint e seleciona o repositório que contém render.yaml (ou cria um Web Service Node).
Em Environment, adiciona GEMINI_API_KEY com a tua chave secreta.
Mantém GEMINI_MODEL=gemini-2.5-flash ou escolhe um modelo disponível na tua conta.
Faz Deploy.
O servidor usa process.env.GEMINI_API_KEY; a chave nunca é enviada ao navegador.
4. Funcionalidades
Matemática, Física, Química, Biologia e exercícios/perguntas gerais.
Resolução por texto, fotografia da galeria ou câmara.
Opção de resposta direta ou explicação passo a passo.
Conversor de moedas com taxas online.
Interface instalável como PWA.
Shell, calculadora científica básica e histórico local disponíveis offline.
5. Limites importantes
A IA, análise de fotografias e atualização das taxas precisam de internet.
Offline não significa que o Gemini funcione sem rede: a aplicação mantém a interface, calculadora básica e histórico local.
As taxas são indicativas e podem variar; confirma antes de qualquer transação.
A disponibilidade dos modelos Gemini depende da conta/região e pode mudar. Se necessário, altera GEMINI_MODEL nas variáveis do Render.
