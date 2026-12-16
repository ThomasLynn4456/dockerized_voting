import useViewportReveal from "../utils/useViewportReveal";

export default function ViewportSection({ as: Element = "section", ...props }) {
  const { ref, revealed, reveal } = useViewportReveal();
  return <Element {...props} ref={ref} data-revealed={revealed} onFocusCapture={reveal} />;
}
