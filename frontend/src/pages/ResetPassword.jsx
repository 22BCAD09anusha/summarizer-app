import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import api from "../api.js";
import "./Auth.css";

export default function ResetPassword() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: newPassword });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || "That reset link didn't work. Request a new one.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__brand">
        <div className="auth__glow" />
        <div className="auth__brand-mark">Distill</div>
        <div className="auth__brand-quote">
          <h2>One link. One click. Back in.</h2>
          <p>
            Paste the reset code from your email and pick a new password —
            your summaries and history stay exactly where you left them.
          </p>
        </div>
        <div style={{ fontSize: 12, color: "#8a8f9e", zIndex: 1 }}>
          © {new Date().getFullYear()} Distill
        </div>
      </div>

      <div className="auth__panel">
        <motion.div
          className="auth__card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        >
          {done ? (
            <>
              <div className="auth__success-icon">✓</div>
              <h1 className="display">Password updated</h1>
              <p className="auth__subtitle">
                Your password has been changed. Sign in with your new one.
              </p>
              <Link to="/login" className="btn-primary" style={{ textDecoration: "none" }}>
                Back to sign in
              </Link>
            </>
          ) : (
            <>
              <h1 className="display">Set a new password</h1>
              <p className="auth__subtitle">
                Enter the code we sent you and choose a new password.
              </p>

              {error && <div className="auth__error">{error}</div>}

              <form onSubmit={onSubmit}>
                <div className="field">
                  <label htmlFor="token">Reset code</label>
                  <input
                    id="token"
                    name="token"
                    autoComplete="one-time-code"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste the code from your email"
                  />
                </div>
                <div className="field">
                  <label htmlFor="new_password">New password</label>
                  <input
                    id="new_password"
                    name="new_password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                  />
                </div>
                <button className="btn-primary" type="submit" disabled={loading}>
                  {loading && <span className="spinner" />}
                  {loading ? "Updating" : "Update password"}
                </button>
              </form>

              <p className="auth__switch" style={{ justifyContent: "center" }}>
                <Link to="/login">Back to sign in</Link>
              </p>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
