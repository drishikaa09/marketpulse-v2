const DEFAULT_MODEL = 'gemini-3.8-flash';
const TIMEOUT_MS = 15000;

const getModelText = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.LLM_MODEL || DEFAULT_MODEL;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }
    );
    if (!response.ok) return null;
    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
    return text || null;
  } catch {
    return null;
  }
};

const generate = async (prompt, fallback, parse = (text) => text) => {
  const text = await getModelText(prompt);
  if (text !== null) {
    try {
      return { value: parse(text), source: 'llm' };
    } catch {
      // Invalid model output falls back to deterministic application data.
    }
  }
  return { value: await fallback(), source: 'rule-based' };
};

module.exports = { DEFAULT_MODEL, TIMEOUT_MS, getModelText, generate };
