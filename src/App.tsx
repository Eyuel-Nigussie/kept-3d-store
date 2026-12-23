import { Route, Routes, useLocation } from "react-router-dom";
import Catalogue from "./pages/Catalogue";
import Product from "./pages/Product";
import Thumb from "./pages/Thumb";
import Reveal from "./components/Reveal";
import Warmup from "./three/Warmup";
import Loader from "./components/Loader";

export default function App() {
  // The picture-making route (/thumb) renders one product for a screenshot: no opening screen or warm-up there.
  const thumb = useLocation().pathname.startsWith("/thumb");
  return (
    <>
    <Reveal />
    {!thumb && <Warmup />}
    {!thumb && <Loader />}
    <Routes>
      <Route path="/" element={<Catalogue />} />
      <Route path="/product/:id" element={<Product />} />
      <Route path="/thumb/:id" element={<Thumb />} />
      <Route path="*" element={<Catalogue />} />
    </Routes>
    </>
  );
}
