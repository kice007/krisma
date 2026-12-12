import { StrictMode, Suspense, lazy, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { LanguageProvider } from './i18n'
import { Loading } from './waitlist/Layout'
import Seo from './seo/Seo'

// Parcours waitlist et espace membre chargés à la demande : la page d'accueil reste légère.
const Home = lazy(() => import('./waitlist/Home'))
const SignUp = lazy(() => import('./waitlist/SignUp'))
const Questionnaire = lazy(() => import('./waitlist/Questionnaire'))
const Verify = lazy(() => import('./waitlist/Verify'))
const Welcome = lazy(() => import('./waitlist/Welcome'))
const Login = lazy(() => import('./waitlist/Login'))
const Forgot = lazy(() => import('./waitlist/Forgot'))
const Password = lazy(() => import('./waitlist/Password'))
const Resume = lazy(() => import('./waitlist/Resume'))
const Shell = lazy(() => import('./member/Shell'))
const Dashboard = lazy(() => import('./member/Dashboard'))
const Points = lazy(() => import('./member/Points'))
const Profile = lazy(() => import('./member/Profile'))
const Leaderboard = lazy(() => import('./member/Leaderboard'))
const Rules = lazy(() => import('./member/Rules'))
const MapPage = lazy(() => import('./member/map/MapPage'))
const RequireMember = lazy(() => import('./member/Shell').then((m) => ({ default: m.RequireMember })))
const AdminLogin = lazy(() => import('./admin/Login'))
const AdminShell = lazy(() => import('./admin/Shell'))
const AdminOverview = lazy(() => import('./admin/Overview'))
const AdminMembers = lazy(() => import('./admin/Members'))
const AdminMember = lazy(() => import('./admin/Members').then((m) => ({ default: m.MemberDetail })))
const AdminShops = lazy(() => import('./admin/Shops'))
const AdminPoints = lazy(() => import('./admin/Points'))
const AdminStats = lazy(() => import('./admin/Stats'))
const AdminTeam = lazy(() => import('./admin/Team'))
const AdminMessages = lazy(() => import('./admin/Messages'))
const AdminCampaign = lazy(() => import('./admin/Campaign'))
const ChatWidget = lazy(() => import('./chat/ChatWidget'))
const Legal = lazy(() => import('./legal/Legal'))
const About = lazy(() => import('./about/About'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0)
  }, [pathname])
  return null
}

const member = (el) => <RequireMember>{el}</RequireMember>

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Seo />
        <Suspense fallback={null}>
          <ChatWidget />
        </Suspense>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/a-propos" element={<About />} />
            <Route path="/waitlist" element={<Home />} />
            <Route path="/waitlist/inscription" element={<SignUp />} />
            <Route path="/waitlist/questionnaire/:step" element={<Questionnaire />} />
            <Route path="/waitlist/verification" element={<Verify />} />
            <Route path="/waitlist/bienvenue" element={<Welcome />} />
            <Route path="/waitlist/reprise" element={<Resume />} />
            <Route path="/connexion" element={<Login />} />
            <Route path="/connexion/mot-de-passe-oublie" element={<Forgot />} />
            <Route path="/waitlist/mot-de-passe" element={<Password />} />
            <Route element={<Shell />}>
              <Route path="/espace" element={member(<Dashboard />)} />
              <Route path="/espace/points" element={member(<Points />)} />
              <Route path="/espace/profil" element={member(<Profile />)} />
              <Route path="/classement" element={<Leaderboard />} />
              <Route path="/reglement" element={<Rules />} />
              <Route path="/carte" element={<MapPage />} />
              <Route path="/mentions-legales" element={<Legal page="mentions" />} />
              <Route path="/confidentialite" element={<Legal page="privacy" />} />
            </Route>
            <Route path="/admin/connexion" element={<AdminLogin />} />
            <Route path="/admin" element={<AdminShell />}>
              <Route index element={<AdminOverview />} />
              <Route path="membres" element={<AdminMembers />} />
              <Route path="membres/:id" element={<AdminMember />} />
              <Route path="commerces" element={<AdminShops />} />
              <Route path="points" element={<AdminPoints />} />
              <Route path="statistiques" element={<AdminStats />} />
              <Route path="equipe" element={<AdminTeam />} />
              <Route path="messages" element={<AdminMessages />} />
              <Route path="campagne" element={<AdminCampaign />} />
            </Route>
            <Route path="/conditions" element={<Navigate to="/reglement" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </LanguageProvider>
  </StrictMode>,
)
