import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { captureInviteFromUrl } from './utils/invites'

// Remember an ?invite=CODE link before anything renders (the verify step reads it).
captureInviteFromUrl()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
