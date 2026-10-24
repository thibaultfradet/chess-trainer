import { createBrowserRouter, Navigate } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AnalysisPage } from "../pages/AnalysisPage.tsx";
import { EngineDebugPage } from "../pages/EngineDebugPage.tsx";
import { GamesPage } from "../pages/GamesPage.tsx";
import { PlayPage } from "../pages/PlayPage.tsx";
import { SettingsPage } from "../pages/SettingsPage.tsx";
import { AppLayout } from "./AppLayout.tsx";

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/parties" replace /> },
      { path: "parties", element: <GamesPage /> },
      { path: "analyse/:gameId", element: <AnalysisPage /> },
      { path: "jouer", element: <PlayPage /> },
      { path: "reglages", element: <SettingsPage /> },
      // Debug page, not linked in the navigation.
      { path: "debug/moteur", element: <EngineDebugPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
