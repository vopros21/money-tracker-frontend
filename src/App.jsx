import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import UpdateBalances from './pages/UpdateBalances'
import Income from './pages/Income'
import Accounts from './pages/Accounts'

// No login: the app runs on the home LAN only (served by the API on prazo-pi).
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="update" element={<UpdateBalances />} />
          <Route path="income" element={<Income />} />
          <Route path="accounts" element={<Accounts />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
