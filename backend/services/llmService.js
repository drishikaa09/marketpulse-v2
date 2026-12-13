const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 15000;
const RETRY_DELAY_MS = 250;

const sleep = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

const getGoogleErrorMessage = async (response) => {
  try {
    const payload = await response.json();
    return payload?.error?.message || `HTTP ${response.status} ${response.statusText}`;
  } catch {
    return `HTTP ${response.status} ${response.statusText}`;
  }
};

const getModelText = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  try {
    let response;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }
      );
      if (response.ok || ![429, 503].includes(response.status) || attempt === 1) break;
      await getGoogleErrorMessage(response);
      await sleep(RETRY_DELAY_MS);
    }
    if (!response.ok) {
      const message = await getGoogleErrorMessage(response);
      const error = new Error(message.replaceAll(apiKey, '[REDACTED]'));
      error.status = response.status;
      throw error;
    }
    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
    return text || null;
  } catch (error) {
    const status = Number.isInteger(error.status) ? error.status : 'unknown';
    const message = String(error.message || 'Unknown Gemini error').replaceAll(apiKey, '[REDACTED]');
    console.error(`Gemini request failed (HTTP ${status}): ${message}`);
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

module.exports = { DEFAULT_MODEL, TIMEOUT_MS, RETRY_DELAY_MS, getModelText, generate };
