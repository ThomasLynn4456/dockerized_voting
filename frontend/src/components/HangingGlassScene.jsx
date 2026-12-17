import { useEffect, useRef } from "react";
import createHangingGlassScene from "../utils/createHangingGlassScene";

export default function HangingGlassScene({ photos, theme, autoPlay, controls, setMode, setActive }) {
  const canvas = useRef(null);

  useEffect(() => {
    let scene;
    try {
      scene = createHangingGlassScene(canvas.current, photos, {
        onReady: () => setMode("webgl"),
        onIndex: setActive,
        onFailure: () => setMode("fallback"),
      });
    } catch {
      setMode("fallback");
      return;
    }
    controls.current = scene;
    return () => {
      controls.current = null;
      scene.dispose();
    };
  }, [photos, controls, setMode, setActive]);

  useEffect(() => { controls.current?.setTheme(theme); }, [theme, photos, controls]);
  useEffect(() => { controls.current?.setAutoPlay(autoPlay); }, [autoPlay, photos, controls]);

  return <canvas ref={canvas} className="fullscreen-glass-canvas" aria-hidden="true" />;
}
