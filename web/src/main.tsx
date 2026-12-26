import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { Landing } from "./landing/Landing";
import type { Page } from "./Pages";
import "./styles.css";

// The wallet and chain code loads only when someone opens the app.
const App = lazy(() => import("./App").then((module) => ({ default: module.App })));

const Pages = lazy(() => import("./Pages").then((module) => ({ default: module.Pages })));

// App pages live at #/name; plain #name links are sections of the landing page.
type Place = "landing" | "app" | Page;
function place(): Place {
  const { hash } = window.location;
  if (!hash.startsWith("#/")) return "landing";
  const name = hash.slice(2);
  return name === "status" || name === "terms" || name === "privacy" ? name : "app";
}

function Root() {
  const [at, setAt] = useState(place);
  useEffect(() => {
    const onHash = () => setAt(place());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (at === "landing") return <Landing />;
  if (at !== "app") {
    return (
      <Suspense fallback={null}>
        <Pages page={at} />
      </Suspense>
    );
  }
  return (
    <Suspense
      fallback={
        <div className="boot" role="status" aria-label="Opening Paymesh">
          <span className="bone" />
          <span className="bone" />
          <span className="bone" />
        </div>
      }
    >
      <App />
    </Suspense>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
