import { useState } from "react";
import api from "../api.js";
import "./Auth.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setMsg("");
    try {
      const res = await api.post("/auth/forgot-password", { email });
      // In dev the token is returned; in prod you'd email it.
      setMsg(res.data.message + (res.data.token ? ` — token: ${res.data.token}` : ""));
    } catch (err) {
      setMsg(err.response?.data?.error || "Failed to request password reset");
    }
  };

  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__card">
          <h1>Forgot password</h1>
          <p>Enter your account email and we'll send a reset token (dev mode returns token).</p>
          {msg && <div className="auth__error">{msg}</div>}
          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <button className="btn-primary" type="submit">Request reset</button>
          </form>
        </div>
      </div>
    </div>
  );
}
