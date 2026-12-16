import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ballotThemeStyle, navbarColorStyle } from "../utils/ballotAppearance";
import "./Navbar.css";

const navigation = [
  { path: "/home", aliases: ["/student", "/"], icon: "⌂", label: "Home" },
  { path: "/boy", aliases: ["/student/boy"], figure: "boy", label: "Boys" },
  { path: "/girl", aliases: ["/student/girl"], figure: "girl", label: "Girls" },
  { path: "/result", aliases: ["/student/result"], icon: "▥", label: "Results" },
  { path: "/about", aliases: [], icon: "ⓘ", label: "About" },
];

export default function Navbar({ theme, color, preview = false }) {
  const { pathname } = useLocation();
  const [previewPath, setPreviewPath] = useState("/boy");
  const path = preview ? previewPath : pathname.toLowerCase().replace(/\/$/, "") || "/";

  return (
    <nav
      className={preview ? "navbar navbar-preview" : "navbar"}
      aria-label={preview ? "Student navigation preview" : "Student navigation"}
      data-ballot-theme={theme?.id}
      style={{ ...(theme && ballotThemeStyle(theme)), ...navbarColorStyle(color) }}
    >
      {navigation.map((item) => {
        const isCurrent = item.path === path || item.aliases.includes(path);
        const className = isCurrent ? "nav-item active" : "nav-item";
        const contents = (
          <>
            <span className="nav-glyph" aria-hidden="true">
              {item.figure ? <span className="nav-person" data-figure={item.figure} /> : item.icon}
            </span>
            <span>{item.label}</span>
          </>
        );

        return preview ? (
          <button key={item.path} type="button" className={className} aria-pressed={isCurrent} onClick={() => setPreviewPath(item.path)}>
            {contents}
          </button>
        ) : (
          <Link key={item.path} to={item.path} className={className} aria-current={isCurrent ? "page" : undefined}>
            {contents}
          </Link>
        );
      })}
    </nav>
  );
}
