import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import "./i18n/config"; // Import i18n configuration
import App from "./App";
import { Spinner } from "./components/Spinner";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <Suspense
      fallback={
        <div
          className="flex items-center justify-center min-h-screen bg-stone-50 dark:bg-stone-900 transition-colors"
          role="status"
          aria-busy="true"
        >
          <Spinner size="lg" className="text-red-600 dark:text-red-400" />
        </div>
      }
    >
      <App />
    </Suspense>
  </React.StrictMode>,
);
