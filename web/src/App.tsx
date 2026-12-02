import { lazy, Suspense, useEffect } from "react";
import { Drawer } from "./components/Drawer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { NavProgress } from "./components/Bits";
import { revealApp } from "./lib/boot";
import { navigate, useRouter } from "./lib/router";
import { UIProvider } from "./lib/store";
import "./kruse-shell.css";

const Lessons = lazy(() => import("./views/explorer/KruseLessons"));
const Explorer = lazy(() => import("./views/Explorer"));
const pack = "/explore/jack-kruse";
function Ready() {
  useEffect(() => revealApp(), []);
  return null;
}

export default function App() {
  const {route, pending} = useRouter();
  const study = route.view === "explore" && route.slug === "jack-kruse";
  const home = route.view === "map";
  useEffect(() => {
    if (home) document.title = "Learn · Jack Kruse Atlas";
    if (!home && !study) {
      if (route.view === "observatory") navigate({view:"explore",slug:"jack-kruse",tab:"3d",sel:route.focus},{replace:true});
      else navigate({view:"map"},{replace:true});
    }
  }, [route, home, study]);
  return <UIProvider study={study}>
    <header className="kruse-header">
      <NavProgress pending={pending}/>
      <a className="wordmark" href="/">Jack Kruse Atlas</a>
      <nav aria-label="Main navigation">
        <a href="/" aria-current={home?"page":undefined}>Learn</a>
        <a href={pack} aria-current={study && (!route.tab || route.tab==="3d") && !route.read?"page":undefined}>Graph</a>
        <a href={pack+"?tab=shelf"} aria-current={study && (route.tab==="shelf" || route.read)?"page":undefined}>Recordings</a>
        <a href={pack+"?tab=research"} aria-current={study && route.tab==="research"?"page":undefined}>Research</a>
      </nav>
    </header>
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<p className="page" role="status">Opening the atlas…</p>}>
        <main>{study ? <Explorer route={route}/> : <Lessons/>}</main>
        <Ready/>
      </Suspense>
    </ErrorBoundary>
    <Drawer/>
  </UIProvider>;
}
