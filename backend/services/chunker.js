function chunkText(text, size = 800, overlap = 100) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [clean];
  const chunks = []; let current = '';
  for (const sentence of sentences) {
    const part = sentence.trim();
    if ((current + ' ' + part).trim().length <= size) current = (current + ' ' + part).trim();
    else {
      if (current) chunks.push(current);
      if (part.length > size) { for (let i = 0; i < part.length; i += size - overlap) chunks.push(part.slice(i, i + size)); current = ''; }
      else current = part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
module.exports = { chunkText };
