import { useState } from "react";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../utils/firebase";
import { api } from "../utils/axios";
import { FcGoogle } from "react-icons/fc";
import { Loader2 } from "lucide-react";
import { useDispatch } from "react-redux";
import { setUserData } from "../redux/userSlice";
import Logo from "../components/Logo.jsx";

export default function Login() {
  const dispatch = useDispatch();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function handleLogin(token) {
    try {
      const response = await api.post("/auth/login", {
        token,
      });

      dispatch(setUserData(response.data.user));
    } catch (error) {
      console.error("[Handle-Login-Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
      throw error;
    }
  }

  async function googleLogin() {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setErrorMsg("");

    try {
      const loginData = await signInWithPopup(auth, googleProvider);
      const token = await loginData.user.getIdToken();
      await handleLogin(token);
    } catch (error) {
      if (error.code === "auth/popup-closed-by-user") return;

      console.error("[Google-Login-Error]", {
        status: error.response?.status,
        message: error.message,
        data: error.response?.data,
      });
      setErrorMsg(
        error?.response?.data?.message ||
          "Login failed. Please check your network and try again.",
      );
    } finally {
      setIsLoggingIn(false);
    }
  }

  return (
    <div className="h-dvh flex items-center justify-center p-6 bg-sidebar">
      <div className="w-full max-w-[340px] flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="flex items-center gap-2.5 text-[28px] leading-tight font-semibold tracking-tight">
            <Logo size={34} />
            Choreograph AI
          </h1>

          <p className="text-[15px] text-ink-soft">
            Sign in to pick up where you left off.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="px-3 py-2 rounded-2xl border border-danger/30 bg-danger/10 text-danger text-[13px]"
          >
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={isLoggingIn}
          onClick={googleLogin}
          className="w-full h-11 flex items-center justify-center gap-2.5 rounded-full text-sm font-semibold bg-raised hover:bg-fill transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoggingIn ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <FcGoogle size={16} />
          )}
          <span>{isLoggingIn ? "Signing in..." : "Continue with Google"}</span>
        </button>
      </div>
    </div>
  );
}
