const { Chunk, Page } = require('../models');
const { embed, cosine, expandTerms } = require('./ai');
const stop = new Set(['the','and','for','that','with','from','this','what','about','how','are','was','were','you','your','have','has','into','when','where','why','can','find']);
function snippetFor(text, terms) {
  const lower = text.toLowerCase(); let index = -1;
  for (const term of terms) { const found = lower.indexOf(term); if (found >= 0 && (index < 0 || found < index)) index = found; }
  const start = Math.max(0, (index < 0 ? 0 : index) - 70); const excerpt = text.slice(start, start + 220);
  const regex = new RegExp(`(${terms.filter(Boolean).join('|') || '(?!)'})`, 'ig');
  return excerpt.split(regex).filter(Boolean).map(part => ({ text: part, match: terms.some(t => t.toLowerCase() === part.toLowerCase()) }));
}
async function searchPages(workspaceId, query, limit=10) {
  const terms = expandTerms(query).filter(t => !stop.has(t));
  const queryVector = await embed(query);
  const chunks = await Chunk.find({ workspaceId }).lean();
  const scores = new Map(); const bestChunks = new Map();
  chunks.forEach(chunk => {
    const vector = cosine(queryVector, chunk.embedding);
    const text = chunk.text.toLowerCase();
    const matches = terms.reduce((n,t)=>n+(text.includes(t)?1:0),0);
    const lexical = matches / Math.max(1, Math.sqrt(terms.length));
    // Reciprocal-rank-inspired blend of local semantic and lexical relevance.
    const score = vector * 0.65 + lexical * 0.35;
    const previous = scores.get(String(chunk.pageId)) || 0;
    if (score > previous) { scores.set(String(chunk.pageId), score); bestChunks.set(String(chunk.pageId), chunk); }
  });
  const ids = [...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a)).slice(0, Math.max(limit*3, 30));
  if (!ids.length) return [];
  const pages = await Page.find({ _id: { $in: ids }, workspaceId }).select('title url savedAt tags').lean();
  const pageMap = new Map(pages.map(p=>[String(p._id),p]));
  return ids.filter(id=>pageMap.has(id)).slice(0,limit).map(id=>{const page=pageMap.get(id),chunk=bestChunks.get(id);return {pageId:id,title:page.title,url:page.url,savedAt:page.savedAt,score:Number(scores.get(id).toFixed(4)),snippet:snippetFor(chunk.text,terms),tags:page.tags};});
}
module.exports = { searchPages, snippetFor };
