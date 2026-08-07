import { useNavigate } from "react-router-dom";

export default function Navbar({ user }) {
  const navigate = useNavigate();

  const logout = () => {
    localStorage.removeItem("distill_token");
    localStorage.removeItem("distill_user");
    navigate("/login");
  };

  const initial = (user?.full_name || "?").trim().charAt(0).toUpperCase();

  return (
    <header className="navbar">
      <div className="navbar__brand display">Distill</div>
      <div className="navbar__right">
        <span className="navbar__name">{user?.full_name}</span>
        <div className="navbar__avatar">{initial}</div>
        <button className="navbar__logout" onClick={logout}>
          Sign out
        </button>
      </div>
    </header>
  );
}
