import { useEffectEvent, useEffect, useRef } from "react";

export default function HangingGlassScene({ photos, theme, autoPlay, controls, setMode, setActive }) {
  const canvas = useRef(null);
  const initialize = useEffectEvent(() => ({
    theme,
    autoPlay,
    setMode,
    setActive,
  }));
  const setFallback = useEffectEvent(() => setMode("fallback"));
  const setThemeOnScene = useEffectEvent(() => controls.current?.setTheme(theme));
  const setAutoPlayOnScene = useEffectEvent(() => controls.current?.setAutoPlay(autoPlay));

  useEffect(() => {
    let alive = true;
    let scene;
    async function create() {
      try {
        const { default: createHangingGlassScene } = await import("../utils/createHangingGlassScene");
        if (!alive) return;
        const current = initialize();
        scene = createHangingGlassScene(canvas.current, photos, {
          onReady: () => { if (alive) current.setMode("webgl"); },
          onIndex: index => { if (alive) current.setActive(index); },
          onFailure: () => { if (alive) current.setMode("fallback"); },
        });
        if (!alive) {
          scene.dispose();
          return;
        }
        controls.current = scene;
        scene.setTheme(current.theme);
        scene.setAutoPlay(current.autoPlay);
      } catch {
        if (alive) setFallback();
      }
    }
    create();
    return () => {
      alive = false;
      controls.current = null;
      scene?.dispose();
    };
  }, [photos, controls]);

  useEffect(() => { setThemeOnScene(); }, [theme, photos]);
  useEffect(() => { setAutoPlayOnScene(); }, [autoPlay, photos]);

  return <canvas ref={canvas} className="fullscreen-glass-canvas" aria-hidden="true" />;
}
