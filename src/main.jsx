import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/tokens.css'
import './index.css'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import DialogHost from './components/DialogHost.jsx'

// Loaded from inside the ErrorBoundary, so a failure while the app starts (e.g.
// missing Firebase settings) shows the crash screen too. Both files load Firebase,
// so neither can be a regular import up top.
// eslint-disable-next-line react-refresh/only-export-components -- entry file, exports nothing
const App = lazy(async () => {
  const [app, { captureInviteFromUrl }] = await Promise.all([
    import('./App.jsx'),
    import('./utils/invites'),
  ])
  // Remember an ?invite=CODE link before anything renders (the verify step reads it).
  captureInviteFromUrl()
  return app
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}>
        <App />
      </Suspense>
      <DialogHost />
    </ErrorBoundary>
  </StrictMode>,
)
