import { createRoot } from "react-dom/client";
import { App } from "./App";
import { UpdatePrompt } from "./components/UpdatePrompt";
import "./styles.css";
createRoot(document.getElementById("root")!).render(
  <>
    <UpdatePrompt />
    <App />
  </>,
);
