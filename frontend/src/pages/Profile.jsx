import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import api from "../api.js";
import "./Auth.css";

export default function Profile() {
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("distill_user")) || null);
  const [form, setForm] = useState({ full_name: user?.full_name || "", email: user?.email || "" });
  const [pwState, setPwState] = useState({ current_password: "", new_password: "" });
  const [profileMsg, setProfileMsg] = useState(null); // { type: 'success' | 'error', text }
  const [pwMsg, setPwMsg] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await api.get("/auth/me");
        setUser(res.data.user);
        setForm({ full_name: res.data.user.full_name, email: res.data.user.email });
        localStorage.setItem("distill_user", JSON.stringify(res.data.user));
      } catch (err) {
        console.error(err);
      }
    };
    fetchUser();
  }, []);

  const initials = (form.full_name || user?.full_name || "?")
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase())
    .slice(0, 2)
    .join("");

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const onPwChange = (e) => setPwState((p) => ({ ...p, [e.target.name]: e.target.value }));

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const res = await api.patch("/auth/me", form);
      setUser(res.data.user);
      localStorage.setItem("distill_user", JSON.stringify(res.data.user));
      setProfileMsg({ type: "success", text: "Profile updated" });
    } catch (err) {
      setProfileMsg({ type: "error", text: err.response?.data?.error || "Failed to update profile" });
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    setSavingPw(true);
    try {
      await api.post("/auth/change-password", pwState);
      setPwState({ current_password: "", new_password: "" });
      setPwMsg({ type: "success", text: "Password changed successfully" });
    } catch (err) {
      setPwMsg({ type: "error", text: err.response?.data?.error || "Failed to change password" });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="profile-page">
      <div className="profile-hero">
        <div className="auth__glow" />
        <div className="profile-hero__inner">
          <div className="profile-avatar">{initials || "?"}</div>
          <div>
            <h1 className="profile-hero__name">{user?.full_name || "Your profile"}</h1>
            <p className="profile-hero__email">{user?.email}</p>
          </div>
        </div>
      </div>

      <div className="profile-body">
        <motion.div
          className="profile-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <h2>Profile details</h2>
          <p className="card-subtitle">Update your name and email address.</p>

          {profileMsg && (
            <div className={profileMsg.type === "success" ? "profile-msg--success" : "auth__error"}>
              {profileMsg.type === "success" && <span>✓</span>} {profileMsg.text}
            </div>
          )}

          <form onSubmit={saveProfile}>
            <div className="field">
              <label htmlFor="full_name">Full name</label>
              <input id="full_name" name="full_name" value={form.full_name} onChange={onChange} required />
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" value={form.email} onChange={onChange} required />
            </div>
            <button className="btn-primary" type="submit" disabled={savingProfile}>
              {savingProfile && <span className="spinner" />}
              {savingProfile ? "Saving" : "Save profile"}
            </button>
          </form>
        </motion.div>

        <motion.div
          className="profile-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut", delay: 0.08 }}
        >
          <h2>Security</h2>
          <p className="card-subtitle">Change your password. You'll stay signed in on this device.</p>

          {pwMsg && (
            <div className={pwMsg.type === "success" ? "profile-msg--success" : "auth__error"}>
              {pwMsg.type === "success" && <span>✓</span>} {pwMsg.text}
            </div>
          )}

          <form onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="current_password">Current password</label>
              <input
                id="current_password"
                name="current_password"
                type="password"
                value={pwState.current_password}
                onChange={onPwChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="new_password">New password</label>
              <input
                id="new_password"
                name="new_password"
                type="password"
                value={pwState.new_password}
                onChange={onPwChange}
                required
                minLength={6}
                placeholder="At least 6 characters"
              />
            </div>
            <button className="btn-primary" type="submit" disabled={savingPw}>
              {savingPw && <span className="spinner" />}
              {savingPw ? "Updating" : "Change password"}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
