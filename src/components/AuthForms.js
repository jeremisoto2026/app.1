import React, { useState } from 'react';
import BrandMark from "./BrandMark";
import { useAuth } from '../contexts/AuthContext';
import { FaGoogle } from "react-icons/fa";
import { XMarkIcon, EyeIcon, EyeSlashIcon, ShieldCheckIcon, ExclamationTriangleIcon, CheckCircleIcon, ArrowRightIcon } from "./ui/icons";

const getAuthErrorMessage = (error) => {
  const messages = {
    "auth/email-already-in-use": "Ese correo ya tiene una cuenta. Inicia sesión.",
    "auth/invalid-email": "Introduce un correo electrónico válido.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/invalid-credential": "El correo o la contraseña no son correctos.",
    "auth/user-not-found": "No hay una cuenta con ese correo.",
    "auth/wrong-password": "El correo o la contraseña no son correctos.",
    "auth/too-many-requests": "Se han realizado demasiados intentos. Espera un momento y vuelve a intentarlo.",
    "auth/network-request-failed": "No se pudo conectar. Comprueba tu conexión a internet.",
    "auth/popup-closed-by-user": "Cerraste la ventana de Google antes de completar el acceso.",
    "auth/cancelled-popup-request": "La solicitud de acceso con Google se canceló.",
    "auth/account-exists-with-different-credential": "Este correo ya está asociado a otro método de acceso.",
    "auth/operation-not-allowed": "Este método de acceso no está habilitado en Firebase Authentication. Activa Correo/contraseña o Google en la configuración del proyecto.",
    "auth/admin-restricted-operation": "El registro público de nuevas cuentas está deshabilitado en Firebase Authentication. Actívalo para permitir que otras personas se registren.",
    "auth/invalid-api-key": "La configuración de Firebase no es válida. Contacta con soporte.",
    "auth/unauthorized-domain": "Este dominio no está autorizado para iniciar sesión. Añade el dominio de la aplicación en Firebase Authentication → Configuración → Dominios autorizados.",
  };
  return messages[error?.code] || "No se pudo completar el acceso. Revisa los datos e inténtalo de nuevo.";
};

const AuthForms = ({ mode, onClose, onSwitchMode }) => {
  const { signUp, signIn, signInWithGoogle, resetPassword } = useAuth();
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const email = formData.email.trim();
      if (mode === 'forgot') {
        await resetPassword(email);
        setSuccess('Si existe una cuenta asociada a ese correo, recibirás un mensaje con los pasos para restablecer tu contraseña. Revisa también la carpeta de spam.');
        return;
      }
      if (mode === 'register') {
        const firstName = formData.firstName.trim();
        const lastName = formData.lastName.trim();
        if (!firstName || !lastName) {
          setError("Introduce tu nombre y tus apellidos.");
          return;
        }
        await signUp(email, formData.password, firstName, lastName);
      } else {
        await signIn(email, formData.password);
      }
      onClose();
    } catch (error) {
      setError(getAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);

    try {
      await signInWithGoogle();
      onClose();
    } catch (error) {
      setError(getAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const handleSwitchMode = () => {
    setError('');
    // Cambiar al modo opuesto
    onSwitchMode(mode === 'register' ? 'login' : 'register');
  };

  const title = mode === 'register' ? 'Crear cuenta' : mode === 'forgot' ? 'Restablecer contraseña' : 'Iniciar sesión';
  const subtitle = mode === 'register'
    ? 'Crea una cuenta para registrar y consultar tus operaciones.'
    : mode === 'forgot' ? 'Te enviaremos instrucciones para recuperar el acceso a tu cuenta.' : 'Inicia sesión para acceder a tu historial y tus resultados.';

  return (
    <div className="jjx-auth-overlay">
      <div className="jjx-auth-modal" role="dialog" aria-modal="true" aria-labelledby="jjx-auth-title">
        <header className="jjx-auth-head">
          <span className="jjx-auth-mark" aria-hidden="true"><BrandMark /></span>
          <button type="button" onClick={onClose} aria-label="Cerrar formulario" className="jjx-icon-button">
            <XMarkIcon aria-hidden="true" />
          </button>
        </header>

        <div className="jjx-auth-intro">
          <h3 id="jjx-auth-title">{title}</h3>
          <p>{subtitle}</p>
        </div>

        {success && (
          <div role="status" className="jjx-notice jjx-notice-gain">
            <CheckCircleIcon aria-hidden="true" /><span>{success}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="jjx-notice jjx-notice-loss">
            <ExclamationTriangleIcon aria-hidden="true" /><span>{error}</span>
          </div>
        )}

        {mode !== 'forgot' && (
          <>
            <button type="button" onClick={handleGoogleLogin} disabled={loading} className="jjx-btn jjx-btn-secondary jjx-auth-google">
              <FaGoogle aria-hidden="true" />
              <span>Continuar con Google</span>
            </button>
            <div className="jjx-auth-divider"><span>o con tu correo</span></div>
          </>
        )}

        <form onSubmit={handleSubmit} className="jjx-auth-form">
          {mode === 'register' && (
            <div className="jjx-auth-row">
              <label className="jjx-field">
                <span className="jjx-field-name">Nombre</span>
                <input
                  type="text"
                  aria-label="Nombre"
                  name="firstName"
                  autoComplete="given-name"
                  value={formData.firstName}
                  onChange={handleChange}
                  required
                  className="jjx-input"
                />
              </label>
              <label className="jjx-field">
                <span className="jjx-field-name">Apellidos</span>
                <input
                  type="text"
                  aria-label="Apellidos"
                  name="lastName"
                  autoComplete="family-name"
                  value={formData.lastName}
                  onChange={handleChange}
                  required
                  className="jjx-input"
                />
              </label>
            </div>
          )}

          <label className="jjx-field">
            <span className="jjx-field-name">Correo electrónico</span>
            <input
              type="email"
              aria-label="Correo electrónico"
              name="email"
              autoComplete="email"
              placeholder="nombre@correo.com"
              value={formData.email}
              onChange={handleChange}
              required
              className="jjx-input"
            />
          </label>

          {mode !== 'forgot' && (
            <div className="jjx-field">
              <span className="jjx-field-name jjx-field-name-row">
                <label htmlFor="jjx-auth-password">Contraseña</label>
                {mode === 'login' && (
                  <button type="button" onClick={() => { setError(''); setSuccess(''); onSwitchMode('forgot'); }} className="jjx-link">¿Olvidaste tu contraseña?</button>
                )}
              </span>
              <span className="jjx-input-wrap">
                <input
                  id="jjx-auth-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  aria-label="Contraseña"
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  value={formData.password}
                  onChange={handleChange}
                  required
                  className="jjx-input jjx-input-with-action"
                />
                <button
                  type="button"
                  onClick={togglePasswordVisibility}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showPassword}
                  className="jjx-input-action"
                >
                  {showPassword ? <EyeSlashIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                </button>
              </span>
            </div>
          )}

          <button type="submit" disabled={loading} className="jjx-btn jjx-btn-primary jjx-btn-block jjx-btn-lg">
            {loading ? (
              <span className="jjx-spinner" aria-label="Procesando" />
            ) : (
              <>
                {mode === 'register' ? 'Crear cuenta' : mode === 'forgot' ? 'Enviar instrucciones' : 'Iniciar sesión'}
                <ArrowRightIcon aria-hidden="true" />
              </>
            )}
          </button>
          {mode !== 'forgot' && (
            <p className="jjx-auth-legal">
              {mode === 'register' ? 'Al crear tu cuenta aceptas los' : 'Si entras con Google por primera vez, se crea tu cuenta y aceptas los'}{' '}
              <a href={`${process.env.PUBLIC_URL}/terminos.html`} target="_blank" rel="noopener noreferrer">Términos de uso</a>
              {' '}y la{' '}
              <a href={`${process.env.PUBLIC_URL}/privacidad.html`} target="_blank" rel="noopener noreferrer">Política de privacidad</a>.
            </p>
          )}
        </form>

        <p className="jjx-auth-switch">
          {mode === 'forgot' ? '¿Recordaste tu contraseña? ' : mode === 'register'
            ? '¿Ya tienes una cuenta? '
            : '¿Todavía no tienes una cuenta? '}
          <button
            type="button"
            onClick={() => { setError(''); setSuccess(''); mode === 'forgot' ? onSwitchMode('login') : handleSwitchMode(); }}
            className="jjx-link"
          >
            {mode === 'forgot' ? 'Volver al inicio de sesión' : mode === 'register' ? 'Acceder' : 'Crear cuenta'}
          </button>
        </p>

        <footer className="jjx-auth-foot">
          <ShieldCheckIcon aria-hidden="true" />
          <span>Las conexiones con Binance y Bybit se configuran después, en modo de solo lectura.</span>
        </footer>
      </div>
    </div>
  );
};

export default AuthForms;