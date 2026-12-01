import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Link, useNavigate } from 'react-router-dom';
import { translateError } from '../../lib/errorTranslations';
import './auth-login.css';

const Login = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');

  // Se já existe sessão ativa, redireciona direto pra área do cliente
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate('/cliente');
    });
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('loading');
    setErrorMessage('');

    try {
      let loginEmail = email;
      const cpfLimpo = email.replace(/[^0-9]/g, '');
      if (cpfLimpo.length === 11 && !email.includes('@')) {
        loginEmail = `${cpfLimpo}@kairos.temp`;
      }

      let { error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: senha
      });

      // Suporte a usuários existentes cadastrados com @kadosh.temp
      if (error && cpfLimpo.length === 11 && !email.includes('@')) {
        const retry = await supabase.auth.signInWithPassword({
          email: `${cpfLimpo}@kadosh.temp`,
          password: senha
        });
        if (!retry.error) {
          error = null;
        }
      }

      if (error) throw new Error(error.message);

      setStatus('success');
      setTimeout(() => {
        navigate('/cliente');
      }, 1000);

    } catch (error) {
      console.error(error);
      setErrorMessage(translateError(error.message));
      setStatus('error');
    }
  };

  return (
    <div className="cli-login-page">
      <form onSubmit={handleSubmit} className="cli-login-card">
        <h2 className="cli-login-title">Login do Cliente</h2>
        <p className="cli-login-sub">Acesse sua área restrita Kairós.</p>

        <div className="cli-login-field">
          <label htmlFor="cli-login-email">E-mail ou CPF</label>
          <input
            id="cli-login-email"
            type="text"
            autoComplete="username"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="ex: joao@email.com ou 123.456.789-00"
          />
        </div>

        <div className="cli-login-field is-tight">
          <label htmlFor="cli-login-senha">Senha</label>
          <input
            id="cli-login-senha"
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={e => setSenha(e.target.value)}
          />
        </div>

        <div className="cli-login-forgot">
          <Link to="/esqueci-senha">Esqueci minha senha</Link>
        </div>

        {errorMessage && <p className="cli-login-error">⚠️ {errorMessage}</p>}

        <button type="submit" className="cli-login-btn" disabled={status === 'loading'}>
          {status === 'loading' ? 'Entrando...' : 'Entrar'}
        </button>

        <p className="cli-login-footer">
          Não tem conta? <Link to="/cadastro">Cadastre-se</Link>
        </p>
      </form>
    </div>
  );
};

export default Login;
