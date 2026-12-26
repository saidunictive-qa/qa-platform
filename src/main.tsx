import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import Guest from "./pages/Guest.tsx";
import SharedBug from "./pages/SharedBug.tsx";
import "./index.css";

registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>{location.pathname === "/s" ? <Guest /> : location.pathname === "/share/bug" ? <SharedBug /> : <App />}</BrowserRouter>,
);
