// src/components/AuthForm.tsx
import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { Mail, Lock, UserPlus, LogIn, Briefcase } from 'lucide-react'

export function AuthForm() {
    const { signIn, signUp } = useAuth()
    const [mode, setMode] = useState<'login' | 'register'>('login')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        setSuccess('')
        setLoading(true)

        try {
            if (mode === 'login') {
                const { error } = await signIn(email, password)
                if (error) throw error
            } else {
                const { error } = await signUp(email, password)
                if (error) throw error
                setSuccess('Account created! Please check your email to confirm, then log in.')
                setMode('login')
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'An error occurred')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <div className="auth-logo">
                    <div className="flex items-center gap-2" style={{ justifyContent: 'center' }}>
                        <Briefcase size={24} />
                        HR Candidate Manager
                    </div>
                </div>

                <div className="auth-tabs">
                    <button
                        className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
                        onClick={() => { setMode('login'); setError(''); setSuccess('') }}
                        type="button"
                    >
                        Sign In
                    </button>
                    <button
                        className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
                        onClick={() => { setMode('register'); setError(''); setSuccess('') }}
                        type="button"
                    >
                        Sign Up
                    </button>
                </div>

                {error && <div className="auth-error" style={{ marginBottom: 16 }}>{error}</div>}
                {success && <div className="auth-success" style={{ marginBottom: 16 }}>{success}</div>}

                <form className="auth-form" onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Email</label>
                        <div style={{ position: 'relative' }}>
                            <Mail
                                size={16}
                                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }}
                            />
                            <input
                                className="form-input"
                                type="email"
                                placeholder="hr@company.com"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                required
                                style={{ paddingLeft: 36 }}
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Password</label>
                        <div style={{ position: 'relative' }}>
                            <Lock
                                size={16}
                                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }}
                            />
                            <input
                                className="form-input"
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                                minLength={6}
                                style={{ paddingLeft: 36 }}
                            />
                        </div>
                    </div>

                    <button
                        className="btn btn-primary btn-lg w-full"
                        type="submit"
                        disabled={loading}
                        style={{ justifyContent: 'center' }}
                    >
                        {loading ? (
                            <span className="spinner" />
                        ) : mode === 'login' ? (
                            <><LogIn size={16} /> Sign In</>
                        ) : (
                            <><UserPlus size={16} /> Create Account</>
                        )}
                    </button>
                </form>

                <p className="text-sm text-muted" style={{ textAlign: 'center', marginTop: 20 }}>
                    {mode === 'login'
                        ? "Don't have an account? "
                        : 'Already have an account? '}
                    <button
                        onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setSuccess('') }}
                        style={{ background: 'none', border: 'none', color: 'var(--primary-h)', cursor: 'pointer', fontSize: 13 }}
                    >
                        {mode === 'login' ? 'Sign up' : 'Sign in'}
                    </button>
                </p>
            </div>
        </div>
    )
}
