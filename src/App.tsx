import { Route, Routes } from "react-router-dom";
import Catalogue from "./pages/Catalogue";
import Product from "./pages/Product";
import Thumb from "./pages/Thumb";
import Reveal from "./components/Reveal";

export default function App() {
  return (
    <>
    <Reveal />
    <Routes>
      <Route path="/" element={<Catalogue />} />
      <Route path="/product/:id" element={<Product />} />
      <Route path="/thumb/:id" element={<Thumb />} />
      <Route path="*" element={<Catalogue />} />
    </Routes>
    </>
  );
}
