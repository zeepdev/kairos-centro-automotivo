import React, { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Hero from './components/Hero'
import AboutUs from './components/AboutUs'
import Services from './components/Services'
import Gallery from './components/Gallery'
import BudgetForm from './components/BudgetForm'
import AvisosCarousel from './components/AvisosCarousel'
import Stats from './components/Stats'
import { OrcamentoBand, WhatsAppBand } from './components/CtaBands'

import Navbar from './components/Navbar'
import Testimonials from './components/Testimonials'
import Footer from './components/Footer'
import RouteMeta from './components/RouteMeta'
import { SERVICOS, servicoPath } from './config/servicos'
// sem lazy: o HTML estático do #root não pisca vazio enquanto o chunk carrega
import ServicoPage from './components/ServicoPage'

// Tudo que não é a home carrega sob demanda (o @react-pdf/renderer, usado só no Admin, sai do bundle público).
const AdminDashboard = lazy(() => import('./components/Admin/AdminDashboard'))
const Login = lazy(() => import('./components/Auth/Login'))
const Cadastro = lazy(() => import('./components/Auth/Cadastro'))
const ForgotPassword = lazy(() => import('./components/Auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./components/Auth/ResetPassword'))
const CompleteRegistration = lazy(() => import('./components/Auth/CompleteRegistration'))
const ClientDashboard = lazy(() => import('./components/ClientDashboard'))
const TvDashboard = lazy(() => import('./components/TvDashboard'))
const CafeComGraxa = lazy(() => import('./components/CafeComGraxa'))
const Revisoes = lazy(() => import('./components/Revisoes'))
const RevisaoDetalhes = lazy(() => import('./components/RevisaoDetalhes'))

const ADMIN_PATHS = ['/admin', '/fluxo-de-caixa', '/fluxo_caixa', '/caixa', '/extrato', '/lancamentos']

// O projeto não tem componente de loading compartilhado: fallback mínimo com o fundo escuro do site.
const RouteFallback = () => (
  <div style={{ minHeight: '100vh', background: 'var(--bg-primary, #0c0c0c)' }} aria-busy="true" />
)

function App() {
  const { pathname } = useLocation()
  const isAdmin = ADMIN_PATHS.includes(pathname.replace(/\/+$/, '') || '/')
  return (
    <>
      <RouteMeta />
      {!isAdmin && <Navbar />}
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={
          <>
            <div id="inicio"><Hero /></div>
            <AvisosCarousel />
            <div id="servicos"><Services /></div>
            <OrcamentoBand />
            <Stats />
            <div id="contato"><AboutUs /></div>
            <div id="galeria"><Gallery /></div>
            <Testimonials />
            <div id="orcamento"><BudgetForm /></div>
            <WhatsAppBand />
            <Footer theme="dark" />
          </>
        } />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/fluxo-de-caixa" element={<AdminDashboard initialTab="fluxo_caixa" />} />
      <Route path="/fluxo_caixa" element={<AdminDashboard initialTab="fluxo_caixa" />} />
      <Route path="/caixa" element={<AdminDashboard initialTab="fluxo_caixa" />} />
      <Route path="/extrato" element={<AdminDashboard initialTab="fluxo_caixa" initialSubTab="extrato" />} />
      <Route path="/lancamentos" element={<AdminDashboard initialTab="fluxo_caixa" initialSubTab="extrato" />} />
      <Route path="/tv" element={<TvDashboard />} />
      <Route path="/login" element={<><Login /><Footer theme="dark" /></>} />
      <Route path="/cadastro" element={<><Cadastro /><Footer theme="dark" /></>} />
      <Route path="/esqueci-senha" element={<><ForgotPassword /><Footer theme="dark" /></>} />
      <Route path="/reset-password" element={<><ResetPassword /><Footer theme="dark" /></>} />
      <Route path="/completar-cadastro" element={<><CompleteRegistration /><Footer theme="dark" /></>} />
      <Route path="/cliente" element={<ClientDashboard />} />
      <Route path="/cafe-com-graxa" element={<CafeComGraxa />} />
      {SERVICOS.map((s) => (
        <Route key={s.slug} path={servicoPath(s.slug)} element={<ServicoPage slug={s.slug} />} />
      ))}
      <Route path="/revisoes" element={<Revisoes />} />
      <Route path="/revisoes/:id" element={<RevisaoDetalhes />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
      </Suspense>
    </>
  )
}

export default App
