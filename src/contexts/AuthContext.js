// AuthContext mejorado basado en JJXCAPITAL-main
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  onAuthStateChanged,
  signOut as firebaseSignOut,
  updateProfile
} from "firebase/auth";
import { auth, db } from "../firebase";
import { clearAccountData } from "../services/accountData";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";

const AuthContext = createContext();

const splitDisplayName = (displayName) => {
  const parts = String(displayName || "").trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
};

// Crea el perfil de Firestore solo si falta. Nunca reinicia el plan, los
// contadores ni la fecha de alta de un perfil existente.
export const ensureUserProfile = async (firebaseUser, names = {}) => {
  const userRef = doc(db, "users", firebaseUser.uid);
  const existingProfile = await getDoc(userRef);
  if (existingProfile.exists()) return existingProfile;
  const fallbackNames = splitDisplayName(firebaseUser.displayName);
  await setDoc(userRef, {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    nombre: names.firstName ?? fallbackNames.firstName,
    apellido: names.lastName ?? fallbackNames.lastName,
    photoURL: firebaseUser.photoURL || "",
    plan: "free",
    exportsUsed: 0,
    ordersUsed: 0,
    movementsUsed: 0,
    createdAt: serverTimestamp(),
  });
  return null;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe utilizarse dentro de un AuthProvider.");
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  // Registro e inicio con Google crean el perfil ellos mismos; mientras tanto
  // la comprobación automática no debe competir con esa escritura.
  const profileWritesInProgress = useRef(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) clearAccountData();
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setLoading(false);
      if (firebaseUser && profileWritesInProgress.current === 0) {
        // Repara cuentas cuyo perfil no llegó a crearse (por ejemplo, si el
        // registro falló después de crear el usuario en Firebase Auth).
        ensureUserProfile(firebaseUser).catch((error) => {
          console.error("No se pudo comprobar el perfil del usuario:", error);
        });
      }
    });

    return unsubscribe;
  }, []);

  // 🔹 Registro con email y contraseña
  const signUp = async (email, password, firstName, lastName) => {
    profileWritesInProgress.current += 1;
    try {
      // 1️⃣ Crear usuario en Auth
      const result = await createUserWithEmailAndPassword(auth, email, password);

      // 2️⃣ Guardar el perfil en Firestore antes que nada más, para que la
      // cuenta nunca quede sin perfil si falla un paso posterior.
      await ensureUserProfile(result.user, { firstName, lastName });

      // 3️⃣ Actualizar nombre en el perfil de Auth (no crítico)
      await updateProfile(result.user, {
        displayName: `${firstName} ${lastName}`.trim()
      }).catch((error) => {
        console.error("No se pudo actualizar el nombre en Firebase Auth:", error);
      });

      // 4️⃣ Pedir la verificación del correo. Si falla, la aplicación muestra un
      // aviso desde el que se puede reenviar.
      await sendEmailVerification(result.user).catch((error) => {
        console.error("No se pudo enviar el correo de verificación:", error);
      });

      return result;
    } catch (error) {
      console.error("Error al crear la cuenta:", error);
      throw error;
    } finally {
      profileWritesInProgress.current -= 1;
    }
  };

  // 🔹 Inicio de sesión con email y contraseña
  const signIn = async (email, password) => {
    try {
      return await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      console.error("Error al iniciar sesión:", error);
      throw error;
    }
  };

  const resetPassword = async (email) => {
    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail) throw new Error("Introduce tu correo electrónico.");
    return sendPasswordResetEmail(auth, normalizedEmail);
  };

  const sendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error("Inicia sesión para verificar tu correo.");
    await sendEmailVerification(auth.currentUser);
  }, []);

  // Firebase no avisa cuando se abre el enlace: hay que recargar la cuenta y
  // renovar el token para que el servidor también vea el correo verificado.
  const refreshEmailVerification = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return false;
    await currentUser.reload();
    if (!currentUser.emailVerified) return false;
    await currentUser.getIdToken(true);
    setEmailVerified(true);
    return true;
  }, []);

  // 🔹 Inicio de sesión con Google
  const signInWithGoogle = async () => {
    profileWritesInProgress.current += 1;
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);

      // Crear el perfil solo si no existe. Nunca reiniciar el plan, el contador
      // de exportaciones ni la fecha de alta al iniciar sesión de nuevo.
      const userRef = doc(db, "users", result.user.uid);
      const existingProfile = await getDoc(userRef);

      if (existingProfile.exists()) {
        await setDoc(
          userRef,
          {
            uid: result.user.uid,
            email: result.user.email,
            photoURL: result.user.photoURL || existingProfile.data().photoURL || "",
          },
          { merge: true }
        );
      } else {
        await ensureUserProfile(result.user);
      }

      return result;
    } catch (error) {
      console.error("Error al iniciar sesión con Google:", error);
      throw error;
    } finally {
      profileWritesInProgress.current -= 1;
    }
  };

  // 🔹 Cerrar sesión
  const signOut = async () => {
    try {
      return await firebaseSignOut(auth);
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
      throw error;
    }
  };

  const value = {
    user,
    loading,
    signUp,
    signIn,
    resetPassword,
    emailVerified,
    sendVerificationEmail,
    refreshEmailVerification,
    signInWithGoogle,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

// ✅ Exportar también el contexto para evitar errores de importación
export { AuthContext };