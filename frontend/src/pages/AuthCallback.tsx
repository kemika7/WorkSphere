import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button } from "../components/ui/Button";
import { useAuthStore } from "../store/auth";

export default function AuthCallback() {
  const [params] = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);
  const navigate = useNavigate();
  const [status, setStatus] = useState<"working" | "error">("working");
  const [message, setMessage] = useState("Finishing sign-in…");

  useEffect(() => {
    const error = params.get("error");
    const token = params.get("token");
    const refresh = params.get("refresh");

    if (error) {
      setStatus("error");
      setMessage(`Sign-in failed: ${params.get("detail") ?? error}`);
      return;
    }

    if (!token) {
      setStatus("error");
      setMessage("Missing token in callback");
      return;
    }

    setSession(token, refresh ?? undefined).then((user) => {
      if (user) {
        navigate("/dashboard", { replace: true });
      } else {
        setStatus("error");
        setMessage("Could not load your account.");
      }
    });
  }, [params, setSession, navigate]);

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="glass max-w-sm p-8 text-center">
        {status === "working" ? (
          <>
            <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-4 text-sm text-text-muted">{message}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-danger">{message}</p>
            <Button className="mt-4" onClick={() => navigate("/login")}>
              Back to sign in
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
