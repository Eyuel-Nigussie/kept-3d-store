import { Route, Routes } from "react-router-dom";
import Catalogue from "./pages/Catalogue";
import Product from "./pages/Product";
import Thumb from "./pages/Thumb";
import Reveal from "./components/Reveal";
import Warmup from "./three/Warmup";

export default function App() {
  return (
    <>
    <Reveal />
    <Warmup />
    <Routes>
      <Route path="/" element={<Catalogue />} />
      <Route path="/product/:id" element={<Product />} />
      <Route path="/thumb/:id" element={<Thumb />} />
      <Route path="*" element={<Catalogue />} />
    </Routes>
    </>
  );
}
