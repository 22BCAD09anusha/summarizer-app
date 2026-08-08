import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import api from "../api.js";
import "./Auth.css";

export default function Login() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/login", form);
      localStorage.setItem("distill_token", res.data.token);
      localStorage.setItem("distill_user", JSON.stringify(res.data.user));
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.error || "Something went wrong. Try again.");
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
          <h2>Reduce an hour of video to a minute of reading.</h2>
          <p>
            Paste text, drop in a PDF, or link a video — Distill pulls out
            the sentences that actually carry the meaning.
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
          <h1 className="display">Welcome back</h1>
          <p className="auth__subtitle">Sign in to keep summarizing.</p>

          {error && <div className="auth__error">{error}</div>}

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={onChange}
                placeholder="you@example.com"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={form.password}
                onChange={onChange}
                placeholder="••••••••"
              />
            </div>
            <button className="btn-primary" type="submit" disabled={loading}>
              {loading && <span className="spinner" />}
              {loading ? "Signing in" : "Sign in"}
            </button>
          </form>

          <p className="auth__switch">
            <span>
              New to Distill? <Link to="/register">Create an account</Link>
            </span>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
