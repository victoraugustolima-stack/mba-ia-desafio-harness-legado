export const aiConfig = {
  useOpenAI: process.env.AI_MODE === 'openai',
  openaiApiKey: process.env.OPENAI_API_KEY,
}
