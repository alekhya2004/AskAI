import React, { useState } from "react";
import "./auth.css";

const USERS_KEY = "askai_users";
const SESSION_KEY = "askai_current_user";

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
}

export default function AuthPage({ onAuthSuccess }) {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Please fill in all required fields.");
      return;
    }

    const users = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");

    if (isLogin) {
      const existing = users.find(
        (u) => u.email === trimmedEmail && u.password === password
      );
      if (!existing) {
        setError("Invalid email or password.");
        return;
      }

      const sessionUser = { name: existing.name, email: existing.email };
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
      onAuthSuccess(sessionUser);
    } else {
      if (!name.trim()) {
        setError("Please enter your name.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (users.some((u) => u.email === trimmedEmail)) {
        setError("An account with this email already exists.");
        return;
      }

      const newUser = {
        name: name.trim(),
        email: trimmedEmail,
        password,
      };

      users.push(newUser);
      localStorage.setItem(USERS_KEY, JSON.stringify(users));

      const sessionUser = { name: newUser.name, email: newUser.email };
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
      onAuthSuccess(sessionUser);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-header">
          <h1>AskAI</h1>
          <p>{isLogin ? "Sign in to continue" : "Create your account"}</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {!isLogin && (
            <div className="auth-field">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                type="text"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button type="submit" className="auth-submit">
            {isLogin ? "Log In" : "Sign Up"}
          </button>
        </form>

        <div className="auth-switch">
          <span>
            {isLogin ? "Don't have an account?" : "Already have an account?"}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError("");
            }}
          >
            {isLogin ? "Sign Up" : "Log In"}
          </button>
        </div>
      </div>
    </div>
  );
}
