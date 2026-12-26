"use strict";
const $=s=>document.querySelector(s);
const state={image:null,history:JSON.parse(localStorage.getItem("nexusUniCalcHistory")||"[]"),calc:"",lastAnswer:""};
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Formatação universal de respostas e expressões científicas.
function renderText(text){
  const formulas=[];
  let source=String(text ?? "").replace(/(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$|(?<!\$)\$[^$\n]+\$(?!\$))/g, match=>{
    const key=`NEXUSMATH${formulas.length}TOKEN`; formulas.push(match); return key;
  });
  let html=escapeHTML(source)
    .replace(/^### (.*)$/gm,"<h3>$1</h3>")
    .replace(/^## (.*)$/gm,"<h2>$1</h2>")
    .replace(/^# (.*)$/gm,"<h2>$1</h2>")
    .replace(/\*\*(.*?)\*\*/g,"<b>$1</b>")
    .replace(/`([^`]+)`/g,"<code>$1</code>")
    .replace(/^\s*[-*] (.*)$/gm,"<span class=\"answer-list-item\">• $1</span>")
    .replace(/\n/g,"<br>");
  formulas.forEach((formula,i)=>{html=html.replace(`NEXUSMATH${i}TOKEN`,escapeHTML(formula));});
  return html;
}
async function typesetAnswer(){
  const target=$("#answer"); if(!target) return;
  try {
    if(window.MathJax?.startup?.promise) await window.MathJax.startup.promise;
    if(window.MathJax?.typesetPromise){
      window.MathJax.typesetClear?.([target]);
      await window.MathJax.typesetPromise([target]);
    }
  } catch(error) { console.warn("Falha na formatação científica.",error); }
}
function showTab(tab){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===tab));document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
function setImage(file){if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)){alert("Escolhe uma imagem JPG, PNG ou WebP.");return;}if(file.size>8*1024*1024){alert("A imagem deve ter menos de 8 MB.");return;}const reader=new FileReader();reader.onload=()=>{state.image=reader.result;$("#preview").src=reader.result;$("#preview-wrap").classList.remove("hidden");};reader.readAsDataURL(file);}
$("#camera-btn").onclick=()=>$("#camera-input").click();$("#gallery-btn").onclick=()=>$("#gallery-input").click();
$("#camera-input").onchange=e=>setImage(e.target.files[0]);$("#gallery-input").onchange=e=>setImage(e.target.files[0]);
$("#remove-image").onclick=()=>{state.image=null;$("#preview-wrap").classList.add("hidden");$("#camera-input").value="";$("#gallery-input").value="";};
function saveHistory(prompt,answer){state.history.unshift({prompt:(prompt||"Exercício por fotografia").slice(0,100),answer,time:Date.now()});state.history=state.history.slice(0,20);localStorage.setItem("nexusUniCalcHistory",JSON.stringify(state.history));renderHistory();}
function renderHistory(){$("#history").innerHTML=state.history.length?state.history.map((h,i)=>`<button data-history="${i}" title="${escapeHTML(h.prompt)}">${escapeHTML(h.prompt)}</button>`).join(""):'<p class="muted tiny">Ainda não há resoluções.</p>';$("#history").querySelectorAll("button").forEach(b=>b.onclick=()=>{const h=state.history[+b.dataset.history];$("#answer").innerHTML=renderText(h.answer);$("#answer-card").classList.remove("hidden");typesetAnswer();showTab("solver");});}
async function solve(){const prompt=$("#prompt").value.trim();if(!prompt&&!state.image){$("#solve-status").textContent="Escreve um exercício ou envia uma fotografia.";return;}const btn=$("#solve-btn");btn.disabled=true;btn.textContent="A resolver…";$("#solve-status").textContent="O Nexus UniCalc está a analisar o exercício…";$("#answer-card").classList.add("hidden");try{const r=await fetch("/api/solve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,image:state.image,subject:$("#subject").value,explain:$("#explain").checked})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Não foi possível resolver.");state.lastAnswer=data.answer;$("#answer").innerHTML=renderText(data.answer);$("#answer-card").classList.remove("hidden");typesetAnswer();saveHistory(prompt,data.answer);$("#solve-status").textContent="Resolução concluída.";$("#answer-card").scrollIntoView({behavior:"smooth",block:"start"});}catch(e){$("#solve-status").textContent=e.message||"O Nexus UniCalc está temporariamente indisponível. Tenta novamente.";}finally{btn.disabled=false;btn.innerHTML='Resolver exercício <span>→</span>';}}
$("#solve-btn").onclick=solve;$("#copy-answer").onclick=async()=>{try{await navigator.clipboard.writeText(state.lastAnswer);$("#copy-answer").textContent="Copiado!";setTimeout(()=>$("#copy-answer").textContent="Copiar",1500);}catch{$("#copy-answer").textContent="Falhou";}};
function setOnline(){const online=navigator.onLine;$("#connection").innerHTML=`<i style="background:${online?"#22b77a":"#e59b35"}"></i> ${online?"Online":"Offline"}`;}addEventListener("online",setOnline);addEventListener("offline",setOnline);setOnline();$("#year").textContent=new Date().getFullYear();renderHistory();

// Calculadora científica: parser limitado a operações matemáticas permitidas; não usa eval().
function tokenize(s){const out=[];const re=/\s*(\d+(?:\.\d*)?|\.\d+|pi|sqrt|sin|cos|tan|log|abs|[()+\-*/^])/gy;let pos=0;while(pos<s.length){re.lastIndex=pos;const m=re.exec(s);if(!m)throw Error("Expressão inválida.");out.push(m[1]);pos=re.lastIndex;}return out;}
function calculate(source){const t=tokenize(source);let i=0;const peek=()=>t[i],take=()=>t[i++];function primary(){let x=take();if(x==="+"||x==="-"){const v=primary();return x==="-"?-v:v;}if(x==="("){const v=expr(0);if(take()!==")")throw Error("Falta fechar parênteses.");return v;}if(x==="pi")return Math.PI;if(["sqrt","sin","cos","tan","log","abs"].includes(x)){if(take()!=="(")throw Error("Falta abrir parênteses.");const v=expr(0);if(take()!==")")throw Error("Falta fechar parênteses.");return ({sqrt:Math.sqrt,sin:Math.sin,cos:Math.cos,tan:Math.tan,log:Math.log10,abs:Math.abs})[x](v);}if(x&&/^(?:\d+\.?\d*|\.\d+)$/.test(x))return Number(x);throw Error("Expressão incompleta.");}
const prec={"+":1,"-":1,"*":2,"/":2,"^":3};function expr(min){let left=primary();while(prec[peek()]>=min){const op=take(),p=prec[op],right=expr(p+(op==="^"?0:1));left=op==="+"?left+right:op==="-"?left-right:op==="*"?left*right:op==="/"?left/right:Math.pow(left,right);}return left;}
const value=expr(0);if(i<t.length||!Number.isFinite(value))throw Error("Resultado inválido.");return value;}
function updateCalc(){$("#calc-expression").textContent=state.calc||"Pronto para calcular";$("#calc-output").textContent=state.calc||"0";}
$("#calc-grid").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const v=b.dataset.value,a=b.dataset.action;if(a==="clear")state.calc="";else if(a==="delete")state.calc=state.calc.slice(0,-1);else if(a==="equals"){try{const result=calculate(state.calc);state.calc=String(Number(result.toPrecision(12)));$("#calc-expression").textContent="Resultado";}catch(err){$("#calc-output").textContent=err.message;return;}}else if(v)state.calc+=v;updateCalc();});

// Conversor de moedas
const currencies=["MZN","USD","EUR","ZAR","BRL","GBP","CNY","INR","JPY","CAD","AUD","CHF","AOA","BWP","KES","TZS","NGN","GHS","UGX","NAD","ZMW","XOF","XAF","AED","SAR","TRY","EGP","MAD","RUB","SGD","NZD"];
function fillCurrencies(){for(const id of ["from-currency","to-currency"]){$( "#"+id).innerHTML=currencies.map(c=>`<option value="${c}">${c}</option>`).join("");}$("#from-currency").value="USD";$("#to-currency").value="MZN";}
fillCurrencies();$("#swap-currency").onclick=()=>{const a=$("#from-currency").value;$("#from-currency").value=$("#to-currency").value;$("#to-currency").value=a;};
async function convert(){const amount=Number($("#amount").value),from=$("#from-currency").value,to=$("#to-currency").value,box=$("#conversion-result");if(!Number.isFinite(amount)||amount<0){box.querySelector("strong").textContent="Valor inválido";return;}box.querySelector("strong").textContent="A atualizar…";try{let data;if(from===to)data={rates:{[to]:1},date:"Mesma moeda"};else{const r=await fetch("/api/rates/"+encodeURIComponent(from));data=await r.json();if(!r.ok)throw Error(data.error||"Taxas indisponíveis.");}const rate=data.rates[to];if(!rate)throw Error("Moeda não suportada pela fonte de câmbio.");const result=amount*rate;box.querySelector("strong").textContent=`${result.toLocaleString("pt-PT",{maximumFractionDigits:4})} ${to}`;box.querySelector("span").textContent=`${amount.toLocaleString("pt-PT")} ${from} = ${result.toLocaleString("pt-PT",{maximumFractionDigits:4})} ${to} (taxa indicativa)`;$("#rate-date").textContent=data.date?`Última atualização informada: ${data.date}`:"";}catch(e){box.querySelector("strong").textContent="Indisponível";box.querySelector("span").textContent=e.message+" Liga-te à internet e tenta novamente.";}}
$("#convert-btn").onclick=convert;

// PWA: guardar shell para abrir a interface offline.
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",()=>navigator.serviceWorker.register("/service-worker.js").catch(()=>{}));}
