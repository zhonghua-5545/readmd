import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./App.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("根挂载点 #root 缺失——DOM 未按预期加载");
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
