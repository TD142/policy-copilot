import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Layout } from "./components/Layout.tsx";
import { applyAppearance, initialAppearance } from "./appearance.ts";
import { Theme } from "./components/ui/index.ts";
import "@fontsource-variable/instrument-sans";
import "./index.css";
import { CoveragePage } from "./pages/CoveragePage.tsx";
import { DocumentPage } from "./pages/DocumentPage.tsx";
import { DocumentsPage } from "./pages/DocumentsPage.tsx";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

// A data router, so the editor can block navigation while there are unsaved changes.
const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <DocumentsPage /> },
      { path: "documents/:id", element: <DocumentPage /> },
      { path: "coverage", element: <CoveragePage /> },
    ],
  },
]);

const appearance = initialAppearance();
applyAppearance(appearance);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Theme
        appearance={appearance}
        accentColor="jade"
        grayColor="sand"
        radius="small"
        panelBackground="solid"
        scaling="95%"
      >
        <RouterProvider router={router} />
      </Theme>
    </QueryClientProvider>
  </StrictMode>,
);
