import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Roadmap from "./pages/Roadmap";
import CaseStudy from "./pages/CaseStudy";
import BookReader from "./pages/BookReader";
import Workbook from "./pages/Workbook";
import Tutorials from "./pages/Tutorials";
import ThreatModel from "./pages/ThreatModel";
import Ttx from "./pages/Ttx";
import Exercises from "./pages/Exercises";
import Library from "./pages/Library";
import Mastery from "./pages/Mastery";
import References from "./pages/References";
import Downloads from "./pages/Downloads";
import About from "./pages/About";
import NotFound from "./pages/NotFound";

const Visualizer = lazyPage(() => import("./pages/Visualizer"));
const Tools = lazyPage(() => import("./pages/Tools"));
const SocLab = lazyPage(() => import("./pages/SocLab"));
const Simulator = lazyPage(() => import("./pages/Simulator"));
const Start = lazyPage(() => import("./pages/Start"));
const Game = lazyPage(() => import("./pages/Game"));

function lazyPage(load: () => Promise<{ default: () => React.JSX.Element }>) {
  const Component = lazy(load);
  return (
    <Suspense fallback={<div className="p-10 text-center text-[var(--muted)]">Loading module…</div>}>
      <Component />
    </Suspense>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/roadmap" element={<Roadmap />} />
        <Route path="/book" element={<BookReader />} />
        <Route path="/workbook" element={<Workbook />} />
        <Route path="/tutorials" element={<Tutorials />} />
        <Route path="/case-study" element={<CaseStudy />} />
        <Route path="/visualizer" element={Visualizer} />
        <Route path="/threat-model" element={<ThreatModel />} />
        <Route path="/tools" element={Tools} />
        <Route path="/soc" element={SocLab} />
        <Route path="/simulator" element={Simulator} />
        <Route path="/ttx" element={<Ttx />} />
        <Route path="/exercises" element={<Exercises />} />
        <Route path="/start" element={Start} />
        <Route path="/game" element={Game} />
        <Route path="/library" element={<Library />} />
        <Route path="/mastery" element={<Mastery />} />
        <Route path="/references" element={<References />} />
        <Route path="/downloads" element={<Downloads />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
