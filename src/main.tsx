import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { installGlobalErrorHandlers, logDebugEvent } from './lib/debugLog.ts'

installGlobalErrorHandlers()
const hasSpeechRecognition =
  'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
logDebugEvent(
  'boot',
  `secureContext=${window.isSecureContext}, speechSynthesis=${'speechSynthesis' in window}, speechRecognition=${hasSpeechRecognition}`,
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
