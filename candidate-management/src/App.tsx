// src/App.tsx
import { Toaster } from 'react-hot-toast'
import { useAuth } from './hooks/useAuth'
import { AuthForm } from './components/AuthForm'
import { DashboardPage } from './pages/DashboardPage'
import './index.css'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)',
      }}>
        <div className="spinner spinner-lg" />
      </div>
    )
  }

  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--bg-2)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 14,
          },
          success: { iconTheme: { primary: '#22c55e', secondary: 'transparent' } },
          error: { iconTheme: { primary: '#ef4444', secondary: 'transparent' } },
        }}
      />
      {user ? <DashboardPage /> : <AuthForm />}
    </>
  )
}
