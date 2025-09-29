import dotenv from 'dotenv'
import { runGeminiSmokeTest } from './aiAnalysisService.js'

dotenv.config()

export async function diagnoseGemini() {
  try {
    const result = await runGeminiSmokeTest()
    console.log('✅ Gemini smoke test succeeded:', result)
    return { ok: true, result }
  } catch (err) {
    console.error('❌ Gemini smoke test failed:', err?.message || err)
    return { ok: false, error: err?.message || String(err) }
  }
}

const invokedFile = process.argv[1] || ''
if (invokedFile.endsWith('aiAnalysisDiagnostics.js') || invokedFile.endsWith('aiAnalysisDiagnostics')) {
  diagnoseGemini().finally(() => {
    if (!process.env.KEEP_ALIVE) {
      process.exit(0)
    }
  })
}
