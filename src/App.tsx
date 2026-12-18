import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { I18nProvider, useI18n } from './i18n'
import { ThemeProvider } from './context/theme'
import { AuthProvider, profileComplete, useAuth } from './context/auth'
import { Layout, Page, Spinner } from './components/Layout'
import { HomePage } from './pages/Home'
import { AuthPage } from './pages/Auth'
import { ProfilePage } from './pages/Profile'
import { EvaluatePage } from './pages/Evaluate'
import { ResultPage } from './pages/Result'
import { MyEvaluationsPage } from './pages/MyEvaluations'
import { JudgePage } from './pages/Judge'
import { AdminPage } from './pages/Admin'
import { LibraryPage } from './pages/Library'
import { RequestsPage } from './pages/Requests'
import { ForumPage } from './pages/Forum'
import { TopicPage } from './pages/Topic'
import { PrivacyPage } from './pages/Privacy'

/** Requires a signed-in user with a complete team profile. */
function RequireProfile({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  if (loading) return <Page><Spinner label={t.common.loading} /></Page>
  if (!profile) return <Navigate to="/auth" replace state={{ from: location.pathname }} />
  if (!profileComplete(profile)) return <Navigate to="/profile" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function RequireUser({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth()
  const { t } = useI18n()
  if (loading) return <Page><Spinner label={t.common.loading} /></Page>
  if (!profile) return <Navigate to="/auth" replace />
  return <>{children}</>
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/judge" element={<JudgePage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/profile" element={<RequireUser><ProfilePage /></RequireUser>} />
                <Route path="/evaluate" element={<RequireProfile><EvaluatePage /></RequireProfile>} />
                <Route path="/result/:id" element={<RequireUser><ResultPage /></RequireUser>} />
                <Route path="/my" element={<RequireUser><MyEvaluationsPage /></RequireUser>} />
                <Route path="/admin" element={<RequireUser><AdminPage /></RequireUser>} />
                <Route path="/library" element={<RequireProfile><LibraryPage /></RequireProfile>} />
                <Route path="/requests" element={<RequireProfile><RequestsPage /></RequireProfile>} />
                <Route path="/forum" element={<RequireProfile><ForumPage /></RequireProfile>} />
                <Route path="/forum/:id" element={<RequireProfile><TopicPage /></RequireProfile>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}
