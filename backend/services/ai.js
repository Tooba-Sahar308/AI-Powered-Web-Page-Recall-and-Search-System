let extractorPromise;
const synonymGroups = [
  ['stress','anxiety','pressure','tension','worry'], ['calm','relax','peaceful','soothe','tranquil'],
  ['breathing','breath','respiration','inhale','exhale'], ['sleep','rest','insomnia'],
  ['exercise','workout','fitness','movement'], ['money','finance','budget','saving'],
  ['study','learning','education','student'], ['food','nutrition','diet','meal'],
  ['travel','trip','journey','vacation'], ['work','career','job','productivity']
];
function expandTerms(text) {
  const words = new Set(String(text).toLowerCase().match(/[a-z0-9]+/g) || []);
  for (const group of synonymGroups) if (group.some(word => words.has(word))) group.forEach(word => words.add(word));
  return [...words];
}
async function embed(text) {
  if (process.env.AI_PROVIDER === 'local') {
    try {
      extractorPromise ||= import('@xenova/transformers').then(async ({ pipeline }) => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { quantized: true }));
      const extractor = await extractorPromise;
      const result = await extractor(text.slice(0, 5000), { pooling: 'mean', normalize: true });
      return Array.from(result.data);
    } catch (error) {
      if (!process.env.EMBEDDING_WARNING_SHOWN) { console.warn(`Local model unavailable; using built-in semantic fallback (${error.message}).`); process.env.EMBEDDING_WARNING_SHOWN = '1'; }
    }
  }
  // Deterministic feature hashing keeps offline development usable without a downloaded model.
  const vector = Array(96).fill(0);
  for (const term of expandTerms(text)) { let hash = 2166136261; for (const char of term) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619); vector[(hash >>> 0) % vector.length] += 1; }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map(value => value / norm);
}
function cosine(a = [], b = []) { if (!a.length || !b.length) return 0; let dot = 0, aa = 0, bb = 0; for (let i=0;i<Math.min(a.length,b.length);i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];} return aa&&bb ? dot/(Math.sqrt(aa)*Math.sqrt(bb)) : 0; }
async function answerWithSources(question, contexts) {
  if (process.env.AI_PROVIDER === 'gemini' && process.env.AI_API_KEY) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.AI_API_KEY)}`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({contents:[{parts:[{text:`Answer only from the saved-page excerpts below. If the excerpts do not answer the question, say so. Keep the answer concise and do not invent facts.\n\nQuestion: ${question}\n\nSources:\n${contexts.map((c,i)=>`[${i+1}] ${c.title}: ${c.text}`).join('\n\n')}`}]}]}) });
      if (response.ok) { const data=await response.json(); const answer=data.candidates?.[0]?.content?.parts?.map(p=>p.text).join(' '); if(answer) return answer; }
    } catch (error) { console.warn('Gemini request failed; using extractive answer.', error.message); }
  }
  const best = contexts.slice(0, 3).map(c => c.text).join(' ');
  return best ? `Here are the most relevant excerpts from your saved pages: ${best.slice(0, 900)}${best.length > 900 ? '…' : ''}` : 'I could not find saved pages that answer this question.';
}
module.exports = { embed, cosine, expandTerms, answerWithSources };
