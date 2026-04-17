import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
// import TSPSolver from './TspSolver.jsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />

    {/* <TSPSolver /> */}
  </StrictMode>,
)
